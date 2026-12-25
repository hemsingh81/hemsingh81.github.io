---
title: One patient, two records
topic: Domain
level: Architect
minutes: 25
interviewer: Kavita
role: Architect
read: sec-entra-authz, de-quality-governance, hc-journey
summary: Double and wrongly merged patient records, access in an emergency, old message formats, and a log of who looked.
---

## Intro

Hi, I am Kavita. I worked as an architect with hospital systems, and there a data mistake can touch a real person. You don't need medical knowledge today, and we don't talk about laws of one country. I want to see how careful you are, and how practical.

## Q1 · In our hospital system there are two records with the same family name, the same birthday and the same address. A developer wants to merge all such pairs in one night. What do you say?

seconds: 120

### Points

- Stop: these two could be twins
- A wrong merge is worse than a double record
- Uses more signs and gives each pair a score
- Clear cases link, unclear cases go to a trained person
- Links the records first, so it can be undone
- Improves the search at the reception, the real source

### Good answer

I say: please not. Same family name, same birthday, same address. These can be twins.

A double record is bad. But a wrong merge is worse, because then the doctor sees facts of another person and believes them.

So I compare more: first name, phone, an official or insurance number, earlier names. Each sign gives points. A very high score means the same person, a very low one means two people. Everything between goes to a trained person. This costs time, but I see no safe way without it.

And even for the clear cases, I don't mix the data. I put a link above both records: "these belong together". Doctors see one view, but below it both records stay whole. If we are wrong, we remove the link.

Then the cause. Why do we have doubles? Often the search at the reception is slow or fails with a different spelling, so people create a new record. A better search saves more work than any cleaning night.

### Many people say

"Name, birthday and address together are unique enough." In most families this is true, so a test with a few examples looks perfect. The few wrong cases are exactly those people who live together and look alike in the data.

### Follow-up

An unconscious person arrives, nobody knows the name, and tomorrow it becomes known. How does your design handle this?

### Follow-up answer

The hospital must work at once, so the person gets a temporary record with a number and a clear mark "unknown". All results are saved there. When the name is known and confirmed by two signs, we link the temporary record with the real one. The number stays in the history, because printed labels and results from last night still carry it.

## Q2 · Two o'clock at night in the emergency room. A doctor needs the record of a patient from another department, and the system says: no access. How should a good system behave here?

seconds: 120

### Points

- Offers emergency access, does not just refuse
- The doctor gives a reason in a few seconds
- Only this patient, and only for a short time
- Every use is logged and checked by a person later
- Not a shared administrator account
- Frequent use shows that the normal rules are wrong

### Good answer

A plain "no" is dangerous here. Only the doctor knows what is happening in the room.

So the system asks one question: "This is not your patient. Do you need emergency access?" The doctor chooses a reason, and it opens. It takes five seconds. This is often called "break the glass".

It opens only this one patient, for some hours, and not the whole hospital. Everybody knows that it is recorded. On the next day, a responsible person looks at each case. Most are fine. If somebody opened the record of a famous neighbour, we find it.

What I don't want is a shared administrator password on a paper in the drawer. It opens everything, and nobody knows who used it.

And there is one number that I watch: how often is it used? If it is three times a night, good. If it is three hundred times a day, then our normal rules don't fit the work. Then I repair the rules, because nobody can really check three hundred cases per day.

### Many people say

"Doctors should simply see everything, it is a hospital." It is quick in an emergency. But then thousands of people can open every record on every day, and we notice misuse only when a patient complains.

### Follow-up

The login system itself is down that night. How does the doctor get the most important facts?

### Follow-up answer

We need a way that does not use the login system. Many hospitals keep a small copy with the most important facts, like allergies and current medicines, on a protected computer in each ward. It is updated often, is only for reading, and has its own local login. Its use is written down by hand if needed. And the staff practise this, because at night nobody reads a manual.

## Q3 · Our laboratory sends results as old HL7 messages, plain text with vertical bars. A new app wants modern JSON in the FHIR standard. The team says: we write a converter in one week. What is your view?

seconds: 120

### Points

- Changing the form is quick, the meaning takes the time
- Every laboratory uses fields a little differently
- Codes and units must be mapped and checked by experts
- Results can be corrected later, so order and status matter
- Keeps the original message for proof and repair
- Unknown codes stop for a person, no guessing

### Good answer

One week is enough for a nice demo. Reading the text is easy, there are libraries for it.

But the hard part is the meaning. The old standard leaves a lot of freedom. One laboratory writes the comment in one field, another one somewhere else. Many add their own fields. One uses its own short code for a test. And the same test can come in two different units. If we copy the number and forget the unit, the app shows a value that is completely wrong and looks normal.

So I start with real messages, some thousand from each laboratory, with all personal data replaced. Experts from the laboratory confirm the codes and units, not us developers.

Then time. A result can be "preliminary", then "final", then "corrected". If messages arrive in the wrong order, the old value must not replace the new one.

I always keep the original message, so we can convert again after a mistake.

And an unknown code stops with an alarm. I prefer a missing value that everybody sees to a wrong one that nobody sees.

### Many people say

"There are standards on both sides, so it is only a format change." The standards describe the shape of the message. What a laboratory really writes into the fields is often its own habit, and this is found only in real messages.

### Follow-up

You find out after three months that one unit was mapped wrongly. What do you do in the first hour?

### Follow-up answer

I tell the medical side at once, because they must judge the risk, not me. We hide or mark the wrong values in the app, and we list which patients and which dates are concerned. We can do this because we have the original messages. Then we correct the mapping, let an expert check examples, and convert again. The wrong values stay in the history, clearly marked.

## Q4 · On Monday, the records of two patients called Asha were merged by mistake. On Thursday, a nurse sees an allergy that does not belong to their patient. You get the call. What do you do?

seconds: 150

### Points

- Warns the people who treat both patients at once
- Marks the record clearly, so nobody trusts it
- Finds out who read it or decided since Monday
- Separates old data by its original record number
- New entries since the merge need a person to assign them
- Follows the copies in other systems, like the pharmacy

### Good answer

First the people, then the data. Both patients may be in treatment now. I make sure that the responsible doctors of both know it in the next minutes, by phone and not by email. And the record gets a big warning: "Contains data of two people."

Next I need a list. Who opened this record since Monday? What was ordered? The medical staff use the list to check each decision.

Then we separate. Everything from before Monday is easy, if each entry still has its original record number. The entries since Monday are the hard part. A note from Tuesday, is it about the first Asha or the second? No program can know this. The person who wrote it must say it.

And the merge was not only with us. The laboratory, the pharmacy and the invoices got the message "these two are one". Each of them must undo it too, and I ask for a confirmation from each one.

### Many people say

"We restore the backup from Sunday." For the merge itself it would work. But since Monday, hundreds of other patients got new entries, and we would lose all of them. The other systems would also still have the wrong data.

### Follow-up

The hospital wants to forbid all merges from now on. Is this a good answer to the accident?

### Follow-up answer

No, because then the double records grow, and doctors miss facts. That is also a danger, only less visible. I would make merging safer: two people confirm it, the screen shows the differences in large letters, and it can be undone at any time. After a merge, the next doctor sees a small note for some weeks. So a mistake is found earlier.

## Q5 · We log every change to a patient record: who, what and when. Now a patient asks: who has looked at my record? The team says: no problem, we have a log. Do we?

seconds: 120

### Points

- No, a change log does not show who only read
- Search lists, prints and exports also show data
- Behind a service account, the real person is lost
- Saves the reason or the role, not only the name
- Protects the log, because it is sensitive itself
- Somebody must read it, or it helps nobody

### Good answer

Probably not. Looking changes nothing, so a log of changes doesn't see it.

So we need a log for reading too. And reading is more than opening the record. A search shows name, birthday and department in a list. Somebody prints a page or exports a table. All of these show data of this patient.

Then I check one technical point that is often forgotten. The app calls our API with one technical account. In the log I read "service-app-01 opened the record", two million times. The real user must travel with each call, down to the log.

I also save the connection: was the person in the treating team, or was it emergency access? Without that, the patient gets a list of forty names and is only more worried.

The log itself tells a lot, for example that somebody visited a certain clinic. So few people may read it, and nobody may change it.

And it must be used. For example, somebody checks the cases where the reader has the same family name as the patient.

### Many people say

"We switch on the database audit, it logs every query." It creates a very large amount of text, and it knows only the technical user of the app. It can't answer the simple question of the patient.

### Follow-up

Logging every read makes the system slower, and doctors complain. What would you change?

### Follow-up answer

I don't stop logging, I take it out of the way. The app puts the entry into a safe local queue and shows the page, and a worker writes it to the log store. I also log one line for "opened the record", not fifty lines for each part of the screen. If the queue is full or broken, an alarm comes, because a silent gap is not acceptable.

## Tips

- Name the danger for the person first, then the technical solution.
- Prefer steps that can be undone. In health systems this is worth more than speed.
- Say clearly where medical or legal people must decide, not the developer.
