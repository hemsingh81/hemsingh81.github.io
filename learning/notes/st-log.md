---
title: Ch 2 · Ninety minutes that nobody can read
track: Streaming Data from Zero
date: 2026-12-29
summary: Build the place where nothing gets lost. Learn what a log is, how each reader keeps its own bookmark, why a cart must always write into the same book, and how long to keep the events. Told with an old milk book, sixty soft kulfis, and a seller whom nobody can help.
---

A program may stop. The data must not. After this page, you can explain what a log is with an old book and two ribbons. You can say where a reader goes on after a break. And you'll know why events in the wrong order bring wrong alarms.

## Learning objectives

After reading this page, you'll be able to:

- Explain why the log and the program must not live on the same computer.
- Describe the difference between a queue and a log with one everyday example.
- Say what an offset is, and why each reader needs its own bookmark.
- Choose where a new reader begins: at the start, at the end, or at a time.
- Explain what a partition is, and what a key does.
- Decide how long a log must keep its events.
- Play one evening again to answer a question that nobody had asked before.

## In short

A log is a book. New lines are only added at the end, and nobody tears out a page.

1. **The log has its own place.** It doesn't live with the programs. They stop and start, and the log is always there.
2. **Reading doesn't delete anything.** That's the big difference from a queue.
3. **Each reader has its own bookmark.** After a break, it goes on at exactly this line.
4. **A big log has several books, called partitions.** The order is only certain inside one book.
5. **The key chooses the book.** The same cart always writes into the same book.
6. **The log forgets by time.** You choose how many days it keeps.

## Words you need

| Word | Simple meaning |
|---|---|
| Log | A list of events. New ones are only added at the end |
| Offset | The place of an event in its partition, like a line number |
| Checkpoint | A saved bookmark: I've read up to here |
| Consumer group | One reader, or one team of readers, with its own bookmarks |
| Partition | One of several books that together make one log |
| Key | The value that chooses the book, for example the number of the cart |
| Retention | How long the log keeps an event |
| Replay | You read old events once more |
| Lag | How many events are still waiting for a reader |

## Thursday, nine o'clock: sixty soft kulfis

It's Thursday, 14 May 2026, in the kitchen of Thandi Gali Kulfi in Jaipur. The company has forty kulfi carts. Since Tuesday, a sender in each lid has sent the temperature every minute. Rahul, who works with the data, has built a small program for it. It calls for help when a box gets warm. Yesterday, it saved 130 kulfis from Raju's warm box. He's still smiling.

Then a woman comes in with a large bag. It's Radha. She puts it on the table, and it makes a wet sound.

> **Radha:** "Sixty kulfis, for my son's birthday. I bought them last night, at ten past seven. When I opened the bag, I had soup!"

She bought them from cart 8, in the school street. It belongs to Geeta, who's standing right there, with a cloth in her hand. Raju's 130 kulfis had been sold long before that. These sixty were her own.

> **Geeta:** "They were like stones when I gave them to you!"
>
> **Radha:** "Then why did I have thirty children with spoons?"

Rajesh, the founder, looks from one to the other. On Monday, he blamed a seller in front of everybody, and he was wrong. He won't do that again.

> **Rajesh:** "Nobody has to shout. We measure every minute. Rahul, how cold was cart 8 last night, at ten past seven?"

Rahul opens the laptop. He's proud. He looks for cart 8, for Wednesday, for 19:10. Then he isn't smiling any more.

> **Rahul:** "I don't know."

Rajesh gives Radha her money back, all of it. Nobody says a bad word about Geeta. But nobody can say that she's right, either. She opens her own bag, counts out the same money, and puts it on the table.

> **Geeta:** "I don't want anybody to think about it."

And she's out of the door, before Rajesh can answer. He looks at the money for a while. Then he puts it into the drawer.

## What's gone, and what isn't

What happened on Wednesday evening? Kiran, who looks after the forty carts, writes it on the lid of a cardboard box.

| When | What the senders did | What's left |
|---|---|---|
| Until 19:00 | They sent, and the laptop wrote it down | Everything |
| 19:00 | Rahul closed the laptop and took it home | Everything until 19:00 |
| 19:00 to 20:29 | They sent, but nobody answered | **Nothing** |
| 20:30 to 20:59 | They sent, but nobody answered | Everything, but only since this morning |

Why are the last thirty minutes there? Until Monday, each sender kept the whole day, for the file at night. Since Tuesday, it sends every minute, and it keeps only its last 30 readings. When Rahul opened the laptop on Thursday morning, all forty of them sent what they still had. The older readings were already gone.

So 90 minutes are missing, from forty carts. That's 3,600 readings. One of them is from cart 8, at ten past seven.

> **Kiran:** "What was broken?"
>
> **Rahul:** "Nothing. I went home."

It's an unpleasant answer. No machine had a fault. The program was on the laptop, and the log was on it, too. When one of them took a break, the other one had to go with it.

> [!NOTE]
> In this story, a box is "too warm" above minus 10 degrees. Rajesh chose this number for his own kulfi, because then it begins to get soft. It isn't a rule for food.

## The log must live somewhere else

"Then I'll leave the laptop here," says Rahul.

> **Kiran:** "Between the milk and the sugar, the whole summer? And when you change your program?"

She's right. On Tuesday alone, he started his program again five times. A new rule, a better text, a small mistake. A short break is no problem, because the senders keep 30 readings. But one day, he'll repair something for an hour. If the log stops together with the program, there's a hole again.

So there are two jobs, and they're very different:

- **The program thinks.** It changes often. It may stop, crash, and start again.
- **The log remembers.** It changes almost never. It must be there day and night.

You know this from every office. People go on holiday. The letter box stays on the wall.

This is the first rule for every stream: **keep the log away from the things that change.** It gets its own place, on a computer that nobody takes home. For the first try, Rahul takes an old computer that stands under the stairs. In the end, it'll be a service in the cloud.

But what does he put on it? His first idea isn't bad. And it doesn't work.

## The first try: a waiting line

Rahul knows waiting lines, called **queues**. A queue is simple. New messages come in at the back. A program takes the first one out, does the work, and then it's gone.

For work, this is very useful. "Bring ice to cart 12" is such a message. One driver takes it, and it's done. A second driver mustn't do it again.

So he builds a queue on the old computer. And he has two programs that need the readings:

- the alarm, which calls Kiran
- the store for the nightly report, which Rajesh reads

He tests it with the file from 10 May, the hot Sunday when cart 17 got warm. He lets the two programs take turns, so that each one gets every second reading of a cart. The result isn't pretty:

| | With all readings | With the queue |
|---|---|---|
| The alarm for cart 17 comes at | 14:24 | 14:28 |
| Readings in the nightly report | 24,000 | 12,000 |

The two programs take the messages away from each other! A reading that the alarm has taken never reaches the report. And the rule needs five warm readings in a row. It gets only half of them, so it needs twice as long.

There's one more problem. After the work, the message is gone. If Radha comes the next morning and asks about ten past seven, the queue is empty. It has done its job.

> [!TIP]
> There are also queues that give a copy to each program. In Azure Service Bus, that's a topic with subscriptions. This solves the first problem. But it doesn't solve the second one: when the message is done, you can't go back to it.

## The milk book

Rajesh has listened for a while. Now he goes to the shelf, and he puts a thick, old book on the table. There are two ribbons in it, a red one and a blue one.

> **Rajesh:** "This is how my father did it."

It's the milk book. Each morning at five, the milk is delivered. For each delivery, there's one new line: the number of the line, the day, how many litres. The rules are as old as the book:

- **You write only at the end.** Never in between.
- **You never cross out anything.** If a line was wrong, a new line says so: "Line 412 was wrong. It was 38 litres, not 40."
- **You may read as often as you like.** The line is still there afterwards.

And the ribbons? The red one belongs to Rajesh. Once a week, he reads from his ribbon to the end, adds up the litres, and pays. Then he moves the ribbon. The blue one belongs to Kiran. She reads every day, because she must know how much kulfi there'll be.

```mermaid
flowchart LR
  A["Milk delivery"] --> B["Milk book"]
  B --> C["Kiran, blue"]
  B --> D["Rajesh, red"]
```

Rajesh is five days behind, and Kiran isn't disturbed by it. Neither of them takes anything away from the other.

That's a **log**. The number of the line is called the **offset**. The person with a ribbon is a **consumer group**. And a ribbon that's in a safe place is a **checkpoint**.

> **Rahul:** "So the book doesn't know who has read what?"
>
> **Rajesh:** "Why should it? It's a book."

This is the whole difference. In a queue, the queue remembers what's done. In a log, each reader remembers for itself where it is.

## A log in a few lines

A log sounds like a big machine. But the idea fits on one page. Rahul writes it in Python, to understand it:

```python
log = []
bookmark = {"alarm": 0, "report": 0}

def append(event):
    log.append(event)                  # only at the end
    return len(log) - 1                # the offset: which line it is

def read_new(reader, work):
    while bookmark[reader] < len(log):
        event = log[bookmark[reader]]
        work(event)                    # first do the work
        bookmark[reader] += 1          # then move the bookmark
```

- `log` is a list. `append` puts each event at the end, and gives back its line number. Like most logs, it begins to count at 0.
- `bookmark` has one number for each reader. The alarm and the report don't disturb each other.
- `read_new` reads from the bookmark to the end. It never deletes anything.
- First comes the work, and then the bookmark moves. This order is important. The next section shows why.

A real log does much more. It writes to several disks, so that nothing is lost when one breaks. It lets thousands of senders in at the same time. But the promise is the same: you add at the end, you read from your bookmark.

## Stop, and go on at the same line

Now comes the test that failed on Wednesday. It's Friday, 12:12. The carts have been out since eleven. The log is running on the old computer under the stairs. Rahul's program is running on his laptop. And now he closes the laptop.

> **Kiran:** "What are you doing? It's lunchtime!"
>
> **Rahul:** "Eight minutes. Look at the log."

| Time | Lines in the log today | Read by the alarm | Still waiting |
|---|---|---|---|
| 12:12, he closes it | 2,880 | 2,880 | 0 |
| 12:16 | 3,040 | 2,880 | 160 |
| 12:20, he opens it | 3,200 | 2,880 | 320 |
| one second later | 3,200 | 3,200 | 0 |

The log has gone on writing, 40 lines a minute. The program finds its bookmark, reads the 320 lines that it has missed, and is up to date again. How many lines are still waiting is called the **lag**. It's the first number to look at when a stream is slow.

But where was the bookmark, while the laptop was closed? If it's only in the memory of the program, it's gone after a new start. So it must be saved in a safe place, too, for example in a file. That's the **checkpoint**.

And what if the program crashes between the work and the bookmark? There are two orders, and neither of them is perfect:

- **First the work, then the bookmark.** After a crash, the program does the last line once more. Kiran may get the same message twice.
- **First the bookmark, then the work.** After a crash, the program skips a line. Kiran may get no message at all.

Two messages are better than none. That's why most programs do the work first. How to live with things that come twice is the subject of chapter 11.

One problem stays. After seven in the evening, the readings are safe now. But if the program goes home with Rahul, nobody looks at them. So the program gets a second old computer, beside the first one.

> [!NOTE]
> The bookmark saves your place, but not what the program had in its head. The count of warm readings begins at zero after a new start, as you saw in chapter 1. That needs its own checkpoint.

## Where does a new reader begin?

Earlier on the same Friday, at 9:40, there had been a small surprise. Rahul had moved the old log from his laptop to the computer under the stairs. Then he had connected the alarm to it for the first time.

Kiran's phone makes a sound, and then a second one. *Cart 23, too warm since 15:12.* *Cart 17, too warm since 16:36.* Raju again! She's already calling.

> **Kiran:** "Raju! Your box! Run to Geeta!"
>
> **Raju:** "My box? I'm washing it. There's nothing in it but soap."

She looks at the message again, and this time she reads it to the end: "This news is 41 hours old." It was the alarm from Wednesday afternoon. The one about cart 23 was from Tuesday, and it was 66 hours old.

What had happened? The alarm was a new reader, so it had no bookmark yet. It began at the first line, and it read everything since Tuesday. The rule did its work very well, only much too late.

A reader without a bookmark must begin somewhere. You choose where:

| Where it begins | Good for | Be careful |
|---|---|---|
| At the oldest line | A report that needs everything | Old alarms go out again |
| At the end, only new lines | An alarm | What came in before the first start isn't read |
| At a time, for example today at 11:00 | A test, a repair, one question | You must know the time |

In Event Hubs, the Python reader begins at the end if you say nothing. For the alarm, Rahul chooses the end, too. For the report, he chooses the oldest line. And he adds one more rule: if the news is older than an hour, nobody gets a call.

> [!WARNING]
> This choice only counts when there's no usable bookmark. So the mistake is hard to see. In a test, everything is fine. Months later, somebody gives the reader a new name. For the log, it's a new reader. And all the old alarms go out once more. In Kafka, the same can happen when the bookmark points to a line that's already deleted.

## Three books at once

On Friday afternoon, Rajesh has news. He wants to have 400 carts next year, in all of Rajasthan.

Rahul reads about big logs. All of them do the same thing: they don't have one book, but several. In the milk trade, it would be the same. Imagine that three milk trucks come at five o'clock, and there's only one book and one pen. Two drivers have to wait. With three books and three pens, all of them can write at once.

One such book is called a **partition**. Together, all the partitions are one log. More books help in two ways:

- **More can be written at the same time.** In Event Hubs Standard, one partition takes about 1 MB in a second.
- **More can be read at the same time.** In one team of readers, each book has one reader. With three books, three programs can share the work. A fourth one would have nothing to do.

But the books alone aren't enough. You must also pay for enough capacity for all of them together.

And each book begins to count at 0. So a place in this log is always two things: the book and the line. A reader needs three ribbons now, one in each book.

Does Thandi Gali need that? Rahul calculates. One reading has about 65 characters. Forty carts send forty readings a minute. Even 400 carts would send only about seven in a second. That's far less than one book can take.

> **Rahul:** "One book would be enough for years. I still take three."
>
> **Kiran:** "Why, if one is enough?"

It's a fair question. In the Standard tier of Event Hubs, you can't change the number of books later. And three books don't cost more than one, because Event Hubs doesn't count the books on the bill. So a small reserve is sensible. A hundred books would only make more work.

Because there's a price, and it isn't money. Rahul finds it one hour later.

## When Raju's readings are in three books

If you say nothing, Event Hubs puts the events into the books in turn. The first one goes into book 0, the next one into book 1, then book 2, then book 0 again. All the books get the same number of lines. It looks very fair. Kafka fills one book for a while, and then it takes another one. The problem is the same.

Rahul builds it on the old computer, and he tests it with the hot Sunday. At 14:24, there's the message for cart 17. Perfect. He wants to go home.

But one test is still missing. He stops the alarm, and lets it catch up later, as it did at noon. Now there are three messages, and all of them are wrong: 14:32, 14:33 and 14:34.

He looks at where the readings of cart 17 are:

| Book | Readings of cart 17 since 14:20 | The fifth one |
|---|---|---|
| Book 0 | 14:20, 14:23, 14:26, 14:29, 14:32 | 14:32 |
| Book 1 | 14:21, 14:24, 14:27, 14:30, 14:33 | 14:33 |
| Book 2 | 14:22, 14:25, 14:28, 14:31, 14:34 | 14:34 |

When the program catches up, it reads a long piece of book 0 first. Then come book 1 and book 2. In book 0, there's only every third reading of cart 17. Until it has seen five of them, it's 14:32. Then it opens book 1, and there it's eleven in the morning again. The box was still cold, so the count goes back to zero. At 14:33, it finds the fifth warm reading for the second time. In book 2, the same thing happens at 14:34.

So the message comes three times, and the first one is eight minutes too late.

> **Rahul:** "But in the first test, it was right!"

Yes, because the program was fast enough. It took one line from each book, again and again, and so the order was right by chance. That's the worst kind of mistake. It works on all quiet days. It breaks on the day when the program is behind, and that's the day when you need it.

> [!IMPORTANT]
> A log promises the order **inside one partition**. Between two partitions, it promises nothing.

## The cart chooses the book

What does the rule need? It doesn't need the order of all forty carts. Nobody asks if Raju's reading came before Geeta's. It only needs the right order **for each cart**.

So all the readings of one cart must be in the same book. For this, the sender gives a **key** with each event. The key is the number of the cart. The log calculates the book from it, always in the same way.

Rahul's small log divides the number of the cart by three and takes what's left over:

| Cart | Divided by 3 | What's left is the book |
|---|---|---|
| 8, Geeta | 2, and 2 are left | Book 2 |
| 17, Raju | 5, and 2 are left | Book 2 |
| 31 | 10, and 1 is left | Book 1 |
| 39 | 13, and nothing is left | Book 0 |

Real logs calculate differently, so that names work as well as numbers. That's called a **hash**. But the idea is the same: the same key always gives the same book.

He repeats both tests, the fast one and the one that catches up. Both times, there's exactly one message: 14:24.

A good key has two properties:

- **It fits the question.** You ask about carts, so the key is the cart.
- **It has many different values.** With forty carts, the books fill up almost equally. If the key were the city, and all the carts were in Jaipur, everything would go into one book.

And now you see why you can't simply add a book later. With four books instead of three, the calculation gives other results. Of the forty carts, 29 would suddenly write into another book. Raju's old readings would be in book 2, and his new ones in book 1. For a while, the order would be broken.

## Try it with Sunday's file

You can see it for yourself. Take the file from chapter 1, with all the readings of the hot Sunday: [thandi-gali-sunday.csv](files/thandi-gali-sunday.csv). It's made for this story. Save this program as `books.py`, in the same folder:

```python
import csv
from collections import defaultdict

BOOKS = 3
books = [[] for _ in range(BOOKS)]
warm = defaultdict(int)

def choose_book(number, event):
    return int(event["cart"]) % BOOKS       # the key: always the same book
    # return number % BOOKS                 # no key: one book after the other

def rule(event):
    cart = event["cart"]
    warm[cart] = warm[cart] + 1 if float(event["temp"]) > -10 else 0
    if warm[cart] == 5:
        print(event["measured_at"], "Cart", cart, "is getting warm")

with open("thandi-gali-sunday.csv") as file:
    for number, event in enumerate(csv.DictReader(file)):
        books[choose_book(number, event)].append(event)

for book in books:                          # the program was away and catches up
    for event in book:
        rule(event)
```

- `%` gives what's left over after dividing. `17 % 3` is 2.
- `enumerate` counts the lines of the file, so `number` is 0, 1, 2 and so on.
- The last three lines read one book after the other, like a program that was away for a day.

Type `python3 books.py`, or `python books.py` on Windows. There's one line: `14:24 Cart 17 is getting warm`. Now remove the first `return` line, and take away the `#` in front of the second one. Start it again. There are three lines: 14:32, 14:33 and 14:34.

Not one reading was lost, and not one was changed. Only the order was different.

No Python? The [lab for this chapter](#labs/lab-st-log) runs in your browser.

## How long do you keep the book?

The milk books of thirty years stand on Rajesh's shelf. A log in the cloud isn't like that. It keeps each event for a certain time, and then it's gone. This time is called the **retention**.

Two things surprise many people:

- **It doesn't matter if anybody has read it.** A log deletes by time, and not by work. If a reader is away for longer than the retention, it loses events.
- **You can't delete one single event.** You can't take one page out of the book.

How long is long enough? Rahul wants to look up what's usual. Kiran has a better question.

> **Kiran:** "How late do people complain?"

Radha came the next morning. Last summer, a hotel complained after five days. So five days is the least. In Azure Event Hubs, the longest time depends on the tier, the price level that you choose:

| Tier | Keeps events for at most | Teams of readers |
|---|---|---|
| Basic | 1 day | 1 |
| Standard | 7 days | 20 |
| Premium | 90 days | 100 |

Basic is out, for two reasons: one day is too short, and there's only one team of readers. The alarm and the report need two. Standard with 7 days is enough. And Rahul must really set it. If you don't choose, it can be much shorter: Microsoft gives one hour as the default for Standard.

Seven days, that's 168,000 readings. All together, they need less space than a few photos on a phone.

And if somebody asks about last year? For that, a log is the wrong place. Let one more reader write everything into a cheap store. In Event Hubs, a function called **Capture** can do that for you. Basic doesn't have it, and in Standard it costs extra.

## The log in Azure: Event Hubs

On Saturday, the log moves from the stairs into the cloud. The service is called **Azure Event Hubs**. Another famous log is **Apache Kafka**. Both have the same idea, but not always the same words:

| Milk book | Event Hubs | Kafka |
|---|---|---|
| All the books together | Event hub | Topic |
| One book | Partition | Partition |
| Number of the line | Sequence number | Offset |
| A reader with a ribbon | Consumer group | Consumer group |
| The place where the ribbon is | Checkpoint | Committed offset |
| How long the book is kept | Retention time | Retention |

Event Hubs has an offset, too. It marks the place of an event, but it doesn't have to count 1, 2, 3. For counting, there's the sequence number.

And where is the ribbon? Kafka keeps the bookmarks of its readers itself. With Event Hubs, your program keeps them, usually in small files in Azure Blob Storage.

This command makes the log, with three partitions and seven days, which is 168 hours. The namespace `thandi-gali` must be there already. It's the house in which the log lives.

```bash
az eventhubs eventhub create \
  --resource-group kulfi \
  --namespace-name thandi-gali \
  --name readings \
  --partition-count 3 \
  --cleanup-policy Delete \
  --retention-time 168
```

`Delete` means that old events go away after this time. There's a second way, called `Compact`. It keeps the newest event for each key.

And this is how a sender gives the key, in Python. `producer` is the connection to Event Hubs:

```python
batch = producer.create_batch(partition_key=str(cart))
batch.add(EventData(json.dumps(event)))
producer.send_batch(batch)
```

- `partition_key` must be a text. That's why there's a `str` around the number. Microsoft warns that a number can be ignored. Then the events go into the books in turn again, and nobody tells you.
- `send_batch` waits until Event Hubs has the event. If that doesn't work, there's an error.

The last point is important for Babu, who often stands under the railway bridge without a signal. A sender may delete a reading only when the log has said: "I have it." Before that, nothing is safe. And if this answer gets lost, it sends the reading again. Then the same reading is in the log twice. Chapter 6 is about that.

Kiran finds a setting in the senders, and changes it from 30 readings to 600. That's a whole day.

These commands were checked with the Microsoft documentation. They weren't run in Azure. The numbers come from the small log in Python, with the file of Sunday, 10 May.

## Log, queue or table?

"So I'll put everything into a log from now on," says Rahul. Kiran only looks at him.

The question that decides it is: **who needs this message, and will anybody need it again?**

```mermaid
flowchart TD
  A{"What is it?"} -- "work, to be done once" --> B["Queue"]
  A -- "a fact, for several readers" --> C["Log"]
  A -- "only the newest value" --> D["Table"]
```

| At Thandi Gali | Best place | Why |
|---|---|---|
| "Bring ice to cart 12" | Queue | One driver does it, once. Then it must be gone |
| The temperature, every minute | Log | Two programs read it, and perhaps we need it again |
| Who drives which cart today? | Table | Only today's answer counts, and you look it up by the cart |
| All readings of this summer, for next year | Files in a cheap store | Nobody needs them quickly, and there are many |

A log has weak points, too. You can't ask it: "Show me only cart 17." You must read the whole book and skip the rest. You can't correct a line. And if one event makes the program crash, the program stands there and can't get past it. A queue can put such a message aside.

So the log is the place where the events come in and wait. Look-ups and reports get their own place, and they fill it from the log.

## Monday: the second bag

It's Monday, 18 May. The door opens, and Radha is standing there. She has the same large bag.

Geeta sees the bag, and she puts down her cloth.

> **Radha:** "Forty, for the neighbours. Last night, at quarter to eight. And it's soup again!"

Nobody speaks. Everybody looks at Rahul. He lets a small program read the log again, from Sunday at 19:00. It skips everything that isn't cart 8. This time, he doesn't have to say "I don't know". He turns the laptop around.

This is a new Sunday, one week after the hot one, so it isn't in your file:

| Sunday, 17 May | 19:43 | 19:44 | 19:45 | 19:46 | 19:47 | 19:48 |
|---|---|---|---|---|---|---|
| Cart 8 | -14.8 | -14.6 | -9.1 | -8.7 | -12.9 | -14.2 |

> **Rahul:** "From seven o'clock on, the box was cold. And here, at quarter to eight, the lid was open for two minutes. Somebody was buying a lot. That must be you."

Nobody had planned this question on Saturday. Nobody had written a program for it. The events were simply still there, and somebody could read them once more.

But Rajesh doesn't say "You see!" to Radha. He knows what the numbers don't show. They show the box. They don't show what happened after it.

> **Rajesh:** "How did you take them home?"
>
> **Radha:** "In the car, of course. I only had to pick up my son from cricket. They play under the lights now, and it always takes a bit longer. An hour, perhaps ..."

She stops. She looks at the bag. Then she puts her hand over her eyes.

> **Radha:** "On Wednesday, the cake wasn't ready."

## Production checklist: before you trust a log

- The log has its own place, and it doesn't stop when a program stops.
- A sender deletes an event only when the log has confirmed it.
- Each reader has its own name, and its own consumer group.
- Each reader has a bookmark for each partition. It's saved in a safe place, after the work is done.
- You've decided where a reader begins if it has no bookmark.
- Old alarms don't go out again when somebody starts from the beginning.
- Each event has a key, and the key fits the question.
- You've tested what happens when the program is behind and catches up.
- The number of partitions has a small reserve.
- You've set the retention yourself. It's longer than your longest break, and longer than the latest question.
- What you need for longer goes into a cheap store.
- Somebody sees it when the lag grows.

## Interview corner

These questions come up in almost every interview about Kafka or Event Hubs. Explain the idea first, and then the name.

**1. What's the difference between a queue and a log?**

<details><summary>Show answer</summary>

In a queue, a message is work. One consumer takes it, and after that it's gone. In a log, an event is a fact. Reading doesn't delete it. Each consumer group keeps its own place, so several teams can read the same events, and they can go back. A log deletes by time, and not because somebody has read something.

</details>

**2. Does Kafka or Event Hubs guarantee the order of events?**

<details><summary>Show answer</summary>

Only inside one partition. So I give all events that belong together the same key, for example the device ID. Then they land in the same partition. Across partitions, there's no order. And if somebody changes the number of partitions, the same key can go to another one.

</details>

**3. How many partitions do you choose?**

<details><summary>Show answer</summary>

I look at two things: how much data comes in at the busiest time, and how many readers must work side by side. In one consumer group, a partition has one active reader. So the number of partitions is the limit for the readers. I add a small reserve, because in Event Hubs Standard the number can't be changed later.

</details>

**4. Your consumer starts again, and some events are handled twice. Why?**

<details><summary>Show answer</summary>

It does the work first, and then it saves the checkpoint. If it crashes in between, the checkpoint is a little behind. So the last events come again. That's normal, and it's better than losing them. The work must be built in a way that a second time does no harm.

</details>

**5. You find a mistake in your processing. The results of the last two days are wrong. What do you do?**

<details><summary>Show answer</summary>

The events are still in the log, if the retention is long enough. I repair the program, and start it as a new consumer group from the time two days ago. It writes into a new table, so the old results stay until I've compared them. And I make sure that this replay doesn't send any messages to people.

</details>

## Check your understanding

**1. Two programs read from the same queue, and each of them gets only some of the messages. What would you change?**

<details><summary>Show answer</summary>

A queue gives each message to one program only. If both need all messages, use a log, and give each program its own consumer group. A topic with one subscription for each program is possible, too. But then you can't go back later.

</details>

**2. A reader was away for nine days. The log keeps the events for seven days. What does the reader find?**

<details><summary>Show answer</summary>

Its bookmark points to a place that isn't there any more. The events of the first two days are lost for this reader. A log deletes by time, and it doesn't ask who has read them. And be careful: with the default setting, a Kafka reader then jumps to the end. So it also misses the seven days that are still there.

</details>

**3. The events of a bank account are spread over four partitions, without a key. In quiet times, everything is right. After a break, the account is suddenly below zero for a moment. Why?**

<details><summary>Show answer</summary>

When the program catches up, it reads a long piece of one partition, and then of the next one. So it can see a payment before the money that came in earlier. Use the account number as the key. Then all its events are in one partition, in the right order.

</details>

**4. An alarm program gets a new name for its consumer group. A minute later, hundreds of old alarms go out. What happened?**

<details><summary>Show answer</summary>

For the log, the new name is a new reader without a bookmark. It was set to begin at the oldest event. For an alarm, let a new reader begin at the end, and don't send news that's too old.

</details>

## Key takeaways

Radha has gone. She has a new bag with her, one with ice in it, and ten kulfis from Rajesh. Only Geeta is still standing in the kitchen.

> **Geeta:** "So they were like stones. On Wednesday, too."
>
> **Rajesh:** "It looks like it. But for Wednesday, we'll never have the line."
>
> **Geeta:** "Then I can have my money back?"
>
> **Rajesh:** "No."

She looks at him. He points at her bag.

> **Rajesh:** "Not from me. Look into the small pocket. On Thursday evening, your bag was hanging at the door, while you washed the cart."

She opens it. There's the money, all of it, and a piece of paper around it. Rajesh's handwriting. The date is 14 May.

> **Geeta:** "That's Thursday! On Thursday, nobody knew anything."
>
> **Rajesh:** "That's why."

She reads what's on the paper. *The gap was ours, not yours.*

For four days, it had waited there for its reader. And nothing had got lost.

- The log has its own place. Programs may stop, and the log goes on.
- Reading doesn't delete anything. Each reader has its own bookmark.
- First do the work, then move the bookmark. Twice is better than never.
- Decide where a new reader begins. An alarm begins at the end.
- The order is only certain inside one partition. The key keeps together what belongs together.
- Test your program when it's behind, and not only when it's fast.
- The log forgets by time. Ask how late the questions come, and set the retention yourself.
- If data is missing, that's the fault of the system. Don't let a person pay for it.

One thing is still strange. When Rahul looked at Sunday evening, he also saw a line from cart 31. It came in at 19:46, between two others from the same minute. But the time that the sender had written into it was *1 January 2000, 00:07*. The cart had got a new battery. The log had put the line in the right place, and its clock was 26 years behind. Which time do you believe? Chapter 3 is about the two clocks.

## Next steps

- Practise now, in the browser: [The parcel book](#labs/lab-st-log). You build a small log with keys and bookmarks, and the page checks it.
- Go deeper, with everything that a big system needs: [Kafka and Event Hubs, the replayable firehose](#messaging-kafka).
- Read why a team chooses Event Hubs, Event Grid or Service Bus: [Event Grid, Event Hubs and Kafka](#why-events).
- Read the first chapter again: [Ch 1 · The report that was never late](#st-first-stream).

## Sources

- Microsoft Learn: [Features and terms in Azure Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-features)
- Microsoft Learn: [Compare Event Hubs tiers](https://learn.microsoft.com/en-us/azure/event-hubs/compare-tiers)
- Microsoft Learn: [Balance the partitions between several readers](https://learn.microsoft.com/en-us/azure/event-hubs/event-processor-balance-partition-load)
- Microsoft Learn: [Add partitions to an event hub](https://learn.microsoft.com/en-us/azure/event-hubs/dynamically-add-partitions)
- Microsoft Learn: [Availability and consistency in Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-availability-and-consistency)
- Microsoft Learn: [Event Hubs Capture](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-capture-overview)
- Microsoft Learn: [Queues, topics and subscriptions in Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-queues-topics-subscriptions)
- Microsoft Learn: [Create an event hub with the Azure CLI](https://learn.microsoft.com/en-us/cli/azure/eventhubs/eventhub)
- Microsoft Learn: [EventHubProducerClient in Python](https://learn.microsoft.com/en-us/python/api/azure-eventhub/azure.eventhub.eventhubproducerclient)
- Apache Kafka: [Introduction, topics and partitions](https://kafka.apache.org/intro)
