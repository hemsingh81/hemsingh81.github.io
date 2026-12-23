---
title: Please delete everything about me
topic: Data
level: Architect
minutes: 25
interviewer: Rekha
role: Risk and compliance
read: de-quality-governance, fin-compliance
summary: Find personal data in all its hiding places, delete it for real, keep what must be kept, and stop copies in test systems.
---

## Intro

Good afternoon, I am Rekha, and I work in risk and compliance. I know the rules, but I need architects who know where the data really is. You don't have to name any law today. For the legal side, you can always say, "Here I would ask you." I want to hear how you would build it.

## Q1 · A customer writes to our travel shop: "Delete everything that you know about me." We have thirty systems. The team wants to delete one row in the customer table. What do you ask them?

seconds: 120

### Points

- First checks that the person really is this customer
- Asks where copies go: search, reports, exports, partners
- Logs, support tickets, emails and recordings hold personal data too
- The answer must exist before the request: a data map
- Each system has an owner and its own delete step
- Collects a "done" from every system, and tells the customer

### Good answer

First I ask: are we sure that it is this person? Otherwise a stranger could delete somebody's holiday.

Then I ask the team: where has this row travelled? The name and email are not only in the customer table. They are in the search index, in the data warehouse, in the newsletter tool, and with the hotel partner. And then the places that nobody thinks of: application logs, support tickets, recorded calls, and a spreadsheet that marketing exported in spring.

If we begin to search when the letter comes, we are too late. So I want a map, made before. For each system it says which personal data it has, why, and who the owner is.

Technically, I would send one "delete this customer" order with an internal id. Each system does its own part and reports back. One list shows which ones are done.

At the end, the customer gets an honest answer about what we deleted, and what we still keep and why.

### Many people say

"With foreign keys and cascade delete, everything goes with the customer row." That works inside one database. The twenty-nine other systems don't know about it. In most companies, the copies outside are the bigger part of the work.

### Follow-up

One of the partners, a small hotel, has no system for this. They got a list by email. What do you do?

### Follow-up answer

For now, a person asks them by email to delete it, and we save the answer. For the future, I change what we send. The hotel needs a name and the dates, not the birthday and the phone number. And it can look at this in our portal, without getting a file.

## Q2 · Last month we deleted two hundred customers on their request. Yesterday we had to restore a backup from before that. This morning one of them gets our newsletter and is very angry. What is missing in our design?

seconds: 150

### Points

- The backup still had them, so the restore brought them back
- Keeps a list of delete requests outside this database
- The list holds only an internal id and a date
- After each restore, all deletes run again before opening
- Backups are deleted after a fixed time, and we say so
- One key per customer: delete the key, backups become unreadable

### Good answer

The restore turned back the time, also for these two hundred people. What is missing is a memory outside the database.

I would keep a small list of all delete requests in another system. It has only our internal number and the date. It must not be in the same backup, or it goes back in time as well.

Then I change the restore plan. After the database is back and before users come in, a job reads this list and deletes these people again. Only when it is finished do we open and send emails.

I would not try to remove one person from old backups. It can damage the copy that we need one day. The backups get a fixed life, for example thirty-five days, and then they are gone.

If that is too long for some data, there is another way. Each customer gets their own key for these fields. When we delete the key, nobody can read the data, also not in a backup.

### Many people say

"We must delete the person from all backups too." It sounds correct, but most backups are one large closed file, and some may not be changed at all, for good reasons. A short life for backups and a second delete after a restore are safer.

### Follow-up

With one key per customer, what is the new danger?

### Follow-up answer

The keys are now as important as the data. If we lose the key store, all customers are unreadable. So it needs its own backup. But then a deleted key is still in that backup, so the backup of the keys must have a very short life. So I use this only where we need it.

## Q3 · The customer wants everything deleted. Finance says invoices must stay for years. Marketing says, "Then let's keep it all, to be safe." You are the architect in this meeting. What do you suggest?

seconds: 120

### Points

- Decides for each kind of data, not for the person
- For each kind: why we have it, and until when
- Keeps the invoice, deletes profile, wishes and newsletter
- Kept data is locked away and used only for this reason
- "Maybe useful one day" is not a reason to keep
- Legal decides the times, the system carries them out

### Good answer

I would not decide for "the customer", but for each kind of data. I draw a small table. The invoice: finance needs it, for the years that the law asks. The profile and the newsletter: only for the contract and for advertising, so they can go now. The search history: nobody can tell me a reason, so it should have been gone already. An open complaint: it stays until it is closed.

What we keep must be separate. The invoice moves to an archive where only finance can open it. The shop and marketing don't see this person any more. If we only set a flag "deleted" and leave everything in the same table, then one forgotten filter is enough for new advertising.

To marketing I say: keeping everything is not the safe way. What we don't have can't be stolen.

The times come from you and the legal team. My job is that the system deletes on this day by itself, and that we can prove it.

### Many people say

"We set a flag, so the customer is not visible, and we are fine." The data is still there, for every report and every person with database access. A flag can be a first step for some days, but it isn't deletion.

### Follow-up

One day before the automatic deletion, this customer starts a court case against us. What must your system be able to do?

### Follow-up answer

It must be able to stop. Legal puts a hold on this customer, with a reason and a name. The delete job checks for a hold before it removes anything. When the case is over, legal ends the hold, and the next run deletes. I would show all holds each quarter, because people forget to end them.

## Q4 · A tester pressed a button in the test system. Four thousand real customers got the message, "Your trip is cancelled." How could this happen, and what do you change?

seconds: 150

### Points

- The test system has a copy of the real customer data
- And it may send messages to the outside world
- Now: stop sending, inform customers, inform compliance
- Test systems get invented or masked data, no real contacts
- Outgoing messages in test go only to a safe box
- Finds and deletes all other copies of real data

### Good answer

The test system had real people in it, and it could speak to the outside.

First, today. I stop the sending, and we write to the four thousand people: your trip is not cancelled, it was our mistake. And I call you, Rekha. The message is one thing. The other thing is that testers could see real customers, and you must judge that.

Then I build two walls. For the first one, no copy of the live data goes into the test system any more. Most tests are better with invented customers, because we can also invent strange cases. If we need the real size and form, a job replaces names, emails and phone numbers before the data leaves the live system.

The second wall is the network. In test, every email and message goes into a box where only the team can read it.

And I ask the question that hurts. If one test system had a copy, which laptops and other systems have one, too?

### Many people say

"We tell the testers to be more careful, and we ask 'are you sure?' before sending." The tester did a normal thing in a place that is made for trying. A test system must be so safe that every button may be pressed.

### Follow-up

A developer says, "I can find this one bug only with the real data of one customer." What do you offer?

### Follow-up answer

Not a copy on the laptop. I would give time-limited read access to this one customer in the live system, with a reason and a ticket, and each look is recorded. Often it is enough to see which fields are empty, or how long a text is. Then the developer builds an invented customer with the same form.

## Q5 · For our analysis, we replaced every email address with a hash, a long code that nobody can turn back. "Now there is no personal data in this table," says the analyst. Do you agree?

seconds: 150

### Points

- No, the same email always gives the same code
- Anybody with a list of emails can calculate the codes
- So the person can be found again, without turning it back
- Other columns help too: birthday, postcode, rare events
- Better: a secret key, or random numbers in a separate table
- Often only numbers about large groups are truly anonymous

### Good answer

No, I don't agree, although the hash itself is fine.

Nobody has to turn it back. Suppose I have a list of a million emails. I calculate the hash for each one and compare. Soon I know who is in the table. And if another company uses the same method, both tables can be joined, person by person.

It becomes better if we add a secret key to the calculation, and the analysts don't have it. Or we give each customer a random number and keep the list of numbers in a protected place. But as long as somebody can find the way back, it is still personal data.

And there is more in the table than the email. Birthday, postcode and the date of a trip together can be enough to know one person in a small town.

So I ask what the analysis needs. For "how many trips per region and month", I give them only groups, and I leave out very small groups.

### Many people say

"A hash can't be turned back, so it is anonymous." The first half is right, and that is why so many people believe the second. But guessing and comparing is easy when the possible values are known, like emails or phone numbers.

### Follow-up

The customer asks for deletion. Must this analysis table be part of it?

### Follow-up answer

As long as the row still belongs to a person that we can find, I treat it as part of the request, and I check it with you. With random numbers, I delete the line in the protected list. If the other columns still show the person, I must remove or round these too.

## Tips

- Speak about kinds of data, each with a reason and an end date.
- Think of the way back: restore, reruns and exports can bring deleted people back.
- Leave the legal decision to the legal team, and show how the system carries it out.
