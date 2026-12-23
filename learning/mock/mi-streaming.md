---
title: Numbers that are still moving
topic: Data
level: Architect
minutes: 25
interviewer: Sandeep
role: Head of data
read: de-delta-streaming, sd-data-pipelines, messaging-kafka
summary: Decide if you need a stream at all, close open windows, repeat a week of events, and find out why totals stop.
---

## Intro

Good morning, I am Sandeep, and I am responsible for data in our group. Streaming sounds wonderful in every presentation. Then we run it for a year, and we learn what it asks from us. I have five short stories for you. In some of them, all lights were green.

## Q1 · We get a meter reading from each house every fifteen minutes. A team wants a streaming platform for it, because "this is live data". What must they tell you, so that you agree?

seconds: 120

### Points

- Which decision becomes better when the number is newer
- Data that arrives constantly doesn't need constant processing
- A stream needs people who look after it at night
- Small batches every fifteen minutes may be enough
- A stream engine can also run like a batch, on a schedule
- Says yes when somebody or something reacts in seconds

### Good answer

They must tell me who does something with the number, and how quickly.

How the data arrives is not important. What counts is how it is used. If the readings are for the monthly bill, once a day is enough. If a planner looks at them each morning, once an hour is more than enough. If the network must switch off a line in ten seconds, then I need a stream. And fifteen-minute readings are too slow for that anyway.

A stream has a price that isn't in the presentation. It runs day and night. When it stops at three, somebody must wake up. A failed batch can often wait until seven.

There is a middle way that many people don't know. I can write the job with a streaming engine, so it remembers what it has already read. But I start it only every fifteen minutes, and it stops again. If we need seconds one day, I change the schedule and not the whole job.

### Many people say

"The data comes all the time, so we need streaming." This mixes two things: how the data arrives and how fast somebody must react. Letters also arrive every day, and still many offices open them once in the morning.

### Follow-up

A year later, the network team wants to warn a house in ten seconds when the voltage is dangerous. What changes?

### Follow-up answer

Now there is a real reason, so I build a stream, but only for this warning. It needs other data, too, because one reading every fifteen minutes is too rare. The meter must send an alarm by itself. The billing stays as it is. Two needs, two speeds, and both save the same raw events.

## Q2 · Our online museum wants to know how long a visit lasts. There is no "goodbye" event. We say, a visit ends after thirty minutes without a click. How does a stream job calculate this?

seconds: 150

### Points

- Collects the clicks of each visitor in a session window
- Each new click makes the window longer by thirty minutes
- The result is final only after the quiet time
- It keeps all open visits in its memory, called state
- A late click can join two visits into one
- So the table behind it must accept corrections

### Good answer

The job uses a session window. This is a window without a fixed length. The first click opens it, and each new click of the same visitor moves the end, always to thirty minutes later. When thirty minutes pass without a click, the job closes the visit and writes the length.

It uses the time when the click happened, not when it arrived.

This has three effects, and I explain them to the museum before I build it.

First, the number is late by design. The job can't know that a visit is over until thirty minutes later.

Second, the job must remember every open visit. A million visitors means a million small notes in its state. This needs memory and a safe copy.

Third, results can change. Suppose we have two visits with a break of forty minutes. Now a late click from the middle of the break arrives. Then they are really one visit. So the table behind it must accept corrections, and not only new rows.

### Many people say

"I take the first and the last click of the day and subtract." Then a person who comes at nine and again at eight in the evening stays eleven hours. The break in the middle is the whole point of the question.

### Follow-up

Some browser pages send a small signal every minute, also when nobody is there. What happens to your visits?

### Follow-up answer

They never end. The window moves with each signal, the memory grows, and we never get a result for these visitors. So I don't count this signal as a click. And as a second protection I set a maximum, four hours for example. After that, the job closes the visit and marks it as "too long".

## Q3 · Our stream job had a mistake for seven days. The events are still in Kafka. We want to calculate the seven days again, while today's events keep coming in. How would you do it?

seconds: 150

### Points

- Checks first if Kafka still has all seven days
- Starts a second job with its own reading position
- Writes into a new table, not over the live one
- Switches off messages and calls to other systems
- Old events come at high speed, so "late" must be tested
- Compares, then moves the readers to the new table

### Good answer

I don't touch the live job. I start a second one beside it.

The second job has the repaired code and its own consumer group. So it has its own reading position. It begins seven days ago and writes into a new table. The dashboard still shows the old table, with a note.

Before I start, I look at three things. Does Kafka still have the first day? If events are kept for exactly seven days, the oldest ones disappear while I read. I make this time longer first.

Then the side effects. If the job also sends emails, the second one must not send them again for the last week.

And the speed. It reads a week in maybe two hours. One partition can be read much faster than another. In some engines, the events from the slow one then look late and are thrown away. So I check that no events were dropped.

When the new job has reached today, I compare both tables and move the dashboard.

### Many people say

"I set the reading position back seven days and restart the job." Then the live numbers stand still for hours, rows are written twice, and customers get old emails again. The way back is also gone, because the old table is changed.

### Follow-up

The job adds the customer's city from a table in the database. What is the problem with last week's events?

### Follow-up answer

The table shows the city of today, not of last week. If a customer moved on Friday, the second run gives a different result than the first, and that isn't the repaired mistake. I need a customer table with history, or its changes as events. Then the job can take the city that was valid then.

## Q4 · At two in the morning, our hourly totals stop appearing. Events still arrive, there is no error and no backlog. One thing is different: the shops of one country are closed, so one of twelve partitions is quiet. What is going on?

seconds: 150

### Points

- The totals wait for a sign that the hour is over
- This sign, the watermark, follows the time in the events
- In some engines, the slowest partition decides for all
- A quiet partition sends no newer time, so all wait
- Tells the job to ignore a partition after quiet time
- Adds an alert for the age of the last result

### Good answer

I think that all totals are waiting for the quiet partition.

The job counts by event time. To close the hour from one to two, it must believe that no more events from this hour will come. This belief is called a watermark, and it moves forward with the times in the events.

In an engine such as Flink, the job has one watermark for each partition, and the slowest one decides. Eleven partitions say, "it is ten past two". The quiet one still says, "it is five to two", because that was its last event. So the job doesn't close any hour, for any country.

The repair is a setting. If a partition is quiet for some minutes, the job may ignore it until it speaks again. Another way is a small "I am alive" event from each source, every minute.

Then I add the alert that was missing: how old is our newest total? The age of the result shows this problem in minutes.

### Many people say

"I would restart the job." After the restart, the job waits for the same quiet partition again. In the morning, the shops open, all totals appear at once, and the team thinks the restart helped. The next night, it happens again.

### Follow-up

You ignore the quiet partition. Then it was only a broken line, and its events from one o'clock arrive at three. What happens to them?

### Follow-up answer

The hour is already closed, so they are late. The job can still accept them for a while and send a corrected total, if the target allows updates. Those that are even later go to a separate place, and a batch job adds them the next day. So I choose the quiet time carefully. Shorter means more corrections.

## Q5 · We switched on "exactly-once" for our fraud alerts. Nothing comes twice any more. But now each alert arrives up to a minute later. The vendor says, "This is how it works." Is that true?

seconds: 150

### Points

- Yes: results become visible only when a checkpoint is finished
- With one checkpoint per minute, an alert waits up to a minute
- It is good for sums, but bad for quick alerts
- For alerts: send at once, accept a possible second one
- Gives each alert a stable id, so doubles are ignored
- Chooses per output, not for the whole platform

### Good answer

Yes, it is probably true, and our choice was wrong.

To make sure that nothing appears twice, an engine such as Flink works in blocks. It writes the results, but keeps them hidden. When it has saved its own state, at the checkpoint, it makes the block visible, all together. If it crashes before, the hidden block is thrown away and calculated again. If we save the state every minute, an alert can wait almost a minute.

For a daily total this is perfect. A minute doesn't matter, but a double amount does. For fraud it is the other way round. A minute is long, and a second copy of the same alert hurts nobody, if we recognise it.

So for the alerts, I switch to at-least-once, and they go out immediately. Each alert gets an id made from the payment and the rule. The receiver ignores an id that it knows already.

I could also save the state every five seconds. This helps, but it means more work for the job.

### Many people say

"Exactly-once is always the better setting, so we keep it and make the cluster faster." The alert isn't waiting for a processor. It is waiting for the next checkpoint. The strongest promise is not free, and here the price is time.

### Follow-up

Now a new output books money back to the customer when an alert is confirmed. Is at-least-once with an id still enough?

### Follow-up answer

Yes, if the receiver really checks the id. The booking system must save the id together with the booking, in one transaction, with a unique rule. Then a second message changes nothing. What I don't accept is a check only in memory, because after a restart it has forgotten everything, and that is exactly when doubles arrive.

## Tips

- Ask who reacts to the number, and how fast, before you say "stream".
- Say early which time you mean: when it happened, or when it arrived.
- For each stream, name one alert on the age of the newest result.
