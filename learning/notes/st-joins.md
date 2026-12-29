---
title: Ch 7 · The phone that rang at a wedding
track: Streaming Data from Zero
date: 2026-12-29
summary: An alarm finds the right cart and the wrong person. Learn how a stream asks a table, how two streams find each other, and how a program notices something that never comes. Told with a family photo, an empty battery, and a seller who is warm at a wedding.
---

One event alone often says very little. *Cart 31 is warm.* But who's standing there today? Has anybody answered? Did the ice get in? The rest is somewhere else: in a table, or in a second stream. After this page, you can put them together. You'll know how old a copy may be, and how long one event has to wait for another. And you can do something that sounds impossible: notice an event that never happened.

## Learning objectives

After reading this page, you'll be able to:

- Add names and numbers from a table to the events of a stream.
- Decide if a program should ask the table each time, or keep a copy.
- Choose the right version when a table has changed: the one of today, or the one of that moment.
- Join two streams, and say why this needs a time limit.
- Notice something that doesn't come, and say at what moment you can know it.
- Avoid pairs that don't belong together.
- Write these joins in Azure Stream Analytics.

## In short

A join puts two things side by side that belong together. In a stream, the question is always: *when?*

1. **A stream meets a table.** Each event takes what it needs from the table: a name, a phone number, a price.
2. **Asking the table each time is slow. A copy is quick, but it gets old.** So a copy needs a refresh.
3. **A table changes.** For an old event, you often need the old line, and not the line of today.
4. **A stream meets a stream.** One of the two always comes first, and it must wait. So the join needs a time limit.
5. **Something that doesn't come makes no line.** Only a clock can notice it. You find it with a `LEFT JOIN` and a limit.
6. **Pairs need a common name.** The same cart and nearly the same time isn't enough.

## Words you need

| Word | Simple meaning |
|---|---|
| Join | To put lines side by side that belong together |
| Enrich | To add something to an event that it doesn't know itself |
| Reference data | A table that changes rarely, and that you use to look things up |
| Lookup | One question to a table: what do you have for this key? |
| Refresh | To load a copy again, so that it isn't too old |
| Stream-table join | An event looks something up in a table |
| Stream-stream join | Two events from two streams find each other |
| Time limit of a join | How far apart the two events may be |
| `LEFT JOIN` | Everything from the left side stays, also without a partner |
| Correlation ID | A number that both events carry, so that they find each other |

## Thursday, noon: the wrong phone rings

It's Thursday, 4 June 2026, three minutes past twelve. Rahul has the phone at his ear, and he hears drums, and somebody who's calling "Closer! Everybody closer!"

> **Lata:** "Your program says that my box is getting warm. I'm at my cousin's wedding! I haven't *got* a box!"
>
> **Rahul:** "Cart 31. That's you."
>
> **Lata:** "Today, that's *Shyam*! He's got my cart! Kiran knows it, the cinema knows it, and even the man with the popcorn knows it!"

Behind her, the voice calls again. *One more step! And now all look here!*

> **Lata:** "I have to go. They're taking the picture."

Rahul still hears many people clapping. Then the line is dead.

> [!NOTE]
> In this story, a box is "too warm" above minus 10 degrees. This number was made up for this kulfi company. It isn't a rule for food.

Rahul looks at the alarm. Everything in it is right. The cart is right, the time is right, and the box is really getting warm. At one minute past twelve, the program sent it to a phone, as it does with every alarm since Monday. It's a message, and under it, there's a button: *Ice is in*. The same button is also on the first page of the app, for sellers who are quicker than the program. Under each cart, there's a spare bag of ice.

Kiran has already called Shyam. At nine minutes past twelve, his box is cold again. Nothing happened.

> **Rahul:** "Did you write it down anywhere, that he's got her cart?"

She turns her screen around. Of course she did, yesterday evening:

| cart | seller | phone |
|---|---|---|
| 23 | Babu | ends with 14 |
| 27 | nobody, stays in the yard | |
| 31 | **Shyam** | ends with 62 |

It's all there. It's correct, and it's in a table, in a real database. Rahul built that table himself.

So why did the program call Lata?

## A stream asks a table

In the stream, there's a line for each minute: *cart 31, minus 9.8 degrees, 12:01*. More isn't in it, and that's good. A sensor in a lid doesn't know who's standing beside it. It doesn't know a phone number, and it shouldn't.

So the program has to look it up. The event has a number, the cart. The table has the same number, and beside it, there's a name and a phone. **You put the two side by side where the number is the same.** That's a *join*, exactly as in SQL, and it's what makes a message out of a reading. People also say that the event is *enriched*.

```mermaid
flowchart LR
  E["Event Hubs"] --> J["Stream job"]
  J --> T[("Sellers table")]
  J --> P["Phone app"]
```

But one thing is different from SQL. There, both sides lie still. You ask once, you get an answer, and you're finished. Here, the stream never ends, and the table changes while you're reading.

**The two sides aren't equal.** An event moves the program: it comes in, it looks something up, and a result comes out. A new line in the table does nothing at all. It just waits there until the next event asks for it.

> [!TIP]
> How do you know which side is which? Ask one question: *does it happen, or is it true for a while?* "The box got warm" happens, at one moment. That's an event. It belongs in a stream. "Shyam sells from cart 31" is true until somebody changes it. That's a line in a table.

And now Rahul finds his mistake. It takes him less than a minute. When his program starts, it reads the table into its memory, because that's quicker. Forty lines. And then it never looks at the table again.

It was started on Monday morning.

**The program doesn't know the table. It knows a photo of the table.** And in this photo, Lata is standing beside cart 31.

## Ask each time, or keep a copy?

The first idea is always the same: then ask each time! For each reading, one question to the database: *who has this cart now?* The answer is always fresh. Rahul changes one line. There are forty readings a minute, so there are forty questions a minute. The database doesn't even notice.

At half past one, he wants to test it properly. As in chapter 2, he lets the whole Wednesday run through the program once more. 24,000 readings, in one go.

> **Kiran:** "My screen is frozen."

24,000 questions are standing in the queue of a small database, one behind the other. And in the middle of the queue, there's Kiran, who only wanted to write down that cart 12 needs a new wheel.

So asking each time has two problems. It's slow, because each event waits for an answer over the network. And the table suddenly has to be as strong as the stream. If the database has a break, the stream has one, too.

> **Kiran:** "Why does it ask for *every* reading? Most boxes are cold. For a cold box, I don't need a phone number."

She's right again. **First filter, then look up.** On a normal day, there are perhaps ten alarms. That's ten questions instead of 24,000.

And there's the other way. Keep the copy, but don't let it get old. The program loads the forty lines again every minute. Then it's quick, and the copy is never older than one minute. How often does this table change? Kiran does it once a day, in the evening. So one minute is more than enough.

| | Ask each time | A copy with a refresh | The changes as a stream |
|---|---|---|---|
| How old is the answer? | Fresh | As old as the last refresh | A few seconds |
| Load on the database | One question for each event | One question for each refresh | Very small |
| If the database has a break | The stream has one, too | It goes on, with the old copy | It goes on, with the old copy |
| Choose it when | There are few events, or the table is much too big for a copy | The table is small and changes rarely | The table is large, or it changes all the time |

The third way is a subject of its own. There, the database itself tells the stream about each change. That's chapter 9.

Look at the third line of the table. A copy also protects you. But the first line decides: **how old may the answer be?** For a phone number, a minute is fine. For *"is there still money on this account?"*, even a second can be too old. Then you have to ask.

At twenty past two, the program has a new line: *refresh every 60 seconds*. Rahul checks cart 31. *Shyam.* He leans back.

> [!WARNING]
> What if a cart isn't in the table? With a normal `JOIN`, an event without a partner disappears. There's no error. The box is warm, and nobody hears of it! Use a `LEFT JOIN`, so that the alarm stays, with an empty name. Send those with an empty name to a person. The same thing happens if the cart is a text on one side and a number on the other. Then no line fits at all. Read more about it in [Join two tables](#sql-joins).

## Forty minutes of nothing

At two minutes past three, cart 31 gets warm again. This time, everything works. The program finds the line in its copy, it finds the name, and it finds the right phone. *Shyam, your box is getting warm. Please put in the ice.* Sent at 15:02:00.

Rahul sees it on his screen and is happy.

At 15:41, one of Kiran's phones rings. It's a number that she doesn't know. It's the woman from the ticket window of the cinema. And then it's Shyam.

> **Shyam:** "I think you'd better come. It's all soup."

80 kulfis. A little boy had bought one, and it had run off the stick.

> **Kiran:** "But you got a message! At three!"
>
> **Shyam:** "On what? My battery has been empty since two."

At a quarter to four, he switches the box off. He should have looked himself, he says, every half hour, as they'd all agreed. But a film had just ended, and he'd been selling with both hands.

Kiran isn't angry with him. She puts the phone down very slowly. Then she looks at Rahul.

> **Kiran:** "Thirty-nine minutes. And nobody told me."
>
> **Rahul:** "The message was sent. Look: *sent*."
>
> **Kiran:** "I'm not asking what you've sent. I'm asking who's *answered*."
>
> **Rahul:** "I could look if the box gets cold again."
>
> **Kiran:** "Do that, too. But ice is slow. If somebody answers, I know after two minutes that somebody is *there*."

He opens the list of the answers. Each time somebody presses the button *Ice is in*, there's a line. Cart 5, ten past one, an answer after four minutes. Cart 8, an answer after three minutes. He looks for cart 31.

There's no line there. The list only has what happened. **Nobody writes down what doesn't happen.** No program was looking at this empty place, because an empty place doesn't send a message.

## Something that doesn't come

For all six chapters, Rahul has asked questions about things that arrive. Now he needs the opposite. *Tell me when nothing comes.*

It sounds impossible. A program for a stream wakes up when there's an event. If there's none, what should wake it up?

> **Rahul:** "How do *you* notice when somebody doesn't call back?"
>
> **Kiran:** "I look at the clock."

She says it without looking up. But that's the whole answer. If nothing comes, that alone says very little. If nothing comes *for ten minutes*, that says a lot. **You can't see something that's missing. You can only see that its time is over.**

So you need three things:

1. **Something that did happen**, and that makes you wait. Here, it's the alarm of 15:02.
2. **Something that you're waiting for.** Here, it's the answer from cart 31.
3. **A time when you stop waiting.** Here, it's ten minutes.

Without the first one, it doesn't work. If nobody was asked, nobody is late with an answer. Without the third one, you wait forever, and Kiran never hears of it.

Two streams now flow into one program: the alarms and the answers. The program puts them side by side:

```mermaid
sequenceDiagram
  participant A as Alarm stream
  participant J as Join job
  participant R as Reply stream
  participant K as Kiran's phone
  A->>J: 13:10, cart 5 is warm
  R->>J: 13:14, cart 5 has ice
  A->>J: 15:02, cart 31 is warm
  J->>K: 15:12, no reply from cart 31
```

For cart 5, the two events find each other, and all is well. For cart 31, there's an alarm on the left side, and on the right side, there's nothing. In SQL, you know this from the `LEFT JOIN`: the line on the left stays, and beside it, the fields are `NULL`. Here, it means: *nobody has answered.* It's the most important line of the whole day.

But look at the time of the last arrow. In SQL, the `NULL` is there at once, because the table is complete. In the stream, it can only come at 15:12. Before that, it wouldn't be the truth. At 15:03, nobody had answered either, and that was quite normal.

## How long do they wait for each other?

> **Kiran:** "And why ten minutes?"

This time, he's ready. He's looked it up. From Monday to Wednesday, there were 26 answers. The quickest one was pressed after two minutes, and the slowest after eight. Nobody has ever needed ten.

He's a little proud. She nods, and then she asks the next question.

> **Kiran:** "And if it's five?"

Then she'd get a call for everybody who has a long queue. And with sixty? Then she'd have heard of Shyam at two minutes past four, and by then he'd already called himself. It's the question from chapter 5 again: **who pays for the waiting, and who pays for the impatience?** One call too many costs Kiran half a minute. One call too late costs 80 kulfis. So it's ten.

This limit has a second job, and you don't see it. When two streams meet, one of the two events always comes first. The program has to keep it in its memory until the partner comes. *How long?* You know this question from chapter 6. If there's no limit, it has to keep every alarm and every answer forever, because the partner might still come. **So a join between two streams needs a time limit.** Without it, the memory grows every day.

With ten minutes, the program keeps the alarms and answers of the last ten minutes, and a little more for those that come late. That's nothing.

There's also a trap in the direction. The limit has two ends:

- **After:** the answer may come up to ten minutes after the alarm.
- **Before:** the answer must not be older than the alarm. An answer from 14:13 can't be the answer to an alarm from 14:17!

If you only write "at most ten minutes apart", you've forgotten the second one.

At six in the evening, the new program is ready. Rahul lets the whole afternoon run through it once more. And there it is, at 15:12: *no reply from cart 31.* It's three hours too late for the kulfis. But now, it's there.

Then he sees a line that he didn't expect. *15:30, no reply from cart 14.*

At 15:17, Usha had put her hand into her box, and it felt too warm. She'd put the ice in, and pressed the button on the first page of the app. At 15:20, the alarm came, because the fifth warm reading was only there then. So the program waited for an answer that had already come.

> **Usha:** "I *have* put it in! Before your machine even noticed!"

It would have been one call too many. Rahul leaves it as it is. He could also look back a few minutes. Try it in the program below, and you'll see what that costs.

## Two alarms and one answer

On Thursday afternoon, there were six alarms and five answers. (The alarm at noon went to the wrong phone, so he leaves it out.) Rahul puts them side by side: the same cart, and at most ten minutes. He expects at most five pairs, and the result has four:

| Alarm | Answer | Pair? |
|---|---|---|
| Cart 5, 13:10 | 13:14 | Right |
| Cart 8, 14:10 | 14:13 | Right |
| Cart 8, 14:10 | **14:19** | **Wrong** |
| Cart 8, 14:17 | 14:19 | Right |

Look at Geeta, cart 8. She got an alarm at 14:10, and put ice in. But the lid wasn't quite closed, and at 14:17, there was a second alarm. She answered that one, too. Two alarms, two answers, and three pairs. The answer of 14:19 is less than ten minutes after both alarms. So it's joined to both.

Here, it does no harm. But if you count the pairs, you count one too many. And there's something worse. If Geeta hadn't answered the first alarm at all, the answer to the second one would have covered it up. *Everything answered*, the program would say.

**The same cart and nearly the same time is only a guess.** You've learned the solution in chapter 6: give it a name. Each alarm gets a number. The message carries the number, and when somebody presses the button, the answer carries it back. *Alarm 5* belongs to *answer to alarm 5*. This number is often called a **correlation ID**. Now there's nothing to guess, and there are three pairs.

And the time limit? You need it all the same. The number says *who* belongs together. The limit says *how long* the program keeps it in its memory.

There's one more thing in the list. Babu got his alarm at 14:31. He went down under the bridge with the bag of ice, and he pressed the button at 14:34. There's no signal there. His answer came in at 14:47. At 14:41, when the ten minutes were over, the program would have called Kiran. She only smiles. She knows where he was at this time.

But a program doesn't know that. **"No answer" always means: no answer *until now*.** If it waits ten more minutes for late answers, Babu isn't on the list any more. And Shyam would be found at 15:22 instead of 15:12.

## Friday: 59 warm minutes at a wedding

On Friday morning, Lata is back. She stands in the yard with a cup of tea, in front of the list from the night report. It has a new column since this week, because Rahul can join now, and he likes it. Beside each cart, there's the name.

| Cart | Seller | Warm minutes on Thursday |
|---|---|---|
| 8 | Geeta | 4 |
| 31 | **Lata** | **59** |

> **Lata:** "I danced a lot. But I wasn't *that* warm."

Twelve minutes at noon, 47 in the afternoon, all of them from Shyam's day. But the name beside them is hers. By the rule, the box would even have to go to the workshop. Kiran has already crossed that out: *No ice, no answer. The box is fine.*

Rahul is pale. The copy! But the night report has no copy. It asks the table itself, and at two in the night, it got a fresh and correct answer: *cart 31 belongs to Lata.* That was true. Kiran had changed the line back on Thursday evening, before she went home.

> **Rahul:** "So the table is right, and the copy isn't old. And it's still wrong."
>
> **Kiran:** "You asked who has the cart *now*. You wanted to know who *had* it."

She opens her drawer and takes out a school exercise book. That's how she did it before there was a table. *Cart 31: Lata*, and then crossed out, with a thin line: *4 June, Shyam*, and that's crossed out, too: *5 June, Lata*. She never rubs anything out. You can still read every name, and beside each one, there's a date.

A fresh answer is good for an alarm. The alarm is about *now*. But the report is about *yesterday*, and for that, it needs the line that was true yesterday. **The event has a time. The line in the table must belong to this time.**

A line that's overwritten can't do that. So the table gets two more columns, like Kiran's book:

| cart | seller | valid_from | valid_to |
|---|---|---|---|
| 31 | Lata | 2026-04-20 | 2026-06-04 |
| 31 | Shyam | 2026-06-04 | 2026-06-05 |
| 31 | Lata | 2026-06-05 | |

Then the join gets a second condition: the same cart, *and* the time of the reading is between the two dates. From the first one on, and before the second one. Then Thursday finds Shyam, today and also in a year. It's the same idea as in [Keep the history](#sql-history).

| The question | Which line? |
|---|---|
| Who must I call now? | The newest one |
| Who sold on that day? What was the price when it was ordered? | The one that was true when it happened |

You need the second one more often than you think. Each late event comes from the past. If you replay a week from the log, *everything* comes from the past. If you join that with the table of today, the past gets new names, and nobody notices.

## Pair them yourself

These are the six alarms and the five answers of Thursday afternoon. You don't need a file. Save it as `pairs.py`:

```python
WAIT, LATE, BY_NUMBER = 10, 0, True

def t(text):                                     # "15:02" becomes minutes
    return int(text[:2]) * 60 + int(text[3:])

def clock(m):
    return f"{m // 60}:{m % 60:02d}"

alarms = [(1, 5, "13:10"), (2, 8, "14:10"), (3, 8, "14:17"),        # number, cart, sent
          (4, 23, "14:31"), (5, 31, "15:02"), (6, 14, "15:20")]
replies = [(1, 5, "13:14", "13:14"), (2, 8, "14:13", "14:13"),      # number, cart, pressed, came in
           (3, 8, "14:19", "14:19"), (4, 23, "14:34", "14:47"),
           (None, 14, "15:17", "15:17")]

pairs, missing = 0, []
for number, cart, sent in alarms:
    end = t(sent) + WAIT + LATE                  # now the program must decide
    found = 0
    for r_number, r_cart, pressed, came in replies:
        same = number == r_number if BY_NUMBER else cart == r_cart
        in_time = 0 <= t(pressed) - t(sent) <= WAIT
        if same and in_time and t(came) <= end:
            found += 1
    pairs += found
    if found == 0:                               # LEFT JOIN: the alarm stays, alone
        missing.append(f"cart {cart} at {clock(end)}")

print(f"{len(alarms)} alarms, {pairs} pairs, no reply: {', '.join(missing) or 'nobody'}")
```

Run it with `python3 pairs.py`, and then change the first line. `WAIT` is the limit in minutes. `LATE` is how much longer the program waits for answers that are still on their way. You get:

| `WAIT, LATE, BY_NUMBER` | Pairs | Kiran is told about |
|---|---|---|
| `10, 0, True` | 3 | Cart 23 at 14:41, cart 31 at **15:12**, cart 14 at 15:30 |
| `10, 0, False` | **4** | The same three |
| `3, 0, True` | 2 | Cart 5 at 13:13, and also carts 23, 31 and 14 |
| `10, 10, True` | 4 | Cart 31 at **15:22**, cart 14 at 15:40 |
| `60, 0, True` | 4 | Cart 31 at **16:02**, cart 14 at 16:20 |

With three minutes, Kiran calls people who are just putting the ice in. With an hour, she calls when there's nothing left to save. And no number in this table is free of mistakes. You choose which one you'd like to have.

Now for Usha, who was quicker than the alarm. Set `BY_NUMBER` to `False`, because she pressed the button on the first page, and there, it has no number. Then look back five minutes: change `0 <=` to `-5 <=`. Is it better?

<details><summary>Show answer</summary>

Cart 14 isn't on the list any more, and that's good. But now there are 6 pairs. Geeta's answer from 14:13 also belongs to her second alarm from 14:17, four minutes *before* it. If she had never answered the second alarm, the program would still say: answered. For a warm box, that's the worse mistake. So Rahul doesn't look back, and Kiran calls Usha once for nothing.

</details>

No Python? The [lab for this chapter](#labs/lab-st-joins) runs in your browser.

## Joins in Azure

In Stream Analytics, a table is called *reference data*. It's loaded into the memory of the job, and it can come from a file in Blob Storage or Data Lake Storage, or from Azure SQL Database. The first query looks almost like normal SQL:

```sql
SELECT w.cart, w.temp, s.seller, s.phone
INTO messages
FROM warnings w TIMESTAMP BY since
LEFT JOIN sellers s
  ON w.cart = s.cart
```

This is the only join in Stream Analytics that doesn't need a time limit. The table must be on the right side. And how old is the copy? You set that at the input. With Azure SQL Database, it can be refreshed once a minute at most. With files, each new version is a new file with a date and a time in its path, and the job looks for a new one every minute. Don't overwrite the old file.

There's one thing you should know about it. The job takes a new version when the *clock on the wall* reaches its time. It doesn't choose a version for each event by itself. (Only a job that starts in the past begins with the older file.) If you need the line of that day, put `valid_from` and `valid_to` into the table, and write them into the condition:

```sql
LEFT JOIN sellers s
  ON  r.cart = s.cart
  AND r.happened_at >= s.valid_from
  AND r.happened_at <  s.valid_to
```

For the last line, where `valid_to` is empty, put in a date that's far away, like the year 9999. Otherwise, the comparison is never true, and today's sellers disappear.

Microsoft warns about such conditions. With `>=` and `<`, the job compares each event with every line of the table. For forty sellers, that's nothing. For a million customers, it's too slow.

The second join has two streams, and here the limit is required:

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

Read `DATEDIFF(second, a, r)` as: *from a to r*. If the answer comes after the alarm, it's positive. If you write `r, a`, the sign changes, and nothing fits any more. `BETWEEN 0 AND 600` has both ends of the limit in it. The limit can be seven days at most. The last line keeps only the alarms without an answer.

Why seconds? With `minute`, the function counts how often the minute changes on the clock. From 15:02:50 to 15:03:05, that's 1, although only 15 seconds have gone by. In seconds, it's exact enough.

And when does the line with the empty place come out? After the ten minutes, *plus* the time that the job allows for late events. The answers are a quiet stream. If nothing comes in, the job can only go by the clock. In chapter 5, Rahul had allowed two hours for the ice list. With this setting, Kiran would hear of Shyam at about ten past five! So this job gets its own small limit. The price: Babu's answer was 13 minutes on its way. If the limit is shorter than that, the job drops his answer, and he's on the list.

> [!IMPORTANT]
> Both streams need the right clock. The alarm has a time from the lid, and the answer has a time from a phone. If the phone is three minutes behind, an answer after two minutes comes *before* the alarm. Everything from chapter 3 also counts for joins.

If a job is large and works in several parts at the same time, both streams must be divided in the same way: the same key, and the same number of partitions. Then the alarm and the answer of cart 31 meet in the same part. That's why the cart is in the condition as well, although the number of the alarm would be enough.

How big may the table be? It depends on the size of the job. Microsoft recommends less than 300 megabytes. Small jobs can take less, and large ones up to 5 gigabytes. Forty sellers aren't a problem.

Other tools have the same joins, with other names:

| | Stream Analytics | Apache Flink (SQL) | Apache Spark |
|---|---|---|---|
| Ask the table each time | Not with a join | Lookup join | You program it yourself |
| A copy of the table | Reference data, with a refresh | Possible | Stream-static join, no state needed |
| The line of that moment | Two dates in the condition | Temporal join: it chooses the version by event time. The table needs a key, and a time for each change | Two dates in the condition |
| Two streams with a limit | `DATEDIFF`, always required | Interval join | A watermark and a time condition. Outer joins need both |
| Two streams without a limit | Not possible | Regular join: it keeps both sides forever, if you don't set a time to live | Possible, but the memory grows |

The deciding line is the third one. If you often need the line of that moment, and the table changes many times a day, Flink does it for you. For a table that changes once a day, two dates are enough.

The queries were checked with the Microsoft documentation. They weren't run in Azure.

## Production checklist: before two things meet

- For each side, you know: is it a stream, or a table?
- You've filtered first, and only then looked something up.
- For each copy, somebody has decided how old it may be, and you can see when it was loaded.
- An event without a partner in the table doesn't disappear. Somebody sees it.
- For questions about the past, the join uses the line of that time.
- Each join of two streams has a time limit, in both directions.
- The limit comes from measured times, and somebody has said what "too long" costs.
- Pairs have a common number. The time alone doesn't decide.
- You've checked that no answer is in two pairs. The total alone doesn't show it.
- For each message that needs an answer, something happens when there's none.
- An answer only says that somebody was there. The next readings say if it helped.
- Both streams have the right clock, and the same key.

## Interview corner

A favourite question in interviews is: "How would you find orders that were *never* delivered?" Many candidates look for an event. There isn't one. Talk about the clock.

**1. What's the difference between a stream-table join and a stream-stream join?**

<details><summary>Show answer</summary>

In a stream-table join, only the events trigger a result. Each one looks up the current line for its key, like a customer name or a price. A change in the table alone gives no output. In a stream-stream join, both sides move. An event has to wait in the state until its partner comes, so I need a time limit, and both streams need the same key and a correct event time.

</details>

**2. You need customer data for each event. Do you call the customer service for each one?**

<details><summary>Show answer</summary>

Usually not. It adds network time to each event, and the service has to carry the whole load of the stream, also during a replay. If it stops, my stream stops. I'd filter first, and then use a local copy that's refreshed, or a stream of the changes. The deciding question is how old the data may be. If it must be fresh to the second, or if the table is too big, I call the service, with many requests at the same time, a small cache, and a plan for errors.

</details>

**3. How do you detect that an event is missing?**

<details><summary>Show answer</summary>

I need an event that starts the waiting, and a time limit. For example, order created, and payment within 30 minutes. That's a left outer join with a time condition, and I keep the rows where the right side is `NULL`. In a tool with timers, I set a timer for each order and delete it when the payment comes. The result can only come after the limit, plus the time that I wait for late events. So I also say what happens when the payment comes a minute later.

</details>

**4. After a replay of last month, all sales have the prices of today. What happened, and how do you prevent it?**

<details><summary>Show answer</summary>

The events were joined with the current version of the price table. For old events, I need the version that was valid at the event time. So I keep the history, with valid from and valid to, and join with the key and the time. Flink has a temporal join for that. Or I write the price into the event when it's created. Then it never has to be looked up.

</details>

**5. A stream-stream join gives more rows than there are events on the left side. Why?**

<details><summary>Show answer</summary>

One event on the left side has found several partners inside the time limit, because the key isn't unique. For example, two alarms of the same device within ten minutes. I'd use a correlation ID that both events carry. If there's none, I take only the first or the nearest partner. And I check for duplicates, because an event that comes twice also makes two pairs.

</details>

**6. The left outer join works, but its results come much later than the limit. What do you check?**

<details><summary>Show answer</summary>

The `NULL` row can only be written when the watermark has passed the limit. So the time that I allow for late events is added. Then I check if one of the two streams is quiet, or has a silent partition. The watermark follows the slower side, so a quiet stream can hold everything back. In Flink, I set an idle time for the quiet source. In Spark, the result may wait until new data comes. Stream Analytics moves on with the clock, minus the late arrival limit. So there, I check this limit first.

</details>

## Check your understanding

**1. Which of these is an event, and which one belongs in a table: "the parcel was scanned", "the customer lives in Pune", "the lift stopped", "the price is 40 rupees"?**

<details><summary>Show answer</summary>

The parcel and the lift are events. They happen at one moment. The address and the price are true for a while, until somebody changes them. So they belong in a table, best with a date from when they're valid.

</details>

**2. A taxi app wants to notice when a driver accepts a trip but doesn't arrive. What are the three things it needs?**

<details><summary>Show answer</summary>

An event that starts the waiting: the trip was accepted. An event that it's waiting for: the driver has arrived. And a time limit, for example the estimated time plus some minutes. When the limit is over and there's no arrival, somebody is told.

</details>

**3. The copy of a table is loaded once a day, at midnight. A new shop opens at ten in the morning and sends its first events. What happens with a `JOIN`, and what with a `LEFT JOIN`?**

<details><summary>Show answer</summary>

With a `JOIN`, the events of the new shop disappear until midnight, without any error. With a `LEFT JOIN`, they stay, with an empty name. So you can see the problem, and you can add the name later.

</details>

**4. An alarm and its answer have the same number. Why does the join still need a time limit?**

<details><summary>Show answer</summary>

For two reasons. The program has to keep the first event until the partner comes, and without a limit, it would keep it forever. And without a limit, it could never say "there's no answer", because one could still come.

</details>

## Key takeaways

Friday, ten o'clock. The new list is hanging in the yard. *Cart 31, Thursday: Shyam, 59.* Shyam has read it, and he's bought a second battery for his phone.

Rahul finds Lata beside her cart. He's been thinking about what to say since yesterday noon.

> **Rahul:** "The picture. They took it while you were on the phone with me."
>
> **Lata:** "Yes."
>
> **Rahul:** "So you aren't in it."
>
> **Lata:** "No."

She takes out her phone and holds it out to him. The whole family is there, in three rows. The bride is laughing. Forty-one people, shoulder to shoulder, as close as they can.

> **Rahul:** "I'm so sorry."
>
> **Lata:** "Look properly."

He makes the picture bigger. Then he sees it. In the second row, there's a hole. It's exactly as wide as one person. On the left of it stands a boy with a tie that's too long. And on the right, there's an old woman in green. She's stretched out her arm, and she's put it around somebody who isn't there.

> **Lata:** "My aunt. The photographer called *closer* three times. And she said: *We can't. That's Lata's place. She's only on the phone.*"

Rahul doesn't say anything for a while. If they had moved up, it would have been a perfect picture.

> **Lata:** "My mother wants to have it framed. *This* one."

She puts the phone away and closes the lid of her box. It's cold. She's checked it with her hand.

- A join puts things side by side that belong together. In a stream, you always have to say *when*.
- An event happens. A line in a table is true for a while. Know which one you have.
- Filter first. Then look up.
- A copy is quick, and it gets old. Decide how old it may be.
- For a question about now, take the newest line. For a question about the past, take the line that was true then.
- Two streams need a time limit, or the memory grows forever.
- Something that doesn't come makes no sound. Wait for it, with a clock.
- Give pairs a common number. Time alone only guesses.
- Keep the place of the one who's missing. Then somebody notices.

When Rahul comes back into the office, Kiran is standing at the calendar.

> **Kiran:** "When was *your* last free day?"

He has to think. April? He could take Sunday, he says. But then he looks at the screen, at all the small programs that he's written since May. If one of them stops on Sunday, whose phone rings? And who'd know what to do? Only he knows how they're built. So on Saturday, he'll build one of them again, from the very beginning, in Azure. Slowly. And this time, Kiran is sitting at the keyboard. That's chapter 8.

## Next steps

- Practise now, in the browser: [The bike that didn't come back](#labs/lab-st-joins). You build all three joins yourself, and the page checks them.
- Read again how a program remembers, and forgets: [Ch 6 · The hour with eighty-two minutes](#st-memory).
- See the same joins in a normal database: [Join two tables](#sql-joins).
- Learn how a table keeps its old lines: [Keep the history](#sql-history).

## Sources

- Microsoft Learn: [JOIN in Stream Analytics, with the time limit](https://learn.microsoft.com/en-us/stream-analytics-query/join-azure-stream-analytics)
- Microsoft Learn: [Reference data JOIN](https://learn.microsoft.com/en-us/stream-analytics-query/reference-data-join-azure-stream-analytics)
- Microsoft Learn: [Use reference data for lookups, with refresh and sizes](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-use-reference-data)
- Microsoft Learn: [Parallel jobs, and joins with partitions](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-parallelization)
- Apache Flink: [Joins in Flink SQL](https://nightlies.apache.org/flink/flink-docs-release-2.4/docs/sql/reference/queries/joins/)
- Apache Spark: [Join operations in Structured Streaming](https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html)
