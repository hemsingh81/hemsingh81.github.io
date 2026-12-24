---
title: Ch 16 · Six short case studies
track: Running the project
date: 2026-12-24
summary: Two short cases for each client. Each one shows what happened, what the team did, the result, the lesson, and questions that you can answer first.
---

You have ten seconds. 62 certificates are stuck, the client writes "Your system is slow", and your team wants to build reminders. Do you say yes?

Keep your answer until you've read case 1. There are six such cases here. After them, you'll know which small question to ask before the first idea costs two weeks.

## Learning objectives

After reading this page, you'll be able to:

- Find the real cause behind a slow process
- Use a small sample before you accept a big task
- Design a system that stops when its data is not right
- Answer an uncomfortable compliance finding in a good way
- Separate a loud request from a common need
- Leave a client well when the contract ends

## In short

Six cases, three clients. In each case, the first idea of the team was not stupid, but it solved the wrong problem. The better answer came from a simple step: count, ask one more person, take a sample, or read the contract. Read "What happened" first. Then stop and say what you would do. After that, read on. All companies are made up (numbers of the story).

## How to read a case

Cover the rest of the page and take two minutes. This is the way through each case:

```mermaid
flowchart TB
  A["Read what happened"] --> B["Say the real problem in one sentence"]
  B --> C["Choose your first step"]
  C --> D["Read what the team did"]
  D --> E{"Same choice?"}
  E -->|"yes"| F["What could still go wrong?"]
  E -->|"no"| G["What did you or they not see?"]
```

- The team's answer is one good answer, not the only one.
- If your answer is different, look for the fact that would decide between them. Perhaps you've found something that the team didn't see.

## Words you need

| Word | Simple meaning |
|---|---|
| Rotation | People work some weeks on site, then rest some weeks at home |
| Deputy | A person who may decide when the first person is away |
| Sample | A small part that you check to learn about the whole |
| Index | A list that helps you find things |
| Stale data | Old data that looks new |
| Business calendar | A list of working days, holidays and short days |
| Least privilege | Everybody gets only the access that the job needs |
| Masked data | Data where names and secret values are replaced |
| Service account | A technical user for a program, not for a person |
| Pilot | A first use with a few real users |
| Exit plan | A plan for how a supplier leaves and hands over |

## Key takeaways

- A slow process often waits for a decision right, not for software.
- Take a sample before you agree to "all".
- A missing report is a problem. A wrong report that looks right is worse.
- Count how many customers have a need, not how many messages you get.
- The last weeks with a client are part of the quality of your work.

## Case 1 · SteppeStar Energy: the signature that nobody could give

**What happened.** SteppeStar builds a gas plant expansion. Each finished system needs an online certificate with several signatures. The new application works, but certificates still wait. Robert, head of completions, writes: "62 certificates are stuck. Your system is slow. We'll miss the handover."

**The first idea.** "An email after one day, a second one after three days, and a red list for managers," says somebody in the team. "Then they'll sign." It would take about two weeks.

**What the team did.** Before building, Arjun, the architect, exports the 62 waiting certificates. Arjun adds one column: who must sign next, and where is this person today?

The answer is clear in an hour. 48 of the 62 wait for three people. All three are at home, because the site works in a rotation of four weeks on and four weeks off. "We could remind them every hour," says Mohan, the project manager. "They'd still be at home." They rest there, and some have no safe access.

Arjun and Mohan take one page to Robert:

> "The system is not waiting for software. It is waiting for people who are off site. Does the contract name these persons, or does it name a role?"

Robert asks the contracts team. The contract says "an authorised person of the discipline". So a deputy is allowed, if SteppeStar appoints the deputy in writing.

They change three things:

1. Robert signs a list: for each role a first person and a deputy, with start and end dates.
2. The application sends the task to the role, and the person on site gets it.
3. The certificate shows the name of the person who really signed, and that they signed as deputy.

**The result.** The middle waiting time falls from 11 days to 3. The change in the software takes four days, not two weeks. Not everything is solved: two vendors need three more weeks to propose their deputies, and their certificates still wait.

**The lesson.** Ask "who can decide this today?" before you ask "how can we remind them?". Many slow workflows have an authority problem. Software can only show it.

> **Limit:** a deputy is not always allowed. Some safety signatures need a certain qualification or a named person. Ask the client's owner of the rule. Never make this decision inside the software team.

**Questions for you**

1. Why is it important that the certificate says "signed as deputy"?
2. What would you do if one vendor refuses to name a deputy?

<details><summary>Show answers</summary>

1. A certificate is a legal and safety record. Later, somebody must see who signed and with which right.
2. Show the vendor and Robert the waiting time for that vendor only, with the effect on the handover date. Then Robert decides, because SteppeStar has the contract with the vendor. NeemTree has no right to force it.

</details>

## Case 2 · SteppeStar Energy: 14,000 pieces of paper

**What happened.** Before the application came, the site worked on paper. There are 14,000 scanned certificates in folders. In a planning meeting Robert says: "Everything must be in the new system. All 14,000." In the plan, that's one short line.

**The first idea.** Divya, the product owner on our side, asks the team for an estimate. Typing one certificate and checking it takes about 12 minutes. 14,000 × 12 minutes is 2,800 hours, or 350 person-days. Someone proposes automatic text recognition. But many pages are written by hand, and every result needs a check.

**What the team did.** Divya asks a different question: "What will you do with an old certificate in the new system?"

Robert thinks aloud. For systems that are not handed over yet, people must add signatures and close open points. For systems that are handed over, somebody may need to find the paper once. For example, an inspector asks in two years who tested a pump. Nobody will change that paper.

So there are two needs: work with it, or find it. The team takes a random sample of 200 papers and sorts them:

| Group | In the sample | Estimate for 14,000 | What it needs |
|---|---|---|---|
| System still open | 30 (15%) | about 2,100 | Full entry, 12 minutes each |
| System closed | 170 (85%) | about 11,900 | Index and scan, 1 minute each |

The new estimate: 2,100 × 12 minutes is 420 hours. 11,900 × 1 minute is about 198 hours. Together that is 618 hours, or about 77 person-days instead of 350. Four papers of the sample can't be read. That is 2 per cent, so perhaps 280 in all. Robert must know this now, not at the end.

Divya writes the decision down: which papers get full entry, which get only an index, and who approved it.

**The result.** The work takes 81 days, because in the end 2,260 papers were open, a little more than the estimate. The unreadable papers go back to the vendors in one list. Three months later, users have searched for closed papers only 40 times. Nobody has asked for full entry.

**The lesson.** "All" is often a wish for safety. Ask what people will do with it. Then a sample of a few hours can save months.

> **Mini-challenge:** Robert's colleague says: "A sample of 200 is too small. You can't know." What do you answer?

<details><summary>Show the answer</summary>

"You're right that it is not exact. It tells us the size: very likely between 10 and 20 per cent, not 60. That is enough to choose the way. We'll count again after the first 1,000 papers and tell you if the number moves." Then do it. The sample must be random, not the top folder, because one folder often belongs to one system.

</details>

**Questions for you**

1. Which risk remains with the "index only" papers?
2. Who should approve the decision, and why not Divya alone?

<details><summary>Show answers</summary>

1. A closed system can be opened again, for example after a defect. Then the paper needs full entry. Plan a small number of these.
2. Robert, because his department answers for the records at the handover. Divya prepares the options and the numbers.

</details>

## Case 3 · Harbor & Pine: yesterday's numbers with today's date

**What happened.** Harbor & Pine is an asset manager. Its reports must be ready by 6:00 in the morning Pacific time. On a public holiday in the United States the stock exchanges are closed, so the outside data platform sends no new file. The night job starts as always. It finds the last file, runs without an error and sends the reports. They carry today's date, but the numbers are from the day before.

The next day Sarah, from compliance, sees it. "Which of our reports can I trust?" she asks. No one has traded on these numbers. Still, it is a fair question.

**The first idea.** The team can add the holiday to the code: "On this day, don't run." That takes ten minutes.

**What the team did.** "The job doesn't know about holidays," says a developer.

"It doesn't know about yesterday either," says Arjun. "Try to describe the problem without the word 'holiday'."

After a while they have it: *the system can't tell old data from new data.* A holiday is only one way to get there. A late file or a wrong copy would do the same.

So they make four changes:

1. Every report shows two dates: "made on" and "data from".
2. The job compares the date inside the file with the date that it expects. If they differ, it stops and calls a person.
3. A business calendar tells the job which date to expect. It also has days when the market closes early. One named person at Harbor & Pine owns it and checks it every November.
4. The team in India puts its own holidays into the same calendar, so that everybody sees who is on duty.

Look for the box that can wake somebody up at night. It's the most important one.

```mermaid
flowchart TB
  F["File arrives or time is up"] --> C{"Is today a market day in the calendar?"}
  C -->|"no"| N["Send a short note: market closed, no new data"]
  C -->|"yes"| D{"Is the data date the expected date?"}
  D -->|"yes"| R["Make and send the reports"]
  D -->|"no"| S["Stop and call the person on duty"]
```

Sarah gets a short written report: what happened, which reports were affected, what changed, and how it was tested.

**The result.** The next four holidays run correctly. Then comes a day when the outside platform sends a file with an old date by mistake. Nobody had thought of this case. The job stops, a person calls the platform, and the reports are late by 35 minutes. Nobody is happy about it, but no wrong number goes out.

**The lesson.** Late is visible, wrong is not. When data is doubtful, a system should stop and say so.

> **Limit:** stopping is not always the safe choice. For some users an old number with a clear label is better than no number. For example, a monthly overview doesn't need last night's prices. Ask the business for each report, and write the answer down.

**Questions for you**

1. Why does the calendar belong to the client and not to the developers?
2. How would you test this before the next holiday?

<details><summary>Show answers</summary>

1. The client knows first about market days and special days. If developers own it, it gets old when the team changes.
2. Run the job in the test system with a changed date. Try a holiday, a day with an early close, a late file, and a file with an old date. Check what the user sees each time.

</details>

## Case 4 · Harbor & Pine: 23 keys for 6 people

**What happened.** Every quarter Sarah checks who can see real client data. The list for the project has 23 people from NeemTree. She writes to Mohan: "How many of them need it?" Mohan counts. The answer is six. Five others left the project months ago. The remaining twelve got access "for a few days" to look at a problem, and nobody took it away.

There is no sign that anyone misused it. But the contract says that access must follow the need.

**The first idea.** Mohan starts to write a long explanation: everybody signed a secrecy agreement, the network is safe, and nothing happened. After two pages, the number six still isn't in it.

**What the team did.** Arjun reads the draft and says: "All true. But she asked how many need it. Let's answer that." The new email has five lines:

> "Sarah, you are right. 23 people have access and 6 need it. We remove the other 17 today by 18:00 your time. By Friday you get a list of what each of the 17 accounts opened in the last 90 days. By the end of the month we'll show you how this can't happen again. I'm sorry. This was ours to check."

They remove 17 accounts that evening. In the night, one report job fails. It had used the personal account of a developer who left in spring. This is a second finding, and Mohan tells Sarah about it before she asks.

Then they build the lasting change:

| Weak point | Change |
|---|---|
| Access had no end | Each access ends after 90 days, unless the owner renews it |
| Developers used real data for tests | A masked copy for daily work |
| A program used a person's account | A service account with an owner and only the needed rights |
| People left, and access stayed | Access is on the leaving checklist, and Mohan signs it |

**The result.** The next check finds seven people, and all seven need it. The masked copy costs more than planned, about 15 days, and some rare problems can't be repeated with it. For example, a very long name breaks a page, but in the masked copy all names are short. For these cases a developer asks for real access for one day.

**The lesson.** When a finding is right, agree in the first line. Give facts, a time and the lasting change. Explanations come later, if somebody asks for them.

> **Mini-challenge:** you remove the 17 accounts at once, and a report fails in the night. Was it a mistake to be so fast?

<details><summary>Show the answer</summary>

The speed was right, but one step was missing. Before you block an account, check in the logs if a program uses it. With that check, you can still block the people's access on the same day and move the job first. Tell the client about both.

Block the accounts and don't delete them yet, because the logs are your proof. And tell your own security and legal people on the same day. The contract may ask for a formal notice.

</details>

**Questions for you**

1. Which sentence in the email builds the most trust?
2. Who in your project could answer Sarah's question today?

<details><summary>Show answers</summary>

1. Probably "23 people have access and 6 need it". It is the uncomfortable number, said without a "but".
2. It should be one named person with a list, not "the infrastructure team". If you don't know, that's your task for this week.

</details>

## Case 5 · CarePetal: the clinic that wrote every day

**What happened.** CarePetal sells software for clinics in the United States. A new feature turns the notes of a visit into a filled form. Three clinics try it in a pilot. Mary, the VP product, collects the wishes: 64 in six weeks. The top wish is clear. "Let us change the order of the fields," it says, many times.

**The first idea.** Build it. The team spends two releases, four weeks, on a tool where each clinic designs its own form. The pilot clinic is delighted. Then the feature goes to 40 clinics. After a month, three of them use the new tool.

**What the team did.** Mary and Divya look back at the 64 wishes and add one column: from which clinic? 41 came from the same one. It has an active manager who writes nearly every day. The second clinic sent 19. The third sent four, and then nothing.

"I thought silence meant they were happy," says Mary.

Divya and Arjun ask to talk to the silent clinic. It takes 20 minutes. The nurses had stopped using the feature in week two. The form opened too slowly while the patient was still in the room, so they typed the old way. They had not complained, because they thought it was only their network.

The team changes how it listens:

1. The wish list counts **clinics**, not messages.
2. Each wish needs a sentence about the work: "When I..., I can't..., so I...". For example: "When a patient is in the room, I can't wait, so I type it the old way."
3. Every two weeks somebody calls the quietest clinic.
4. The product shows how many visits use the feature, per clinic, without patient data.

Then they work on the opening time of the form, which nobody had put on the list.

**The result.** After the next two releases the form opens in two seconds instead of nine. In the 40 clinics, the share of visits with the feature grows from 22 to 41 per cent. The design tool stays for the three clinics that use it. It still costs some testing in each release, and Mary must decide next year if it is worth it.

**The lesson.** A loud user helps you, and deserves thanks. But one user is not a market. Silence is also data, and often it means that somebody has left.

**Questions for you**

1. How do you tell the active clinic that its next wish must wait?
2. What would have shown the problem before 40 clinics got the feature?

<details><summary>Show answers</summary>

1. "Your ideas made the product better. This one helps your clinic, and we need to see it in others too. I'll ask five clinics by the 15th and tell you the result." Then really tell them.
2. The number of visits with the feature, per clinic, from the first week of the pilot. The third clinic would have dropped to zero in week two.

</details>

## Case 6 · CarePetal: how to leave

**What happened.** After 14 months, Mary calls Mohan. "Our own team has grown. We want to do this work ourselves. You did nothing wrong. The contract ends in ten weeks." For NeemTree this is lost income. For the people in the team it is worse: they like this product.

**The first idea.** "Let's show them how risky a change would be," somebody proposes. Somebody else wants to move the best developers to a new client next Monday.

**What the team did.** Mohan says no to both. "It's only risky if we leave badly," says Mohan. "And we've promised ten weeks of good work."

On the same day, Mohan tells the team, before rumours start. Everyone hears what is known, what is not known, and when they will talk about their next project.

CarePetal releases every two weeks, so ten weeks are five releases. That gives a simple plan:

| Release | Who leads | Who helps |
|---|---|---|
| 1 and 2 | NeemTree | CarePetal's engineers watch and ask |
| 3 | Both, in pairs | Both |
| 4 and 5 | CarePetal's engineers | NeemTree watches and answers |

Arjun makes a list of 18 topics, from "release to production" to "what to do when the AI service is slow". A topic is not finished when a document exists. It is finished when a CarePetal engineer has done it once without help. The list also has the last day of NeemTree's access, and the return or deletion of all client data, confirmed in writing.

In week six, seven topics still have no engineer from CarePetal. They are busy with their own product. Arjun writes to Mary:

> "7 of 18 topics have no owner on your side yet. Without one, they will only be documents. You can free two engineers for one day a week, or choose which topics you accept as documents only. Can you tell me by Thursday?"

Mary frees one engineer.

**The result.** In the end, 16 topics are proved and two exist only as documents. Mary signs a list that says so. A week after the end, the AI service gets slow at night. CarePetal's team solves it alone in 50 minutes. There is no new contract. Mary agrees to be a reference for NeemTree, which means that future clients may call and ask.

**The lesson.** Leaving is a delivery too, and people remember the end. "Handed over" means that somebody did it without you.

**Questions for you**

1. Why was it right to tell the team on the same day?
2. What would you do if a key developer resigns in week three of the ten?

<details><summary>Show answers</summary>

1. People feel that something is wrong. If they hear it from the client's side first, they lose trust, and some leave early. Clear dates help them to stay until the end.
2. Move this person's topics to the front of the list and pair them with a CarePetal engineer at once. Tell Mary about the change. This is a risk to put into every exit plan at the start.

</details>

## What the six cases share

Divya reads all six cases again. "Nobody here had a stupid idea," says Divya. "But in the end, somebody always asked one more question."

Cover the last column and try to remember the questions.

| Case | First idea | Question that helped |
|---|---|---|
| 1 Signature | Send reminders | Who can decide this today? |
| 2 Paper | Type all 14,000 | What will you do with it? |
| 3 Old numbers | Skip one day | What is the problem without the word "holiday"? |
| 4 Access | Explain | What exactly did she ask? |
| 5 Loud clinic | Build the top wish | How many clinics need it? |
| 6 Exit | Keep the client by fear | Who has done it without us? |

## Template: your own case card

"I'll write it down when there's more time," says Mohan after a project. Three months later, Mohan remembers all the trouble and not one number.

So write one card at once. Later you can use it in interviews and in proposals.

> - **Title:** ...
> - **Situation (2 sentences, no client name):** ...
> - **What hurt, with one number:** ...
> - **The first idea, and why it was not enough:** ...
> - **The question or fact that changed our view:** ...
> - **What we did (3 steps):** ...
> - **Result, and what was still not good:** ...
> - **What I'd do earlier next time:** ...

## What goes wrong

"Everything went very well," says a candidate in an interview. Arjun waits for the "but". It doesn't come, and Arjun stops writing.

| Mistake with cases | What you see | What to do |
|---|---|---|
| The story has only success | Nobody believes it | Add what was still not perfect |
| You say "we" for everything | Listeners don't know your part | Say what you did, then what the team did |
| No number | It sounds like an opinion | Give one before and after, that you can defend |
| Secret details | You break a promise to a client | Take out names, places and real amounts |

## Say it in an interview

**"Tell me about a time when the client asked for the wrong thing."**

"I don't start with 'wrong'. I ask what they will do with it. A client may ask to move all old records, for example. Then I look at a small sample with them. Often one part needs real work and the rest only needs to be found. I bring two options with effort and risk, and the client decides. So the client gets what they need, and nobody loses face."

*This example comes from the story. Replace it with a true one of your own.*

Put your own example here: a request that became smaller after one good question.

**"How do you react to an audit finding against your team?"**

"If it's right, I agree in the first sentence. Then I say what we do today, what we do by Friday, and what changes for good. I don't send a long defence. If I find a second problem on the way, I tell them before they find it. In my view, auditors trust a team that finds its own mistakes more than a team that says it has none."

Put your own example here: a finding from security, audit or compliance, and the lasting change.

**"What makes a good end of a project?"**

"The client's people can do the work without us, and they have shown it. I make a list of topics and count a topic as done only when somebody did it once alone. I say early which topics have no owner. I also tell my own team early what comes next for them. A good end may bring a reference. But I do it because it is part of the job."

Put your own example here: a handover to a client's team or to another supplier.

## Check your understanding

**1. In case 1, why would reminders not help?**

<details><summary>Answer</summary>

48 of the 62 certificates waited for three people who were off site. They could not sign. The missing thing was a deputy.

</details>

**2. In case 3, what is the real problem in one sentence?**

<details><summary>Answer</summary>

The system can't tell old data from new data, so it sends old numbers with today's date.

</details>

**3. In case 5, which number was misleading, and why?**

<details><summary>Answer</summary>

The number of messages. 41 of 64 came from one clinic. The number of clinics with the need is more useful.

</details>

**4. In case 6, when is a topic handed over?**

<details><summary>Answer</summary>

When an engineer of the client has done it once without help. A document alone is not enough.

</details>

## Self-check

- Which task in my project waits for a person and not for software?
- Who has access to real data in my project, and who still needs it?
- Which user or client group has been silent for four weeks?

## Sources

This page uses no outside facts. All cases and numbers are made up for learning. For the methods behind them, see [Teams far apart and many vendors](#dl-distributed), [Quality gates, acceptance and release](#dl-release), [Twelve types of client](#dl-clients) and [Case study: the red project](#dl-rescue).
