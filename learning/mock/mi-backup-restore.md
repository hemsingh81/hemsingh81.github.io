---
title: The backup that nobody has tested
topic: Data
level: Architect
minutes: 25
interviewer: Suresh
role: SRE
read: az-bcdr, db-storage-internals
summary: Data loss, a deleted table, the true time of a restore, backups that survive an attack, and a test that proves too little.
---

## Intro

Hello, I am Suresh, and my team is on call when something breaks. Everybody tells me that they have backups. I always ask when they last used one, and then it gets quiet. Let us talk about the day when a backup must really work.

## Q1 · Our backup runs every night at two. The contract with the client says we may lose one hour of data at most. In three years nobody has complained. Do we have a problem?

seconds: 90

### Points

- Yes: a fault in the evening can lose almost a day
- Nobody complained because nothing has happened yet
- The one hour is the RPO, the allowed data loss
- Saves the database log every few minutes, between the backups
- The copy counts only when it is safe in another place
- Asks also for the RTO, the allowed time until we work again

### Good answer

Yes, we have one. If the server dies at one in the night, the last backup is 23 hours old. The contract allows one hour. This number is called RPO, the recovery point objective. It says how much data we may lose.

A full backup every hour is too heavy for most databases. The usual way is to keep the nightly backup and also save the log of all changes, every five or ten minutes. With both, I can restore to a chosen minute. Many managed databases do this for us, but I check the settings and how long they keep it.

One detail is often forgotten. The time counts until the copy is in another place. If the log lies for fifty minutes on the same disk and the disk dies, it doesn't help.

Then I ask for the second number, the RTO. How long may we be down? One hour of lost data and two days of repair is also a bad day. The contract should say both.

### Many people say

"Three years without a problem shows that the backup is good enough." It shows only that we had luck. A backup has one job, and we never asked it to do this job. The contract is broken on the first bad evening.

### Follow-up

The client now says, "We want to lose nothing at all." What do you tell them?

### Follow-up answer

It is possible for the loss of a machine or a building. Then each write must be stored in two places before we say "saved". This makes every write a little slower and costs a second system. But it doesn't help against a wrong delete, because the second place deletes too. Perhaps only payments are worth this.

## Q2 · Twelve minutes ago, a developer deleted the reviews table in the live database of a hotel chain. New bookings are still coming in, and they are fine. Do you restore the database?

seconds: 150

### Points

- Not over the live one: the new bookings would be lost
- Restores a copy beside it, to the minute before the delete
- Takes only the lost table from the copy
- First stops the script or job that deleted it
- Switches off the reviews on the website for now
- Checks the links to other tables and new reviews

### Good answer

I don't restore over the live database. The bookings of the last twelve minutes are good, and more arrive every second. If I turn everything back, I repair the reviews and lose the bookings.

First I make sure that it isn't still going on. Was it a person or a script? Is the same script running in another country right now?

Then I restore to a new database next to the live one, to the minute before the delete. This can take an hour. In this time we switch off the reviews on the website.

When the copy is ready, I look if the table is really complete. I copy only this table back into the live database. I check the links: does every review still belong to a hotel and a guest that exist? If people wrote new reviews in the meantime, I keep these too.

Later I ask why one person could delete a live table at all. That right should not exist in daily work.

### Many people say

"Yes, that is why we have backups. I restore the last one at once." In stress, this feels right and quick. But it makes a small loss bigger. For hotels, twelve minutes without reviews are nothing, and twelve minutes of lost bookings are guests without a room.

### Follow-up

It wasn't a delete. A script wrote wrong prices into 40,000 contracts, and you notice it only after three days. What is different?

### Follow-up answer

In three days, people have worked with these contracts, and some prices were changed correctly. So I restore a copy from before the script and compare. Where the live price is still exactly the wrong one from the script, I put the old value back. Where somebody changed it later, a person looks at it.

## Q3 · The backup of our six-terabyte database takes forty minutes. So the team wrote into the plan, "Restore: forty minutes." What do you say when you review this plan?

seconds: 120

### Points

- A backup can be small, only the changes since yesterday
- A restore must bring back all six terabytes
- Then the saved changes are applied, one after another
- People need time to notice, decide and find access
- After it: checks, connections, and applications start again
- The only honest number comes from a real test

### Good answer

I ask where the number for the restore comes from. If it is only a copy of the backup time, I don't accept it.

The backup is quick, because it probably saves only what has changed since the last one. The restore has to bring back everything. Six terabytes through a line with 400 megabytes per second are more than four hours. Then the database applies the saved log, all changes since the backup.

And the clock doesn't start with the restore. It starts when the system is down. Somebody must notice it, find the reason, and decide to restore. This decision alone can take an hour. At the end we check the data and start the applications.

So maybe the true answer is seven hours, and only a real test can tell us. If the business needs two, no better plan will help. We need another design, for example a second copy that is always ready. The restore then stays for wrong deletes and attacks.

### Many people say

"I would add some reserve and write one hour." This is still a guess on top of a guess. When the director tells customers "one hour" and it takes seven, the broken promise is a second incident. One real test gives a number that everybody can trust.

### Follow-up

You can't make the restore faster. How can the business still work again after thirty minutes?

### Follow-up answer

I ask what they need first. Often it is a small part: today's orders and the customers, not eight years of history. If the data is divided, I restore this part first and open the shop, and the history follows during the day. The application must be ready for this, so we build and test it before.

## Q4 · Security tells us that a stranger had administrator rights in our network for three weeks. Nothing is destroyed yet. The director asks, "But our backups are safe, right?" What must be true for a yes?

seconds: 150

### Points

- The stolen administrator account can't delete the backups
- Backups live in a separate account, with other logins
- Copies can't be changed or deleted for a fixed time
- Deleting or shortening needs two people, and raises an alarm
- We keep copies from before the three weeks
- We restore into a clean place and check before use

### Good answer

I don't say yes until I have checked four things.

First, could this administrator reach the backups? If the same login manages the servers and the backups, then no, they are not safe. They should be in a separate account with separate people and logins.

Second, can anybody delete them? I want copies that nobody can change or remove for a fixed time, also not an administrator. And if somebody tries to switch this off, it needs a second person, and we get an alarm.

Third, how far back do they go? The stranger was here for three weeks. If we keep only fourteen days, every copy is from this time. The servers inside may have hidden programs. So I need older copies, too.

Fourth, where do we restore to? Not into the same network. We need a clean place, new passwords, and a check before anything is connected.

So today I lock what we have, make sure that nothing old expires, and look in the log for deleted backups.

### Many people say

"Yes, we have three copies in two regions." More copies are good against fire and broken disks. But one login that may delete can delete all three. Against a person, separate rights and copies that can't be changed are more important than the number.

### Follow-up

The backups are encrypted, and the key is in the key store of the same network. What do you think about that?

### Follow-up answer

Then the backups are only as safe as this key store. If the key is deleted, nobody can read them. So the key store needs protection against final deletion, few people with rights, and an alarm. I also want a protected copy of the key outside this network. And the restore test must use that copy.

## Q5 · A team tests its restore every month. The database starts, the light is green, the test is passed. You are still not happy. What could go wrong on the real day?

seconds: 150

### Points

- "The database starts" doesn't mean the business can work
- Files, queues and other databases are from another minute
- Logins, certificates and settings are not in the backup
- The test uses systems that are down on the real day
- Always the same expert does it, with no time pressure
- Lets a user do real work on the restored system

### Good answer

The test is good, but it proves only one thing: this file can be opened.

My biggest worry is the other systems. Suppose the database is back to ten o'clock, and the scanned documents are from two in the night. Now the database shows contracts whose document doesn't exist. Or the payment system knows an order that our database has never heard of. Each restore was green, but together they don't fit. So we need a list: which systems must go back together, and how do we repair the gap?

Second, what is missing in the backup? Certificates, logins, scheduled jobs, network rules.

Third, what does the test quietly use? If the login system and the wiki with the instructions are down as well, can we still start?

So once or twice a year, I want a bigger test. A person who has never done it follows the paper. In the end, someone from the business creates a real order on the restored system. When that works, I am happy.

### Many people say

"I would run the test every week, not every month." More often is nice, but it is the same small test. It never asks if the systems fit together, or if a second person can do it. A wider test twice a year finds more.

### Follow-up

The business says a big test is too dangerous and costs too much time. How do you start smaller?

### Follow-up answer

I start at a table, with paper. For one hour we play the day: the database is gone, who does what, with which login? This already finds many holes. Next, we restore two connected systems into a separate network and let one user try three tasks. Each step gives me a list of faults, and the list convinces the business.

## Tips

- Ask for two numbers: how much data may be lost, and how long may we be down?
- Restore beside the live system first. Say why.
- When you hear "we have a backup", ask when it was last used for real work.
