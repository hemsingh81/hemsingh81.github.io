---
title: Streaming cheat sheet · As long as a red light
track: Streaming Data from Zero
date: 2026-12-29
summary: The twelve chapters on one page. Look for what somebody says, and find what you need beside it. One box gets four answers from four windows, and silence means something else in nine places. You also find queries that you can copy, the limits in Azure, six steps for a stream that stands still, and ten mistakes that make no noise.
---

"What's a partition again?" asks Sonu.

Asha is sitting beside him in the ice van, with Rahul's notebook on her knees. She looks for the page. She finds it. She takes a breath. And then the light turns green, and behind them, somebody blows the horn.

This page is what she wrote after the third red light.

## Learning objectives

After reading this page, you'll be able to:

- Find the right idea for a problem in less than a minute.
- Say what four windows answer about the same ten minutes, and what silence can mean.
- Find the station at which a stream has lost something.
- Bring a job that stands still back to work, in six steps.

## In short

Use this page in three situations:

- **At work:** somebody says a sentence, and you want to know which idea belongs to it.
- **When something is late or missing:** go to the card *Where do I look first?*
- **Before an interview:** read only the headings, and say aloud what you'd answer. Then look.

The chapters explain. This page only reminds you. Nearly every card has a link to the place where the story and the reasons are.

If streams are new for you, don't begin here. Begin with [the shelf and its map](#st-story).

> [!NOTE]
> The company and its people are invented. "Too warm" means above minus 10 degrees here, and a call comes after five warm readings in a row. Both numbers were made up for this story. They aren't rules for food.

## Wednesday, one o'clock: three red lights

It's Wednesday, 8 July 2026. After two days of rain, the sun is back, and forty carts want ice. Rahul has a free day until this evening. It's Asha's first real day in the office, and Kiran has sent her straight out again.

> **Kiran:** "In the office, you learn how the pages look. In the van, you learn who they're for."

Sonu has small eyes today. Last night, he only wanted to read the first chapter. Then he wanted to know how it goes on. At chapter 3, it was getting light outside.

Now he has questions, but he's driving. He only asks when the van is standing. At the bus station, the light stays red for ninety seconds. He's counted.

- **First red light.** "What's a partition again?" You know how that ended.
- **Second red light.** "Why isn't the hour over at four o'clock?" Asha says: "Well, that depends." Green.
- **Third red light.** He asks nothing. He only looks at the notebook, and then at the light.

> **Sonu:** "It's a good book. But it's written for somebody who's sitting."

Asha takes an old ice list and turns it over. The back is empty. She doesn't begin with the letter A, like a dictionary. She begins with the sentences that people say in Rahul's notebook. And she makes one rule for herself: **a card has to be finished before the light turns green.**

## What have you just heard?

Look for the sentence. Beside it stands the idea that helps:

| Somebody says | You need | Chapter |
|---|---|---|
| "The report was right. But it came in the morning!" | A stream, if somebody can still act | [1](#st-first-stream/h-batch-small-batches-or-a-stream) |
| "It rings all the time, and it's never anything." | A rule with a memory: five in a row | [1](#st-first-stream/h-five-in-a-row) |
| "For Wednesday evening, we'll never know." | A log with its own place | [2](#st-log/h-the-log-must-live-somewhere-else) |
| "This reading is from the year 2000." | Two times from the sender, and a repair | [3](#st-time/h-three-times-instead-of-one) |
| "Ten minutes? The table says five." | Another window | [4](#st-windows/h-which-window-for-which-question) |
| "At four it said 3, and at five past four it says 15." | A rule for late events | [5](#st-late/h-after-the-last-moment) |
| "An hour with eighty-two minutes?" | A name for each event | [6](#st-memory/h-what-makes-two-readings-the-same) |
| "Why are you calling me? I'm at a wedding!" | A fresh copy of the table | [7](#st-joins/h-ask-each-time-or-keep-a-copy) |
| "I've pressed the button. Did nobody see it?" | A join with a time limit, and a number for each pair | [7](#st-joins/h-two-alarms-and-one-answer) |
| "It says *Running*. So why is nothing coming?" | The delay, and the lines that don't fit | [8](#st-stream-analytics/h-is-it-running-or-is-it-working) |
| "But I can see it on the screen!" | The changes, and not only the table | [9](#st-cdc/h-what-the-question-can-t-see) |
| "Everybody takes Flink." | Five questions first | [10](#st-engines/h-first-measure-the-lane) |
| "The same call, twice." | A number that stays the same on each try | [11](#st-restart/h-what-you-can-t-take-back) |
| "It's only just turned red!" | The age of the number, for each partition | [12](#st-busy/h-how-late-is-late) |

> **Sonu:** "The one with the wedding, that was Lata. I had to laugh."
>
> **Asha:** "Did *she* laugh?"
>
> **Sonu:** "A week later."

## A report, small batches, or a stream?

Ask one question: **who can still do something, and until when?**

| Until when? | Take | Example |
|---|---|---|
| Tomorrow, or nobody has to act | A report, once a night | Pay, sugar for the month |
| In 15 minutes or more | Small batches | More kulfi for the afternoon |
| In a few minutes or seconds | A stream | A box is getting warm |

A stream is more work than a report. It always runs, somebody has to watch it, and events come late, twice or not at all. So take the report if it's enough.

More: [What a stream costs you](#st-first-stream/h-what-a-stream-costs-you).

## The log on one card

A log is a book for events. You write only at the end, and reading deletes nothing. The same things have different names:

| In the milk book | Event Hubs | Kafka |
|---|---|---|
| All the books together | Event hub | Topic |
| One book | Partition | Partition |
| The number of the line | Sequence number | Offset |
| A reader with a ribbon | Consumer group | Consumer group |
| The place of the ribbon | Checkpoint | Committed offset |
| How long it's kept | Retention time | Retention |

- **The order is only certain inside one partition.** So the key keeps together what belongs together, for example the number of the box.
- **A good key** fits the question, has many different values, and none of them has much more than the others.
- **First do the work, then move the bookmark.** After a crash, something may come twice. The other way round, something may be lost.
- **A new reader has to begin somewhere.** An alarm begins at the end. A report begins at the oldest line.
- **The log deletes by time.** It doesn't matter if anybody has read the line.
- **Test the program when it's behind.** With a wrong key, it only calculates wrongly when it has to catch up.

And when is it something else? *Bring ice to cart 12* belongs in a queue: one driver does it, and then it's gone. *Who has cart 12 today?* belongs in a table.

More: [The cart chooses the book](#st-log/h-the-cart-chooses-the-book).

## Which clock?

An event has three times. Say which one you mean:

| You want to know | Take | In Stream Analytics |
|---|---|---|
| When did it happen? How long was it warm? | Event time, from the sender | Your own field, with `TIMESTAMP BY` |
| Who hasn't sent anything for ten minutes? | Arrival time, from the log | `EventEnqueuedUtcTime` |
| Is my program quick enough? | Processing time, beside the arrival time | `EventProcessedUtcTime` |

If the clock of a sender may be wrong, let it write *two* times: measured at, and sent at. Both have the same mistake, so the time between them is right:

```text
happened at  =  arrived at  -  (sent at  -  measured at)
```

Is the part in the brackets less than zero, or more than a day? Then don't believe it, and take the arrival time.

You can often see what's wrong with a clock:

- **1970 or 2000:** it was never set.
- **Exactly five and a half hours, or full hours:** the time zone is wrong. A `Z` at the end means world time.
- **A few seconds, and more every week:** it drifts.

Store all times in UTC, and show them in the time of the reader. Repair a time only once, in one place, and keep the original.

More: [Which clock answers which question?](#st-time/h-which-clock-answers-which-question)

## One box, four answers

This is Usha's box on a Friday in May. It's too warm from 13:55 to 14:04, so for ten readings, one a minute. Four windows look at the same ten minutes. Only the warm readings are counted, and each cart is counted alone. The hours are full hours in Jaipur, as in Rahul's Python program:

| Window | In the brackets | It says about Usha |
|---|---|---|
| Tumbling: side by side | `minute, 60` | 5 minutes before two, and 5 after two. Nothing special |
| Hopping: they overlap | `minute, 60, 10` | 10 in the worst hour. But if you add up all the results, you get 60 |
| Sliding: the last ten minutes | `minute, 10` | With the rule *eight warm minutes within ten*, it speaks at 14:02 |
| Session: until there's a pause | `minute, 2, 60` | One piece, from 13:55 to 14:04: 10 minutes |

In the query, you write the name and the brackets together: `TumblingWindow(minute, 60)`. The last number of the session is the longest time that it may last.

All four are right. They only answer different questions:

- **How many in each hour?** Tumbling. Each event counts exactly once.
- **How is it at the moment?** Hopping. Never add these results together.
- **Tell me when it gets bad.** Sliding.
- **How long did it last?** Session. You choose the pause that ends it. The answer only comes after this pause, so don't use it for an alarm.

Three traps at the border:

- In Rahul's Python program, in Flink and in Spark, a reading at exactly 14:00 belongs to the new hour. In Stream Analytics, it belongs to the **old** one.
- An hour in the cloud begins at a full hour in world time. In India, that's half past. There, Usha would get 10 in one hour, and somebody else would be cut in two.
- Counts and sums can be added up later. Averages can't. Keep the sum and the number.

More: [Which window for which question?](#st-windows/h-which-window-for-which-question)

## How long do I wait?

A program never knows if everything is there. It only decides not to wait any longer. This decision is called a **watermark**: the newest time so far, minus your patience. It never goes back.

| The question | Wait | What comes after that |
|---|---|---|
| Is a box getting warm now? | Not at all | Drop it |
| Who gets ice at four? | Not at all, but show who's missing | Call the van, if it changes something |
| How warm was it today? | A minute or two | Replace the line |
| What did we lose this week? | Until the next morning | Calculate everything again |

- **Four things can happen to an event that's too late:** drop it, give it a newer time, correct the result, or put it aside. Always count it.
- **A correction replaces the old line.** It's never added to it. So the line needs a key, for example the cart and the hour.
- **Give each sender its own time.** Then only its own result waits, and not the whole list.
- **Look at who is late.** It's nearly always the same few, and if you drop them, you always drop the same people.

> **Sonu:** "So at four, the hour is over on the clock. But not for Babu."
>
> **Asha:** "You've got it. And it's still red!"

More: [Each cart has its own hour](#st-late/h-each-cart-has-its-own-hour).

## What does it have to remember?

What a program keeps between two events is called **state**. Ask for its size before you build:

| The question | It must keep | With 40 carts |
|---|---|---|
| Is this reading too warm? | Nothing | 0 |
| Five warm ones in a row? | One counter for each cart | 40 |
| How warm is each box now? | The last value | 40 |
| Has this reading been here before? | A name for each reading | 24,000 more every day |

- **Each memory needs a limit.** Too short: duplicates get through, and there's no error. No limit: one day, the memory is full.
- **Don't take a nice number.** Ask how late a copy can still come. Babu's readings were up to 55 minutes old, so ten minutes didn't help.
- **The name comes from where it happens.** Cart and *measured at* is a good name. Cart and temperature isn't.
- **If each sender sends in the right order**, the last time of each cart is enough.
- **Best of all:** a table with a key. A second copy does no harm there, and the program has to remember nothing.

More: [When may it forget?](#st-memory/h-when-may-it-forget)

## When two things meet

| What meets? | You need | Take care |
|---|---|---|
| An event and a table | A copy of the table, with a refresh | The copy gets old. Filter first, and look up later |
| An old event and a table | `valid_from` and `valid_to` | Take the line that was true *then* |
| An event and another event | A time limit, and a number that both carry | The same cart and nearly the same time only guesses |
| An event, and something that doesn't come | `LEFT JOIN`, a time limit, and `IS NULL` | Late news needs a little more patience |

More: [Something that doesn't come](#st-joins/h-something-that-doesn-t-come).

## Queries that you can copy

These four are for Stream Analytics. The input is called `readings_repaired`, and in it, the wrong clocks are already corrected. We checked the queries with the documentation, but we didn't run them in Azure.

**How many warm minutes in each half hour?** Each cart has its own clock here. The job also needs two settings: a late arrival of two hours, and *Drop* for events that come even later.

```sql
SELECT
    cart,
    System.Timestamp() AS window_end,
    COUNT(*) AS readings,
    SUM(CASE WHEN temp > -10 THEN 1 ELSE 0 END) AS warm_minutes
INTO half_hours
FROM readings_repaired
    TIMESTAMP BY happened_at OVER cart, PartitionId
    PARTITION BY PartitionId
GROUP BY cart, PartitionId, TumblingWindow(minute, 30)
```

Always write the number of readings beside the result. With 30, it looks complete. With 15, something is missing. With 45, there are too many: late readings or second copies were counted in the wrong half hour.

**When does it begin to get warm?** `LAG` looks at the reading before this one:

```sql
SELECT cart, temp, System.Timestamp() AS since
INTO warnings
FROM readings_repaired TIMESTAMP BY happened_at
WHERE temp > -10
  AND LAG(temp, 1, -20.0) OVER (PARTITION BY cart LIMIT DURATION(minute, 5)) <= -10
```

`-20.0` is the default value. It means: if there's nothing before this reading, act as if it was cold. Without it, a box that's warm from its first reading is never reported.

**Who had this cart at that time?** Put this into the query with the readings `r`:

```sql
LEFT JOIN sellers s
  ON  r.cart = s.cart
  AND r.happened_at >= s.valid_from
  AND r.happened_at <  s.valid_to
```

In the line that's true today, `valid_to` must not be empty. Put in a date that's far away, like the year 9999. Otherwise, today's sellers disappear, and there's no error.

**Who hasn't answered within ten minutes?**

```sql
SELECT a.alarm_id, a.cart, a.sent_at
INTO call_kiran
FROM alarms a TIMESTAMP BY sent_at
LEFT JOIN replies r TIMESTAMP BY pressed_at
  ON  a.cart = r.cart
  AND a.alarm_id = r.alarm_id
  AND DATEDIFF(second, a, r) BETWEEN 0 AND 600
WHERE r.alarm_id IS NULL
```

Let a new job run beside the old one first. It writes into a table, and it calls nobody.

The rule with *five in a row* is longer. It's in [chapter 8](#st-stream-analytics/h-the-rule-read-aloud), together with [four test cases](#st-stream-analytics/h-four-boxes-on-paper).

## Which engine?

First measure, and only then look at tools. How many events a second, how late may it be, what must it remember, what's already there, and who gets up at night?

```mermaid
flowchart TB
  A{"Must somebody act<br/>within minutes?"} -->|"no"| B["Report or<br/>small batches"]
  A -->|"yes"| C{"Must it<br/>remember?"}
  C -->|"no"| D["Functions"]
  C -->|"yes"| E{"Is SQL enough,<br/>7 days back?"}
  E -->|"yes"| F["Stream Analytics"]
  E -->|"no"| G["Flink or Spark"]
```

- **Your company already lives in Fabric?** Then *Eventstream* can take the place of Stream Analytics. It speaks the same SQL.
- **Spark** works in small groups. It's good for a lot of data in a lake, and it can also start once a night and then switch itself off.
- **Flink** takes the events one by one. It's good for rules with several steps. But somebody has to look after it, or you pay a company for that.

Forty carts send less than one event a second. Rajesh's dream of 400 carts would be about seven. **Most streams are small.** So cross out what doesn't fit, and from what's left, take the one that needs the least care.

And ask one more thing before you begin: what happens to the memory when the rule changes?

More: [All of them side by side](#st-engines/h-all-of-them-side-by-side).

## When a table changes

A table only knows *now*. The database writes each change into its own log first, and **change data capture** (CDC) reads it there.

| `op` in Debezium | It means | Before | After |
|---|---|---|---|
| `r` | It was in the first photo | empty | the row |
| `c` | A new row | empty | the row |
| `u` | A changed row | the old row | the new row |
| `d` | The row is gone | the old row | empty |

- **First the photo, then the changes.** The changes alone don't know what was there before.
- **To build a copy:** is there an *after*? Write it. Is there none? Take the row out.
- **Send the new value, and not the difference.** Then a second copy does no harm.
- **Don't write to two places, one after the other.** One day, one of them will be missing.
- **Choose the columns.** Everything else in the row travels, too, also a private note.
- **A change says what happened, and not why.** If somebody needs the reason, the program has to write its own event.

More: [What the question can't see](#st-cdc/h-what-the-question-can-t-see).

## After a crash

A crash takes away the place and the memory. What the program has already done stays in the world.

| The order | If the light goes out in between | The name |
|---|---|---|
| First do it, then write it down | It's done twice | At least once |
| First write it down, then do it | It's never done | At most once |

*Exactly once* means the **result**: it looks as if each event had counted one single time. There are three ways to get there:

1. **A key in the table.** The second copy finds its place taken. This is the simplest way.
2. **One transaction** for the result and the bookmark. Both count, or none of them.
3. **Prepare first, confirm later.** It takes longer, and the reader has to wait for the confirmation.

For a call, a letter or a payment, a key in your own table isn't enough. Send a number along, and use the same number on each try. Then the other side notices the second copy, as long as it still remembers the number.

- **The place and the memory belong in the same photo.** If only the place is saved, the program begins to count at zero, and there's no error.
- **A broken line isn't tried forever.** After the third time, put it aside, let the others through, and tell somebody.
- **In Stream Analytics, you choose between two words.** *Retry* makes all the other lines wait. *Drop* loses this one line. For alarms, take *Drop*, and an alert that tells you about it.
- **Test it on purpose.** Stop the program after each step, start it again, and compare.

More: [Three ways to a right result](#st-restart/h-three-ways-to-a-right-result).

## When it falls behind

Lag has two units. The lines say how much is waiting. The minutes say how old your answer is. For people, the minutes count.

First do this sum, for the fullest partition, and not for all of them together:

```text
time to catch up  =  waiting  /  (what it can do  -  what comes in)
```

At the cricket final, 6,048 lines were waiting. 192 came in every minute, and the reader could do 120. So the queue only grew. Now let the boxes send less, so that only 42 come in. Then 78 are left over in each minute, and 6,048 / 78 is about 78 minutes.

Then try these, in this order:

1. **Do less for each line.** One write for a hundred lines, and not a hundred writes.
2. **Spread the work.** Take a finer key. More partitions don't divide a single key.
3. **Turn something up.** More readers than partitions have nothing to do. And afterwards, turn it down again.

If it still isn't enough, you have to choose. Decide it before the evening:

| Answer | It fits | Its danger |
|---|---|---|
| Wait | Inside a program, or if the sender can wait | At the beginning, there may be a person who can't |
| Keep | Payments, orders, night reports | The pile gets old, and the log has an end |
| Throw away | Pages that only show the newest value | You must know what you may lose |

More: [How long does it take to catch up?](#st-busy/h-how-long-does-it-take-to-catch-up)

## Silence, in nine places

> **Sonu:** "Why is this one so long?"
>
> **Asha:** "Because it was the hardest one. For everything else, there's an event."

If nothing comes, it can be the best news of the day, or the worst. A stream can't tell you by itself:

| What you notice | What it can mean | How you find out |
|---|---|---|
| No alarm comes | The program is off | A heartbeat: a test event that has to arrive |
| A cart sends nothing | No signal, an empty battery, or the seller has gone home | A second rule: nothing for ten minutes, so say *I can't see cart 27* |
| A cart isn't in the table | Nothing came from it, so it has no line. It isn't a zero | A list of all the carts beside it |
| Nobody has pressed the button | Nobody saw the message | `LEFT JOIN` with a time limit |
| A row doesn't answer | Somebody has deleted it | Read the changes |
| The last hour doesn't close | No newer event comes, so the watermark waits | A limit by the clock |
| `LAG` finds nothing before | The rule says neither yes nor no, and nobody is called | Give it a default value, for example `-20.0` |
| A call gets no answer | It may have arrived, and only the answer got lost | Ask again, with the same number |
| Nobody complains about a job | Nobody uses it, and it still costs money | Once a month: what's running, and for whom? |

One tile once said *40 of 40*, in green. There were 41 carts, and Shyam was missing. So don't count how many are there. Ask **who** is missing.

More: [How do you know that nobody is missing?](#st-interview-tier1/h-q15-you-have-forty-devices-how-do-you-know-that-nobody-is-missing)

## Where do I look first?

Something came too late, or not at all. Don't search from the beginning to the end. Look into the log, because it's in the middle:

```mermaid
flowchart TB
  A{"In the log, at once,<br/>with the right time?"} -->|"no"| B["Sender or signal"]
  A -->|"yes"| C{"Is the job<br/>behind?"}
  C -->|"yes"| D["Lag"]
  C -->|"no"| E{"Is there<br/>a result?"}
  E -->|"no"| F["The rule"]
  E -->|"yes"| G["Message"]
```

- **Sender or signal:** look at the two clocks, the battery, and the place without a signal.
- **Lag:** does one line not fit, and does the job try it again and again? If not, look at each partition alone. Is one of them much fuller than the others?
- **The rule:** play this one day once more, and look at the window, the late limit and the memory.
- **Message:** did it go to the right person? Did they see it? Did they still have time?

More: [Six stations](#st-story/h-six-stations-between-it-happens-and-somebody-helps).

## The page on the door

At ten past two, the van is back in the yard for more ice. Asha wants to copy the page from the door under the stairs, because it belongs on the sheet, too. Yesterday, she wrote line 6 herself, without a name. Now she reads the lines above it.

> **Asha:** "Line 3. *No readings are coming in. Call Rahul.*"
>
> **Kiran:** "Is he in there *again?*"

So line 3 gets a new end as well. This is the page now, for the alarm job and for the screens in the shops:

| | If something stands still |
|---|---|
| 1 | Open the job. *Stopped* or *Failed*: **Start**, *When last stopped*. *Degraded*: wait five minutes, it often repairs itself |
| 2 | Look at *Data Conversion Errors*. Not zero? Then one line doesn't fit. Is the *Error policy* on *Retry*? Do line 4, and take *Drop*. The resource log says which cart it was, and which word. That can wait until tomorrow |
| 3 | Look at *Input Events*. Zero, although the carts are outside? Then look into the first event hub, `readings`. **Something arrives there:** the job that repairs the times stands still. Start that one, *When last stopped*. **Nothing arrives there:** the carts can't reach us. Call the maker of the senders |
| 4 | To change something: **Stop**, change it, **Start**, *When last stopped* |
| 5 | As long as it stands still, write to all the sellers: *Look into your box yourselves* |
| 6 | The screens are old? Look at Debezium. Is it off? **First ask: since when?** Less than three days: start it. It knows its place. More than three days: make a new, empty event hub, and write its name into Debezium and into the screens. Delete the bookmark, empty the screens, and only then start it. It takes a new photo |

Take care with *Start*: *Now* leaves a hole, and *Custom*, with a time in the past, gives old results once more.

More: [From when should it read?](#st-stream-analytics/h-from-when-should-it-read)

## Numbers that you look up again and again

They were checked in December 2026. Limits change, so look into the documentation before you plan with them:

| What | How much |
|---|---|
| Event Hubs Standard keeps events for | 1 hour, if you don't change it |
| Event Hubs keeps events for at most | Basic 1 day, Standard 7 days, Premium 90 days |
| Consumer groups for each event hub | Basic 1, Standard 20, Premium 100 |
| Partitions in Standard | Up to 32 for each event hub |
| One partition in Standard | About 1 MB a second in, and 2 MB out |
| One throughput unit | 1 MB or 1,000 events a second in, 2 MB or 4,096 events out |
| Stream Analytics, late arrival | 5 seconds, if you don't change it. At most 20 days |
| Stream Analytics, out of order | 0 seconds, if you don't change it |
| Stream Analytics, events from the future | Up to 5 minutes. You can't change it |
| Stream Analytics, the longest window | 7 days |
| Stream Analytics, memory of the job | More than 80 percent for some time is too much |
| CDC in Azure SQL keeps changes for | 3 days, if you don't change it |
| Service Bus remembers a `MessageId` for | Nothing, if you don't switch it on when you make the queue. Then 10 minutes, at most 7 days |

The most dangerous ones are those with *if you don't change it*. Nobody has chosen them, but your job uses them.

## Ten mistakes without a message

There's no error here. Everything is green, and it's wrong:

| You see | Probably | Do this |
|---|---|---|
| A good number, and somebody on the phone says no | The number is old | Write the time beside it |
| More readings than minutes in an hour | Something came twice, or late readings got a newer time | Count the readings, too. Give each one a name |
| A part of the day is on the next day | The wrong time zone | Look for `Z` and `+05:30` |
| Two small times, one before and one after the full hour | The border has cut one big time in two | A session window |
| 60 warm minutes, and it was only 10 | Somebody added up windows that overlap | Tumbling, if you want to add |
| The same cart always looks too good | Its late readings are dropped | Count what's dropped, for each sender |
| The wrong person beside an old event | The table of today | `valid_from` and `valid_to` |
| Something is still on the screen, and it's gone | A question can't see a deleted row | Read the changes |
| After a restart, the alarm comes later | The memory wasn't saved with the place | One photo for both |
| There are enough readers, and it's still late | One key has nearly everything | Look at the fullest partition |

What helps against all ten? One day that you know by heart. Play it through after each change. And ask somebody who was there.

## The label with an empty line

At ten to three, the van stops at the cinema. Lata is in the shade with cart 31, and on Asha's phone, her box is at -16.4, one minute old. Nobody has called them.

On the mirror of the van, a round thing is hanging. It's the torn rubber ring from the shelf.

> **Asha:** "Kiran is looking for that."
>
> **Sonu:** "I only wanted to know what a tear feels like."

He puts his ice into the box. Then he runs his finger along the edge of the lid, once around, and quite slowly. He stops. He goes back a little. There's a tear, not even as long as a fingernail.

> **Lata:** "But it's cold!"
>
> **Sonu:** "Yes. *Still.*"

There's a new ring in the van. It takes him four minutes. Then Asha takes a label out of her bag, because since yesterday, she always has some with her. In the lower line, *we knew it*, she writes: *Wed, 14:50*. Then she looks at the upper line, *it happened*, for a long time.

> **Asha:** "What do I write there?"
>
> **Sonu:** "Nothing. It hasn't happened."

On the labels of the shelf, the second time is always later than the first one. Once, it even says *never*. This is the first label on which the upper line is empty. No program has done that, and no window. A driver had read chapter 1.

So here are the six questions for the end of the day. None of them needs a query:

1. Who can still do something, and until when?
2. How old is this number, and can everybody see that?
3. What does silence mean here?
4. What happens if it comes twice?
5. What happens if I'm not there?
6. **Who knew it already, and has anybody asked them?**

## Check your understanding

**1. A box was warm for ten minutes in one go. Your table says 5 for one hour, and 5 for the next one. What has happened, and which window shows the truth?**

<details><summary>Show answer</summary>

A tumbling window has cut the ten minutes in two, at the full hour. A session window lasts until there's a pause. It shows one piece of ten minutes.

</details>

**2. 6,048 lines are waiting. A colleague doubles the number of partitions, but all the lines have the same key. What changes?**

<details><summary>Show answer</summary>

Nearly nothing. One key always goes into one partition, so one reader still has all this work. Do less for each line first, or take a finer key.

</details>

**3. Your program crashes, starts again, and calls somebody for the second time. The table has a key, and there, everything is right. Why didn't the key help with the call?**

<details><summary>Show answer</summary>

A key only protects the table. A phone has no key. Send a number along with the call, and use the same number on each try. Then the phone service can notice the second copy.

</details>

**4. It's a quiet afternoon. There's no alarm, and all is green. What do you need so that you can believe it?**

<details><summary>Show answer</summary>

A heartbeat: a test event that goes through the whole way and has to arrive. You also need a list of all the senders, with the time when each one was last heard. Without them, quiet and dead look the same.

</details>

## Key takeaways

The next name on the ice list is Babu. But his box is at -17.2, and he isn't standing under the bridge.

He's standing beside the road, in a clean shirt, with a paper cone in his hand. He's looking at a red light. It isn't a light for cars. Behind the fence, there are the rails, and there stands a train, long and blue, and it's waiting.

> **Babu:** "Every afternoon! For five months, I've stood up there at the bridge and wondered where she is. And she was *here*. Three minutes away from me."

At the very front, the small window is open. Between the window and Babu, there's the fence, and a ditch full of rain. The kulfi can't get across.

> **His daughter:** "Then eat it yourself! I want to see that!"

So he eats it. It's the one with pistachio. She tells him about a new uniform, and about a cow on the rails. He tells her about Asha and the label. They usually have one minute. Today, they've got eleven.

Sonu has switched off the engine. Asha looks at the page on her phone. It's all green, and each number has its time.

> **Sonu:** "I've got ice in the back."
>
> **Asha:** "Who needs it, and until when?"
>
> **Sonu:** *(looks at the list)* "Nobody. Not before four."

Then the rails hum, and the other train comes. That's the one she always has to wait for, because there's only one track. It rolls past, quite slowly. And at the fifth window, somebody is sitting whom they all know.

Asha waves. Babu waves with the empty stick. Sonu blows the horn.

Rahul doesn't wave. His head is leaning on the glass, and his mouth is a little open. He's asleep.

> **Asha:** "Shall I call him? He's missing all this!"
>
> **Sonu:** "Can he still do something about it?"
>
> **Asha:** "No."
>
> **Sonu:** "Then a report is enough. Tomorrow morning at six."

The light turns green. Two short whistles.

> **Asha:** "Where does it go, your daughter's train?"
>
> **Babu:** "To the end. And then back again. I've asked her." He folds the paper cone, very small, and puts it into his shirt pocket. "Today, I had time."

- Look for the sentence that you've heard, and not for the name of the tool.
- First ask who can still do something, and until when. Perhaps a report is enough.
- Each number needs its age, and each result needs the number of its readings.
- Silence isn't an answer. Ask who's missing.
- Somebody nearly always knew it. Ask them, and leave yourself a little time for the answer.

## Next steps

- Write your own sheet, without looking. Then compare it with this page. What's missing is your next chapter.
- Not sure where to begin? [The map of the twelve chapters](#st-story/h-the-map-of-the-twelve-chapters) shows what comes before what.
- Practise the two hardest topics: [late events](#labs/lab-st-late) and [what comes twice](#labs/lab-st-memory).
- Say it aloud: [eighteen interview questions](#st-interview-tier1) about logs, clocks and windows, and [eighteen more](#st-interview-tier2) about joins, engines and crashes.
- Do you want to know what comes after one stream? [Streaming with Delta tables](#de-delta-streaming) brings the events into a data platform.

## Sources

- Microsoft Learn: [Windowing functions in Stream Analytics](https://learn.microsoft.com/en-us/stream-analytics-query/windowing-azure-stream-analytics)
- Microsoft Learn: [Time handling in Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-time-handling)
- Microsoft Learn: [Quotas and limits of Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas)
- Microsoft Learn: [Change data capture in Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/change-data-capture-overview)
- Microsoft Learn: [Duplicate detection in Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- Debezium: [Connector for SQL Server](https://debezium.io/documentation/reference/stable/connectors/sqlserver.html)
