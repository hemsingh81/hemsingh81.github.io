---
title: Interview · 40 questions on oil and gas
track: Oil and Gas Domain
date: 2026-12-24
summary: Forty questions that an energy company or its main contractor can ask a solution architect. Each has a spoken answer in simple English, a place for your own example and the weak answer to avoid.
---

You sit down. The person opposite you puts a helmet on the table, looks at your clean shoes and says: "So you're the IT person." You have about one minute now.

They know that you don't know every word. They want to see if you ask before you build, respect the danger, and say what you don't know. With these 40 questions, you practise that minute aloud, until it sounds like you.

## Learning objectives

After reading this page, you'll be able to:

- Answer 40 questions of an energy client in about one minute each
- Speak about completions, control systems, production numbers and safety without pretending
- Do small estimates aloud, with your assumptions
- Stay calm in questions about incidents and conflicts
- Put your own true example in the right place

## In short

A good answer here has four parts: **safety, decision, method, limit**. First say what must be safe. Then name the decision that somebody makes with the number. Then explain your method in two or three steps. At the end, say where your method stops and who decides.

For example: a tank level on your screen looks wrong. Safety: does the control room know, and is oil still flowing in? Decision: should they stop filling? Method: compare it with a second gauge and the flow. Limit: the operator decides, not my screen. That's a full answer in 20 seconds.

The 40 questions are new. They don't repeat the three questions at the end of each chapter. Practise those too, because interviewers like them.

## How to use this page

The answers use your voice, but they describe a method and not your past. Where you see [your example], tell a true case from your own work in two or three sentences.

1. Read the question and answer it aloud first.
2. Compare. Did you say what you would ask, one number and one limit?
3. Add your example: the situation, what you did, what changed.
4. Leave out names of clients, plants and people. "A large energy company" is enough.
5. Say it again in 60 to 90 seconds.

> **Limit:** never borrow an example, and never say that you worked on a plant when you didn't. In this industry, the second question comes from somebody who was there. "I haven't done this, but I would start like this" is a strong answer.

The numbers in the answers are simple examples for the calculation. Rules differ between companies and countries, so say "often" and ask for the client's own procedure.

Nobody minds if you're silent for ten seconds. Use them like this.

```mermaid
flowchart TB
  A["You hear the question"] --> B["Can somebody get hurt?"]
  B -->|"yes"| C["Say first what must be made safe,<br/>and by whom"]
  B -->|"no"| D["Which decision depends on this?"]
  C --> D
  D --> E["Give your method<br/>in two or three steps"]
  E --> F["Add your true example"]
  F --> G["Name the limit<br/>and who decides"]
```

- For an incident, the first box matters most. Don't start with the log files.
- For a design question, the second box saves you. A design without a decision behind it is only a drawing.

No time for 40? Take one question of each kind, and begin with the kind that you fear most.

| Kind | Questions |
|---|---|
| Explain | Q4, Q6, Q12, Q27, Q29 |
| Design | Q8, Q9, Q17, Q22, Q25 |
| Incident | Q10, Q14, Q18, Q21, Q26, Q36 |
| Conflict | Q7, Q15, Q19, Q28, Q31, Q39 |
| Estimate | Q11, Q16, Q23, Q38 |
| What would you ask first? | Q2, Q24, Q33, Q37 |
| Judgement and honesty | Q1, Q3, Q5, Q13, Q20, Q30, Q32, Q34, Q35, Q40 |

## Group 1: The first talk

Here nobody wants a solution yet. They want to know who they're letting in. More on this group: [From rock to customer](#og-chain)

### Q1. You are an IT person. Why should we trust you near our plant?

You shouldn't trust me with the plant itself. That's the work of your operators and engineers. What I bring is another skill: I connect systems, I make numbers traceable, and I find the places where information gets lost between teams.

There are rules that I won't break. I read from a copy, not from the controllers. I don't change anything without your change process. And if I don't know a word, I ask, also when it's embarrassing. "Which completion do you mean?" is a question that you'll hear from me. I'd like to spend my first days with the people who use the data, in the control room and in the field.

What I already know from similar work is [your example]. The rest I'll learn from you, and I'll check it with you before I build.

**Weak answer:** "Data is data. I've done banks and shops, so a plant is no problem."

### Q2. You may ask us only five questions in the first meeting. Which ones?

First: which decision do you want to make better, and who makes it? Second: what happens if the number is wrong? That tells me how careful the design must be. Third: which systems hold the truth today, and which spreadsheet do people really use? The spreadsheet is often the more honest answer.

Fourth: who else has a right to this data, such as partners, contractors or the regulator? Fifth: what did you try before, and why did it stop? I like the last one most, because it can save months. I would not ask about cloud or tools in this meeting.

A time when a simple first question changed the project was [your example]. After the meeting, I send my notes and ask you to correct them.

**Weak answer:** "What's your budget, which cloud do you use, and when can we start?"

### Q3. The oil price falls sharply. What happens to our project, and how do you prepare for it?

I expect that new projects are stopped first, and running systems stay. A field often still brings cash at a low price, but few companies start something with a payback of five years. So I prepare on the first day, not in the crisis.

I cut the work into steps that are useful alone. After each step, you could stop and still keep something that runs. I put the parts that save running cost early. I also keep a simple page with the value that we measured, not the value that we promised. If the cut comes, I offer two or three smaller versions and say honestly what each one loses.

I lived through something similar in [your example]. What I don't do is hide the risk until the budget meeting.

**Weak answer:** "The price always comes back, so we just continue."

### Q4. Who owns the data of a field that has three partners?

Usually all three have rights to it, and the agreement between them says which ones. So I ask for the real text, and for your legal team. Often the operator keeps the data, and the partners may see it and audit it. The state often has rights too.

In my design, access follows the licence, not only the job. For example, a partner has 15% of field A and nothing of field B. Then this partner sees all wells of A, and doesn't even see the names of the wells in B.

Shares also have a start and an end date, because partners sell them. And each file that leaves the house is logged with its version. I met shared ownership in [your example]. I never solve it with one common folder.

**Weak answer:** "The operator owns it, because the operator has the server."

### Q5. How do you build something for a plant that runs for 30 years?

I don't try to build software for 30 years. I try to build **data** for 30 years, and software that can be replaced. The plant will probably see several generations of my system.

So I separate the two. The data has open formats, clear units, time stamps, sources and stable IDs. The export is tested every year, not only promised in a contract. The meaning is written next to the data, because the people who know it will retire. Interfaces are simple and documented.

I also choose boring technology where the plant depends on it. A plain table that anybody can open in 20 years is better than a clever format that needs one vendor. And I plan the end at the start: who switches the system off, and where does the history go? A system that I had to replace, and what I learned from its data, is [your example].

**Weak answer:** "With microservices, the system will last for ever."

## Group 2: Completions and handover

These people live with one date and a long list. Show that you know the list. More on this group: [Completions, commissioning and handover](#og-completions)

### Q6. How do you cut a plant into systems and subsystems, and who should decide?

The start-up decides, and not the building site. People from commissioning and operations take the P&IDs and draw borders. A good subsystem has three signs. You can isolate it, you can test it alone, and you can hand it over with one certificate. One cooling water pump with its pipes and instruments can be a good one. "Everything in the north area" is a bad one.

I'd ask for this early, because the contractor needs it for the plan. My part is the data behind the lines. Each tag gets a subsystem, and the link has dates, because borders move. I show every day how many tags have no subsystem yet. That number is important, because unplaced work appears in no report.

Then there are the difficult cases: a pipe that crosses a border, or a vendor package. For them I need written rules, not my own opinion. I did something comparable in [your example].

**Weak answer:** "We take the areas from the construction plan. They already exist."

### Q7. The contractor wants to move 40 punch items from A to B before Friday. What do you do?

I make sure that no item moves quietly. I don't judge the items, because that isn't my role. First I ask what happens on Friday. Often a payment or a milestone hangs on it, and then the pressure is easier to understand.

Then I follow the procedure. Each item needs a reason and the right approvers: commissioning, operations, and process safety for anything that touches safety. No bulk button. I'd offer a list, sorted by risk, so that they can decide in one meeting.

Some items will be fine as B, for example a missing label. Others won't. If the certificate is urgent, there's an honest way too: a signed exception list, with an owner, a limit and a date. But a missing safety protection doesn't belong on it. A situation where I had to keep a rule under time pressure was [your example]. The history stays visible for both sides.

**Weak answer:** "If the contractor and the manager agree, I run a script and change them all."

### Q8. What are the main design decisions in the data model for completions?

The main one is this: every status keeps its proof. Take a valve that was tested in March and replaced in May. The old test must not cover the new valve. So a check sheet keeps the serial number, the drawing revision and the template version.

From the same idea come four more. A tag is linked to its subsystem with dates, because borders move. A punch item stores the gate that it blocks, because A, B and C mean different things in different projects. "Work done" and "closed" are two states, with two different people. And a certificate is a snapshot of the tags, sheets and open items at the moment of signing.

I don't store percent complete. I calculate it, and I show the rule.

The closest model that I designed was [your example]. Then I'd test it with awkward cases, for example a tag without any check sheet.

**Weak answer:** "One table with tag, status and percent is enough for the start."

### Q9. Three contractors use three completions tools. How do you get one picture of readiness?

I wouldn't force one tool in the middle of the work. I'd build a common picture on top. For this I need three agreements: one tag register, one list of subsystems, and a mapping from each contractor's sheets to our kinds A, B and C.

Each contractor sends a file or a feed, for example every night. An intake checks it. Unknown tags and strange jumps go back with a reason, and they don't enter the picture. On the first page I show the age of each contractor's data. "Last file nine days ago" explains many surprises.

I'd also ask for one thing at the next contract: data formats and dates belong in the contract. Until then, somebody pays for the mapping, and I say this openly. I combined several sources in [your example]. The certificates themselves need one master, not three.

**Weak answer:** "We give all of them access to our system and ask them to type it again."

### Q10. A certificate was signed yesterday. Today someone finds an open safety item. What must happen?

The person who has control of the subsystem must know at once, because people may already work with it, or it may be under pressure. They decide if it's stopped or isolated. The real world comes first.

Then comes the system. The certificate isn't deleted, and nobody edits it. It gets a new state, for example "suspended" or "reopened", with the reason, the person and the time. Everybody who relied on it gets a message: permits, commissioning, planning. The item goes on the punch list with its real category.

After it's closed, people sign again. At the end I ask how it was possible. Did a gate not check something? Was the item known, but in an email? A comparable moment was [your example]. The question is about the gap, not about a guilty person.

**Weak answer:** "I correct the record and keep it quiet, because the date was already reported."

### Q11. How would you forecast the date of first gas?

From the real speed, not from the plan. Let me do it aloud. First, which subsystems are really needed for first gas? Let's say 300. Of these, 180 have a mechanical completion certificate, so 120 are left.

Now I look at the real speed, not the planned one. If the receiving team accepts 30 a month, that's 4 months. Then comes commissioning and the safety review, let's say 2 months, because not everything can overlap. So my first answer is about 6 months, with a range of perhaps 5 to 8.

What makes it worse? Contractors often hand over a lot at the very end, and tags without a subsystem add hidden work. So I'd update it each week with real certificates. I made a forecast from real speed in [your example]. For the official date, I ask the planners.

**Weak answer:** "We're at 92%, so the rest takes about a month."

### Q12. How do you plan the handover of information to operations?

I start from the user, and I start early. What does a mechanic need on the first night after start-up? The right drawing, the data of the pump, the spare part and the safety limits. From such questions, operations writes down which data each type of equipment needs. The industry has a common dictionary for this, called CFIHOS, so we don't start from zero.

Then I treat missing data like missing bolts. It's an open item with an owner, from the first design on. I measure the important things alone. If all tags are at 85%, but the relief valves are at 70%, I report the 70. I also load a first small package into the maintenance system long before the end. That test shows the real problems.

A handover that I planned or received was [your example]. The worst date for this work is the last month.

**Weak answer:** "At the end, the contractor gives us a disk with all documents."

### Q13. Would you replace our completions system in the middle of the project?

Usually no. In the middle, thousands of open sheets and signatures live in the old system, and people are under pressure. A change brings risk exactly when nobody has time. So I'd first ask what hurts. Is it the tool, the data or the process? Often a clean tag list and a better readiness view on top solve most of it.

There are cases for a yes. The system loses data, it can't prove signatures, or the vendor stops. Then I'd change by system, not by date. New subsystems start in the new tool. Subsystems that are nearly finished stay in the old one until their certificate. Signed records move as they are, with their proof, and we compare the counts.

My experience with a change during running work is [your example]. And I'd ask the site managers for a week when it hurts least.

**Weak answer:** "Yes, a modern tool pays back at once. We migrate over a weekend."

## Group 3: OT and IT

Behind each of these questions stands another one: "Will you touch my plant?" More on this group: [Control systems, sensors and OT security](#og-ot)

### Q14. Your dashboard says that a pump runs. The operator says it stopped. What do you do?

The operator is right until I can prove something else. So I first mark the value on the dashboard as doubtful, so that nobody decides with it. Then I follow the value backwards.

How old is it? If the last value came 40 minutes ago, the line is down and we show an old picture. Which quality flag did it have, and did our interface drop the flag? Is it the right tag? After a change, a tag can point to another pump.

And what does "running" mean here: the command, the motor current, or the flow? A motor can run without moving any oil. When I know the cause, I fix it and look for the same pattern at other tags. I followed a wrong value like this in [your example]. A dashboard must show the age of each value.

**Weak answer:** "The system is correct, so I ask the operator to look again."

### Q15. The control system vendor says that your data connection ends their support. What now?

I stop and don't connect, because the plant needs this support more than it needs my dashboard. First I ask for the exact sentence. Is it a rule in the contract, a technical risk, or a general "no"?

Then I bring the vendor and your control team to one table. I explain what I need: read only, a list of tags, how often. Usually there's an approved way, for example through the plant historian or an official interface, and a copy in a buffer network. That way I never touch the controllers.

I ask for this in writing, with the version and the limits. If the approved way costs money, I compare it with the value and tell you openly. A disagreement with a vendor that I solved was [your example]. What I won't do is connect at night and discuss it in the morning.

**Weak answer:** "They only want to sell their own product. We connect it anyway."

### Q16. We want 20,000 tags in the cloud. How big is that, roughly?

Roughly 14 gigabytes a day, or 5 terabytes a year, before compression. Here's my sum. I assume that each tag gives a new value every 5 seconds on average. So 20,000 divided by 5 is 4,000 values a second. A day has 86,400 seconds, so that's about 346 million values a day. With 40 bytes for each value, that's the 14 gigabytes.

That isn't scary for a cloud. The real cost sits somewhere else: in the names, the units and the owners of 20,000 tags. Somebody must know if a pressure is in bar or in psi. So I'd ask two questions back. Which decisions need this data? And do we need each value, or only real changes? Often the first 500 tags give most of the value.

I estimated a similar load in [your example]. Before I give you a price, I'd measure one real day.

**Weak answer:** "The cloud is scalable, so the size doesn't matter."

### Q17. Our data scientists want to send set points directly to the plant. How do you answer?

I'd say: a recommendation yes, a direct command from the cloud no. The controller must work when the line is down, and it must never follow a value that is wrong or two hours old.

So I propose steps. First, the model shows its advice next to what the operator did. Nobody acts on it for some weeks. Second, the operator sees the advice and can accept it by hand. We record why advice was refused.

Third, if the plant really wants a closed loop, the optimiser moves inside the plant network. It gets fixed limits in the controller, a time limit for old values and an off switch for the operator. The safety system stays separate. And it goes through your management of change. A step like this in my work was [your example]. The control and safety people decide if step three ever comes.

**Weak answer:** "The model has 95% accuracy, so we can automate it."

### Q18. Ransomware is found in the office network at night. What happens to the plant connection?

We cut it, and the plant runs alone or stops safely. For that, the plan must exist before that night, and it must be tested. The person on duty needs one approved action, without waiting for three managers.

Cutting is easy to say. The question is what stops working: reports, laboratory results, invoices, remote support, perhaps the login of the operators. I'd go through this list in a calm week, and prepare a paper way for the important ones. When the office is clean, we don't simply switch on again.

We check the machines in the buffer network first. In the public case of Colonial Pipeline in 2021, the attack was found in the IT network, and the pipeline was stopped as a precaution. My own experience with such plans is [your example]. I'd rather practise once than explain it later.

**Weak answer:** "The firewall protects the plant, so we can keep the connection."

## Group 4: Production numbers

Here a small difference is a lot of money, so nobody likes the word "about". More on this group: [Production and allocation](#og-production)

### Q19. Our manager wants the morning number to be equal to the month-end number. What do you say?

I'd say: they can't be equal, but I can explain every difference. I understand the wish, because two numbers look like a mistake. But they answer two questions. The morning number is a quick estimate for today's work. The month-end number is checked, approved and used for money. If I force them to be equal, one of the two gets worse.

So the screen says, for example, estimate 60,400, closed 59,400, difference 1,000, and then the reasons. Laboratory result, meter correction, late tank reading. After some months, we see which reason is the largest, and we can improve the estimate. I'd also write the word "estimate" next to the morning number, on each screen and in each file.

A case where two correct numbers confused people was [your example]. If the manager still wants one number, I ask which decision needs it.

**Weak answer:** "Sure, I copy the final value back over the daily values."

### Q20. A partner announces an audit of the last two years. What must the system be able to show?

Three things. What did we report, on what basis, and who approved it? For each month, I want the version that was sent, the frozen inputs behind it, the rule set and the approvals. And I want to repeat the calculation and get the same result.

Before the auditors come, I'd test it myself. I choose ten random days and try to follow each number back to the meter. I will probably find a gap, for example a well test that was overwritten in a spreadsheet. Then I say it first, with the effect and what we changed.

That builds more trust than a perfect folder. I also check what this partner may see, because other fields aren't part of this audit. I prepared for a check like this in [your example]. I don't repair history before an audit. I explain it.

**Weak answer:** "We clean the data before they arrive."

### Q21. The allocation factor falls from 0.96 to 0.88 within a week. Where do you look?

First at the control room: is oil really leaving the pipe? I call them at once. Then I look at the sum. The factor is the measured total divided by what the wells should have made. So either the total went down, or the expected sum went up.

On the measured side: the export meter, a new meter factor, the tank levels, temperature and quality flags. On the expected side: was a new well test entered, perhaps for the wrong well? Did a well stop, and the hours still say 24? Did somebody change a unit or a water cut?

I'd draw the factor day by day. A jump points to an event or a typing mistake. A slow slide points to old well tests or a drifting meter. I searched for a sudden jump in [your example]. I tell the accountant before the month is closed.

**Weak answer:** "0.88 is still in the normal range, so I do nothing."

### Q22. One person has kept our production accounting in a spreadsheet for 15 years. How do you replace it?

With respect, and with that person. The spreadsheet isn't the enemy. It holds 15 years of rules that nobody else has written down. So I'd sit next to the owner for a full month-end and ask at each step: why?

Then I sort. Some rules come from the contract. Some repair a bad input. Some are old habits, for example a "+ 12" in one cell, for a meter that was replaced years ago. I'd look at ready products first, because allocation is a known problem. Then the old and the new way run in parallel for at least two or three months. Every difference gets a reason.

Sometimes the new system is wrong, and sometimes we find an old mistake in the sheet. How we correct that is a question for the partners, not for IT. A replacement like this was [your example]. And I give the expert a new role in the team, because we still need the judgement.

**Weak answer:** "I give the file to a developer and ask for the same thing as a web application."

### Q23. How would you calculate the value of a tool that finds production losses faster?

I take one real type of event and use your numbers. For example, a compressor trips, and 200 barrels an hour can't flow. Today, the team needs 6 hours to react. With the tool, perhaps 2. That's 4 hours, so 800 barrels for one event. With six events a year, it's 4,800 barrels.

Now I make it honest. First, most of this oil isn't lost, it's deferred. It comes later, so the value is less than the full price. Second, if you own 60% of the field, only 60% of the gain is yours. Third, royalty and tax come off.

And the "2 hours" is a guess until we measure it. So I show a careful case and a good case, and your finance team checks the sum. I built a value case in [your example]. After six months, we compare with reality.

**Weak answer:** "The tool saves 5% of production. That's what the vendor says."

## Group 5: Safety and permits

Speak slowly here, and say "I don't decide this" without shame. More on this group: [Process safety and permits](#og-safety)

### Q24. Our permit process is too slow. Can you make it twice as fast?

The waiting perhaps, the checking no. So let's follow ten real permits from request to live. I guess that much of it is waiting: for a signature, for a missing drawing, for the isolation, for the rush at the start of a shift. This part I can help with. Requests on the evening before, a good list of equipment, the open isolations on one screen.

Some minutes I don't touch. The visit to the place, the gas test, the check of the isolation, the look at other work nearby and the talk between the issuer and the worker. They look slow, but they are the protection. So I'd show two numbers: waiting time and checking time. The first one should fall. If the second one falls too, I get worried.

I made an approval faster without removing the check in [your example]. Your safety lead decides about each change.

**Weak answer:** "Yes, we remove some approval steps and copy yesterday's permits."

### Q25. How would you design the handover between two shifts?

I design it around one question of the new shift: what is different from normal right now? So the page doesn't show everything. It shows what is open: permits that are live or suspended, isolations, bypassed protections, alarms that were switched off, equipment out of service, and work that must not start.

The system fills most of it by itself, so that nobody forgets a line at six in the morning. The people add what a system can't know: "This valve sounds strange." Then comes the part that no software replaces. Both people stand together and talk it through, best at the panel, and both confirm. I'd also keep the handovers searchable, because after an event you need them.

A handover that I designed or improved was [your example]. If the page is longer than two screens, I ask what the new shift really reads.

**Weak answer:** "The outgoing shift writes an email with the most important points."

### Q26. Your release changed how an alarm is shown, and nobody told operations. What do you do?

I call the control room first, before my manager. The operators must know now that the screen looks different, and what they should look at instead. If there's any doubt, we go back to the old version, and I agree on the moment with them.

Then I report it as what it is: a change without management of change. I ask if somebody missed an alarm. If there was no harm, it's a near miss, and I still write it down. After that, I look for the hole. Which kinds of software change can touch what an operator sees or does? If yellow becomes grey, a developer sees a nicer screen. An operator sees no alarm.

Such changes need an entry in the plant's change process, a named person from operations and a message before the release. Pure report changes usually don't. A release that surprised users was [your example]. I'd rather have a short list of rules that people follow than a long one.

**Weak answer:** "It was only a colour, and it's described in the release notes."

### Q27. What do you know about Piper Alpha, and why does it matter for your work?

It was an oil platform in the North Sea. In July 1988, 167 people died there after an explosion and fire. I say this with respect, because for people in this industry it isn't only a case study.

A pump was out for maintenance, and its safety valve had been removed under a separate permit. The night shift knew about the pump, but not about the missing valve. When the other pump stopped, they started this one, and gas came out. The public inquiry found many other causes too.

For my work, I take three rules. Related permits must find each other. Work that is suspended must be as visible as work that is live. And information must reach the person who acts, not only the file. A small moment when information was there but didn't arrive was [your example]. I'd never compare it with a real accident.

**Weak answer:** "That was long ago. With modern software it can't happen."

## Group 6: Projects, contractors and maintenance

Behind each hard sentence in this group is a contract or a deadline. Look for it. More on this group: [Building a plant](#og-projects) and [Maintenance, integrity and shutdowns](#og-maintenance)

### Q28. The main contractor refuses to share its data with us. How do you solve this?

I start with the contract, together with your contract manager, and not with a fight. What was promised, in which form, and when? With a fixed price, each extra file is unpaid work for the contractor. So a "no" is often about money or risk, not about bad will.

Then I ask for less. I don't need the whole system. Perhaps I need three lists: tags, documents with revisions, and open items, once a week, in any clean format. I offer something back, for example a report of errors that helps them too. If they fear claims, we agree on what the data may be used for.

If it's still a no, it goes to the project leaders as a decision with a price. A supplier who didn't want to share was [your example]. For the next contract, I'd write format, dates and quality checks into it.

**Weak answer:** "I escalate to the director and say that they block us."

### Q29. The report says that the project is 47% complete. Which questions do you ask?

My first question is: 47% of what? It can be money, tonnes, documents or earned hours. I hope for earned hours, where each step has a fixed weight and only counts when it's finished.

Then: what was the plan for today? If it was 52, we have 47 divided by 52, about 0.90, so we're late. Did the total change this month, because new scope came in? Was work taken back when something had to be made again? If the number never goes down, I don't believe it.

And how is it spread? Big straight pipes bring easy hours, while instruments and tests wait. Then the first half was the easy half. Close to the end, I change the question completely: which systems can start? A progress number that I questioned was [your example]. I ask these things to understand the number, not to catch somebody.

**Weak answer:** "47% is fine, we're nearly at half."

### Q30. Our maintenance history is mostly free text. What can you do with it?

Something useful, but less than some vendors promise. A language model can read "brg noisy, chngd" and suggest that a bearing was replaced because of noise. It can group similar cases, find repeated repairs on one machine, and make 20 years of text searchable. That already helps an engineer who looks for a pattern.

What it can't do is add what nobody wrote. If the text says "repaired", the cause is gone. So I'd do three things. I keep the original text next to every suggestion. A person checks a sample, and I report how often the suggestion was right.

And for new work orders, I add two short fields: what was broken, and why. The mechanics get something back, for example the pump's history on the tablet. My experience with messy text is [your example]. I wouldn't train a failure forecast on it first.

**Weak answer:** "AI cleans the data automatically, and then we have perfect history."

### Q31. Your go-live falls into our big planned shutdown. What do you do?

I move my date, not yours. In a shutdown, everybody works at the limit, and each day costs money. Nobody wants to learn a new tool after a shift of twelve hours.

So we go live well before, with enough weeks to practise, and freeze the system during the shutdown. Or we go live afterwards. Or we bring only one small part that helps the shutdown itself, for example a simple list of open work, tested in advance.

The one exception is work that is only possible while the plant stands still, such as a new network connection. That part must be in the plan before the scope is frozen. A release date that I moved for operations was [your example]. A late, calm start is better than a famous one.

**Weak answer:** "The plant is stopped, so it's the perfect time for our release."

### Q32. When would you advise us against predictive maintenance?

I'd say no, or not yet, in four cases. First, the machine is cheap and has a standby, for example a small water pump. Then you repair it when it breaks. Second, nobody can act in time. If a part needs ten weeks and the warning comes three weeks before, the money belongs in spare parts first.

Third, there's no signal. Some failures come without a sign, or the sensor doesn't exist. Fourth, the basics are missing: tests are overdue, and the stock list is wrong. A model on top of that only shows the disorder faster. Then I'd offer a smaller first step: simple limits on the most critical machines, a count of critical parts, and a check of how many days you need to act.

A case where I advised against the exciting solution was [your example]. If these basics work, a model can be the right next step.

**Weak answer:** "Never. AI always finds something."

## Group 7: Wells, pipelines, emissions and AI

The topics jump here, as in a real interview in its last half hour. More on this group: [Wells and drilling data](#og-wells), [Pipelines and custody transfer](#og-pipelines), [Emissions](#og-emissions) and [The data platform](#og-data-platform)

### Q33. We bought a field with 80 wells from another company. How do you take over the data?

My first question is: what is needed on day one to run it safely? Well status, barriers, pressure limits, isolations, open permits, equipment tests that are due. This comes before all history. Then: which duties to the state and to partners start on day one?

Second, I check what "80 wells" means. Producing wells only, or also closed ones? One well can have two paths. I give each well our own ID and keep all old names next to it. For depths, I ask for the reference point and the unit.

Third, I ask how long we may use the seller's systems, because that date drives the plan. Then I load in waves: safety, production, documents. I take a sample of ten wells and compare the files with the real field. A takeover of foreign data was [your example]. Missing files go on a list with an owner.

**Weak answer:** "They export everything, and we import it into our database."

### Q34. The leak detection gives too many false alarms. How do you help without making it dangerous?

I remove the causes of the false alarms. I don't just raise the limit, because then a real leak can hide. First I sort the alarms of some months by cause: a pump start, a broken sensor, a valve that moved, different times at the two ends. Usually a few causes make most of the noise.

Then we repair them: better sensors, correct clocks, a rule that knows when a pump starts, but never switches the detection off. Before each change, I run the new settings on old data.

We also need tests with simulated leaks. Two numbers count: false alarms, and how small a leak we still find, and how fast. The second must not get worse. The change goes through your process, and the control room is trained for it.

I reduced noise in another alert system in [your example]. Until it's better, every alarm is treated as real.

**Weak answer:** "I increase the threshold until the operators are happy."

### Q35. Which AI use case would you start with in an energy company?

Probably with search in your technical documents. It has the three signs that I look for. People lose time every day, a mistake is easy to notice, and a person decides at the end. An engineer asks for the test pressure of a valve, and the system shows the passage, the document and its revision.

I'd build a test with real questions from the engineers before I build the product. In such a system, old revisions are often a bigger problem than the model. So I filter on the valid revision, and nobody uses a number without opening the source.

I'd avoid two starts: anything in the safety loop, and a chatbot for everything. What I'd measure is time saved, wrong answers, and how often people come back. My own AI case is [your example]. If the document system is a mess, I say that this is the first project.

**Weak answer:** "An autonomous plant. That's where the big value is."

### Q36. We found out that last year's emission number was wrong. It's already published. What do you do?

We tell it, and we don't hide it. First, I help to find the size and the cause, with the environment lead. Was it a wrong factor, a missing source, or an event such as an unlit flare that nobody recorded? I calculate again, with the inputs of last year and the corrected part, and I keep both runs.

Then the responsible people decide how to correct it. Rules and permits often say when and how you must report a correction, so legal and compliance join on the first day. My advice is always the same: early, with the cause and what changed.

In the system, the old number stays readable, and the new version has a reason. We also check other years and other sites for the same mistake. A published number that needed a correction was [your example]. If somebody asks me to "wait and see", I put my concern in writing.

**Weak answer:** "We correct it silently in this year's number."

## Group 8: Working with us

If they ask these, they already imagine you in the team. Don't get careless now. More on this group: [Oil and gas, the start page](#og-story) and [Nine cases to decide](#og-cases)

### Q37. How would you plan your first 90 days with us?

One month to listen, one month to solve something small, and one month to propose. But my first question is what must not go wrong in these 90 days. In the first month, I do your safety training, I visit the site if the rules allow it, and I sit with the people who use the numbers. I draw the systems and the data flows, and I let you correct the drawing.

In the second month, I take one small problem that hurts and solve it with your team. It must be real, and it must be possible without a big approval. In the third month, I write down what I learned: the main risks, two or three options, and what I'd do first, with a range for cost and time. Then you decide.

I started like this in [your example]. I'd be careful with big promises in week two, because I wouldn't know your plant yet.

**Weak answer:** "In 90 days, I'll deliver the new platform."

### Q38. What does a data platform for one gas plant cost, roughly?

Between 275 and 575 person-days, plus cloud and licences. That's a wide range, so here are my assumptions. Let's say four source systems. Each needs 20 to 40 days for the connection, so 80 to 160. Clean master data for equipment takes 40 to 100. The base, with network and security, takes 60 to 120. Two useful products on top take 20 to 40 each, so 40 to 80.

Together that's 220 to 460 days. I add a quarter for tests, coordination and handover. That gives the 275 to 575. The range is wide because I don't know two things: how clean the equipment data is, and how fast your control team can open the way. Four weeks of discovery would make it much smaller.

An estimate that I had to defend was [your example]. Please don't put the lower number alone into the budget.

**Weak answer:** "Around 300 days. We've done this many times."

### Q39. The owner and the main contractor want different things from your system, and both are your users. What do you do?

I give both the same facts, and each side a private place for its own comments. The conflict is normal, because their contract gives them different interests. The owner wants to see everything early. The contractor wants to finish and get paid, and fears that each open point is used against them.

For example, "pump not tested, due on 12 May" is a fact, and both see it. "We'll probably need two weeks more" is an internal estimate, and it stays with the contractor's team. I ask who the owner of the system is, in writing, because that party decides about rules.

Then I bring the two groups together for the few rules that both need, for example who may close an item.

I don't carry messages between them, and I don't build a secret view for one side. If they can't agree, it goes to the two project leaders with options. I stood between two parties in [your example]. My aim is that both trust the numbers, even if neither likes them.

**Weak answer:** "Whoever pays my invoice gets what they want."

### Q40. Tell us about a mistake that you made in a project. What did you change?

This one needs a real story, so I only give you the form. In one sentence, say what the project was. In the next, say what you did wrong. Use "I", not "we". For example, you showed a number without its limits, or you trusted an interface that nobody had tested. Then tell the effect in plain words: who had extra work, how many days, what it cost.

Now the important half. What did you do on the same day, whom did you tell, and what do you do differently since then?

My case is [your example]. Choose a mistake that is finished and that you understand. Not one with secret client data, and not a fake one such as "I work too much". In this industry, people report near misses. A person who can talk calmly about a mistake fits well.

**Weak answer:** "I'm a perfectionist, so I sometimes do too much."

## Key takeaways

- **Safety first, then the decision, then the method.** Say this order aloud.
- The operator, the engineer and the accountant know more than you do. **Ask, and write down what they say.**
- Do estimates in the open: assumption, sum, range, and what would change it.
- In a conflict, look for the contract and the pressure behind the words.
- **A person decides, and software shows.** In this industry, that isn't a weakness of your design.
- One true small example is worth more than a big borrowed one.

## What next?

Choose five questions that worry you and answer them aloud today. Then read [the words, units and formulas](#og-cheatsheet) once more.

Also useful:

- [Nine cases to decide](#og-cases): longer situations with a choice
- [40 questions on delivering projects](#dl-interview) and [40 questions on winning work](#win-interview): the same form for other talks

Questions for yourself:

- For which of the eight groups do I have no true example yet?
- Which word of this industry do I use, although I couldn't explain it to a friend?

## Sources

- Q12: IOGP, [standards and information handover work, with CFIHOS](https://www.iogp.org/workstreams/engineering/standards/), read in December 2026.
- Q15 and Q18: NIST, [SP 800-82 Rev. 3, Guide to Operational Technology Security](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-82r3.pdf), 2023: buffer networks and access.
- Q18: US Senate, [hearing on the Colonial Pipeline attack](https://www.govinfo.gov/content/pkg/CHRG-117shrg46569/html/CHRG-117shrg46569.htm), June 2021: the attack was found in IT, the stop was a precaution.
- Q24: Health and Safety Executive, UK, [Permit to work systems, human factors](https://www.hse.gov.uk/humanfactors/topics/ptw.htm), read in December 2026.
- Q25: Health and Safety Executive, UK, [Shift handover, human factors](https://www.hse.gov.uk/humanfactors/topics/shift-handover.htm), read in December 2026: face to face, spoken and written.
- Q27: SPE Journal of Petroleum Technology, [Process safety thirty years after Piper Alpha](https://jpt.spe.org/process-safety-thirty-years-after-piper-alpha-disaster), 2018.
- All other numbers are examples for the calculation. The chapters of this track explain them and name their own sources.
