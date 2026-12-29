---
title: Start here · Twelve things behind a door
track: Streaming Data from Zero
date: 2026-12-29
summary: The map of the track. Behind a small door, there's a shelf with twelve things, and each of them belongs to a day on which somebody knew something too late. Play a first stream with kulfi sticks, see the six stations between "it happens" and "somebody helps", and choose the chapter that you need today.
---

Behind the door under the stairs, there's a shelf. On it, there's a rubber ring, an old bag, a keyboard, and a ticket for Gate 3. Asha thinks that somebody has forgotten to tidy up. But Kiran has put each thing there herself, and she's kept each of them for a reason.

After this page, you know what the twelve chapters are about, and which one you need first.

## Learning objectives

After reading this page, you'll be able to:

- Say what a stream is for, and when a report is enough.
- Play a small stream yourself, and feel why a rule needs a memory.
- Name the six stations between "it happens" and "somebody helps".
- Find the chapter for the problem that you have today.
- Plan your practice, with one lab for each chapter.

## In short

**Streaming** means that you work with data while it's still coming in. You don't wait until the day is over. You do that when somebody can still change something: cool a box, stop a payment, call a person.

This track teaches it from zero. It has twelve chapters:

- Chapters 1 to 3: understand what a stream is, where it's kept, and which clock is right.
- Chapters 4 to 7: calculate while it moves.
- Chapters 8 to 10: build it, and choose the right tool.
- Chapters 11 and 12: run it, also when the light goes out, and when everybody comes at once.

After them, there are two pages with 36 interview questions.

In each chapter, something has already happened, and the person who could help doesn't know it yet. **The whole track is about the time between these two moments.**

The company and the people are invented. The numbers come from small programs that we ran. We checked the rules of the services in their documentation, but we didn't run anything in Azure.

## Words you need

| Word | Simple meaning |
|---|---|
| Event | One small fact with a time, for example "cart 17, 14:20, minus 9.8 degrees" |
| Stream | Events that keep coming, without an end |
| Sender | The thing or the program that reports an event |
| Log | A book for events. New ones are written at the end, and reading doesn't delete anything. Old pages go after some days |
| Window | A piece of the stream in which you add something up |
| State | What a program remembers between two events |
| Lag | How far a program is behind |
| Batch | The other way: collect everything first, and then calculate it in one go |
| Query | A question to the data, for example in SQL |
| Job | A program for a stream that keeps running |

## Tuesday evening: line 6

It's Tuesday, 7 July 2026, six o'clock. It's raining again in Jaipur. All the carts are in the yard, and nobody needs ice. In the kitchen, it's so quiet that you can hear the freezer.

Asha has sold kulfi here since yesterday. In her hand, there's a kulfi stick, and on it, there's a sentence in Rahul's handwriting. He's sitting in a train right now. It's his first free day, and he doesn't know where the train goes.

On the door under the stairs, there's a page with six lines. It says what to do when a program stands still. Kiran wrote it herself. Line 6 ends like this: *Off for more than three days? Call Rahul.*

> **Kiran:** "Today at twenty past two, the screens in the four shops stood still, and he had no signal. This page was enough. But for more than three days, it isn't. So write down what's on the stick."

Asha crosses out *Call Rahul*. Then she copies the stick, word by word. She leans on the door while she's writing, and the door opens.

She looks inside. There's no computer there any more, only a big fan. Above it, there's a shelf. And on the shelf, there are twelve things in a row, like in a very small museum.

> **Asha:** "Can that go?"
>
> **Kiran:** "No!"

Sonu is sitting on the freezer, with his wet shoes beside him. He drives the ice van. It's his first evening without ice since May.

> **Sonu:** "I know some of those. I was there." He points at an old sugar scoop. "That evening, I drove the last two bags of ice to a locked gate. Nobody has ever told me why."
>
> **Asha:** "That's chapter eleven."
>
> **Sonu:** "Good. Then I'll start there."
>
> **Asha:** "You can't start there."

Sonu looks at the rain, and at his shoes.

> **Sonu:** "I've got time. Where can I start?"

> [!NOTE]
> In this story, a box is "too warm" above minus 10 degrees. On this page, there's also a rule with five warm readings. Both were made up for this kulfi company. They aren't rules for food.

## Forty carts, and what each person asks

The company is called **Thandi Gali Kulfi**, which means "cool lane". Kulfi is an Indian ice cream on a stick. Forty carts bring it into the streets of Jaipur. In each lid, there's a small sender. It measures the temperature every minute.

The twelve chapters begin on Monday, 11 May 2026, the day after the hottest Sunday of the year. They end on 2 July, when the rain is nearly there.

| Person | Job | The question this person asks |
|---|---|---|
| **Rahul** | Looks after the data. In May, streams were new to him, too | "Why is the number right, and still no help?" |
| **Kiran** | Looks after the carts, with three phones | "Who has to go where, now?" |
| **Rajesh** | Founded the company. Says less than he knows | "And with four hundred carts?" |
| **Raju, Geeta, Babu, Lata, Usha, Shyam** | Sell kulfi in the street | "Why did nobody call me?" |
| **Sonu** | Drives the ice van | "Is this really the right address?" |
| **Asha** | Studies computing. Comes in chapter 12, and gets a cart | "Who's missing on this page?" |

Read the last column once more. Nobody asks for more data. They all want to know something *in time*.

## Two rows of sticks

> **Sonu:** "Show me one thing. But without a computer."

Asha takes a handful of clean sticks. She writes a number on each of them, and she puts them face down on the table. They're real readings from that hot Sunday, one for each minute. She'll turn them over one by one.

> **Asha:** "You're sitting in the van. Your ice is enough for one trip. When the box is getting warm, say *now*. Too warm is everything above minus 10."

Play along. Cover the table with your hand, and uncover one number after the other. Here's the first row:

| Minute | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Degrees | -15.3 | -16.1 | -15.4 | **-8.0** | **-8.5** | **-9.4** | -12.5 |

At the fourth stick, Sonu shouts: "Now!" Asha turns over the last three. The box is getting cold again.

> **Asha:** "Somebody only opened the lid and sold a few. You've driven off with your ice for nothing."

She puts down the second row. This time, he wants to be careful:

| Minute | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Degrees | -10.6 | -10.1 | **-9.8** | **-9.4** | **-8.9** | **-8.5** | **-8.1** | **-7.7** |

At the third stick, he presses his lips together. At the fourth one, too. At the fifth one, he asks if somebody could please close that lid. At the eighth one, he can't stand it any longer.

> **Sonu:** "Now! Or? What comes next?"
>
> **Asha:** "I don't know. You're in the van. The next minute hasn't happened yet."

That was a **stream**. In a report, you see the whole row, and it's easy to be clever. In a stream, you only see what has come so far, and you still have to decide.

If you speak too early, you drive for nothing. If you speak too late, the kulfi is soup. So you need a rule, and it has to remember something: *Not at the first warm reading. At the fifth one in a row.* In the first row, it stays quiet. In the second row, it speaks at the seventh stick.

The second row is cart 17. On that Sunday, nobody turned over the sticks. They were all lying in a report, neatly in a row, on Monday morning at six. The 160 kulfis had been soup since half past three on Sunday. That's chapter 1.

## Do you need a stream at all?

Perhaps not. A stream never sleeps, so somebody has to look after it. A report is much less work:

| | Report (batch) | Stream |
|---|---|---|
| When does it calculate? | When the day is over | With each event, or every few seconds |
| What does it see? | Everything that came in | Only what has come so far |
| The answer is | Late, but nearly complete | Early, and sometimes it needs a correction |
| A typical mistake | Right, and no use any more | Quick, and something was still missing |
| Good for | Bills, months, comparisons | Alarms, stock, everything that spoils |

> **The fact that decides:** is there a person or a machine that can still do something in the next few minutes? Then a stream is worth it. Will nobody look before tomorrow? Then take the report, and sleep well. Between the two, there are small batches, for example every five minutes. Often, they're enough.

At Thandi Gali Kulfi, both exist until the end. The night report never became a stream. Nobody reads it before breakfast.

**Think of it like this:** a report is a photo of the street. With a stream, you're standing at the open door. For an album, you take the photo. If you want to catch the bus, you go to the door.

## Six stations between "it happens" and "somebody helps"

> **Sonu:** "So a box gets warm, and then I drive off. What can go wrong there?"

Asha turns over a delivery note, and she draws the way of one single event:

```mermaid
flowchart TB
  A["It happens<br/>Ch 1 and 9"] --> B["Sender<br/>Ch 3 and 6"]
  B --> C["Log<br/>Ch 2 and 12"]
  C --> D["Program<br/>Ch 4, 5, 8, 10"]
  D --> E["Message<br/>Ch 7 and 11"]
  E --> F["Somebody helps<br/>Ch 1 and 12"]
```

At each station, time can get lost. And at most of them, nobody notices it:

| Station | What can happen there | What people say then |
|---|---|---|
| It happens | Something is deleted, and nobody writes it down | "But I can see it on the screen!" |
| Sender | The clock is wrong, or an event is sent twice | "An hour with eighty-two minutes?" |
| Log | It's on a laptop, and the laptop went home at seven | "For Wednesday, we'll never know" |
| Program | It closes the hour from three to four, and some readings are still on their way | "Where's my ice?" |
| Message | It goes to the wrong person, or it comes twice | "I'm at a wedding!" |
| Somebody helps | The page is half an hour old, and it's green | "It's only just turned red!" |

Chapter 1 has only four stations. Here, the beginning and the end are on the map, too, because that's where the people are.

If news came too late, start your search in the middle. Look into the log. Is the event there, with the right time, and did it come in at once? Then the trouble comes after it. If not, the trouble comes before it. This one look cuts the work in half.

## The shelf with two times

> **Sonu:** "And these things here?"

Kiran takes the rubber ring from the shelf, and she wipes off the dust. There's a small label on it, on a piece of string. All twelve things have one. On each label, there are two times.

> **Kiran:** "Up here, there's when it happened. And below it, when somebody knew it who could still have done something. Or could have, if it had been earlier."

Look at the two times first, and only then at the rest. How much lies between them?

| The thing | It happened | We knew it | The chapter, and what you can do after it |
|---|---|---|---|
| A torn rubber ring | Sun, 14:20 | Mon, 6:00 | [Ch 1 · The report that was never late](#st-first-stream): choose between a report and a stream, and write a first rule |
| A sticky bag | Wed, 19:10 | Never | [Ch 2 · Ninety minutes that nobody can read](#st-log): keep events so that nothing gets lost |
| A small battery | Tue, 14:10 | 16:00 | [Ch 3 · The phone that didn't ring](#st-time): choose the right clock, and repair a wrong time |
| A pistachio in a matchbox | Fri, 13:55 | Sat, in the evening | [Ch 4 · The hour that hid ten minutes](#st-windows): cut a stream into pieces, and see what the cut hides |
| An ice list with a wet corner | Thu, 15:45 | 16:30 | [Ch 5 · The list that couldn't wait](#st-late): decide how long you wait for late events |
| A rubber stamp | Mon, 16:33 | Tue, 14:40 | [Ch 6 · The hour with eighty-two minutes](#st-memory): notice what comes twice, and forget at the right time |
| A family photo with a hole | Thu, 15:02 | 15:41 | [Ch 7 · The phone that rang at a wedding](#st-joins): bring two things together, and notice what doesn't come |
| An old keyboard | Sun, 14:10 | 14:19 | [Ch 8 · A kulfi in each hand](#st-stream-analytics): build a first job in Azure that others can run |
| A sponge on a string | Tue, 11:03 | Thu, 8:30 | [Ch 9 · Sixty rose kulfis](#st-cdc): make a stream out of the changes in a database |
| A delivery note | A hundred years ago | Mon, 10:35 | [Ch 10 · A lorry in a narrow lane](#st-engines): choose a tool with five questions |
| A sugar scoop | Sat, 20:20 | 21:20 | [Ch 11 · Eleven seconds in the dark](#st-restart): start again after a crash, and do nothing twice |
| A ticket for Gate 3 | Sun, 17:45 | 18:12 | [Ch 12 · Thirty boxes, one number](#st-busy): find out why a stream falls behind |

> **Sonu:** "The one with the lorry. *A hundred years ago?*"
>
> **Kiran:** "That's how long the lane has been too narrow. We could have asked."
>
> **Sonu:** "And my scoop?"
>
> **Kiran:** "At twenty past eight, Usha's box was cold again. At twenty past nine, we were sure of it. By then, you were standing at her locked gate, with our last ice."

The twelve chapters are one long story. But each one explains its own problem from the start. If you begin in the middle, you only miss how the story started.

## Nearly always, somebody knew it

Asha has read all twelve labels. Now she reads them a second time, and more slowly.

> **Asha:** "Raju was standing beside his box. Usha had told you about two o'clock in April. The man with the popcorn knew that Shyam had Lata's cart. And I stood at the top of the stadium and waved."
>
> **Kiran:** "Yes."
>
> **Asha:** "Then it was never a secret. In nearly all of them, somebody knew it."

Kiran hangs the label back on the rubber ring.

> **Kiran:** "That's why they're here."

You could think that this track is about fast computers. It's more about a way: from somebody who knows something, or from a box that measures something, to somebody who can help. The computers are only a part of this way.

Three questions help you with every stream. You'll meet them in each chapter:

1. **Who can still do something, and until when?** If you don't know that, you can't say what *fast enough* means.
2. **How old is this number?** A page without a time always looks fresh.
3. **What does silence mean here?** Perhaps all is well. Or perhaps nobody can call.

## The map of the twelve chapters

> **Sonu:** "Do I need all twelve before I can understand the one with my ice?"
>
> **Asha:** "No. Look."

An arrow means: it's easier if you read this one first.

```mermaid
flowchart TB
  A["First stream<br/>Ch 1"] --> B["The log<br/>Ch 2"]
  B --> C["Two clocks<br/>Ch 3"]
  C --> D["Windows<br/>Ch 4"]
  D --> E["Late events<br/>Ch 5"]
  E --> F["Memory<br/>Ch 6"]
  F --> G["Joins<br/>Ch 7"]
  F --> H["First job<br/>Ch 8"]
  F --> K["Restart<br/>Ch 11"]
  H --> J["Which tool?<br/>Ch 10"]
  B --> I["Table changes<br/>Ch 9"]
  B --> L["Too busy<br/>Ch 12"]
```

- **Chapters 1 to 6 are one road.** Go along it slowly. All the others begin somewhere on it.
- **Chapter 2 carries the most.** It gives you three words, *bookmark*, *key* and *partition*, and they come back in nearly every chapter after it.
- **Chapter 5 is the hardest thought.** It isn't long, but it's new for nearly everybody: you never know if everything is there.
- **Chapters 9 and 12 can come early.** If you need them at work, you can read them after chapter 2. Chapter 12 looks back at chapters 5 and 6 a few times.

So for the scoop and his ice, Sonu needs the first six chapters, and then chapter 11. He counts on his fingers.

> **Sonu:** "Seven. That's a lot for two bags of ice."
>
> **Asha:** "The first one is about a hot afternoon at the bus station. It's quite short."

## If a tool writes the query

There are AI tools that write a query from one sentence. For streams, that's tempting, because the queries are short. But look at the shelf. Not one of these twelve things is there because somebody couldn't write a query.

A tool can write you a query that runs. It can't know this:

- **Which time do you mean?** Without a word about it, Stream Analytics takes the time at which an event arrived, and not the time at which it happened. Under a bridge without a signal, that's a big difference.
- **What should happen with late events?** Wait, correct, or leave them out? Only somebody who knows the street can decide that.
- **What if an event comes twice?** In a small test, it hardly ever does.

So ask the tool for the query. Then ask it these three questions, and test the query with a day that you know by heart.

> **Limit:** don't give a tool the data of real customers, unless your company allows it.

## What you need on your desk

You can read and listen to everything here without installing a thing. If you want to try more:

| You want to | You need |
|---|---|
| Do the labs | Only this browser. You write a little JavaScript, and the page checks it |
| Play the hot Sunday yourself | Python, and [the file with 24,000 readings](files/thandi-gali-sunday.csv). It's made for this story |
| Understand the queries | A little SQL: `SELECT`, `WHERE` and `GROUP BY` |
| Build the job from chapter 8 | An Azure account. A running job costs money, also at night. So stop it when you're finished |

If you don't know any SQL yet, read [one table](#sql-select) and [groups](#sql-grouping) first. After these two, you're ready for the first query here.

## Where should you begin?

Choose the line that sounds like your own week:

| Your situation | Read in this order |
|---|---|
| You've never worked with a stream | [1](#st-first-stream), [2](#st-log), [3](#st-time), and then one after the other |
| Your report is right, but it always comes too late | [1](#st-first-stream), then [10](#st-engines) |
| Your numbers are different each time you look | [3](#st-time), [4](#st-windows), [5](#st-late) |
| Something is counted twice | [6](#st-memory), then [11](#st-restart) |
| You must build something in Azure this month | [1](#st-first-stream), [2](#st-log), [8](#st-stream-analytics) |
| Other programs need the changes from your database | [2](#st-log), then [9](#st-cdc) |
| Your stream runs, but it's always behind | [2](#st-log), then [12](#st-busy) |
| You have an interview soon | [Part 1](#st-interview-tier1) and [part 2](#st-interview-tier2). They show you which chapters you need |

These are short ways, and some of them jump over an arrow. That's all right. If something is unclear, go back one arrow on the map.

Each chapter is cut into five to ten lessons, and most of them take 10 to 15 minutes. All twelve chapters have 97 lessons. So with one lesson a day, you need a bit more than three months.

## Practise: twelve small labs

Each chapter has a lab with a little story of its own. The labs run here in your browser, and you can't break anything.

| After chapter | Lab | Minutes |
|---|---|---|
| 1 | [Three tanks on one roof](#labs/lab-st-first-rule) | 25 |
| 2 | [The parcel book](#labs/lab-st-log) | 30 |
| 3 | [Five huts and five wrong clocks](#labs/lab-st-time) | 30 |
| 4 | [The swing in the park](#labs/lab-st-windows) | 30 |
| 5 | [The sparrow count](#labs/lab-st-late) | 35 |
| 6 | [The library that counted twice](#labs/lab-st-memory) | 35 |
| 7 | [The bike that didn't come back](#labs/lab-st-joins) | 40 |
| 8 | [The oven that calls the baker](#labs/lab-st-stream-analytics) | 40 |
| 9 | [The kite in the window](#labs/lab-st-cdc) | 40 |
| 10 | [The boat for the wedding](#labs/lab-st-engines) | 40 |
| 11 | [The post office with the tired lamp](#labs/lab-st-restart) | 45 |
| 12 | [Thirty parcels for one door](#labs/lab-st-busy) | 45 |

Do the lab on the day after the chapter. A small pause makes it harder, and that helps you to remember.

## What these chapters leave out

These chapters make you good at one stream in one company. In a large system, other questions come up:

| Your next question | Where to go |
|---|---|
| When should programs talk with events at all? | [Why events?](#why-events) |
| Queue, topic or log: which service is right? | [How to choose a message service](#messaging-choosing) |
| How does Kafka work in detail? | [Kafka](#messaging-kafka) |
| How does a stream fill the tables of a data platform? | [Streaming with Delta tables](#de-delta-streaming) |

Keep these for later. First build one small stream that calls one person at the right time.

## The thirteenth place

At the right end of the shelf, there's a free place. Kiran puts the kulfi stick there, the one with line 6. Then she takes a new label and a pencil, and she gives both to Asha.

> **Asha:** "What happened?"
>
> **Kiran:** "The four screens stood still. Today, at 14:20."
>
> **Asha:** "And when did somebody know it who could help?"
>
> **Kiran:** "At 14:21. It was me. I only had to read what's on the door."

One minute. No other label on this shelf has such a small number, and Rahul wasn't even there.

Now it's your turn. Think of something from your work or your home that somebody knew too late. The milk was finished. A parcel was at the neighbour's. A customer waited. Write your own label:

```text
MY THIRTEENTH LABEL
What happened, in one sentence:
It happened at:
Somebody who could help knew it at:
Until when could they still do something:
Who or what knew it first:
What was in the way:
What would silence have meant:
```

A small thing is fine. Keep the paper. After each chapter, look at it again, and see if you now know what was in the way.

## Check your understanding

**1. In a report, you can see that cart 17 got too warm at 14:20. Everything in it is right. Why didn't it help?**

<details><summary>Show answer</summary>

It came at six on the next morning. At that time, nobody could do anything any more. A right number can be too late.

</details>

**2. Why does the rule wait for the fifth warm reading, and doesn't call at the first one?**

<details><summary>Show answer</summary>

A single warm reading often only means that somebody has opened the lid. The rule remembers how many came in a row. So it's a few minutes later, but it nearly never calls for nothing.

</details>

**3. An alarm didn't reach anybody. Where do you look first, and why?**

<details><summary>Show answer</summary>

Into the log. If the event is there, with the right time, and it came in at once, the trouble comes after it: the program, the message or the person. If it's missing, late, or has a wrong time, the trouble comes before it: the sender or the network.

</details>

## Key takeaways

The train in which Rahul is sitting has a driver, and she's Babu's daughter. Babu sells kulfi under the railway bridge. Every afternoon, her train stops there for one minute, and he brings her a kulfi. It's always late, and he's never found out why.

At five past seven, Asha's phone makes a sound. And again. And once more. Three messages, all in the same second. The train had no signal, and now it has one again. Rahul has written the time into each message himself. Of course he has.

> *17:31. The train is standing still. Don't come.*
>
> *18:12. It's running again. Don't call.*
>
> *18:13. Is the door nice?*

Kiran knows these words. She wrote nearly the same ones to him on a Sunday in June. She looks out of the window for a while, so that nobody sees her laughing.

There's a photo, too. A field, very green and very wet. At the edge, there's a red light for the train. And in the middle of the field, a peacock is dancing in the rain, with his whole tail open. Below it, there's one more line:

> *There's only one track. She has to wait here until the other train has gone past. She has to do that before the bridge, too, every afternoon. That's why she's late.*

> **Asha:** "Does Babu know that?"
>
> **Kiran:** "I don't think he's ever asked her. They've only got one minute."

Asha takes a second label. In the upper line, she writes: *17:31*. In the lower line, she writes: *19:05*.

> **Sonu:** "That's very late."
>
> **Asha:** "Late, yes. But not *too* late. Tomorrow afternoon, he'll be standing there again, and looking up."

And she calls Babu.

When she turns round again, nobody is sitting on the freezer, and the wet shoes are gone. The notebook with Rahul's twelve chapters was lying on the table, and it's gone, too. And on the shelf, between the wall and the sticky bag, there's a round place without dust. Somebody has taken the rubber ring.

- Streaming is for the time in which somebody can still do something.
- In a stream, you only see what has come so far. So many rules need a memory.
- Always look at two times: when it happened, and when somebody knew it who could help.
- There are six stations between them. The log is the best place to begin your search.
- A report is less work. Take it if nobody looks before tomorrow.
- Nearly always, somebody knew it already. Build the way from this person to the one who can help.

## Next steps

- Sonu begins at the bus station: [Ch 1 · The report that was never late](#st-first-stream). It's Monday, six o'clock.
- Do you know streams already? Try the labs of [chapter 5](#labs/lab-st-late) and [chapter 6](#labs/lab-st-memory). If both are easy, begin with [chapter 7](#st-joins).
- Do you only need a reminder, quickly? [The cheat sheet](#st-cheatsheet) has all twelve chapters on one page.
- Do you want to test yourself? Take [part 1 of the interview questions](#st-interview-tier1), and cover the answers.

## Sources

- Microsoft Learn: [What is Azure Stream Analytics?](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-introduction)
- Microsoft Learn: [What is Azure Event Hubs?](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-about)
- Microsoft Learn: [TIMESTAMP BY, the time of an event](https://learn.microsoft.com/en-us/stream-analytics-query/timestamp-by-azure-stream-analytics)
