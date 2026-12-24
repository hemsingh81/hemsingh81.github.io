---
title: Interview · 40 questions on health care systems
track: Health Domain
date: 2026-12-24
summary: Forty questions that a hospital group, a payer or a health software company can ask a solution architect. Each has a spoken answer in simple English, a place for your own example and the weak answer to avoid.
---

The door closes, and four people look at you: a CIO, a doctor, a privacy officer and a head of claims. One of them asks the first question. All four listen, and each waits for another word: the budget, the patient, the data, the money. You have about one minute.

After this page, you can use that minute. You'll have 40 answers that speak to all four, and honest words for what you haven't done yet.

## Learning objectives

After reading this page, you'll be able to:

- Answer 40 questions on health care systems in about one minute each
- Start an answer with the patient and the staff, and only then talk about technology
- Do a small estimate aloud, with your assumptions
- Talk about an incident or a conflict without blaming anybody
- Say honestly what you haven't done yet

## In short

A health care interviewer wants to know three things. Do you understand the work? Do you know where software can hurt people? And will you say "I don't know" at the right moment? Technical knowledge comes after that. For example, a perfect talk about FHIR doesn't help you if you never say the word "patient".

The questions here are not the ones at the end of the chapters. Practise both. About a third are "what would you do" situations: an incident, a conflict, an estimate. There's no perfect answer to them. The interviewer looks at the **order** of your steps.

## How to use this page

The answers describe a way of working, not a story about you. Where you see [your example], tell a real case from your own work in two or three sentences.

1. Read the question and answer it aloud, before you read the text.
2. Compare. Did you name a person, a first step, a number and a limit?
3. Put in your real example: the situation, what you did, what changed.
4. Leave out names of clients and patients. "A large hospital group" is enough.
5. Say it again in 60 to 90 seconds.

Most good answers walk down this diagram. Most nervous answers begin at box 3.

```mermaid
flowchart TB
  A["1 · Who is touched?<br/>patient, nurse, doctor, billing"] --> B["2 · What do I ask first?"]
  B --> C["3 · What do I do or design?"]
  C --> D["4 · How do I know that it works?<br/>one number, one test"]
  D --> E["5 · Where is the limit?<br/>who decides instead of me"]
  E --> F["6 · My true example, or an honest no"]
```

- Steps 1 and 5 show that you understand health care. Many technical people leave them out.
- In an incident question, move "make it safe" to the front.

> **Limit:** never borrow an example. In health care, the next question comes from somebody who does this work every day. "I haven't worked in a hospital yet, but I solved a similar problem in [your field]" is a strong and honest sentence.

Numbers in the answers are example numbers for the calculation. Laws are explained in general words, as of December 2026. This is no legal and no medical advice.

## Group 1: First talks and the business

More on this group: [Who is who in health care](#hc-system)

### Q1. You come from another industry. Why should a hospital trust you?

Trust me with the things that work the same way everywhere: integration, data quality, security and safe releases. Please don't trust me with clinical judgement. I don't have it, and I won't pretend that I do. So I need a clinical partner in the project from the first week, somebody who can say no to me.

I'd also show how I learn. I ask to follow a nurse for a full shift, and I ask the billing team to show me five real cases. Then I repeat in my own words what I understood, so that they can correct me. From my earlier work, the closest case is [your example]. I'd say what was similar and what was different.

**Weak answer:** "Data is data. A hospital works like any other company."

### Q2. You have one hour with our CIO. What do you ask first?

I'd ask what must be better in one year, and who will notice it. Then I ask about the last serious problem: what happened, and who found it? The answer tells me more than an architecture picture.

After that, I have five short questions. Which record system do you have, and what does it already offer? How many interfaces are there, and who owns them? How are you paid: for each service, or partly for results?

What happens on a ward when the system is down? And which project failed before, and why? I'd use the last ten minutes to repeat what I heard and agree on one next step. I'd ask to meet a head nurse too.

A first talk that taught me something was [your example].

**Weak answer:** "I'd present our company and our cloud platform."

### Q3. Our new programme keeps patients out of hospital, and the finance director is against it. What is going on?

Probably both sides are right. If the hospital is paid for each stay, then every stay that you avoid is lost income. A hundred patients who stay healthy at home are a hundred bills that nobody writes. The doctors see healthier patients. The finance director sees empty beds with fixed costs.

So I'd put three numbers on one page. How much income goes away? How much cost really goes away, not only on paper? And what do the free beds bring, if other patients are waiting?

Then I'd ask about the contract with the payer. If the payer shares the saving, the picture can change. The health result stands on the same page, in patients and not in money. I don't decide this. I make the trade visible.

A case where a good idea lost money for one side was [your example].

**Weak answer:** "The finance people never understand quality."

### Q4. When do you build something next to the record system, and when do you use what it already has?

My first answer is always: use what the record system has. It knows the patient, the user, the rights and the audit. One more screen with one more login costs nurses time on every shift.

I'd build next to it in three cases. The function goes across several record systems or partners, for example one view of free beds in four hospitals. The hospital needs it to be different, and it changes often. Or the vendor really can't do it, and we've tested that, not only heard it.

Then I connect it through standard interfaces and open it from the record, with the patient already chosen. I'd also write down who runs it in five years. A small app without an owner becomes a risk.

My example for this decision is [your example].

**Weak answer:** "The record system is old. We build a modern platform around it."

## Group 2: Records, identity and numbers

More on this group: [One patient's way through the hospital](#hc-journey), [the record](#hc-record) and [quality and research data](#hc-analytics)

### Q5. Two hospital groups become one. How do you bring the patient records together?

I'd link the records first and merge them much later. The first step is a shared patient index, so that both sides can see: this person has a record over there. Doctors get value from that early, and nothing is mixed yet.

Then comes matching. An example: if 40,000 people are in both groups and 15% of these pairs are unclear, 6,000 pairs need a person. At 4 minutes each, that's 400 hours. That's ten weeks for one person, so I'd put it in the plan and not hide it.

Each link keeps its source, so we can take it back. Clinical lists, such as allergies and medicines, are never merged silently. A clinician or pharmacist checks them, usually at the next visit. Only after that would I talk about one system.

A similar joining of data was [your example].

**Weak answer:** "We load both databases into one and remove the duplicates by name and birthday."

### Q6. The doctors want free text, and your analysts want fields. Who wins?

Neither. I'd ask what each field is used for. If nobody can name a decision that needs it, it doesn't become a field. Doctors are right that a story of three weeks of pain doesn't fit into a list.

But some facts must be structured, because a computer checks them: allergies, medicines, units, side of the body. For these, I'd make the field faster than typing, with good search and good defaults. For the rest, text is fine.

Software can later suggest codes from the text, and a person confirms them. I'd test the screen with two or three doctors and count the seconds. If a form takes four minutes more for each patient, it will be filled with nonsense.

I had such a conflict in [your example].

**Weak answer:** "We make all fields mandatory. Then the data is complete."

### Q7. A doctor calls: there is a document of another person in this patient's record. What do you do in the first hour?

First, make it safe. The record gets a warning, and the doctor in charge hears it from a person, not by mail. I ask if somebody has already acted on the document. That's a clinical question, so a clinician answers it.

Then I look for the size. Is it one document or a mix of two patients? Which other systems got a copy? I save the logs and I don't delete anything.

A document in the wrong record is marked as an error, so it leaves the normal view but stays in the history. I also tell the privacy officer, because someone may have seen data of another person. The other patient may miss exactly this document, so it must also reach the right record. The cause comes last: the scan, the search screen, the matching.

An incident where the first hour mattered was [your example].

**Weak answer:** "I delete the document and ask the doctor to refresh the page."

### Q8. Two reports show different numbers of patients with diabetes. Which one is right?

Perhaps both. They probably answer different questions. One may count bills with a diagnosis code in one year. The other may count everybody with the disease on the problem list.

I'd put the two definitions side by side: which source, which codes, which period, which patients are left out? Then I take twenty patients who are in one list and not in the other, and I ask a clinician to look at them. That usually explains the gap.

After that, we agree on one definition for each purpose, with an owner and a version. The name of the report changes too: "patients billed for diabetes in 2026" is honest, "diabetes patients" isn't. I'd keep both numbers if both are useful.

A similar talk about two numbers was [your example].

**Weak answer:** "The data warehouse is right, because it is the single source of truth."

## Group 3: Interoperability

More on this group: [HL7, FHIR and the interface engine](#hc-interop)

### Q9. Explain FHIR to our head nurse in one minute. Can you?

Yes. I'd say: "Today, your systems send each other short messages, like printed slips. Each system knows only the slips it was made for. FHIR is a common way to ask a question. An app can say: show me the allergies of this patient. If the app has permission, any system that speaks FHIR can answer in the same form."

"What does it change for you? You type fewer things twice, and a new app can be connected faster. What doesn't it change? If nobody wrote the allergy down, FHIR can't know it. And if two hospitals use different words for the same test, somebody must still translate."

Then I'd stop and ask which data the nurse types twice today. That's more useful than my explanation. When I had to explain something technical to non-technical people, I did it like [your example].

**Weak answer:** "It's a RESTful standard with JSON resources and OAuth 2."

### Q10. We need 20 interfaces. How long will it take?

About 300 days of work, as a first guess. In two weeks, you get a better number from me. For the guess, I sort them into three sizes. An example: 8 simple ones with 6 days each, 8 medium ones with 12 days, and 4 difficult ones with 25 days. That's 48 + 96 + 100 = 244 days of work. With a reserve of 25% for bad data and partners, it's about 305.

But the calendar is decided by other people. Each interface needs a partner who sends test messages, answers questions and gives us a time slot. So I'd ask for ten real sample messages for each one before I promise anything. I'd also build one from start to end first, including tests and monitoring, and correct the plan with that number. Where I learned this was [your example].

**Weak answer:** "Two weeks each, so 40 weeks. With more people it goes faster."

### Q11. A vendor says "we are fully FHIR compliant". What do you ask?

I ask: "What exactly can we read and write, and in which version?" I ask it in a friendly voice, because the sentence alone says little. Is it R4 or something else? Which resources, and which profiles, for example US Core? Which searches work? How do apps sign in, and which scopes exist?

Then the practical questions. Is there a test system with invented patients that we can use this week? How do you tell us about changes, and how long do old versions stay? Are there limits on the number of calls, or extra costs? I'd read the capability statement, the page where a server says what it can do, and try three real requests. An hour of testing is better than ten slides.

A time when I had to check a vendor's promise was [your example].

**Weak answer:** "Great, then the integration is only configuration."

### Q12. How do you replace an interface engine when the hospital never sleeps?

Not in one night. I'd move one interface after the other, with the old and the new engine next to each other. It's like changing the wheels while the train is moving, so I change one wheel at a time. First comes the inventory: which interfaces are alive, who owns them, and which have hidden logic inside? Some of them can often be switched off, and that's the cheapest work.

For each route, the new engine first runs silently. It gets the same messages, and we compare its output with the old one. Differences are explained or repaired. Then we switch one route at a quiet hour, with the ward informed and a way back in minutes.

I start with something harmless, such as a feed for monthly statistics, and not with lab results. Even the kitchen isn't harmless, because it needs diets and food allergies. The most critical routes move when the team has practice.

I'd plan this like [your example], a change under running traffic.

**Weak answer:** "We take a long weekend and switch everything at once."

### Q13. A payer asks for the data of 50,000 members. How do you deliver it?

As a bulk export, and only with the data that the purpose needs. So my first question isn't technical. What do they need it for, which data, which period, and is it allowed for each member? The answer can make the export much smaller. Our privacy officer must agree in writing.

For the delivery I'd do a small sum. If each member has 200 entries, that's 10 million entries. With 50 on each page, a normal search needs 200,000 requests, and this hurts the live system. With a bulk export, the server prepares files instead, and the payer downloads them with a short-lived access.

It runs from a copy and not from the live record. After the first full load, we send only changes, also the corrected and deleted entries. I'd check the numbers on both sides after each run.

My nearest experience is [your example].

**Weak answer:** "They get a login to our database with read rights."

### Q14. Our FHIR API is slow, and the record vendor says your app is the problem. How do you react?

I'd say: "Perhaps they're right. Let's look together." Then I bring facts, not feelings. For one slow request, I show the time in our app, on the network and in the server. I look at our own mistakes first. Do we ask for each result in its own call? Do we load everything and show ten lines? Do we ask again every ten seconds?

If our side is clean, I send the vendor three exact requests with times and numbers, so that they can repeat them. No long story, no blame. Meanwhile the clinic needs help today. We can ask for fewer fields, load the first page only, or keep a short-lived copy with a clear time on the screen. It must never look newer than it is.

A case with two parties and one problem was [your example].

**Weak answer:** "I forward the mail to the vendor. It's their API."

### Q15. Some lab results arrive twice, and sometimes in the wrong order. Is that a defect?

It's normal, and the design must live with it. A sender that gets no answer sends again. That's better than losing a result. So each message needs a fixed number. Then the receiver can say: "I know this one already", without doing the work twice. Some systems give a new number when they send again, so I'd also compare the order number and the result.

The order is harder. For example, the final result arrives at 10:02, and the preliminary one at 10:05. The late one must not replace the final one. So I'd compare the status and the result time from the lab, not the time of arrival.

A corrected value makes a new version, and people who saw the old one get a note. I'd test exactly these cases: twice, late, and corrected before the first one arrived. Then the head of the lab can see on a page how often it happens.

I solved something similar in [your example].

**Weak answer:** "We ask the lab to send each message only once."

### Q16. Our hospital doesn't want to share data with a rival clinic. "It is our data." What do you say?

I'd say: "It's about a patient, and this patient goes to both of you." The information has to travel with the patient, and in the US there are rules against blocking it. Then I'd ask for the reason. Perhaps there's a real one: an open security question, a missing agreement or a bad experience.

These rules cover hospitals, health networks and makers of certified software. Competition isn't one of the accepted reasons. There are exceptions, for example for privacy, security or to prevent harm, and each has its own conditions. We write down why one fits.

So I'd suggest a small meeting with the legal team and the privacy officer. We sort the request: what must we share, what may we refuse, and why? Technically, we can limit access to patients of that clinic. The decision isn't mine. But I'd not build a quiet delay into the system. A talk of this kind was [your example].

**Weak answer:** "The customer is king. We leave the interface switched off."

## Group 4: Workflow and patient safety

More on this group: [Labs and imaging](#hc-labs-imaging) and [medicines and decision support](#hc-medication)

### Q17. How do you find out if your software could harm a patient?

I walk through the process with clinical people, early, and at each step we ask one question. What if this value is wrong, late, missing or shown for the wrong patient? For example, a result comes at 07:12, and the doctor who ordered it went home at seven.

Each answer becomes a line in a hazard log. It says what can happen, how bad it is, how likely it is, and what we do about it.

The best measures are built in. The patient's name stays on every screen, units are fixed, and an unknown value looks different from "none". A training slide is the weakest measure. Before each release, we look at the open lines again, and one clinical person with the right to stop it signs. I can prepare this work, but I can't judge the harm alone.

The nearest thing in my work is [your example].

**Weak answer:** "We have 90% test coverage, so the risk is low."

### Q18. A senior doctor refuses to use your new screen. What do you do?

I'd ask if I may watch for an hour. A refusal often contains a real defect that polite people didn't mention. I note the clicks, the waiting time and the paper notes next to the keyboard. Then I repeat it: "You lose about two minutes for each patient, mostly here. Is that right?"

Some points we can repair this week, and I'd do two of them fast. Some points are a real conflict. For example, the pharmacy needs a field that costs the doctor time. Then I bring both people to one table and show why the field exists. If the doctor still says no, the clinical leader decides, not IT. I'd also be honest about what we won't change.

What I learned about this comes from [your example].

**Weak answer:** "The training was offered. After go-live, there is no other way."

### Q19. Two weeks before go-live, a nurse finds a serious problem. The date is public. What now?

First we find out if it can hurt somebody, and only then we talk about the date. I look at the case myself, with the nurse, on the real screen. I also say thank you, because in three weeks the same thing would be an incident.

Two questions decide the next step. Can it harm a patient? And can people see it when it happens? If it can do harm and nobody would notice, we don't go live with it.

I'd write one page for the steering group with three choices. We repair it, test it again and keep the date. We go live without this part. Or we move the date. Each choice has its risk and its cost.

The clinical safety lead gives a clear recommendation, and it's written down. I don't hide the problem behind a training note such as "please be careful". If we move, I explain it to the staff in two honest sentences, because they planned their holidays around it.

A date that I had to defend or move was [your example].

**Weak answer:** "We go live and repair it in the first patch."

### Q20. A patient nearly got the wrong medicine, and people say that the software did it. What do you do on the first day?

First I ask if the patient is fine, and if other patients could have the same problem right now. If yes, we take the function away or put a person in between, today. The clinical lead decides which is safer.

Then I collect facts before anyone cleans up: the screen as it looked, the order, the messages, the versions and the logs. I talk to the people who were there with one rule: nobody is on trial. "It was a wrong click" isn't an end for me. Why did the screen invite that click?

The hospital has its own process for near misses, so I join it and don't start a second one. I tell what we know, what we don't know and when the next message comes. If the software was the cause, I say it plainly.

My experience with such a review is [your example].

**Weak answer:** "The logs show no error, so it was the user."

### Q21. We want to add one more question to the order screen. How do you judge that?

I'd do a sum before I open the design tool. If the question takes 15 seconds, and there are 4,800 orders a day, that's 72,000 seconds, or 20 hours a day. That's like two or three people on a full shift, every day, who only answer this question.

Then I ask who reads the answer, and what they decide with it. Can we find it somewhere else in the record? Do we need it for all orders or for one group? Can the pharmacist ask it when needed?

If the question prevents harm, 20 hours can be a good price. If it's for a report that nobody opens, it's a bad one. I'd also give it an end date and check after three months what people really type.

I used this kind of sum in [your example].

**Weak answer:** "It's only one field. That takes a developer an hour."

## Group 5: Downtime and devices

More on this group: [Telehealth and connected devices](#hc-devices) and [going live and downtime](#hc-golive)

### Q22. Everything is down. What do you bring back first?

First comes what people on the wards need to see: who's here, allergies, medicines, last results. But I wouldn't decide the order on that day. It must be agreed before, with doctors and nurses, and practised. The question for each function is: how long can care go on safely with paper?

That's why a read-only copy that works without the main system is worth a lot. After it come orders, lab and pharmacy.

Billing and reports can wait longer, but not forever, because money and deadlines run too. There's a technical order as well: network, sign-in, patient identity and the interface engine stand below everything. Both orders must fit together, and only a real exercise shows if they do. After an attack, nothing comes back before security says that it's clean.

I'd bring the experience from [your example].

**Weak answer:** "We restore the servers in the order of the backup list."

### Q23. The record system must be off for eight planned hours. How do you prepare the hospital?

I start with the wards, not with the change ticket. We choose the hours together and look at the operation plan and the staff on duty. Each unit gets a small box: current paper forms, printed lists for its patients, labels and one phone number. I'd check the date on the forms, because old ones are a classic problem.

Before the start, we print or save the last state. During the time, everybody writes down when something really happened. Afterwards, the typing has an order: identity, allergies, medicines, orders, then the rest. Somebody must be paid for this work. We also define a point of no return: until when can we go back? And a clinical person, not only IT, says "we're open again".

I'd compare it with [your example], a planned stop with many people.

**Weak answer:** "We send a mail to all users one week before."

### Q24. How much data do 200 monitored beds produce, and what do you keep?

Roughly 35 GB a day, and I'd keep most of it only for some days. Let me show the sum. I assume one signal with 250 values a second and 2 bytes for each value. That's 500 bytes a second, or about 43 MB a day. With 4 signals and 200 beds, it's 800 times 43 MB, so the 35 GB, or 12 to 13 TB a year.

The storage isn't the problem. The question is who needs it. The bedside monitor needs every value now, and its alarms must work without us. The record needs one checked value for each interval.

Research may want the full curve for some patients, with permission. So I'd keep the raw data for a short time, for example 7 to 30 days, and store longer only what has a purpose and an owner. The hospital decides on the period.

A similar sum helped in [your example].

**Weak answer:** "Storage is cheap. We keep everything, we may need it for AI."

### Q25. Patients say that the home device shows other values than the clinic. What do you check?

First the patients, then the data. A nurse checks: does anybody need care now? Then I sort the cases, and I don't start with "user error". Is it one patient, one device model or everybody since a date?

For the data, I check simple things. Is the unit the same? Is the value linked to the right patient, or did the device belong to somebody else last month? Is the clock right, and do we compare values from the same hour? Was it an app update?

A different way of measuring can also give a different number, and values at home can really differ from values in a clinic. That part is for the clinical team and the device maker. If a device model is wrong, the maker must know.

My example for a careful search is [your example].

**Weak answer:** "Our system only shows what the device sends."

## Group 6: Privacy and security

More on this group: [Privacy, consent and security](#hc-privacy)

### Q26. Explain HIPAA to a new developer in one minute. What do you say?

I'd say: "HIPAA is a US law about health data. For us, three parts matter. The Privacy Rule says who may use the data and for what. The Security Rule says that we must protect electronic data, with a risk analysis. The Breach Rule says that patients must be told about a breach without unreasonable delay. The last limit is 60 days after somebody finds it."

"In your daily work it means this. Open only what your task needs. Never use real patient data in a test, a ticket or a chat. Don't put names or results into logs, not even "just for today". Use your own account, never a shared one."

"If you see too much, or send something to the wrong place, tell us in the first hour. Telling us early is always right. And if a rule is unclear, ask the privacy officer, not the internet."

Then I'd show one real case, such as [your example].

**Weak answer:** "We signed a contract, and the cloud is certified. You don't need to worry."

### Q27. A famous person becomes a patient in our hospital. What changes in the system?

For the care, nothing. The doctors must see everything they need, at once. If the record is hidden too well, we create a danger.

For everybody else, I'd make it stricter. Many record systems have a flag for such patients. With it, the system asks for a reason even earlier, and each access is checked on the same day, not at the end of the month. Some hospitals use a different name on door signs and lists.

The real name must stay connected to the record in a safe way, because identity still matters for the lab. The same protection is useful for staff who are patients and for people who are threatened by somebody. I'd ask the privacy officer for the rules before I build it.

A case with special protection was [your example].

**Weak answer:** "We lock the record, and only the head doctor gets the password."

### Q28. A developer copied real patient data to a laptop to find a defect. What do you do today?

I thank the person who told me, and I stop the spread. No further copies, no mail, no deletion in a panic. I inform the privacy officer and security at once. They lead now, and I bring facts.

Which data, how many patients, since when? Is the disk encrypted? Did the laptop leave the building? Did a backup or a cloud folder take a copy? In the US, use without permission counts as a breach until a risk assessment shows a low chance that the data was seen or misused. The hospital decides if patients must be told, not my team.

If we work as a supplier, we must tell the hospital. The law sets a last limit of 60 days, but the contract often says a few days or even hours. Then I ask why it happened. Usually there was no good test data and no safe way to look at a real case. So I'd build both. If I only forbid it, it happens again, in secret.

A lesson of this kind was [your example].

**Weak answer:** "The developer deletes the file, and we don't talk about it."

### Q29. A doctor says: "Your privacy rules slow me down." What do you answer?

I'd say: "Show me where." Perhaps the doctor is right. If the system asks for a reason twenty times a day, then our data about teams and wards is wrong. The rule isn't the problem. I'd count how often it asks, for whom, and how often the access was fine.

Then I'd repair what we can: faster sign-in with a badge, better lists of who works where, no question for patients on their own ward. For real emergencies, access stays open, with a short reason and a later review.

I'd also explain the other side in one sentence: some patients don't tell the truth when they fear that a neighbour can read it. That is a medical problem too. What I wouldn't do is give one doctor a hidden right to see everything.

I handled a similar wish in [your example].

**Weak answer:** "That's the law, I can't change it."

### Q30. Our patients are in the US, and your team sits in India. How do you work with the data?

Mostly without it. Developers and testers use invented data that looks real. But first, I'd read the contract between the hospital and us, because many contracts and some public programmes limit access from other countries.

HIPAA itself doesn't simply forbid it. It asks for a business associate contract and a risk analysis, and the place is a part of that risk.

If I look at a US screen from India, that can count as access from abroad too. So if the contract says no, a colleague in the US does this work.

If it says yes and support needs a real case, it goes through a protected remote screen. A person asks for access with a ticket, for a short time, with a second factor. Nothing can be copied, and everything is logged.

The data stays in the US region. Logs and error messages are checked, because names like to hide there. I'd say openly to the hospital how many people have such access, and review the list each month.

My own experience with such a setup is [your example].

**Weak answer:** "We signed a secrecy agreement, so the team can use the production system."

## Group 7: AI in care

More on this group: [AI in care, done safely](#hc-ai)

### Q31. Where would you start with AI in our hospital, and what would you leave for later?

I'd start with something boring: a search over the hospital's own guidelines, the sorting of incoming documents, or a draft for a letter. There, three things come together. It's a lot of routine work, a person checks the result anyway, and a mistake is easier to see and does little harm. Meanwhile, we learn how to test, watch and stop such a system.

I'd leave tools that decide alone, talk to patients about symptoms, or change orders for later, or maybe for never. Before the first start, I'd set up the common things: a list of all AI uses, one owner for each, a contract check, and a way to report errors. Then we choose one use, one clinic and one number that must get better. If it doesn't, we stop.

I'd compare it with [your example], a first small step with new technology.

**Weak answer:** "We start with diagnosis, because the value is highest there."

### Q32. We tested the tool on 300 cases and found no serious error. Is it safe?

It's a good sign, but not proof. There's a simple rule: with zero events in n cases, the true rate can still be up to about 3 divided by n, with 95% confidence. For 300 cases, that's 1%. If the hospital writes 10,000 notes a month, up to 100 could still have a serious error. To say "below 0.1%", we'd need about 3,000 cases without one.

I'd also ask how the 300 were chosen. Are they random, or did the vendor pick them? Are small groups in it, such as visits with an interpreter? Who judged them, and did two people agree? For very serious mistakes, such as the wrong patient, I don't want to depend on a sample. There I want a technical barrier. Then we start small and keep reading a sample each week.

I explained a test result in this way in [your example].

**Weak answer:** "Yes, 300 out of 300 is 100%."

### Q33. The doctors love the AI tool, and the safety officer wants to stop it. What do you do?

I'd bring them together around cases, not opinions. The doctors say that it saves time, and that's a real benefit. The safety officer has seen something. So I ask for the three worst examples and for the size of the problem. Is it one case or a pattern?

Until we know, I'd look for a middle way that is really safe. The tool can go on for simple visits and stop for the risky ones. Or one kind of sentence is removed from the draft at once, for example every "patient denies".

If the safety officer sees danger for patients today, the stop has priority, and the doctors get a date for the next decision. We agree on a number before we measure: under this rate, it goes on. Above it, it stops. Then nobody has to win.

A conflict between speed and safety was [your example].

**Weak answer:** "The users decide. If 90% like it, we keep it."

### Q34. Since Monday, the AI writes different summaries, and nobody changed anything. Where do you look?

In everything that can change without our release: the model, the prompt, a setting, the input. But first I believe the users, and I take five examples from before and after. Is something dangerous in them, such as a missing allergy? Then we switch the tool off now and search afterwards.

If not, I go through the parts one by one. Did the vendor change the model version? Did somebody edit the prompt or a setting? Did the record system send other fields after an update? Did a new clinic start, with other kinds of patients?

This is quick only if the log keeps the version of everything for each text. If it doesn't, that's my first repair. I run our fixed test set again and compare it with last month.

If the test shows more serious errors, I go back to the old version or keep the tool off. A switch for this must exist already. For the future, the contract should say that a new model needs notice and our test first.

I met a silent change in [your example].

**Weak answer:** "AI is never exactly the same. The users get used to it."

### Q35. Design an assistant that answers nurses' questions from our own guidelines. How would it work?

The assistant searches only in documents that the hospital has approved. Each answer shows the sentence, the document, its version and the date. One click opens the original. If it finds nothing good, it says "I found nothing" and gives a phone number. That answer is a feature.

The hard work is in the documents. Who owns each one? What happens to the old version on the day when a new one is valid? I'd let the owners clean up the most used ones first.

For testing, I'd collect 200 real questions with nurses, including questions without an answer and questions about two similar rules. I'd keep it general. Nurses will still type details about a patient, so the questions and logs need the same protection as the record. As soon as it uses the data of one patient to give advice, the regulatory question comes up, and I'd ask a specialist.

A search project that taught me something was [your example].

**Weak answer:** "We load all PDFs into a vector database, and the model does the rest."

### Q36. The prediction tool works well in our main hospital. Can we switch it on in ten others?

Not in one step. The model is the same, but the places are different. The patients can be younger or healthier, so a bigger share of the alarms is false. The lab machines, the way of documenting and the number of nurses are different too.

So I'd run it silently in each hospital first, for some weeks. It calculates, and nobody sees the result. Then we compare: how many ill patients did it find, how many alerts would it make in a shift, and how early did they come?

I'd look at patient groups separately. Then the ward decides who answers an alert and what this person does. Without that, more alerts only make noise. Each place gets its own go or no-go, and some may say no.

My example for "it worked there, but not here" is [your example].

**Weak answer:** "Sure. The model is validated, so we only need the rollout plan."

## Group 8: Claims and payers

More on this group: [Money, coding and claims](#hc-claims)

### Q37. We are a payer. Design our side of electronic prior authorisation. What are the main parts?

I'd design it so that most questions don't become a request at all. The first service answers: does this member's plan need an approval for this service today? The second one says which documents are needed, and takes over what is already in the record. The third takes the request and gives back a number, a status or a question.

Behind it stands a rules service with versions and dates, so we can explain each decision later. Clear cases are approved at once. A no for medical reasons goes to a qualified person, with a specific reason in clear words.

A clock runs for each request. For the plans under the US rule, it's 72 hours for urgent and 7 calendar days for standard ones. Medicines aren't covered by this rule. From January 2027, most of these plans also need a FHIR interface for it. And I'd measure how many denials are changed later, because that shows if our rules are good.

A process with rules and people was [your example].

**Weak answer:** "A form on our portal and an AI that decides."

### Q38. The money on the bank account doesn't match the payment message. Where do you look?

In three places: the link between the two, the message itself, and our own system. First, do I compare the right things? One bank payment often covers many claims, and one message can belong to one payment. The number that connects them must be in both. Weekends and different posting dates explain some cases.

Then I look inside the message. A payer can take money back from old claims, so the sum of the claims is higher than the payment. For example, the claims add up to 100,000, the bank shows 97,000, and the payer took back 3,000 for an old claim. There can be interest or a fee on a level above the single claim.

After that I check our own side: was a file read twice, or was one missed? Each claim must balance: billed amount minus reductions is the paid amount. And all claims together, with the corrections above them, must give the bank payment. If not, no automatic posting. I'd build a daily list of differences with an owner, because small ones hide big ones.

I did a similar check in [your example].

**Weak answer:** "Small differences are normal. We write them off at the end of the month."

### Q39. The finance director wants software that finds "missing codes" to bring in more money. Do you build it?

I'd build something, but perhaps not exactly that. There's a fair need behind it. If a doctor treated an illness and it isn't coded, the claim is wrong, and the hospital loses money that it earned.

But a tool that searches only upwards is dangerous. It pushes people to bill more than was done, and in the US that can become a serious legal case. So my design looks in both directions: codes that are missing, and codes without proof in the notes.

Each hint shows the sentence that supports it. A trained coder decides. If the note is unclear, the coder asks the doctor an open question and doesn't suggest the answer. Nobody is ranked by money. The compliance team sees the same report as finance.

We agree before the start on what happens if we find old mistakes. Money that Medicare paid by mistake must go back. If the director wants only the upper half, I'd say no and explain why.

A moment when I had to set a limit was [your example].

**Weak answer:** "Yes, it's just a rules engine. How it's used isn't our topic."

### Q40. A payer has one million members. How many claims a second must the system handle?

About two a second, so a laptop could count them. Here's the sum. I assume 12 claims a year for each member. That's 12 million a year. With 250 working days, it's 48,000 a day. If 60% come in four busy hours, that's 28,800 in 14,400 seconds, so **2 a second**. Even ten times more is only 20 a second.

I'd ask for the real numbers, and also for batch files, because one file can bring 50,000 claims at once.

So speed isn't the hard part. The hard part is that each claim must be right, explainable and never paid twice. Rules change with dates, a claim can come back after months, and somebody will ask why we decided in that way. I'd spend my design time on versions, history, balance checks and repeatable decisions. And I'd size the system for the big files and the year-end peak.

I used such a quick sum in [your example].

**Weak answer:** "Millions of members? Then we need a big streaming platform."

## Key takeaways

- **Start with people.** Name the patient, the nurse or the clerk before the technology.
- In an incident: **make it safe, keep the facts, tell people, then find the cause.**
- In a conflict, bring cases and a number. The clinical leader decides clinical questions.
- Say your assumptions in an estimate. **The rough size** matters more than the exact number.
- Know your limits, and name who decides: doctor, privacy officer, compliance, regulatory specialist.
- An honest "I haven't done this yet" is better than a borrowed story. Somebody in the room always knows the real one.

## What next?

Practise with the longer situations in [nine cases to decide](#hc-cases). If you want one chapter to read again tonight, take [AI in care](#hc-ai) or [HL7 and FHIR](#hc-interop), because most follow-up questions come from there.

Interviews in the neighbouring tracks:

- [Forty questions on winning work](#win-interview): estimates, prices and contracts
- [Threat modelling with STRIDE](#sec-threat-modeling): for a deeper security talk
- [Incident command](#sre-incident-command): how to lead the first hour

Questions for yourself:

- Which five of these questions would worry me most tomorrow?
- For which group do I have no real example, and what is my honest answer there?

## Sources

- Q3: CMS on Data.gov, [Hospital Readmissions Reduction Program](https://catalog.data.gov/dataset/hospital-readmissions-reduction-program): an example of payment that depends on results
- Q11 and Q13: HL7, [US Core](https://hl7.org/fhir/us/core/) and [Bulk Data export](https://hl7.org/fhir/uv/bulkdata/STU2/export.html), version 2: profiles, large exports, changes and deleted entries
- Q16: US health IT office, [Information blocking](https://healthit.gov/information-blocking/): who is covered, and the exceptions
- Q26 and Q28: US regulation, [45 CFR 164.402](https://www.law.cornell.edu/cfr/text/45/164.402), [164.404](https://www.law.cornell.edu/cfr/text/45/164.404) and [164.410](https://www.law.cornell.edu/cfr/text/45/164.410): breach, the 60 days, and the duty of a supplier to tell the hospital
- Q30: US regulation, [45 CFR 164.308](https://www.law.cornell.edu/cfr/text/45/164.308): risk analysis and contracts with suppliers. HHS Office of Inspector General, [Offshore outsourcing by state Medicaid agencies](https://oig.hhs.gov/oei/reports/oei-09-12-00530.asp), 2014: no federal ban for this work, but some states forbid it. This is an old count, so check the current rule
- Q35: FDA, [Clinical decision support software](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software), January 2026: which decision support is outside the device rules, and which isn't
- Q37: CMS, [press release on the prior authorisation rule](https://content.govdelivery.com/accounts/USCMSMEDICAID/bulletins/3859fbe), 2024: 72 hours, 7 calendar days, a specific reason, and interfaces from January 2027, for certain payers. US Federal Register, [the final rule](https://www.govinfo.gov/content/pkg/FR-2024-02-08/html/2024-00895.htm), 2024: medicines aren't included
- Q39: HHS Office of Inspector General, [physician relationships with payers](https://oig.hhs.gov/compliance/physician-education/i-physician-relationships-with-payers/): correct coding and records. US Federal Register, [returning of overpayments](https://www.govinfo.gov/content/pkg/FR-2016-02-12/html/2016-02789.htm), 2016: Medicare money paid by mistake must go back. Details changed later, so check the current rule
- Numbers without a source are examples for the calculation.
