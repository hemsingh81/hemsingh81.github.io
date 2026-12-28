---
title: Ch 1 · The report that was never late
track: Streaming Data from Zero
date: 2026-12-29
summary: Learn when a nightly report is enough, and when data must be used while it's still fresh. Meet the event, the four stations of a stream, a rule with a memory, and the two clocks. Told with forty kulfi carts on a hot Sunday, and one seller who knows more than the report.
---

Some numbers are right, and still they help nobody. They come too late. After this page, you can say how old a number is, and who needs it sooner. You'll write your first rule for a stream, and test it on an old day. And you'll know when you don't need a stream at all.

## Learning objectives

After reading this page, you'll be able to:

- Measure how old a number is when somebody reads it.
- Explain the difference between a batch and a stream with one everyday example.
- Describe an event, and say what must be in it.
- Name the four stations of a stream, and what each one is for.
- Write a rule that remembers something, in a few lines of Python.
- Test a rule on an old day before it wakes anybody up.
- Say when a nightly report is the better choice.

## In short

A report asks: *what happened?* A stream asks: *what's happening now, and who can still do something?*

1. **Ask first: who must act, and until when?** Nobody? Then a nightly report is fine.
2. **An event is one small fact with a time.** It's never changed later.
3. **A stream has four stations:** sender, log, processor, receiver.
4. **A good rule needs a memory.** One warm reading means little. Five in a row mean a lot.
5. **Test the rule on old data.** Count the false alarms before you switch it on.
6. **There are two clocks:** when it happened, and when you heard about it.

## Words you need

| Word | Simple meaning |
|---|---|
| Batch | You collect data for a while, then you work through all of it |
| Stream | Data that keeps coming. It has no end |
| Event | One small fact: this happened, here, at this time |
| Reading | An event from a measuring device, for example a temperature |
| Latency | The time from "it happened" to "somebody knows it" |
| Log | A place that keeps events in the order in which they came in |
| Processor | A program that looks at each event as it comes |
| State | What a processor must remember between two events |
| Replay | You play old events once more, for example to test a rule |

## Monday, six o'clock: the report is there

It's Monday, 11 May 2026, in Jaipur. It's six in the morning, and it's already warm. On Rahul's phone, the report arrives. It has arrived at six every day since the season began. It has never been late.

Rahul works with data at Thandi Gali Kulfi. Kulfi is an Indian ice cream on a stick. The company has forty carts. Each cart is a box on three wheels, cold inside, with a bell. Since the first of May, there's a small sender in each lid. It measures the temperature every minute.

At nine, everybody meets in the kitchen. Rajesh founded the company, and he tastes the first kulfi himself every morning. Kiran looks after the carts. She has three phones, and she knows all forty sellers by their voice.

The door opens. It's Raju, with cart 17. The cart is empty.

> **Rajesh:** "Sold out? On a Sunday? Bravo!"
>
> **Raju:** "Thrown away. All 160 of them. They were soft, like soup."

It was the hottest Sunday of the year. Raju stood at the bus station, with a long queue in front of him. At half past three, he had nothing left to sell. He walked home.

Rahul looks at his phone. It's all there. *Cart 17: too warm since 14:20.* It's in red. The report is right.

> **Kiran:** "Since twenty past two? I was sitting beside my phones the whole afternoon! Why did nobody tell me?"
>
> **Rahul:** "It's in the report."
>
> **Raju:** "I didn't need a report. I was standing next to it! But there was a long queue. I looked at the people, not at the box. When I saw it, it was too late."

> **Rajesh:** "A lid must be closed, Raju! On such a day, always!"

He speaks about lids for ten minutes. Everybody is listening. Raju opens his mouth, and closes it again. Rahul puts the phone into his pocket. For the first time, he isn't proud of six o'clock.

## How old is a number?

Kiran takes a pen and writes four times on the lid of a cardboard box.

| When | What happened | Age of the news |
|---|---|---|
| Sunday 14:20 | The box of cart 17 is too warm | 0 |
| Monday 2:00 | The senders send their files for the whole day | 11 hours 40 minutes |
| Monday 6:00 | The report is on Rahul's phone | 15 hours 40 minutes |
| Monday 9:00 | Somebody talks about it | 18 hours 40 minutes |

The time from "it happened" to "somebody knows it" is called **latency**. In the report, it's 15 hours and 40 minutes. Rahul had never calculated it. He had only looked at one thing: is the report there at six?

Now comes the more important question. How much time was there to do something? At 14:20, the box became too warm. At 15:30, the kulfis were lost. That's 70 minutes.

So the news needed more than 15 hours, and it was useful for 70 minutes. That's the whole trouble in one sentence.

> [!NOTE]
> In this story, "too warm" means above minus 10 degrees. Rajesh chose this number for his own kulfi, because then it begins to get soft. It isn't a rule for food.

## Every hour, then every minute

"Easy," says Rahul. "I'll run the report every hour."

He draws it on the box. The report at 15:00 would have seen the warm box. That's 40 minutes after 14:20. There would still have been half an hour. But that's luck. What if it had become warm at 15:05? Then the next report comes at 16:00. Of the 70 minutes, only 15 are left.

> **Rahul:** "Then every minute!"
>
> **Kiran:** "And what does your report do every minute?"

He thinks about it. His report opens the file of the day and reads it from the top. The carts are out from eleven in the morning until nine in the evening. In the first minute, there are 40 readings in the file, one from each cart. In the second minute, there are 80. After 600 minutes, there are 24,000. And each time, it begins at the top again.

He adds it up:

| How often | Reports a day | Readings that it reads |
|---|---|---|
| Once, at night | 1 | 24,000 |
| Every hour | 10 | 132,000 |
| Every minute | 600 | 7,212,000 |

There are only 24,000 readings. But with a report every minute, the program reads more than seven million. On average, it reads every single one 300 times. It's like a man who reads his whole diary from page one each evening, only to add one line.

> [!TIP]
> There's a way in the middle. The report can remember where it stopped, and read only the new rows. If you do that again and again, every few seconds or minutes, it's called a **micro-batch**. For many jobs, that's a very good answer. Some programs for streams, like Spark, even work in this way inside. You'll meet it again further down.

There's a second problem, and it's even simpler. The senders send their files only once, at night. Even the fastest report can't read a file that isn't there.

## Don't fetch it, let it come

Kiran's phone rings. She answers, listens, says "Take the other road!", and puts it down. That took nine seconds.

Rahul looks at the phone. "You don't ask all forty sellers every minute if something is wrong," he says slowly. "They call you."

> **Kiran:** "Of course. When would I drink my tea?"

That's the difference between the two ways:

- **Batch:** you collect data for a while. Then a program starts, reads everything, writes a result and ends.
- **Stream:** the data comes to the program, one piece after the other. The program never ends. It's always ready for the next piece.

Think of the post. A letter carrier brings all the letters of a day at once. That's a batch. The doorbell rings when somebody stands at your door. That's a stream.

Neither is better. Nobody wants a doorbell for every advertisement. And nobody wants to read on the next morning that a guest stood at the door.

There's a clear way to say it, and it comes from Apache Flink, a well-known program for streams. A batch works on data with an end. A stream works on data without an end. Raju's Sunday has an end. "The temperature of cart 17" has none.

## What is an event?

What does a sender send? Rahul looks into the file. Each line is one small message. As a message of its own, it looks like this:

```json
{
  "cart": 17,
  "measured_at": "2026-05-10T14:20:00+05:30",
  "temp": -9.8
}
```

This is an **event**: one small fact about something that has happened. A good event answers three questions:

- **Who or what?** Cart 17.
- **When did it happen?** At 14:20, in Indian time. The `+05:30` says which clock it is.
- **What was it like?** Minus 9.8 degrees.

An event has one more property, and it's an important one: **nobody changes it later.** At 14:20, it was minus 9.8 degrees. That stays true, even if the box is cold again at 14:30. Then there's simply a new event.

That's different from a table that shows "the temperature now". There, the new number replaces the old one, and the old one is gone. Think of a scoreboard at a cricket match. It shows the score now. The events are the single balls. From the balls, you can always calculate the scoreboard. From the scoreboard, you can't get the balls back.

> [!IMPORTANT]
> The time must be in the event itself, and the sender must write it. If you only note when the message came in, you'll be wrong as soon as a message is late. On Tuesday, Rahul finds that out.

## The four stations of a stream

Kiran can change the senders with one click. From now on, they send every minute, and not only at night. But where to?

Rahul draws four boxes in a row, and one more for his report:

```mermaid
flowchart TD
  A["Senders in 40 carts"] --> B["Event log"]
  B --> C["Processor"]
  C --> D["Kiran's phone"]
  B --> E["Report store"]
```

1. **The sender** makes the events. It knows nothing about the others. It only sends.
2. **The log** takes the events, and keeps them in the order in which they came. It's like a long roll of paper: new lines are only added at the end.
3. **The processor** reads one event after the other, and applies the rule.
4. **The receiver** does something with the result. Here, it's a message on Kiran's phone.

Why is there a log in the middle? Why don't the carts call the processor directly?

- **The processor may need a break.** Rahul wants to change the rule and start the program again. In this time, the events wait in the log. Nothing is lost.
- **A second reader can come.** The nightly report still wants its data. It reads the same log, and the carts don't notice anything.
- **You can go back.** The old events are still there for a while. You can play them once more.

In big systems, the order is only certain for the events of one cart, and not for all forty together. For our rule, that's enough. Chapter 2 shows why it's like that.

In Azure, each station has its own service. These are typical choices, not the only ones:

| Station | In this story | Typical in Azure |
|---|---|---|
| Sender | The sender in the lid | A device, an app, a website |
| Log | On Rahul's laptop | Event Hubs, or IoT Hub for devices |
| Processor | A small Python program | Stream Analytics, Fabric Eventstream, Databricks, Functions |
| Receiver | Kiran's phone | A database, a dashboard, a message |

A log doesn't keep everything forever. In Event Hubs, it depends on the **tier**, the price level that you choose: 1 day at most with Basic, 7 days with Standard, 90 days with Premium and Dedicated. If you need the events for longer, you also write them into a cheap store.

## The simplest rule, and forty hungry children

On Tuesday at two, everything is ready. The carts send every minute. Rahul's program runs on his laptop. The rule is as simple as possible: if a reading is above minus 10, Kiran gets a message.

At 14:03, her phone makes a sound. Cart 8!

> **Kiran:** "Geeta? Your box is getting warm! What's happening?"
>
> **Geeta:** "Children! Forty of them! The school has just finished. I can't close the lid at all!"

Kiran can hear them through the phone. Here's what cart 8 sent:

| Time | Temperature | Rule |
|---|---|---|
| 14:01 | -16.2 | cold |
| 14:02 | -15.9 | cold |
| 14:03 | -8.4 | **too warm, message!** |
| 14:04 | -9.1 | **too warm, message!** |
| 14:05 | -12.5 | cold |
| 14:06 | -14.0 | cold |

The box was fine. The lid was open for two minutes. The reading was right, and the message was still wrong.

By three o'clock, Kiran has had eleven messages. She has made eleven calls. Eleven times, somebody was just selling kulfi.

At the twelfth sound, she doesn't look at the phone any more.

> [!WARNING]
> That's the real price of a false alarm. It isn't the call. After a while, nobody listens any more, not even when it's true.

## Five in a row

What was different on Sunday, with Raju? Rahul opens the file and puts both carts side by side.

Geeta's temperature **jumps** up, and two minutes later, it goes down again. Raju's temperature **climbs**, a little each minute, and it never turns back:

| Cart 17, Sunday | 14:18 | 14:19 | 14:20 | 14:21 | 14:22 | 14:23 | 14:24 |
|---|---|---|---|---|---|---|---|
| Temperature | -10.6 | -10.1 | -9.8 | -9.4 | -8.9 | -8.5 | -8.1 |

So one reading isn't enough. The new rule: a cart must be too warm **five times in a row**. That's a rule about several events, and not about one.

This is the whole program:

```python
import csv
from collections import defaultdict

LIMIT = -10
IN_A_ROW = 5
warm = defaultdict(int)          # for each cart: warm readings in a row

def on_reading(cart, measured_at, temp):
    if temp > LIMIT:
        warm[cart] += 1
    else:
        warm[cart] = 0           # cold again: begin at zero
    if warm[cart] == IN_A_ROW:
        print(measured_at, "Cart", cart, "is getting warm")
```

- `on_reading` is called once for each event. It never sees the whole day.
- `warm` keeps one number for each cart: how many warm readings there were, one after the other. `defaultdict(int)` begins at zero for each new cart.
- One cold reading is enough, and the number goes back to zero.
- The message comes when the number is *exactly* five. At six and seven, the program says nothing. One message is enough.

> **Kiran:** "And why five? Why not three? Or ten?"
>
> **Rahul:** "I don't know yet. But I know how we can find out."

## What the program must remember

Look at the line with `warm` again. Everything that a program must keep between two events is called **state**.

How much is it here? One number for each cart. That's forty numbers. The day has 24,000 readings, but the program doesn't need to keep them. It looks at each one, changes one number, and forgets the reading.

That's why a stream can run for months and stay small. But you must choose carefully what it has to remember:

| Question | What must it remember? |
|---|---|
| Is this reading above minus 10? | Nothing |
| Five warm readings in a row? | One number for each cart |
| The warmest reading today? | One number for each cart, and which day it is |
| Is this reading above the average of the last hour? | The last 60 readings of each cart, or sums of them |
| Have I ever seen this message before? | Every message. This grows without an end! |

The last line is a trap. Rules like this one need a limit, for example "in the last ten minutes".

And there's a second trap. The state lives in the memory of Rahul's laptop. If he starts the program again, all forty numbers are gone. A cart that had four warm readings begins at zero. Real programs for streams save their state from time to time, in a safe place. They also save the place in the log up to which they've read. This is called a **checkpoint**, and a later chapter is only about that.

## Play Sunday once more

Rahul has a treasure: the file from Sunday. On that day, he knows exactly what was true. One cart was really in trouble, and it was number 17.

So he plays the Sunday once more. He gives all 24,000 readings to the program, one after the other, as if they were coming in now. This is called a **replay**. It takes less than a second.

First with one warm reading, then with two, then with more. How often would Kiran's phone have made a sound?

| Warm readings in a row | Messages on Sunday | Message for cart 17 |
|---|---|---|
| 1 | 68 | 14:20 |
| 2 | 35 | 14:21 |
| 3 | 16 | 14:22 |
| 4 | 8 | 14:23 |
| 5 | **1** | **14:24** |
| 10 | 1 | 14:29 |

> **Kiran:** "Sixty-eight calls, and one of them is right. Or one call, and it's right. That isn't a hard question."

Four minutes later, but 67 messages fewer. And from 14:24, there were still 66 minutes until the kulfis were lost.

That's the choice in almost every stream: **if you wait a little, you know more.** If you answer at once, you're often wrong. How long you may wait doesn't depend on the computer. It depends on the person who must do something.

> [!NOTE]
> One Sunday is only one test. Rahul's rule fits this day perfectly, because he chose it with this day. He must also try it on days that he hasn't looked at.

## Try it with Sunday's file

Do you have Python? Then you can play Sunday, too. Download the file with all 24,000 readings: [thandi-gali-sunday.csv](files/thandi-gali-sunday.csv). It's made for this story.

Take the program from above, and put these lines under it:

```python
with open("thandi-gali-sunday.csv") as file:
    for row in csv.DictReader(file):
        on_reading(row["cart"], row["measured_at"], float(row["temp"]))
```

- `csv.DictReader` reads the file line by line, and each line knows its column names.
- The file is sorted by time, so the events come in the right order.
- `on_reading` doesn't know that it's an old day. It works in the same way with old and new events.

Save everything as `rule.py`, in the same folder as the CSV file. Open a terminal in this folder, and type `python3 rule.py`. On Windows, it's `python rule.py`.

You'll see one line: `14:24 Cart 17 is getting warm`. Now change `IN_A_ROW` to 1, and count the lines: there are 68. Then set it back to 5, and change `LIMIT` to -12. Now the message for cart 17 comes at 14:19, five minutes earlier. And on this Sunday, it's still the only one.

No Python? The [lab for this chapter](#labs/lab-st-first-rule) runs in your browser.

## How fast is fast enough?

"Now we need a really fast system," says Rahul. "I've read about one that answers in a few milliseconds!"

Kiran writes on the box again. Where does the time go?

| Step | Time |
|---|---|
| The box gets warm, the next reading comes | up to 1 minute |
| The rule waits for the fifth warm reading | 4 minutes |
| From the cart to the program and to the phone | about 2 seconds |
| Kiran sees it and calls | about 1 minute |

The program needs two seconds. The rule needs four minutes. If the program takes a few milliseconds instead, nobody will ever notice it.

So look at the whole way first, from the cart to the person. Find the longest part. And compare it with the time that you really have: here, it's 70 minutes.

> [!TIP]
> "Real time" is not a number. If somebody asks you for real time, ask: "How old may the news be, and what do you do then?" For a kulfi cart, it's a few minutes. For a card payment in a shop, it's less than a second. For the monthly order of sugar, it's a week.

## Thirteen readings at once

Still Tuesday, 15:23. Rahul has started his program again, with the new rule. The phone makes a sound: cart 23! That's Babu.

> **Kiran:** "Babu, your box is getting warm!"
>
> **Babu:** "Warm? I've got my hand in it, and it's freezing! What do you want from me?"

Rahul looks at the screen. Something is strange. For thirteen minutes, cart 23 had sent nothing at all. And at 15:23, thirteen readings came in, all at once.

Babu had stood under the railway bridge. It's cool there, and a train had just arrived with many hungry people. But there's no signal under the bridge. The sender kept its readings, and it sent them all as soon as it could. It can do that for the last 30 readings.

Here are some of the thirteen:

| Measured at | Came in at | Temperature | Warm in a row |
|---|---|---|---|
| 15:10 | 15:23 | -15.8 | 0 |
| 15:12 | 15:23 | -9.3 | 1 |
| 15:14 | 15:23 | -8.8 | 3 |
| 15:16 | 15:23 | -9.0 | **5, message!** |
| 15:18 | 15:23 | -12.7 | 0 |
| 15:22 | 15:23 | -15.5 | 0 |

The rule did its work. From 15:12 to 15:17, the box was warm, because Babu had sold and sold. But when the message came, it was already over.

So there are two clocks:

- **Event time:** when did it happen? The sender writes it down.
- **Arrival time:** when did we hear about it? The log writes it down.

Usually, they're only a second or two apart. Under the bridge, it was up to 13 minutes. What if Rahul had only the arrival time? Then thirteen different temperatures would all belong to one minute, 15:23. Nobody could understand that.

> **Rahul:** "The program must say *when* it was. And how old the news is."

From now on, the message has two times: "Cart 23, warm since 15:12, this news is 7 minutes old." The age belongs to the fifth warm reading, the one at 15:16. Kiran can decide for herself.

## Silence isn't cold

Kiran looks at the gap on the screen. After 15:09, nothing came in until 15:23.

> **Kiran:** "And if he had stood there for two hours? What would your program have said?"
>
> **Rahul:** "Nothing."
>
> **Kiran:** "And what does it say when everything is fine?"

Rahul opens his mouth, and closes it again. Nothing, too.

This is one of the quiet traps in every stream. A program that waits for events only does something when an event comes. If nothing comes, it doesn't notice. A broken sender looks exactly like a perfect cart.

So you need a second rule, and it works with the clock: *if a cart hasn't sent anything for ten minutes, say so.* It isn't an alarm for the seller. It says: "I can't see cart 23."

How do you build a rule for something that *doesn't* happen? That comes in chapter 7. For today, remember the question. Ask it about every stream that you see: **how would we know that nothing is coming any more?**

## The same rule in Azure Stream Analytics

A program on a laptop is good for learning. For forty carts and a whole summer, you take a service that runs day and night. In Azure, one of them is **Stream Analytics**. You write the rule in a language that looks like SQL:

```sql
SELECT
    cart,
    System.Timestamp() AS window_end,
    MIN(temp) AS coldest
INTO alarms
FROM readings TIMESTAMP BY measured_at
GROUP BY cart, HoppingWindow(minute, 5, 1)
HAVING MIN(temp) > -10 AND COUNT(*) >= 5
```

- `readings` is the input, for example Event Hubs. `alarms` is the output.
- `TIMESTAMP BY measured_at` says: use the time when it happened. If you leave it out, Stream Analytics takes the time when the event arrived.
- `HoppingWindow(minute, 5, 1)` means: every minute, look at the last five minutes.
- `System.Timestamp()` is the end of these five minutes. It's in world time, called UTC. 14:24 in Jaipur is 08:54 there.
- `MIN(temp) > -10` means: even the coldest reading was too warm. So all of them were.
- `COUNT(*) >= 5` means: at least five readings must be there.

A question in SQL usually gives you one answer, and then it's finished. This one keeps running, and it answers again every minute. In Stream Analytics, a query that keeps running is called a **job**.

It isn't quite the same rule as in Python. The Python program says it once. This query says it every minute, as long as the box is warm. On Sunday, that would have been 396 messages about cart 17. So you need one more step after it: only tell Kiran when something *changes*.

And think of Babu under the bridge. By default, Stream Analytics accepts an event only if it's at most 5 seconds late. If it's later, the event gets a new time, or it's thrown away. You choose which one. So with the default, his thirteen readings would bring no message at 15:23. You'd need a longer limit, for example 20 minutes. Chapter 5 is about that.

This query was checked with the Microsoft documentation. It wasn't run in Azure. The numbers come from the same rule in Python, on Sunday's file. What a window is, and which kinds there are, comes in chapter 4.

## Batch, small batches or a stream?

On Tuesday evening, Rahul is very happy with his stream. "I'll throw away the nightly report," he says. "Everything will be a stream!"

> **Rajesh:** "On Friday, I order sugar for the whole month. Will your stream call me at midnight?"

One question decides it: **who must do something, and until when?**

```mermaid
flowchart TD
  A{"Must somebody act on it?"} -- "no, only read it" --> B["Batch, once a day"]
  A -- "yes" --> C{"Until when?"}
  C -- "tomorrow" --> B
  C -- "in 15 minutes or more" --> D["Small batches"]
  C -- "in a few minutes or seconds" --> E["Stream"]
```

| Question at Thandi Gali | Best way | Why |
|---|---|---|
| Which cart is getting warm now? | Stream | Kiran wants to know it within a few minutes, and a new reading comes every minute |
| Which carts need more kulfi this afternoon? | Small batches, every 15 minutes | The van needs half an hour anyway |
| How much sugar do we need in June? | Batch | Rajesh orders only once a month |
| Which place sold best in April? | Batch | April is over. It can't change any more |
| Did all the sellers get the right pay? | Batch | It must be complete. One hour more doesn't matter |

Be fair to the first line, too. With 70 minutes, small batches every five minutes would also have saved the kulfis. The border isn't sharp. The stream wins here because the rule needs every single reading anyway, and because silence should be noticed soon.

Now look at the last line. A batch has one big advantage: when it starts, the day is over, and almost all the data is there. A stream must answer while something may still be missing. That's why money is often calculated in the evening, even in companies with very fast streams.

So Rahul keeps his report at six. It still has work to do. It just isn't the one who calls Kiran.

## What a stream costs you

A stream isn't simply a faster report. It's a different kind of work. Before you build one, look at these points:

- **It's always running.** A nightly job can fail, and in the morning you start it again. If a stream stops at 14:00, you see nothing from 14:01 on.
- **Somebody must watch it.** Also on Sunday. Sunday was the day when it mattered!
- **Events come late, twice or not at all.** A nightly report has hours to wait for late events. A stream must decide now.
- **It's harder to change.** A new rule must take over while the events keep coming.
- **You pay for it all the time.** A service that waits day and night costs something, even when nobody sells any kulfi.

If nobody needs the answer in the next hour, all this work doesn't help you.

## Wednesday, twenty to five

It's Wednesday, 13 May, 16:40. For two days, Raju stood in the shade of a large tree. Today, he's back at the bus station, in the sun. Kiran is on her way to the kitchen, with a glass of tea. The phone makes a sound. It's the first time today.

*Cart 17, too warm since 16:36, this news is a few seconds old.*

She puts the glass down on the stairs, and she's already calling.

> **Kiran:** "Raju! It's your box again! Is your lid open?"
>
> **Raju:** "Open? I'm sitting on it!"

For a second, it's quiet. On Monday, Rajesh had spoken to Raju for ten minutes, in front of everybody. About lids. About how important it is to close them.

> **Kiran:** "Push the cart to Geeta! She's at the school, 200 metres away. Go!"

Geeta has had her forty children, and her box is half empty. At 16:52, there are 130 kulfis from Raju in it. They're still hard. Kiran called in time, and they had no time to get soft. He sells them right there, beside her. At half past five, they're nearly all gone.

At six, in the kitchen, Rahul puts three days on the table. An open lid jumps up, and falls again. Raju's line climbs slowly, on Sunday and on Wednesday, in the same way.

> **Rahul:** "That's never a lid that somebody forgot to close. The cold is going out somewhere, all the time."

Rajesh turns the cart around. He takes off his glasses, and he moves his finger along the edge of the lid. At the back, the rubber is torn. The tear is as long as his finger. On cooler days, and in the shade, the box stayed cold enough. In the hot sun, it didn't.

He knows what to do about the rubber. But he blamed Raju in front of everybody, and Raju was right. He has to think about that for longer.

## Production checklist: before you build a stream

- You know the name of the person who acts on it, and how much time they have.
- You've written down how old the news may be.
- Each event has its own time, written by the sender, with the time zone.
- Each event says who sent it.
- There's a log between the senders and the processor.
- You know how many days the log keeps the events.
- You've tested the rule on old days, and you've counted the false alarms.
- The state has a limit. It doesn't grow forever.
- Something tells you when no events come any more.
- Something tells you when the processor itself has stopped.
- The message says when it happened, and not only when it was sent.
- You've asked if a batch would be enough.

## Interview corner

These questions come up early, even in interviews for other data jobs. The best answers begin with the person who needs the data, and not with a product.

**1. What's the difference between batch and streaming?**

<details><summary>Show answer</summary>

A batch works on data that has an end, for example yesterday. It starts, reads everything, and finishes. A stream works on data without an end. It handles each event as it comes, and it keeps running. I choose by one question: who must act on it, and until when?

</details>

**2. When would you not use streaming?**

<details><summary>Show answer</summary>

When nobody acts on the result in the next hour. Or when the result must be complete, like a monthly invoice. Then a batch is simpler, cheaper and easier to repeat.

</details>

**3. The business wants real time. What do you do?**

<details><summary>Show answer</summary>

I ask how old the data may be, and what they'll do with it. Often the answer is fifteen minutes. Then small batches are enough. If it's really seconds, I look at the whole way. The slowest part is often a person or a rule, and not the engine.

</details>

**4. What's state in a stream?**

<details><summary>Show answer</summary>

Everything that the processor must remember between two events, like a counter for each device. I keep it small, I give it a limit, and it must survive a restart. That's what checkpoints are for.

</details>

**5. Why do you put a log like Event Hubs in the middle?**

<details><summary>Show answer</summary>

So that the senders and the readers don't depend on each other. If my processor is down for ten minutes, the events wait. A second team can read the same events. And I can replay an old day to test a new rule.

</details>

## Check your understanding

**1. A report runs every day at 7:00 and never fails. A shop owner still says that it's too late for her. How can both be true?**

<details><summary>Show answer</summary>

"On time" only says that the report arrives at 7:00. It doesn't say how old the news in it is. Something from yesterday at 9:00 is already 22 hours old. Ask her until when she could still do something.

</details>

**2. The rule with five warm readings found cart 17 four minutes later than the rule with one reading. Why is it still the better rule?**

<details><summary>Show answer</summary>

It made one message on Sunday, and not 68. Kiran had 70 minutes, so four minutes cost her very little. But after 67 false alarms, she wouldn't have looked at the phone any more.

</details>

**3. A program counts the warm readings for each cart. You start it again, because you have a new version. What can go wrong?**

<details><summary>Show answer</summary>

The counters are its state, and they live in its memory. After the start, they're all zero. A cart with four warm readings must collect five again, so its message comes later. The state must be saved in a safe place.

</details>

**4. For half an hour, there's no message about any cart. Name two very different reasons.**

<details><summary>Show answer</summary>

Perhaps all the boxes are cold. Or no readings come in any more: the network is down, or the program has stopped. Without a second rule for silence, both look the same.

</details>

## Key takeaways

At nine in the evening, everybody has gone home. Only Rajesh is still in the kitchen, and Raju, who's cleaning his cart.

> **Rajesh:** "On Monday, I spoke about your lid. Why didn't you say anything?"
>
> **Raju:** "I had said it. In April. I put a piece of paper in with the money. *Cart 17, the rubber is torn.*"

Rajesh opens the drawer with the papers. He needs some time. Then he finds it. It's from 21 April, and there's a small drawing of a lid on it.

It had a sender, a time and a clear message. It only had no reader.

He puts it into his shirt pocket. On Thursday morning, cart 17 has new rubber, and Rajesh has put it in himself. At noon, he stands in Raju's queue at the bus station, like everybody else. "You were right about the lid," he says, so loudly that the whole queue can hear it. Then he buys one kulfi, and he pays for it.

- A number can be right, and still be too late. Always ask how old it is.
- First ask who must act, and until when. Then choose between batch, small batches and a stream.
- An event is one small fact with its own time. It's never changed.
- Four stations: sender, log, processor, receiver.
- A good rule waits a little and remembers a little. Test it on old days.
- There are two clocks: when it happened, and when you heard about it.
- Silence can mean "all is well" or "I can't see anything". Find out which.

One thing is still open. At seven on Wednesday, Rahul closed his laptop and took it home, as he does every evening. The program was on it, and so was the log. The carts sell until nine. For two hours, forty senders called, and nobody answered. Each of them keeps only its last 30 readings. The older ones are gone. Chapter 2 is about the place where nothing gets lost.

## Next steps

- Practise now, in the browser: [Three tanks on one roof](#labs/lab-st-first-rule). You write a rule with a memory, and the page checks it.
- See the log from close up: [Kafka and Event Hubs, the replayable firehose](#messaging-kafka).
- Read which Azure service brings which kind of event: [Event Grid, Event Hubs and Kafka](#why-events).
- See how a stream fills a table in a data platform: [Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming).
- Is SQL still new for you? Begin here: [Ch 1 · Ask your first question](#sql-select).

## Sources

- Microsoft Learn: [Big data architectures, batch and real time](https://learn.microsoft.com/en-us/azure/architecture/data-guide/big-data/)
- Microsoft Learn: [Choose a stream processing technology in Azure](https://learn.microsoft.com/en-us/azure/architecture/data-guide/technology-choices/stream-processing)
- Microsoft Learn: [Features and terms in Azure Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-features)
- Microsoft Learn: [Compare Event Hubs tiers, how long events are kept](https://learn.microsoft.com/en-us/azure/event-hubs/compare-tiers)
- Microsoft Learn: [Welcome to Azure Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-introduction)
- Microsoft Learn: [Time handling in Azure Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-time-handling)
- Microsoft Learn: [Hopping window](https://learn.microsoft.com/en-us/stream-analytics-query/hopping-window-azure-stream-analytics)
- Microsoft Learn: [TIMESTAMP BY](https://learn.microsoft.com/en-us/stream-analytics-query/timestamp-by-azure-stream-analytics)
- Microsoft Learn: [Real-Time Intelligence in Microsoft Fabric](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/overview)
- Apache Flink: [Overview, bounded and unbounded streams](https://nightlies.apache.org/flink/flink-docs-stable/docs/learn-flink/overview/)
