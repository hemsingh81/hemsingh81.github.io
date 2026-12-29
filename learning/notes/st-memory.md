---
title: Ch 6 · The hour with eighty-two minutes
track: Streaming Data from Zero
date: 2026-12-29
summary: The same readings come in twice, and a good box looks broken. Learn what a stream program has to remember, how it notices that it has seen something before, how big its memory gets, and when it may forget. Told with a cart that isn't allowed to leave the yard, two sisters with red ribbons, and a rubber stamp.
---

A program for a stream sees one event at a time. Then the event is gone. If it wants to count, compare, or notice that something comes for the second time, it must keep something in its head. After this page, you know what to keep, and how much of it. You can find events that came twice. And you'll know the question that most people forget: when may the program forget again?

## Learning objectives

After reading this page, you'll be able to:

- Explain why the same event can come in twice, although nothing is broken.
- Choose what makes two events the same, and avoid a wrong choice.
- Say what state is, and calculate how big it gets.
- Give each memory a limit, and find the limit from your own case.
- Use the last value of each key instead of a long list, and say when that's not enough.
- Explain why it's even better if a second time does no harm.
- Find duplicates and changes with a query in Azure Stream Analytics.

## In short

Between two events, a program only knows what it has kept.

1. **What it keeps is called state.** A counter, the last value, a list of what it has already seen.
2. **Events come twice, and that's normal.** If an answer gets lost, a careful sender sends again.
3. **To notice it, you need a name for each event.** Two events with the same content aren't always the same event.
4. **State grows.** The number of keys decides how much, and the time for which you keep them.
5. **So each memory needs a limit.** If it's too short, duplicates come through. If there's none, the memory is full one day.
6. **Best of all is a target that isn't harmed by a second time.** Then the program doesn't have to remember anything. The table does it.

## Words you need

| Word | Simple meaning |
|---|---|
| State | What a program keeps between two events |
| Stateless | It needs no memory. Each event is handled alone |
| Duplicate | The same event, for the second time |
| At least once | A promise: nothing gets lost, but something may come twice |
| Event ID | A name for one single event. It stays the same when the event is sent again |
| Deduplicate | To find duplicates and leave them out |
| Last value | The newest value of each key, and nothing older |
| Time to live (TTL) | After this time, something is forgotten |
| State store | The place where a stream tool keeps its state |
| Idempotent | Doing it twice gives the same result as doing it once |

## Tuesday morning: twenty-eight warm minutes

It's Tuesday, 2 June 2026, half past eight. In the yard, forty sellers are filling their boxes. Kiran is standing at the window with the night report. She reads it as others read the newspaper, from top to bottom, with tea.

At line 23, she puts the tea down.

| Cart 23, Monday | Warm minutes |
|---|---|
| 3 to 4 | **28** |
| 4 to 5 | 12 |

> [!NOTE]
> In this story, a box is "too warm" above minus 10 degrees. This number and the 20 minutes below were made up for this kulfi company. They aren't rules for food.

For this, there's a rule. Up to 20 warm minutes in an hour, ice helps. *With more than 20, the box is broken, and it goes to the workshop.* The man from the workshop comes on Tuesdays, at three. Until then, the cart stays here.

> **Kiran:** "Is that sure?"
>
> **Rahul:** "It's the *night report*. It has the whole night, and it reads everything. Nothing in this building is as sure as that."

So Kiran goes out into the yard. Rahul sees her talking to Babu, and he sees Babu nodding. He nods the way people nod when they haven't understood. Then he asks something, and Kiran's answer is short.

> **Babu:** "At *three*?"

At eleven, 39 carts roll out through the gate. Babu sits down on the edge of the fortieth, and folds his hands. His box is full. At the side, all alone, there's one with pistachio.

The ten past three won't wait for a man from the workshop.

## Eighty-two minutes in an hour

Kiran doesn't say anything. She only comes past Rahul's desk more often than usual. At twelve. At one. At half past one, with a glass of water that he hasn't asked for.

> **Kiran:** "Yesterday at noon, Sonu gave him fresh ice. How does a box with fresh ice get twenty-eight?"
>
> **Rahul:** "It's broken. That's what broken means."
>
> **Kiran:** "And how many readings is that?"

That's his own question from last week! Beside each number in the ice list, there's how many readings were in it. But the night report is old. Nobody has ever added that to it. Why should they? It's always complete.

He adds one column:

| Cart 23, Monday | Warm minutes | Readings |
|---|---|---|
| 3 to 4 | 28 | **82** |
| 4 to 5 | 12 | **93** |

One reading each minute. An hour has sixty.

> **Rahul:** "He's had an hour with eighty-two minutes."

He looks into the log, and there they are. The readings from 15:38 to 16:32 came in at 16:33, all 55 of them. And a minute later, they came in once more. The same times, the same temperatures, to the last digit. 22 of them belong to the hour before four. 60 and 22 make 82.

It wasn't 28 warm minutes. It was 14. All of them were counted twice.

> **Rahul:** "The box is fine! It was a hot day. That's all."

It's twenty to three. Kiran is already at the window, and she doesn't need a phone this time.

> **Kiran:** "SONU!"

Sonu has the engine running before she has finished the word. Five minutes later, Babu's cart is standing in the ice van. Babu sits in front, and he's holding the pistachio kulfi in a bag of ice on his knees.

Too *few* readings, they've all learned to notice that. Nobody had thought of too many. **A report can be complete and still be wrong.** It had everything, and some of it twice.

## The answer that got lost

So who made a mistake? Rahul looks for the guilty one, and he doesn't find anybody.

The sender under the bridge got a weak network at 16:33. It sent its 55 readings. The log wrote them down, and answered: *I have them.* But this answer was lost on the way back.

Now look at it from the side of the sender. It has sent something, and it hasn't heard anything. There are two possibilities. Either the readings never arrived, or they did arrive, and only the answer is missing. **From where it stands, both look exactly the same.** If it does nothing, it may lose 55 readings. If it sends again, they may be there twice. So it takes the smaller risk. It sends again:

```mermaid
sequenceDiagram
  participant S as Sender 23
  participant E as Event Hubs
  participant N as Night report
  S->>E: 55 readings
  E--xS: I have them (lost)
  S->>E: The same 55 readings
  E-->>S: I have them
  E->>N: 110 readings
```

And the log? It writes down what comes in, line after line. That's its job. For the log, these are 110 lines with 110 different numbers. It doesn't read them, and it doesn't compare them.

Everybody did the right thing, and the result is wrong. This promise has a name: **at least once**. Nothing gets lost, but something can come more than once. Nearly all systems that send messages work like this, Event Hubs too. The other promise would be *at most once*: never twice, but sometimes not at all. For a kulfi box, for an order, for a payment, you want the first one.

So duplicates aren't an accident that you can switch off somewhere. They're the price for not losing anything. **Whoever reads has to be ready for them.**

> [!NOTE]
> Some senders can help. A Kafka producer numbers its messages, and then the broker notices when the same one comes again. In new versions, that's switched on by default, and Event Hubs supports it, too, if you talk to it as to Kafka. But it only covers what this one producer repeats by itself, until it's started again. If your own program sends something twice, the broker sees two messages.

## What makes two readings the same?

It's five to three. Rahul doesn't look at the clock. He writes one line into the night report: *if a line is the same as one before, leave it out.*

The same cart, the same temperature. He presses the key, and the report for a whole day is ready in a second.

It has 883 readings left. Of 24,000.

He tried it with the file from that Sunday in May. Geeta's box had exactly 11 different temperatures on that day, because the sender only gives one digit after the point. So on that day, Geeta has 11 minutes. *Minus 17.4* at half past three and *minus 17.4* at four o'clock are the same for his program. But they're two readings. They only look alike.

> **Rahul:** "So what *is* the same?"

It's the question that everything depends on. **Two events are the same if they tell about the same thing that happened once.** It doesn't matter if they look alike. For that, you need something that's different for each event, and stays the same when the event is sent again. That's its **ID**. Look at three candidates:

| What you compare | Two different readings | The same reading, sent again |
|---|---|---|
| Cart and temperature | Often look the same. **Wrong** | The same |
| Cart and repaired time | Different | Perhaps one second different. **Wrong** |
| Cart and *measured at* | Different | The same. **Right** |

The second line is dangerous, because it looks right. In chapter 3, Rahul began to calculate the repaired time from the time of arrival. But the second copy arrives a minute later, and it's calculated again. The result can be one second different. For a person, that's nothing. For a program, it's another reading.

So the ID must come from the one who was there when it happened, and it must be written down once. For Rahul, that's the cart, and the time in the lid at the moment of measuring. It even works if this clock is wrong. It only has to give each reading another time.

Even that has a hole. If a sender gets a new battery, its clock begins in the year 2000 again, and it stays there until it has a signal. If that happens twice under a bridge, there are two readings from *1 January 2000, 00:07*. They're different, and they have the same name. If you can choose, let the sender make up its own ID for each reading, for example a long random one. Rahul puts it on his wish list for the maker.

The same is true for you:

- **Two orders with the same customer, the same shoes, the same minute.** Is that a double click, or two pairs? Only an order number can tell you. The page must make it *before* the click.
- **Two payments with the same amount.** Never guess. Ask for a payment number.

At four minutes past three, Kiran's phone rings. It's Sonu. "We're there," he says. "The train isn't."

## A list of everything you've seen

Now Rahul has a name for each reading. The night report gets one more line at the beginning: `SELECT DISTINCT cart, measured_at, temp`. That throws away the second copies, and then it counts as before. It's easy for the report. It has the whole day in front of it, and it can compare each line with every other line.

The stream can't do that. When the second copy comes in, the first one is long gone. The program can only notice it if it has **kept** something: a list of the names of all the readings that it has seen.

*Is this name on my list? Then I leave it out. If not, I write it down and count it.*

It's three lines of code. Rahul is finished at half past three. It works at once.

> **Kiran:** "And how long is this list?"
>
> **Rahul:** "24,000 names a day. That's nothing for a computer."
>
> **Kiran:** "And tomorrow?"
>
> **Rahul:** "Another 24,000."
>
> **Kiran:** "And you throw away the old ones."

Rahul opens his mouth, and then he closes it. After a hundred days of summer, there are 2,400,000 names on the list. None of them will ever be needed again. And nobody has told the program that.

Everything that a program keeps between two events is its **state**. You've had it since chapter 1, but only in small pieces. Look at how much is in the head of each program, with forty carts:

| The question | What it must keep | Entries |
|---|---|---|
| Is this reading too warm? | Nothing. It's *stateless* | 0 |
| Five warm ones in a row? | A counter for each cart | 40 |
| How warm is each box now? | The last value of each cart | 40 |
| Warm minutes in this half hour? | A counter for each cart and each open window | 40, or a few more |
| Has this reading been here before? | The name of each reading | 24,000 more every day |

24,000 readings a day go through the first four programs, too, and they stay small. **What counts is how much you keep, and for how long.** A counter for each cart ends at forty. A list with a name for each event grows with every event.

That's a common reason why a stream program works well in the test, and crashes in the third week. In the test, nothing was old enough to be forgotten.

## When may it forget?

So the list needs a limit. Rahul takes ten minutes, because ten is a nice number.

> **Kiran:** "How did you come up with ten?"

He knows this question. Last week, it cost cart 12 twenty kulfis. So he tries it first, with the 55 readings. Names that belong to a reading older than ten minutes are forgotten:

- At 16:33, the first copy comes in. The oldest reading in it is from 15:38. That's 55 minutes ago. Its name goes onto the list, and a moment later it's forgotten, because it's too old.
- At 16:34, the second copy comes in. *15:38? Never heard of it.* It's counted again.

47 of the 55 readings are counted twice. Only the last eight are still on the list. With 60 minutes, all of them would have been found.

Rahul's program looks at the **age of the reading**. Many tools do it in another way. They count from the moment when the name was **written down**. Then the question is: how much time can lie between the first copy and the last one? Here, it was one minute, and ten would have been enough. So first ask your tool: *ten minutes since when?*

And is 60 right for Rahul? Again, there's no nice number. There's only one question: **how old can a reading be when it comes in for the last time?**

The answer isn't in the program. It's in the sender. It keeps up to 600 readings, that's a whole day of selling. If a cart has no signal from eleven in the morning, and it's switched off in the evening, then it sends everything the next morning. That's up to 24 hours. So Rahul's list keeps two days, to be safe. That's 48,000 names. It's more than ten minutes, and it's a lot less than forever. And above all, **it stops growing.**

| The limit | What happens |
|---|---|
| Too short | Duplicates come through, and there's no error |
| Too long | It costs memory, but the result is right |
| None | It works for weeks. Then the memory is full, and the program stops |

This time has a name: **time to live**, or TTL. There are three moments when a program may forget:

1. **After a time.** Nothing older can come any more, or it doesn't matter.
2. **When the window is closed.** Its counter was given out, and it isn't needed again.
3. **When something is finished.** The order was delivered, the visitor has left. Then somebody must say so. And because sometimes nobody does, this one needs a time as well.

> [!IMPORTANT]
> When you write down what a program keeps, write down in the same line when it forgets it. If you can't say when, you aren't finished.

## One line for each cart

On Tuesday evening, Rahul looks at his list with its 48,000 names. He's proud of it. But he also thinks that something about it is silly.

The readings of one cart come in the right order. First 15:38, then 15:39. When the second copy begins, the newest reading of cart 23 is from 16:32. And then somebody says: 15:38. For this, he doesn't need a list! It's enough to know the last one.

*Is it newer than the last one of this cart? Then count it. If not, it's been here before.*

Forty numbers instead of 48,000. And it never grows.

Does it seem familiar? It's the brown line on the pillar, with one line for each cart. That's why the ice list was right on Monday. Its job throws away everything that's older than the line of its own cart, and so it threw away the second copy, without knowing what a duplicate is.

But look at the price. This short memory can't tell *"it's been here before"* from *"it's old, and it's new to me"*. Both are thrown away. So it only works if the events of one key really come in the right order. If a sender first sends the newest readings, and then the old ones, the old ones are all lost. The long list would have counted them.

| | A list of names | Only the last one |
|---|---|---|
| Must keep, with 40 carts | 48,000 names | 40 times |
| Events come out of order | No problem | It throws away good events |
| Choose it when | There's no certain order | Each sender sends in order |

The **last value** can do even more. Kiran's screen shows how warm each box is now. For that, it needs one line for each cart, with two things: the temperature, and when it was measured. And it needs the rule from chapter 3: **an older reading never replaces a newer one.** Without this rule, the screen would have gone back in time at 16:34 on Monday. Kiran would have seen 15:38 again, and then 15:39, and then a warm box that had long been cold.

And don't forget to show how old the value is. A last value never says by itself that it's from the day before yesterday. In chapter 3, that cost Lata 110 kulfis.

## Wednesday: two red ribbons

On Wednesday, 3 June, something is happening at Geeta's cart. The school is closed for the summer, and the street is full of children who have nothing to do. Once in each summer, Rajesh gives them something. **One kulfi for each child. For free, and only today.**

Kiran sends Rahul there, to count.

Geeta stands behind her box like a captain. How does she know who has already had one? She looks at the face. She has a list of faces in her head, and it gets longer with each child. For the first twenty, it's easy.

Then a girl with two red ribbons comes, and she holds out her hand.

> **Geeta:** "You've already had one."
>
> **The girl:** "No!"
>
> **Geeta:** "Two red ribbons. I've got eyes."
>
> **The girl:** "That was my *sister*!"

Behind her, another girl with two red ribbons comes around the corner. She has kulfi on her nose.

Rahul nearly drops his notebook. It's his own mistake from yesterday, with ribbons in its hair. *The same content isn't the same event.*

Geeta gives this one an extra big kulfi, because she's a little ashamed. Then she looks for something in the drawer under the box. She takes out the old rubber stamp of the company. For today, Rajesh has given her blue food colour for it, the one from the kitchen. THANDI GALI, in a circle.

From now on, everybody who gets a kulfi gets a stamp on the hand.

> **Geeta:** "So. Now I can forget all of you."

She doesn't need the list in her head any more. **The mark isn't with her now. It's at the place where the kulfi arrived.** If a child comes for the second time, the hand says it. Geeta could go home, and Raju could take over in the middle of the queue. He wouldn't have to know anything.

Rahul stands there with his notebook, and he thinks about his table.

He can do the same thing. The place where the results arrive is called the *target*, or the *sink*. Until now, his program has written a new line for each result. If it gets a second copy, it needs a good memory, or there are two lines. But a table can have a **key**: the cart and the time of measuring. And the program can say: *write it, or replace it if it's already there.* This is called an **upsert**. Then the second copy finds its place already taken, and it writes the same thing there once more. Nothing changes. The program didn't have to remember anything. The table did it.

(With a simple `INSERT`, the second copy gives an error. In SQL, `MERGE` is often used for an upsert.)

This is called **idempotent**: doing it twice gives the same result as doing it once. A light switch with *on* and *off* is idempotent. You can press *on* ten times. A button that *changes* the light isn't.

| | The program must remember | It works for |
|---|---|---|
| Find the duplicate on the way | The names, for a certain time | Counters and alarms: "one more" |
| Let the target table have a key | Nothing. The table already has it | Everything that's *written*: "this is the value" |

"Set the warm minutes to 14" can come ten times. "Add 14 warm minutes" can't come twice. So if you can choose, send the value.

What happens when a program crashes in the middle of writing is the subject of chapter 11.

## Where does the memory live?

A list with forty numbers lives in the main memory of a computer, and nobody thinks about it. But a shop with ten million customers keeps ten million counters. Then it matters where they are:

```mermaid
flowchart LR
  E["Event Hubs"] --> J["Stream job"]
  J --> M[("State store")]
  M --> C[("Blob Storage")]
  J --> L["Ice list"]
```

- **The state is close to the work.** Each part of the job keeps the state for its own keys. All the readings of cart 23 go to the same part, and so its counter is only there. It's the old idea of the key from chapter 2. That's why nobody has to ask over the network.
- **It's in main memory or on a disk.** Main memory is quick, but small and expensive. That's why some tools can also keep their state on the local disk, with a small database called RocksDB. That's a bit slower, but there's a lot more space.
- **A copy goes to a safe place from time to time.** If the computer crashes, the counters come back from there. That's the checkpoint. It's the subject of chapter 11.

You can estimate the size before you build anything. Take the number of keys, times the entries for each key, times the size of one entry. For Rahul's list, that's 48,000 names, and each needs perhaps 100 bytes. That's about 5 megabytes. For a shop with 5 million orders a day and a list for 7 days, it's 35 million names, and that's 3.5 gigabytes. The first one, you can forget about. For the second one, you need a plan.

## Send everything twice yourself

This program takes the file [thandi-gali-sunday.csv](files/thandi-gali-sunday.csv) again. It puts Babu under the bridge from 15:38 to 16:32, as on Monday. His 55 readings come in at 16:33, and at 16:34 they come in once more. Save it as `twice.py`, in the same folder:

```python
import csv
from collections import defaultdict

KEEP, LAST = 0, False                   # minutes to remember; only one time for each cart?
events = []
for row in csv.DictReader(open("thandi-gali-sunday.csv")):
    hour, minute = row["measured_at"].split(":")
    t, cart = int(hour) * 60 + int(minute), int(row["cart"])
    hole = cart == 23 and 938 <= t < 993         # 15:38 to 16:32: no signal
    events.append((993 if hole else t, t, cart))  # came in at, measured at, cart
    if hole:
        events.append((994, t, cart))             # a minute later, the same again
events.sort()

seen, last, count = set(), defaultdict(int), defaultdict(int)
now = most = 0
for came, t, cart in events:
    if came != now:                     # a new minute: forget what is too old
        now = came
        seen = {(m, c) for m, c in seen if m > now - KEEP}
    again = t <= last[cart] if LAST else (t, cart) in seen
    if not again:
        count[cart, t // 60] += 1
        last[cart] = t
        seen.add((t, cart))
    most = max(most, len(last) if LAST else len(seen))

day = sum(n for (cart, hour), n in count.items() if cart == 23)
print(f"3 to 4: {count[23, 15]} of 60, whole day: {day} of 600, remembered: {most}")
```

Run it with `python3 twice.py`, and then change the line with `KEEP` and `LAST`. You get:

| `KEEP, LAST` | 3 to 4 | The whole day | Remembered at most |
|---|---|---|---|
| `0, False` | **82** of 60 | **655** of 600 | 95 |
| `10, False` | **82** of 60 | **647** of 600 | 447 |
| `60, False` | 60 of 60 | 600 of 600 | 2,400 |
| `1440, False` | 60 of 60 | 600 of 600 | 24,000 |
| `0, True` | 60 of 60 | 600 of 600 | **40** |

Look at the second line. With ten minutes, the program remembers 447 names, and it's still wrong for the whole hour before four. A memory that's too short isn't half right. For old events, it's no memory at all.

And the last line does the same as the third and the fourth, with forty numbers. But it needs the right order. What if Babu's sender sends the newest readings first? Guess which settings are still right. Then replace `events.sort()` with this line, and try it:

```python
events.sort(key=lambda e: (e[0], -e[1]))   # inside a minute, the newest comes first
```

<details><summary>Show answer</summary>

The lists with 60 and 1440 minutes are still right. With only the last one, there are 38 of 60 readings, and 545 of 600 for the whole day. The first reading that comes in is the one from 16:32. After that, all the others look old, and they're thrown away.

</details>

No Python? The [lab for this chapter](#labs/lab-st-memory) runs in your browser.

## Remembering in Azure

In Stream Analytics, you never say "keep this". You write a query, and the service decides what it has to keep. But you can see it in the query:

- **Without memory:** `SELECT`, `WHERE`. Each event is handled alone.
- **With memory:** windows, joins, and the functions that look back, like `LAG` and `LAST`.

And the ones that look back *must* have a limit. Without it, the query isn't valid:

```sql
SELECT cart, temp, System.Timestamp() AS since
INTO warnings
FROM readings_repaired TIMESTAMP BY happened_at
WHERE temp > -10
  AND LAG(temp) OVER (PARTITION BY cart LIMIT DURATION(minute, 5)) <= -10
```

`LAG` gives you the value of the event before. `PARTITION BY cart` means: before, *in this cart*. So there's only one line, at the moment when a box changes from cold to warm. `LIMIT DURATION` is the time to live. The program looks back at most five minutes.

What if there was nothing in these five minutes? Imagine that a battery is empty for ten minutes. In this time, nothing is measured. When the new battery is in, the box is already warm. `LAG` finds nothing, and it gives back `NULL`. And a comparison with `NULL` is never true. So there's no line at all, and nobody hears about the warm box! If that matters, give a default value: `LAG(temp, 1, -20.0)`. Then the program believes that the box was cold before, and the warm reading is noticed. The default must have the same type as the value. That's why it's written with a point.

For duplicates, the documentation shows a pattern in two steps. First, all events with the same cart, the same temperature and the same time become one. Then you count:

```sql
WITH once AS (
    SELECT cart, temp
    FROM readings TIMESTAMP BY measured_at
    GROUP BY cart, temp, System.Timestamp()
)
SELECT cart, System.Timestamp() AS window_end, COUNT(*) AS readings
INTO half_hours
FROM once
GROUP BY cart, TumblingWindow(minute, 30)
```

Here, the time comes from the lid. Since the new version of the senders, these clocks are right. With `happened_at`, the two copies could be one second apart, and both would be counted.

And this pattern is only for copies that come quickly, one after the other. Each copy must still get past the two waiting times from chapter 5. Babu's second copy doesn't get that far. It's too old, so it's dropped before.

And not every service in Azure is the same here:

| | Event Hubs | Service Bus |
|---|---|---|
| Does it look for duplicates? | No. It only notices when a Kafka producer repeats something by itself. Readers must be ready for duplicates | Yes, from the Standard tier. You switch it on when you create the queue. Later, it isn't possible |
| How does it know them? | – | By the `MessageId`. The sender sets it |
| How long does it remember? | – | 10 minutes by default, 20 seconds up to 7 days |

The deciding point is in the second line. Service Bus doesn't look into the message. If your program makes a new `MessageId` for the second try, then both come through. And there's a limit here too, of course. A long one makes the queue slower, so Microsoft says to keep it as small as possible.

Other tools have the same three questions, *what, by which name, how long*:

| | Apache Flink | Apache Spark |
|---|---|---|
| Keep something for each key | You choose the kind: one value, a list, a map | Mostly the query does it for you |
| Leave out duplicates | You keep the names, with a time to live | `dropDuplicatesWithinWatermark`. The watermark says how long |
| Without a limit | It's kept until you delete it | `dropDuplicates` without a watermark keeps all the names |
| The time to live runs by | The clock on the wall | For duplicates: event time, by the watermark |
| State on the local disk | Possible, with RocksDB. The default is main memory | Possible, with RocksDB. The default is main memory |

In Stream Analytics, watch the metric *SU % utilization*. It shows how full the memory is. Microsoft recommends staying below 80 percent. If the memory is full, the job fails.

The queries were checked with the Microsoft documentation. They weren't run in Azure.

## Production checklist: before a program remembers

- For each thing that it keeps, you've written down when it forgets it.
- You've calculated the size: keys, times entries, times bytes. Also for the busiest day.
- You've counted how many *new* keys there are each day. If they never come back, there's a time to live.
- Each event has an ID from its sender, and it's the same when it's sent again.
- Two events that only look alike aren't thrown away.
- The limit for duplicates is longer than the longest time that a sender can wait.
- Results have a key, so a second time does no harm.
- An old value never replaces a newer one, and each last value shows its age.
- Beside each total, there's the number of events. Too many is noticed, and not only too few.
- The duplicates that were left out are counted, too.
- Somebody looks at the memory of the job, and there's an alarm before it's full.

## Interview corner

Many candidates say: "Our pipeline works exactly once." Then the interviewer smiles, and asks one more question. Talk about names, limits and keys, and you're ready for it.

**1. What's the difference between stateless and stateful processing?**

<details><summary>Show answer</summary>

Stateless means that each event is handled alone, like a filter or a new format. Stateful means that the result also depends on earlier events: counters, windows, joins, the last value, finding duplicates. State makes it harder. It needs memory and a limit, it has to survive a crash, and all events of one key must go to the same place.

</details>

**2. How do you handle duplicates in a stream?**

<details><summary>Show answer</summary>

I expect them, because most systems deliver at least once. First, I need an ID that the producer sets once and that stays the same on a retry. Then there are two ways. Either I remember the IDs that I've seen, with a time to live. Or, better, I make the write idempotent, with a key in the target table. If I send "add one", I need the first way. Often I can avoid that, and write the whole total for each device and hour. But then the total itself must be counted without duplicates. And I count the duplicates that I find.

</details>

**3. How long do you keep the IDs?**

<details><summary>Show answer</summary>

Longer than the longest time between the first and the last copy. That depends on the sender: how long does it store and retry? I look at real data, and then I add some safety. I also check from when the tool counts: from the time of the event, or from the moment when it saw the ID. After that, I calculate the memory: events per day, times days, times bytes. If it's too much, I use the order inside a key and only keep the last sequence number, or I let the target table do it.

</details>

**4. Your streaming job gets slower every day and then fails with no memory. What do you check?**

<details><summary>Show answer</summary>

State that never gets smaller. I look at the size of the state over time, and at the number of keys. Typical reasons are a deduplication without a watermark or TTL, a key that's new for each event, like a session or an order ID, a very long window, or a join over a long time. The solution is a limit. More memory only moves the day of the crash.

</details>

**5. You only keep the last timestamp for each device to filter out duplicates. When does that go wrong?**

<details><summary>Show answer</summary>

When events of one device don't come in order. Then a late event that's new looks like a duplicate, and I lose it. It also goes wrong when the clock of the device is reset, because then everything looks old. So I use it only if the order is certain, for example one sender, one partition, and a sequence number. Otherwise, I keep IDs for a limited time.

</details>

**6. Does your pipeline work exactly once?**

<details><summary>Show answer</summary>

An event can be delivered or handled more than once, for example after a crash. But the result can still be right, as if it had been handled once. For that, the tool saves its state and its place in the log together, and the target takes a second write without harm. So I always ask: exactly once, from where to where? An email or a call to another system isn't covered by it.

</details>

## Check your understanding

**1. A sender sends a reading, and gets no answer. Name the two things that may have happened. Why does it send again?**

<details><summary>Show answer</summary>

Either the reading never arrived, or only the answer was lost. The sender can't see the difference. If it sends again, the worst that can happen is a duplicate. If it doesn't, the reading may be lost forever. A duplicate can be found later, but a lost reading can't.

</details>

**2. A library counts how many books are borrowed. Rahul would leave out all lines with the same person and the same book. What's wrong with it?**

<details><summary>Show answer</summary>

Somebody may borrow the same book again a month later. That's a new event, and it only looks the same. Each borrowing needs its own number, or at least the time must be part of the name.

</details>

**3. A program keeps the names of all events for one hour. Phones that were on a flight send their events up to 12 hours later, and sometimes twice. What happens?**

<details><summary>Show answer</summary>

It depends on what the hour is measured by. If it goes by the age of the event, as in Rahul's program, the name is already too old when the first copy comes in. So the second copy is counted again. The limit must be longer than 12 hours. If it goes by the time of arrival, one hour is enough, if the second copy always comes soon after the first.

</details>

**4. Which of these two messages may come twice without harm: "the account has 500 points" or "add 50 points"?**

<details><summary>Show answer</summary>

The first one. It sets a value, and the second time, nothing changes. So it's idempotent. The second one adds 50 each time. It needs an ID, so that the receiver can notice the second copy.

</details>

## Key takeaways

It's ten to six on Wednesday. Geeta's box is empty except for a handful, and the street is quiet. Rahul has added everything up, and he isn't happy.

> **Rahul:** "Since you've had the stamp, 51 children were here. But 52 kulfis are gone."
>
> **Geeta:** "That's right."
>
> **Rahul:** "One of them had two!"
>
> **Geeta:** "No."

He turns over a page. He has written it down, because he writes everything down. *Ten past five, a boy with a yellow cap.* And then again: *quarter to six, a boy with a yellow cap.* It isn't a twin this time. He looked. The boy came back, and he had the blue stamp on his left hand. Everybody could see it.

> **Rahul:** "He even *showed* it to you!"
>
> **Geeta:** "He did. And then?"

Rahul has to think. Then the boy had held out his other hand. The right one. And Geeta had put a stamp on that one, too.

Geeta closes the lid. She nods to the end of the street.

There, on the lowest step of a house, sits a very small girl. She has a kulfi in both hands, and it's running down to her elbows. The boy with the yellow cap sits beside her. He's holding his right hand in front of her, with the back up, so that she can look at it.

> **Geeta:** "His sister. She wanted one, but she was afraid of the stamp. So he said that he'd take it for her."

The girl puts one sticky finger on the blue circle, very carefully. It doesn't hurt.

> **Rahul:** "So the left one is his ..."
>
> **Geeta:** "... and the right one is hers. He's only carrying it."

Rahul looks at his notebook. *The same boy, the same cap, the same street.* And it was still a different kulfi. He takes his pencil and corrects the 51. He writes: 52 children. 52 stamps.

> **Rahul:** "And tomorrow? They'll wash their hands. Then the stamps are gone, and you won't know who's had one."
>
> **Geeta:** "Tomorrow, there aren't any for free."

She says it as if it were the easiest thing in the world. And it is. You may forget something as soon as nobody can ask for it any more.

- State is everything that a program keeps between two events. Without it, it can't count, compare or notice anything.
- At least once means: nothing gets lost, and something may come twice. Be ready for it.
- Two events that look the same can be two events. Give each one a name, at the place where it happens.
- The size of the state depends on how much you keep, and for how long. A counter for each cart stays small. A name for each event grows with every event.
- No memory without a limit. Ask how late a copy can still come. A nice number doesn't help.
- If each sender sends in order, the last one is enough. If not, you lose good events.
- It's best if a second time does no harm. Then the table remembers for you.
- Look for too many, and not only for too few.

Since this week, an alarm goes straight to the phone of the seller, so that Kiran doesn't have to call everybody. On Thursday at noon, a phone rings at Rahul's desk. It's Lata. Behind her, there's loud music.

> **Lata:** "Your program says that my box is getting warm. I'm at my cousin's wedding! I haven't *got* a box!"

Somebody else is selling from her cart today. Everybody knows it. Kiran knows it, and it's even written down, in a table. But the stream only knows a number: *cart 31*. And a number has no idea who's standing beside it today. How a stream asks a table is the subject of chapter 7.

## Next steps

- Practise now, in the browser: [The library that counted twice](#labs/lab-st-memory). You build the memory yourself, and the page checks it.
- Read again why one cart shouldn't wait for another: [Ch 5 · The list that couldn't wait](#st-late).
- See how the last row of each group is found in SQL: [Window functions](#sql-windows).
- Compare queues and logs in Azure: [Which messaging service?](#messaging-choosing).

## Sources

- Microsoft Learn: [Query patterns in Stream Analytics, with duplicates and LAG](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-stream-analytics-query-patterns)
- Microsoft Learn: [LAG](https://learn.microsoft.com/en-us/stream-analytics-query/lag-azure-stream-analytics) and [LAST](https://learn.microsoft.com/en-us/stream-analytics-query/last-azure-stream-analytics)
- Microsoft Learn: [Streaming units, memory and state](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-streaming-unit-consumption)
- Microsoft Learn: [Duplicate detection in Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- Microsoft Learn: [Event Hubs for Apache Kafka, with at-least-once delivery](https://learn.microsoft.com/en-us/azure/event-hubs/azure-event-hubs-apache-kafka-overview)
- Apache Kafka: [Producer settings, with enable.idempotence](https://kafka.apache.org/41/configuration/producer-configs/)
- Apache Spark: [Streaming deduplication and the state store](https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html)
- Apache Flink: [Working with state, and time to live](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/state/)
