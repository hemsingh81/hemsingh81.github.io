---
title: Ch 6 · Teams far apart and many vendors
track: Running the project
date: 2026-12-24
summary: Five vendors each say "our part works", and still nothing arrives. You learn to plan the shared hours, write handovers that save a day, and make one person responsible for each connection.
---

Five parts work, so the whole thing works. It sounds like simple maths, and it's wrong. After this page, you can find a fault between the parts and give each connection an owner. And you can write notes that let a team far away start without you.

## Learning objectives

After reading this page, you'll be able to:

- Plan a working day around the hours that two teams share
- Write a handover note that lets the other side start without a question
- Describe an interface so that a change can't surprise anybody
- Set up one integration owner with clear rights
- Lead a vendor meeting that ends with facts and names

## In short

Distance makes every question slower. Company borders make it slower again, because each vendor looks after its own contract. You can't remove this, but you can plan for it. Keep the shared hours for talking, and do the rest **in writing**. End each day with a **handover note**. Give each connection between two systems a one-page **interface agreement**, with a rule for changes. And name **one integration owner**, who looks at the whole path and not at one part. When something breaks, follow one real record through all systems. Then nobody has to argue about who is right.

## The story

It is week 12 at SteppeStar Energy. In two weeks, the first certificate must travel from an inspector's tablet to the archive. NeemTree Digital builds the certificate app and is one of five vendors.

On Monday morning, 140 test certificates are missing in the archive (numbers of the story).

Mohan, the project manager, calls all vendors. The call takes 90 minutes.

"Our database sends everything," says the first vendor. "The log is green."

"Our archive accepts everything that is correct," says the fifth vendor.

"Our app shows 140 certificates as sent," says Amit, a senior developer from Jaipur.

Robert, head of completions, has listened from the site in Central Asia. "So everything works," Robert says slowly, "and I have nothing."

After the call, Arjun, the solution architect, takes one certificate and follows it by hand. It takes four hours, because each vendor answers by mail. At last there it is. The construction database had an update on Friday. Since then it sends system number `417`. Before, it was `0417`. The archive doesn't know a system 417, so it puts the certificate into an error folder that nobody reads.

"We announced the update," the first vendor writes. That's true. It was line 23 in a mail to one person, who was on holiday.

Linda, who looks after the contracts, reads all five of them that evening. Each contract describes one part. "Who is responsible for the path *between* the parts?" Linda asks.

Nobody answers. Each vendor had believed that it was one of the others.

## Words you need

| Word | Simple meaning |
|---|---|
| Overlap | The hours when both teams are at work |
| Async | Work by writing, without being online at the same time |
| Handover note | A short text that lets the next person continue |
| Interface | The place where two systems exchange data |
| Interface agreement | One page that says what is exchanged, by whom, and how it may change |
| Integration owner | The person responsible for the whole path across all systems |
| Change notice | A message, some days before, that an interface will change |
| Test message | A sample record that both sides use to check the connection |
| SIAM | Service integration and management: a way to steer many service providers |
| Working agreement | Rules a team makes for itself |
| Escalate | Bring a problem to someone with more power to decide |

## Key takeaways

- Each part can work while the **path** is broken. Test the path every day.
- Use shared hours for questions and decisions. Status belongs in writing.
- A handover note must say **what you need, from whom, by when**.
- An interface without a rule for changes is only half agreed.
- One integration owner, with written rights. A shared duty is nobody's duty.

## Know your shared hours

Start with a simple table. Take normal hours, 09:00 to 18:00, on both sides:

| Place | India is ahead by (winter / summer) | Shared hours (winter / summer) |
|---|---|---|
| UK | 5.5 h / 4.5 h | 3.5 h / 4.5 h |
| US East | 10.5 h / 9.5 h | none / none |
| US Pacific | 13.5 h / 12.5 h | none / none |
| Kazakhstan | 0.5 h all year | 8.5 h |

So our two clients need two different plans.

**SteppeStar.** The site uses UTC+5, only half an hour behind Jaipur. The hours are not the problem. Company borders are.

**Harbor & Pine.** There is no overlap. The reports must be ready at 6:00 Pacific time. In winter that is 19:30 in Jaipur, and in summer 18:30. So the critical work happens in the Indian afternoon, which is good. But a talk with the client means that somebody gets up early or stays late.

Three fair rules:

1. **Make the overlap small and fixed.** For example two evenings a week, 20:30 to 21:15 in Jaipur. That is 07:00 in winter for the client.
2. **Share the bad hours.** Change who takes the late call, and give the time back the next morning.
3. **Write clock changes into the plan.** The US moves its clocks on 14 March 2027. India doesn't. Write meeting times with the city. For example, "20:30 Jaipur" and never "20:30 our time".

> **Limit:** shared hours don't help when a team can't decide anything. If each small question goes to the client, move some decisions to the team. Agree a list: "these things we decide and tell you afterwards".

Does distance really cost time? One study from 2003 looked at change requests in two organisations. Requests across sites took about 2.5 times as long as similar ones at one site. One likely reason was that more people were involved. The study is old, so use it as a warning and not for planning. The lesson is still useful: **cut the work so that one place can finish it.** For example, Jaipur builds page 4 completely, from the data to the screen. If one city writes it and another one tests it, every small fault costs a night.

## Write so that nobody has to wait

If a question goes out at 18:00 and the answer comes at night, one unclear word costs a full day. For example, "please use the new format" is useless if there are two new formats. So a message across time zones must be complete. This is how a good one travels:

```mermaid
sequenceDiagram
  participant J as Team in Jaipur
  participant B as Shared page
  participant C as Client in the US
  J->>B: 18:00 handover note with one decision needed
  C->>B: Reads it in the morning
  C->>B: Decides, writes the reason
  J->>B: Next morning, reads the decision and starts
  Note over J,C: One missing fact in the note costs one more day
```

This is the note, ready to copy. The right part is filled in for Harbor & Pine:

```text
HANDOVER   Date: 9 Dec   From: Anjali   To: John's team
Done today:      Report page 3 shows the new currency column
State now:       Test system, version 41. Page 4 not started
Blocked by:      No example for a fund with two currencies
Next step:       We start page 4 tomorrow, 10:00 Jaipur
Decision needed: Round to 2 or 4 digits? We suggest 2,
                 because the old report does
From whom / when: John, before your end of day on 9 Dec
If no answer:    We build 2 digits, change later costs half a day
Links:           ticket, screenshot, test data
```

The line **"If no answer"** saves the most time. The first time, John is surprised.

"So if I sleep, you decide?" asks John.

"Only small things," says Anjali. "And the note tells you what it costs to change them."

Say it word for word: *"If I don't hear from you by tomorrow, I'll continue with option A. We can change it until Friday."*

> **Mini-challenge:** you find this note in the morning: "Tests mostly fine, some problems with login, please check." Which four facts are missing?

<details><summary>Answer</summary>

Which tests failed, what exactly happens at login, which version and test system, and what you should do or decide, by when. "Please check" is not a task.

</details>

> **Limit:** don't write everything. If a text goes back and forth twice, call. Also call for bad news and for conflict, and write the result down afterwards.

## Give every connection one page

The first interface page at SteppeStar had only the fields. That was enough to start and not enough to live with. A complete page has eight lines:

| Line | The question it answers |
|---|---|
| Purpose | Why does this data move? |
| Owner on each side | Who answers, and who when that person is away? |
| Fields and rules | Which format, which length, what is allowed to be empty? |
| Version | Which one is valid today? |
| Test data and place | Which record can both sides send at any time? |
| When it fails | Who sees the error, and within what time? |
| Response time | How fast does each side answer a question? |
| Change notice | How many days before, to whom, and who must say yes? |

The third line looks boring, and it hides the most trouble. For example, "system number: a number" lets `417` through. "Text, exactly 4 digits" stops it. The two last lines are the ones that people forget. The rule at SteppeStar is now: *ten working days before, to the interface channel and not to one person. The other side confirms with a test message. No confirmation, no change.*

Add a machine check. Every night a small job sends one known test certificate through all systems and compares the result. Mark it clearly as a test, so that nobody counts it as a real one. A changed field shows the next morning and not two weeks later.

> **Mini-challenge:** a vendor says: "It's an urgent security update, we can't wait ten days." What do you answer?

<details><summary>Answer</summary>

Security updates may go faster. Ask whether the exchanged data changes. If not, the notice rule doesn't apply. If yes, run the test message together today and record the exception.

</details>

## Name one integration owner

Many companies call this field **SIAM**. There is the client, there are the providers, and between them there is an integrator who coordinates. That role can sit with the client, with an outside company, or be shared. In the picture, look at what is missing: no vendor has an arrow to another vendor.

```mermaid
flowchart TB
  R["Client: Robert<br/>decides priority and dates"]
  L["Client: Linda<br/>contract questions"]
  O["Integration owner: Arjun<br/>owns the whole path"]
  R --> O
  L --> O
  O --> V1["Construction database"]
  O --> V2["Certificate app"]
  O --> V3["Login"]
  O --> V4["Tablets and network"]
  O --> V5["Document archive"]
```

The integration owner needs written rights, or the name is empty:

- Asks any vendor for logs of one record, with an answer within one working day
- Calls a joint test, and all five vendors take part
- Stops a change that has no confirmed test message
- Goes directly to Robert when a vendor is silent for two days

For example, "Could you perhaps send us the log?" can wait for a week. With the first right on paper, it waits one day.

The owner does **not** repair the parts of others, and doesn't decide about contracts and money.

There is a conflict here, and the first vendor says it aloud.

"NeemTree is one of us five. Now NeemTree also checks us?"

"You're right to ask," says Arjun. "So all logs and test results are open to everybody. And when our own part is in question, Robert decides, not me."

If you're a vendor and the integrator at the same time, don't wait for this question. Say it first.

A public example shows the cost of a missing owner. HealthCare.gov, the US health insurance site, opened in October 2013. On the first day, six people managed to choose a plan. The report of the Inspector General names the missing clear leader as a main cause. The agency believed that it did the integrator's job itself.

> **Limit:** with two vendors and one simple interface, you don't need a separate role. One named person in each company and the one-page agreement are enough.

## Trust across borders

People help faster when they know each other. Put these habits into the plan:

- One visit or one long video workshop at the start, with all vendors.
- Ask each person how they like to work: *"Do you prefer a call or a text? How should I tell you when something is wrong?"* For example, Robert wants a call for bad news, and no slides.

A silent "yes" in a call isn't an agreement. End with: *"Can each of you say in one sentence what you will do next?"* For the harder talks, see [difficult conversations](#daily-difficult-conversations).

## When it breaks while the other side sleeps

A new version fails, the client needs it in a few hours, and their working day hasn't started. You're the only one who knows.

Think of a shop assistant who finds a water leak before the owner arrives. They stop the water, then leave a note that the owner sees first.

Your first aim is a safe state, not a perfect repair.

1. Write to the client now, so the message is at the top when they wake.
2. Look for a version that worked, and check that you can show or restore it.
3. Start the repair, but set a time when you'll stop trying.
4. Prepare choices with a recommendation.
5. Call when their day begins.

The message must make sense on its own, without a call. Use four short parts:

```text
What is broken:  the new search page shows no results.
What works:      sign-in, lists and reports.
Choices:         A) show yesterday's version (recommended)
                 B) show the new one and skip search
Next news:       at 7:30 your time, also if nothing has changed.
```

The details are for illustration.

Say what the choice costs. An older version may lack the one feature that the client wants to show. Don't hide that.

Know in advance what you may do alone. A return to the old version may change data or need approval. Agree this before the first release, with names and a phone number.

The common mistake is to work silently for two hours and hope. The client then learns the news at the worst moment.

## A worked example

Tuesday, one day after the bad call. Robert and Linda have named Arjun integration owner. The second call takes 30 minutes. Nobody discusses who is right. One record is on the screen.

**Step 1: follow one record**

| Stop | Owner | Seen at | System number | Result |
|---|---|---|---|---|
| Construction database | Vendor 1 | 09:02 | `417` | Sent |
| Certificate app | NeemTree | 09:03 | `417` | Sent on, no check |
| Document archive | Vendor 5 | 09:03 | `417` | Error folder, no alarm |

Three facts, three small faults. One vendor changed a format, NeemTree didn't check it, and the archive raised no alarm. Amit says it first: "We should have refused a number with three digits." This makes it easier for the others.

**Step 2: the mail after the call**

> **Subject: SteppeStar, missing certificates: cause and next steps**
>
> Hello all,
>
> - **Cause:** since Friday, the system number arrives without the leading zero. The archive can't match it.
> - **Today:** Vendor 1 sends four digits again by 15:00. Vendor 5 gives us the list of the 140 records.
> - **Tomorrow:** NeemTree sends the 140 again, 10:00. Vendor 5 confirms the count by 12:00.
> - **By Friday:** the app refuses wrong numbers. The archive sends an alarm for each error. We add the change rule to the interface page.
> - **Open:** Vendor 5 has not yet named a deputy. Linda asks today.
>
> Arjun

**Step 3: the new interface page**

```text
INTERFACE AGREEMENT  No. 3   Version 2.0   Valid from: 15 March
From / to:       Certificate app  ->  Document archive
Purpose:         Store each signed certificate for the handover
Owners:          Amit (NeemTree), deputy: Karan
                 archive lead (Vendor 5), deputy: still open
Key fields:      system number: text, exactly 4 digits, "0417"
                 certificate ID: text, never used twice
                 signed at: date and time with UTC offset
Test record:     system 0001, certificate TEST-1, every night 02:00
If it fails:     alarm to both owners, first answer in 2 hours
Questions:       answer within 1 working day
Change notice:   10 working days, in the interface channel,
                 confirmed with the test record. Else: no change
Whole path:      integration owner Arjun
Signed:          ______            ______
```

**What changed.** The 140 certificates are in the archive on Wednesday at noon. In week 14 the first real certificate takes the full path, as planned. In the next two months, two changes break the nightly test. Both are repaired before anybody on site notices.

**What Arjun would do differently.** Vendor 5 needs four weeks to name a deputy, and Robert has to call twice. "Next time I ask for the deputies on the first day," says Arjun. "Nobody is on holiday then." And the role of integration owner takes about a third of Arjun's time. Nobody had planned that, so it became a [change request](#dl-governance).

## What goes wrong

Three of these five happened at SteppeStar before anybody was the owner. Can you find them?

| Mistake | What you see | What to do |
|---|---|---|
| The call is used to look for the guilty one | 90 minutes, no next step | Put one record on the screen and follow it |
| A change is announced to one person | "But we told you!" | One channel, with a confirmation |
| The same people always take the late call | They get tired and leave | Take turns and give time back |
| The integration owner has no rights | Polite mails without answers | Write the rights down and let the client sign |
| All vendors test only their own part | Green lights, empty archive | A nightly test through the whole path |

## Say it in an interview

**How do you work with a team twelve hours away?**

> "I accept that we have almost no shared hours, and I plan for that. We keep two short fixed calls a week, for decisions only. Everything else goes into a written handover note: done, state, blocked, next step, and the decision we need. I always add what we'll do if there's no answer, so the team doesn't lose a day. I also cut the work so that one place can finish a piece. And we take turns with the late calls."

Put your own example here: a client with little or no overlap, and one habit that saved days.

**Several vendors blame each other. What do you do?**

> "I stop the discussion about guilt and take one real record. We follow it through each system, with the time and the value at each stop. After that, the facts speak. I also say our own fault first, because it makes the others more open. Then I fix the cause: one page for each interface, a rule for changes, and a nightly test through the whole path. And I ask the client to name one integration owner with written rights."

Put your own example here: a fault between two companies that you helped to find.

**What belongs in an interface agreement?**

> "The purpose, the owner and a deputy on each side, the fields with exact formats, and the version. Then the parts that people forget: a test record, who sees an error, how fast each side answers, and how a change is announced. For changes, I ask for some days of notice and a successful test before it goes live. One page is enough. If it's longer, nobody reads it. The technical details can live in a linked document."

Put your own example here: a changed field or format that broke something, and the rule you made after it.

## Check your understanding

**1. All five vendors say that their part works. What do you do first?**

<details><summary>Answer</summary>

Take one real record and follow it through all systems, with the time and value at each stop.

</details>

**2. Why does a handover note need the line "If no answer"?**

<details><summary>Answer</summary>

Because the other side may be asleep or busy. The line lets the team continue with a clear default and doesn't cost a day.

</details>

**3. Which two lines of an interface page are often missing?**

<details><summary>Answer</summary>

The response time for questions, and the rule for change notice.

</details>

**4. NeemTree is a vendor and the integration owner. How do you keep this fair?**

<details><summary>Answer</summary>

Logs and test results are open to all. The client decides when NeemTree's own part is in question.

</details>

## Self-check

- Do I know the shared hours with each team that I depend on, in winter and in summer?
- Which interface in my project has no named owner or deputy?
- Did my last message across time zones say what happens if nobody answers?

## Sources

- [Herbsleb and Mockus, 2003](https://www.st.cs.uni-saarland.de/edu/empirical-se/2006/PDFs/herbsleb03.pdf): work across sites took about 2.5 times as long, in two organisations.
- [Kazakhstan's single time zone, timeanddate](https://www.timeanddate.com/news/time/kazakhstan-single-time-zone.html): UTC+5 since 1 March 2024. The hours in the table come from the time-zone database.
- [HealthCare.gov case study, HHS Inspector General, 2016](https://www.oversight.gov/sites/default/files/documents/reports/2017-09/oei-06-14-00350.pdf): six people on day one, no clear leader.
- [SIAM explained, ITSM.tools](https://itsm.tools/service-integration-and-management-siam-explained/): client, integrator, providers, and who can be the integrator.
