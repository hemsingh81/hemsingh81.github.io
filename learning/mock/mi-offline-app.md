---
title: No signal in the lift shaft
topic: Architecture
level: Senior
minutes: 25
interviewer: Pooja
role: Mobile developer
read: atl-c14, dp-claim-check-async, messaging-outbox
summary: Build a field app that works without a network and brings all the work home - ids, sync, conflicts and old app versions.
---

## Intro

Hi, I am Pooja, a mobile developer. Our app is for people who repair lifts, and they often work where no phone has a signal. If the app loses their work, they go back to paper. So let us talk about how to keep it safe.

## Q1 · Our technicians repair lifts in cellars without a network. A developer says, "We keep the last pages in a cache, so the app works offline." Is this enough?

seconds: 90

### Points

- A cache helps only to read what was already opened
- The technician must also write: reports, photos, used parts
- A database on the phone is the place where the app works
- Changes wait in a list and are sent later
- Loads the jobs of the day before the person leaves
- Shows clearly what is only on the phone and what is sent

### Good answer

No, a cache only shows old pages. In the cellar, the technicians want to write a report, take photos and note the used parts. And they need the plan of this lift, a page that they've never opened.

So I turn it around. The app always works with a small database on the phone. It reads from there and writes there, with or without a network. In the background, another part exchanges the changes with the server.

In the morning, the app loads all jobs of the day with the plans. Each change goes into a waiting list on the phone, and it's sent when there's a signal.

The person must see the truth. For example: "saved on this phone" and, later, "arrived at the office". If I show only "saved", they may put the phone away too early.

This costs a lot more than a normal app. So I'd first ask what must work offline. Repair reports, yes. The holiday calendar of the team, surely not.

### Many people say

"We check if there's a network and switch to offline mode." The network isn't just on or off. In a cellar it's often there but too weak to finish anything. An app that always works on its own data doesn't need to guess.

### Follow-up

The phone gets lost with reports that were not sent yet. What do you do to make the loss small?

### Follow-up answer

I send early and often, each finished step and not only at the end of the day. The app warns when work has waited for some hours. The data on the phone is encrypted, and the office can close the access of this phone. What was never sent is gone, so the time without sending must be short.

## Q2 · In the cellar, a technician starts a new repair report and adds five photos. Normally, the server gives each report its number. Now there is no server. How do you connect the photos with the report?

seconds: 120

### Points

- The phone creates the id itself, a very large unique value
- The photos point to this id at once
- The server keeps this id and doesn't replace it
- The same id sent twice must not make a second report
- A short number for people can come later from the server
- The server still checks if this person may write there

### Good answer

The phone creates the id. I use a UUID. That's a long value, and two phones practically never make the same one. So the report has its final id in the cellar, and the photos can point to it at once.

When the network is back, the server takes this id as it is. If it made a new one, the phone would have to change all five photos, and a break in the middle would leave a mess.

There's a second gain. If the answer gets lost, the phone sends the report again. The server sees the same id and says, "I have it already." So we never get two reports.

People don't like long ids. On the phone I show "draft of today, lift three". Later the server adds a short number for the office.

The photos are big, so they travel separately. The report says how many photos there should be.

And one warning: an id from a phone isn't a permission. The server must check who sends it.

### Many people say

"The phone uses a temporary number, and after the sync we replace it." It's possible, and older apps do it. But then each photo, note and part must be changed at the same time, and the hardest faults happen exactly there.

### Follow-up

The database people say that random ids make their big table slower. Are they right?

### Follow-up answer

They can be. If the table is sorted by a random id, new rows land everywhere, and that costs more work. A UUID version seven begins with the time, so in many databases new rows land together. SQL Server compares the last bytes first, so this doesn't help there. Then the table gets its own inner number, and our id is only a unique column.

## Q3 · At ten, a technician writes offline, "Lift repaired". At eleven, the office cancels the same job. At noon, the phone gets a signal. Which one wins?

seconds: 120

### Points

- "The last one wins" gives a wrong picture in both cases
- Both things really happened, so the system keeps both
- The phone sends which version of the job it knew
- So the server can see that there is a conflict
- A business rule or a person decides what follows
- Other fields can have simpler rules, like adding notes

### Good answer

Neither of them should simply win.

If the later action wins, nobody pays for the repair. If the last arrival wins, the cancellation is gone. In both cases, one true fact disappears.

The lift was repaired at ten, and that's a fact. The customer cancelled at eleven, and that's also a fact. So I store both.

How does the server see the conflict? The phone sends the version that it knew. It changed version four, but the server is already at version five. So the server knows that the technician hadn't seen the cancellation.

What happens then is a business rule, and I'd ask the office. Probably: work that is done gets paid, and a person calls the customer. So the job goes to a small list "please decide".

Not everything needs this. Two notes can both stay, one below the other. For the phone number of the building, the newest one is fine.

I also don't trust the clock of the phone alone. It may be wrong.

### Many people say

"The server is always right, so the cancellation wins." This is simple and sometimes correct, for example for a price. But here it throws away real work, and the technician learns that the app can't be trusted.

### Follow-up

The list "please decide" has two hundred cases every day. What do you do?

### Follow-up answer

Then the rules are too weak. I group the cases. Usually one or two kinds make most of them, for example "done, and then moved to tomorrow". For this kind, the office can agree on a rule, and the system decides alone. Only rare or expensive cases stay with a person. And I show new jobs to the phones faster.

## Q4 · In June, somebody finds a work phone in a drawer. It has our January app and forty reports that were never sent. The server answers, "Please update your app first." What is your plan for this phone?

seconds: 150

### Points

- Finished work must never be refused because of an old app
- No reinstall now, it could delete the reports
- The server still accepts reports in the old form and translates them
- New work needs an update, sending old work doesn't
- An update must also move the waiting reports to the new form
- Login again without deleting the data on the phone

### Good answer

First, nobody touches this phone. No new installation, no "clear data". The forty reports exist only there.

The rule in our server is too hard. It mixes two things: starting new work with an old app, and bringing home finished work. Only the first one may need an update.

So the server gets an entrance for old reports. It knows the form of January and translates it to today's form. Fields that didn't exist then are marked as "not known". For the forty reports we could do it once by hand, but the next drawer will come.

The other way is the update. A good update first changes the data on the phone, including the waiting list, and only then starts the new app. We test this with real old versions. I'd even test the way from January directly to June, because people skip versions.

The login has surely expired. So the person signs in again, but the app must keep the data while they do it.

### Many people say

"We force all users to update, then we have only one version." A phone in a drawer or in a cellar doesn't hear this. If you have an offline app, old versions are normal, and the server must live with them.

### Follow-up

How long do you support the old form? For ever?

### Follow-up answer

No, but the time comes from the work and not from us. If people are away for at most three months, I'd support six. Before the end, the office gets a list of phones that still have unsent work. After that, the server keeps such reports as raw files, and a person looks at them. It doesn't throw them away.

## Q5 · All phones show a green tick, "Everything sent". But the office misses reports from last week, and the server has no errors in the log. How is this possible?

seconds: 150

### Points

- Asks what exactly turns the tick green
- "Sent" is not the same as "saved by the server"
- The answer may be a success, but one report inside was refused
- A report may never have come into the waiting list
- Follows one missing report by its id through all steps
- Repair: the server names the saved ids, and both sides count

### Good answer

I think the tick means "the list on the phone is empty", and that's not the same as "the office has it".

I see three ways to lose a report without an error. One: the phone removes a report from its list when it was sent, not when the server confirmed it. Two: the phone sends ten reports in one call. The server saves nine, refuses one, and still answers with success. Three: the report never came into the list. The app saved the report, was closed by the phone, and the second step, putting it into the list, didn't happen.

To find the true one, I take one missing report. I follow its id.

The repair is a clear receipt. The server answers with the ids that it really saved. Only these leave the list. The report and its place in the list are saved together, in one transaction.

And once a day, both sides compare: phone seven has finished twelve reports, how many does the office have?

### Many people say

"The technicians probably forgot to press send." This can happen, but green ticks on all phones speak against it. And if one press can be forgotten for a week, the app should have shown it. First look at the system, then at the people.

### Follow-up

The phones already deleted the sent reports to save space. Can you still get anything back?

### Follow-up answer

Perhaps a part of it. The photos are often still in the picture store of the phone, and the calls may be in the server log with id and time. The used parts were taken from the stock. With this, the technicians can write the reports again. In future, the phone keeps sent reports for some weeks before it deletes them.

## Tips

- Always say what the user sees at each step: on this phone, on the way, arrived.
- For conflicts, ask first, "Which of these facts is really true?" Often both are.
- Bring up old app versions yourself. Many candidates forget them, and all real field apps have them.
