---
title: The total on the screen is wrong
topic: Data
level: Architect
minutes: 25
interviewer: Rahul
role: Data engineer
read: why-scenarios, why-sql, services-resilience
summary: Slow totals, a batch counted twice, a refund before its payment, two workers and one number, and a replay that changes nothing.
---

## Intro

Hello, I am Rahul. A number about money is either right or wrong, "nearly right" doesn't exist. I will show you five screens with a problem. For each repair, please tell me why this one, and what happens if it runs twice.

## Q1 · A charity shows the donations of the evening on a big screen. The total comes from sixty million rows and needs twenty-five seconds. Bigger server, a cache in Redis, or a table with daily totals? What do you ask first, and what do you take?

seconds: 120

### Points

- Asks how old the number on the screen may be
- A bigger server still adds up sixty million rows
- A cache shows a fast number, but each refresh is slow
- Finished days go into a small table of totals
- Only today's rows are added up live

### Good answer

I ask, "How old may the number be?" On a stage, people want to see their own donation. So let me say five seconds.

Now I look at the three ideas. A bigger server adds up the same sixty million rows, only a bit faster. The cache is quick for the viewer. But behind it, each refresh still needs twenty-five seconds. So the number is always too old.

The table with daily totals is the right direction. Donations of last week don't change any more. I add them up once and keep one row for each day. For tonight, I read only the rows of today, maybe ten thousand, with an index on the date. That takes some milliseconds.

So we need no Redis and no new server. One small table and one index are enough.

What do we pay? A second place with numbers. If somebody corrects an old donation, the total of that day must change too. And once a night, a job compares the table with the rows.

### Many people say

"Redis, because it is the fastest." Redis answers in a millisecond with a number that somebody else had to calculate. The calculation is our problem. First make it small, then see if a cache is still needed. Usually it isn't.

### Follow-up

The director says, "The screen is only for my morning coffee. The total of last night is enough." Do you still build this?

### Follow-up answer

No. Then one job at night adds everything up and writes one number with a time next to it. It may take twenty-five seconds or five minutes, nobody waits. I need an alert when the job didn't run, or the director drinks coffee with an old number. The simplest design is allowed to win.

## Q2 · On our toll road, a worker takes two hundred passages from the queue, adds them to the total, saves, and crashes before telling Service Bus "done". Now the total is too high. The team switches on duplicate detection. Is this the right tool?

seconds: 120

### Points

- The messages were sent once and delivered twice
- Duplicate detection only sees messages that are sent twice
- The database must know which passages it has counted
- Unique key and new total belong in one transaction
- Tells Service Bus "done" only after the save

### Good answer

No, it repairs another accident.

Duplicate detection looks at the entrance of the queue. If the sender sends the same message twice, the second one is dropped. But here, each passage was sent once. The worker saved the total and crashed before saying "done". So Service Bus did the right thing: it delivered the two hundred again.

The only place that knows what was counted is the database. So I give each passage an event number, and a table with a unique rule on it. In one transaction, I insert the passages, see which ones are really new, and add only these to the total. If the batch comes again, nothing is new, and the total stays.

It must be one transaction. If I save the numbers first and the total later, a crash between them loses money in the other direction. And the worker still says "done" only after the save.

The price is a bigger table and a little more time for each batch.

For the wrong total of today, I calculate this day again from the single passages.

### Many people say

"The worker says 'done' first and then saves." Then nothing is counted twice, that is true. But after a crash, two hundred passages are never counted. We have changed "too much" into "too little", and that is harder to see.

### Follow-up

Another case: the camera at the road gets no answer from us and sends the same passage a second time, with the same number. Is duplicate detection useful now?

### Follow-up answer

Yes, this is its accident: one message, sent twice. If the camera uses the same message number both times, Service Bus drops the second one inside a time window. That saves us work. But the window ends, and a camera may send again a day later. So the unique key in the database stays. The one is comfort, the other one is the lock.

## Q3 · In our cinema system, a refund of three hundred rupees arrives before the payment itself. The total is wrong for a moment. A developer wants Service Bus sessions, "then the order is always right". Do you need them?

seconds: 120

### Points

- If only the end total counts, the order doesn't matter
- Each event is a plus or a minus, not a new total
- Sessions keep the order in the queue, not before it
- The sender can already send in the wrong order
- Sessions make sense when a rule needs the order

### Good answer

I ask finance, "Must the total be right at every moment, or at the end?" Usually it is the end, some seconds later.

Then I don't need the order. The payment is plus three hundred, the refund is minus three hundred. In both orders, the sum is zero. This works because each event says what changes. If an event said, "the total is now 9,700", the order would be everything.

For some seconds, the total is three hundred too low. I write "as of 14:10" on the screen, and that is honest.

Sessions would help a little. All events of one booking go to one worker, one after the other. But they keep only the order in which the messages came into the queue. If the refund was already sent first, the session delivers it first, very carefully.

And sessions have a price: less parallel work, and one bad message can hold up its whole session.

So: numbers with plus and minus first, sessions only for a real rule.

### Many people say

"A queue is first in, first out, so this can't happen." In a plain queue with several workers, the second message can be finished first. One slow call is enough. A design with money must live with every order.

### Follow-up

Finance gives you a stricter rule: "A refund may only count when we know its payment. We don't want to see unknown refunds in the total." What do you change?

### Follow-up answer

Now I save the refund, but I mark it as "waiting" and don't count it. When the payment comes, I count both in one transaction. Both can arrive in the same second, so I lock the booking number for this moment. Otherwise each one thinks that the other isn't there. And refunds that wait longer than fifteen minutes go to a person.

## Q4 · Eight workers update the total of one big shop. Each one reads the total, adds its amounts in C sharp and writes it back. By evening, eleven thousand rupees are missing, without any error. Which repair do you choose, and why not one single worker?

seconds: 150

### Points

- Two workers read the same old total, one change is lost
- Lets the database add in one statement, not the code
- Or checks a version number and tries again
- One worker would be correct, but it has a speed limit
- Calculates the right total again from the single payments

### Good answer

I think it goes like this. Worker one reads fifty thousand. Worker two also reads fifty thousand. One writes fifty-one, the other writes fifty-two. One thousand is gone, and both believe that they did a good job. So there is no error.

My repair is to stop reading. The database gets one statement: "total is total plus one thousand". It locks the row, and the second worker waits a moment and adds to the new value.

The other way is a version number. I write only if the version is still the same, and if not, I read again. This is good for a form that a person edits. For a total with eight workers, there would be many second tries.

One single worker would also be correct. But then this shop can never be faster than one worker, and after a crash everything waits. The atomic statement gives me the same safety with eight.

For tonight, I calculate the total again from the payments. They are all there.

### Many people say

"We put a lock into the C sharp code." A lock in the code works inside one process. We have eight processes, maybe on eight machines, and they don't see each other's locks. The place that all of them share is the database.

### Follow-up

The numbers are right now. But on a festival evening, all eight workers stand in line for this one row, and the queue grows. What is your next step?

### Follow-up answer

First, fewer visits. Each worker adds up a hundred payments in memory and changes the row once, in the same transaction as the payments. That is often enough. If not, I split the total into eight rows. Each worker takes one, and the screen adds them up. Reading gets a little more expensive, so I do this only for the big shop.

## Q5 · Because of a bug, six thousand payments are in the dead-letter queue. After the repair, a colleague sends all of them again, with the same message numbers. The tool says "sent", but the total doesn't move. Where are they, and how do you repeat it safely?

seconds: 150

### Points

- Duplicate detection knows the message numbers and drops them silently
- Checks if the originals are still in the dead-letter queue
- Sends with a new message number, the event number stays
- The unique key in the database still prevents double counting
- Ten first, then slowly, and compares the total

### Good answer

I think the queue has duplicate detection switched on. It remembers message numbers for a time, up to seven days. The colleague sends the same numbers again. Service Bus thinks, "I know this one," and drops it. For the sender, everything looks fine. So "sent" doesn't mean "arrived".

First question: are the originals still in the dead-letter queue? If the tool has deleted them, I must rebuild the events from the payment table.

Then I repeat it in a better way. Each message gets a new message number for this run. Inside the message, the event number of the payment stays the same. So Service Bus lets it in. And if a payment was already counted, the unique key in our database stops it.

I start with ten and compare their shops. If the totals are right, I send the rest, perhaps twenty a second. Six thousand are done after five minutes, and the database doesn't suffer.

At the end, I compare the payments with the total.

### Many people say

"We switch off duplicate detection and send again." On an existing queue, this setting can't be switched off. We would need a new queue, without this protection, only because of our own tool. There are two different numbers with two jobs, and we only have to use them correctly.

### Follow-up

Another colleague says, "Forget the messages. We empty the table of totals and calculate it again from all payments, now, during the day." Is this easier?

### Follow-up answer

The idea is good, but not on the live table. For some minutes, everybody would see zero. I build a second table next to it, calculate all totals there, and add the payments that arrive in the meantime. When both sides agree, I switch the name. For six thousand payments, the replay is quicker. For a mistake in the calculation itself, the rebuild is better.

## Tips

- For each repair, ask aloud: what happens if this runs twice?
- Say how old a number may be before you choose a tool.
- "No error in the log" is a hint. Think of lost changes and silent drops.
