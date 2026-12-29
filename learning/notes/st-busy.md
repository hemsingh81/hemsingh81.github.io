---
title: Ch 12 · Thirty boxes, one number
track: Streaming Data from Zero
date: 2026-12-29
summary: What happens when more comes in than you can manage? Learn to read a lag in minutes, to find a hot partition, and to see why more computers often don't help. Then do less work for each line, choose a better key, and pay only for what's needed. Told with thirty boxes in a stadium, a gate that everybody has to use, and a page that shows the past.
---

A stream is never the same size. It's quiet for weeks, and then there's one evening when everything comes at once. Most people then buy a bigger computer. Sometimes that helps. Often it changes nothing at all, and you only pay more. This page shows you how to find the place where it's stuck, and what to do there.

## Learning objectives

After reading this page, you'll be able to:

- Say how late a stream is, in minutes and not only in lines.
- Calculate before the big evening if your program can manage it.
- Find a hot partition, and explain why more computers don't help there.
- Decide what may wait, what must be kept, and what may be thrown away.
- Work out how long it takes to catch up.
- Make a slow reader quick, without a bigger computer.
- Choose a key that spreads the work, and split one that's too big.
- Turn the right things up in Azure, and turn them down again.

## In short

When a stream falls behind, first look for the place where it's stuck. Only then turn something up.

1. **Lag has two units.** The number of lines says how much is waiting. The minutes say how old your answer is.
2. **Do the sum first:** what comes in, and what can one reader do? If more comes in than goes out, it gets later all the time.
3. **One key always goes into one partition.** If one key has nearly everything, one reader has nearly all the work.
4. **More readers than partitions don't help.** The extra ones have nothing to do.
5. **Three answers when it's full:** let the others wait, keep it for later, or throw something away. Choose on purpose.
6. **Do less for each line.** One write for a hundred lines is nearly always better than a hundred computers.
7. **Turn it up for the evening, and down again after it.** Many things only go up by themselves.

## Words you need

| Word | Simple meaning |
|---|---|
| Lag | What's still waiting for a reader: in lines, or in minutes |
| Hot partition | One book of the log that gets much more than the others |
| Data skew | The work isn't spread evenly |
| Throughput | How much a program can do in a certain time |
| Back pressure | The slow part makes the parts before it wait |
| Load shedding | Throwing something away on purpose, so that the rest stays quick |
| Batch | Several lines that are worked on together |
| Throughput unit | The size of your Event Hubs that you pay for, by the hour |
| Heartbeat | A small test line that comes regularly, to show that everything's alive |

## Sunday: thirty boxes, and all of them are green

Sunday, 28 June 2026, five o'clock in the afternoon. The cricket final begins at seven. It isn't played in Jaipur, but they're showing it in the stadium, on a screen as big as a house.

Rahul has a ticket, and he's early. There are three gates. Before Gate 3, there's a queue down to the main road. Before Gate 1, there's nobody, except a man in a yellow vest, and he's yawning.

There's a sign: *A to H, Gate 1. I to R, Gate 2. S to Z, Gate 3.* It goes by the family name.

> **Rahul:** "Half of Jaipur is called Sharma, Singh or Soni! Who builds something like that?"

He laughs about it for quite a while. He has time for it. He's in the queue.

Down on the grass, Geeta is standing beside a big freezer, like a captain on a ship. Tonight, thirty young people are walking through the rows with her boxes. In her hand, she's got her phone, and on it, there's a page with thirty small squares. One for each box. Rahul built it for her on Friday. They're all green.

One of the thirty is Asha. She's 19, she's studying, and it's her first evening. She has box 12, and her place is at the very top. Geeta told all of them the same thing: "Don't run down to me, and don't worry. *I can see everything from here.*"

At half past five, the lid of box 12 doesn't close any more. A stick has got under it. At quarter to six, Asha feels that the box is getting warm. She looks down. Geeta is far away, and very small. She's looking at her phone, and she isn't moving.

*She can see it*, thinks Asha. *Somebody will be here in a moment.*

She waits. She waves a little. She writes the time on her arm, with a pen, because she doesn't know what else to do.

At twelve minutes past six, square 12 turns red.

> **Geeta:** "Sonu! Box 12, right at the top! It's *just* turned red!"

Sonu takes a bag of ice and runs. 94 steps. When he comes back down, he's still got the ice.

> **Sonu:** "That's soup. Sixty of them. She says that she's been waving for half an hour."
>
> **Geeta:** "But it's only just turned red!"

She looks at the page again. All the other squares are green. And for the first time on this evening, she isn't sure what that means.

At the same time, at the bus station, four kilometres away, Raju gets an alarm. *Cart 17, your box is getting warm.* He's got the same page on his phone, with only one square. It says −17.1. He calls Kiran.

> **Raju:** "Your telephone says warm, and your page says cold. Which one of you should I believe?"

Kiran is standing beside Geeta, with a phone at each ear. She looks at the page. She thinks of the Saturday eight days ago, and of the last two bags of ice.

> **Kiran:** "Neither of them. Put your hand in."

It's quiet on the line. Then:

> **Raju:** "Warm."

He'd got ice in time. But sixty kulfis were thrown away at the top of the stadium. And a girl who'd done everything right was sitting on the steps beside her box, and she thought that it was her fault.

> [!NOTE]
> The people, the final and all the numbers in the story are invented, and so is the limit of minus 10 degrees. It isn't a rule for real food. The facts about the tools come from their documentation, and we looked them up in December 2026.

## Friday: one number for thirty boxes

How did it come to this? Two days earlier, on Friday afternoon, Geeta is standing in the office. She's run all the way. Thirty boxes, and all of them get her number.

> **Geeta:** "They're *my* boxes. I'm eight. I've always been eight."
>
> **Kiran:** "And if your phone says that number 8 is getting warm? Which one of them do you run to?"

Geeta opens her mouth, and she closes it again.

Rahul has seen something else. He draws it on the back of a delivery note. The rule says: *five warm readings in a row.* But in a row of what? Now thirty boxes speak under one name, one after the other:

| The reading comes from | Temperature | Warm readings in a row for "number 8" |
|---|---|---|
| Box 11 | −18.2 | 0 |
| **Box 12** | **−7.4** | 1 |
| Box 13 | −17.9 | 0 |
| Box 14 | −18.5 | 0 |
| ... and once around, back to **box 12** | **−7.1** | 1 |

Box 12 can be as warm as tea. After it, there's always a cold one, and the count goes back to zero. **The rule would never have said anything.** It wouldn't even have made a mistake. For the program, there's only one box that has a strange kind of fever.

So each box gets a name of its own, from `8-01` to `8-30`. Rahul puts a new field into each reading, it's called `box`, and the rule counts for each box now. That's right, and it's important: **first find out what your question is about. One cart, or one box?**

And then he leaves something as it is. The key, the one that chooses the book in the log, is still the cart. Eight. He even thinks about it, for a moment.

> **Rahul:** "The rule is right now. The rest doesn't matter."

### Two more wishes

Geeta doesn't want to be called. Thirty boxes, thirty calls, and she needs both hands! She wants to *see* it. So Rahul builds the page with the squares. A small function reads each line from the log, and writes the temperature into the page. All the other sellers get the page as well, each with their own square. They like it at once.

And because it's the stadium, everything has to be extra quick. So Geeta's boxes don't send once a minute, as all the others do. They send every ten seconds.

> **Kiran:** "Then 'five in a row' isn't five minutes any more. It's fifty seconds. If somebody buys six kulfis, the lid's open for longer than that."

That's true. The rule counts readings, but it means minutes. For Sunday, they turn off the calls for the thirty boxes. There's the page, after all.

### Three boxes in the yard

On Saturday, he tries it out. He puts three boxes in the shade, takes the sensor of one of them out of the ice, the small part that measures, and looks at the phone. Ten seconds later, the square is red. He does the same with the next one. Ten seconds.

> **Rahul:** "Three work. So thirty will work, too."

You can hear it, can't you? But most people only hear it afterwards.

## How late is late?

At twenty-four minutes past six, Rahul is sitting in row 14. He's found his seat. On the big screen, two men in suits are talking about the weather. Then his phone buzzes.

> **Kiran:** "The page is lying."

He opens the laptop on his knees. The man beside him looks over, and moves his popcorn away.

First, he looks at whether something is broken. Nothing is. No error, no restart, no line that doesn't fit. The function is working without a break. So he looks at how much is still waiting. That's the **lag**, you know it from chapter 2.

*6,048 readings.*

Is that a lot? You can't say. For Manoj's company, with 80,000 payments a second, it's less than a tenth of a second. For a small program, it can be a whole day. **A number of lines only tells you how long the queue is. It doesn't tell you how long you'll be standing in it.**

So he asks another question: how old is the line that you're working on right now? He looks at it. It was measured at eight minutes to six.

> **Rahul:** "It isn't lying. It's telling the truth about 17:52."

The page is half an hour behind. At 18:12, it showed what had been true at 17:45. That's why square 12 turned red so late. And Raju's −17.1 was right, too. It was only half an hour old.

And here's the worst thing about it. **A page that's late looks exactly like a page that's fine.** It's green, it's tidy, and the numbers even change all the time.

You need two things against that:

- **Always show the time beside the value.** Not *−17.1*, but *−17.1, at 17:45*. Then everybody sees it, even without a computer.
- **Watch the direction.** A lag that goes up and comes down again is normal life. A lag that only goes up is a pot of milk that's rising.

> [!TIP]
> A lag of 500 can be an alarm, and a lag of 50,000 can be nothing. So measure the age of the oldest line that's still waiting. You can compare that with a promise: *our page is never more than one minute old.*

## Why is only Gate 3 full?

He does the sum that he should have done on Friday. What comes in?

- Thirty boxes, six times a minute: 180 readings.
- 39 other carts, once a minute: 39 readings. (The spare one, number 41, is at home today.)
- Together: **219 a minute.**

And what can the function do? For each reading, it writes into the page once, over the internet. That takes half a second. So one reader manages 120 a minute. There are three readers, one for each book. Together: **360 a minute.**

> **Rahul:** "But that's *enough*! There's even something left over!"

He doesn't understand it. So he turns up what he can turn up. At most ten readers instead of three! He waits a minute, and he looks. Three readers. He waits again. Still three.

Down on the grass, Kiran is looking up to the stands. Behind row 40, people are still coming in. All of them through the same door.

> **Kiran, on the phone:** "How many people are still outside?"
>
> **Rahul:** "What? No idea. It's only at Gate 3. The other two are ..."

He stops talking.

Then he looks at each book by itself:

| Book | Comes in | Its reader can do | Waiting |
|---|---|---|---|
| Book 0 | 13 a minute | 120 a minute | 0 |
| Book 1 | 14 a minute | 120 a minute | 0 |
| **Book 2** | **192 a minute** | 120 a minute | **6,048** |

Two readers are yawning, in yellow vests. The third one can't get to the end of its queue.

Because one key always goes into the same book. That was the good idea in chapter 2, and it kept Raju's readings in the right order. But now, one single key has 180 of the 219 readings. All thirty boxes go through Gate 3, because all of them are called *eight*. This is called a **hot partition**, and the reason for it is **data skew**: the work isn't spread evenly.

```mermaid
flowchart LR
  S["Stadium boxes"] -- "180, key 8" --> B2["Book 2"]
  C["City carts"] --> B0["Book 0"]
  C --> B1["Book 1"]
  C -- "12" --> B2
  B0 --> R0["Reader 0"]
  B1 --> R1["Reader 1"]
  B2 -- "too much" --> R2["Reader 2"]
```

Now three things are clear at once:

- **Why the sum was right, and still wrong.** There was enough for all of them together. But nobody works *all together*. The reader of book 0 may not help out in book 2.
- **Why ten readers didn't help.** In one consumer group, each book has one reader that does the work. (In chapter 8, there could be up to five. But all of them would read the same lines, so that doesn't make it faster.) With three books, it's three readers, and Azure Functions doesn't even start more.
- **Why Raju's page was late, too.** He wasn't in the stadium. He'd done nothing wrong. But his cart 17 is in the same book as the 8. His one line a minute was standing in the queue behind 180 others. That's called a **noisy neighbour**.

And why did Raju's *alarm* come in time? Because the alarm job has a ribbon of its own. It reads the same log, but it doesn't call anybody over the internet for each line. The same book, and another reader. **So it wasn't the log that was slow. It never was.** For Event Hubs, four readings a second are nothing.

> [!IMPORTANT]
> "Is there enough for everything?" is the wrong question. Ask: *is there enough for the fullest partition?*

You've known the sentence since five o'clock, by the way. *Who builds something like that?*

## First the evening, then the mistake

It's half past six. He can't change the key now. Then the readings of a box would be half in one book and half in another one, in the middle of the evening. And it wouldn't even help at once, because 6,048 lines are waiting already.

> **Rahul:** "If I'm quick, the page will be right again at about eight."
>
> **Kiran:** "Does Geeta have to know how warm a box was at eight minutes to six?"

He looks at the laptop. No. She doesn't have to. Nobody has to. **A page that shows *now* doesn't need the past.**

So he throws it away. He does two things:

1. **He jumps to the end.** The function gets a new ribbon, a new consumer group, and it begins at the newest line. In Functions, it's a setting in the file `host.json`: `initialOffsetOptions`, with the type `fromEnd`. It only counts for a ribbon that has no place yet. That's why he needs a new one. The queue of 6,048 is simply left lying there.
2. **He takes only every sixth reading** from the stadium. Each box sends every ten seconds, and once a minute is enough. The other five are read and put aside, and that takes no time. Now there are 42 a minute in book 2 that need work. One reader can do 120.

With only the first one, the queue would begin to grow again at once. With only the second one, the page would still need about a quarter of an hour to get through the old queue. Geeta needs it now. So he does both.

At 18:41, the thirty squares flicker for a moment. Then two of them turn red, 8-04 and 8-21. Geeta sends ice to both of them. It arrives in time.

Is anything lost now? No. The alarm job and the night report have their own ribbons, and they read everything, each single line. The 6,048 are still in the log. Only the *page* doesn't want them any more.

That's the real question behind it, and you can ask it for each reader:

| The reader | If it's behind, may it skip? |
|---|---|
| The page with the temperature now | Yes. Only the newest value counts |
| The alarm | It may not skip anything. But nobody gets a call for an alarm that's an hour old |
| The night report | No. It needs every line, and it has the whole night |
| A payment | No. Never |

## How long does it take to catch up?

*If I'm quick, the page will be right again at about eight.* How did he know that? It's a small sum, and you'll need it often.

It was his first idea, before Kiran's question: the boxes themselves send only once a minute from now on, and he leaves the old queue as it is. Then 6,048 lines are waiting, and each of them takes half a second.

- The reader can do 120 a minute.
- 42 new ones come in every minute, and they have to be done as well.
- So 78 a minute are left for the queue.
- 6,048 ÷ 78 = **78 minutes.**

> **Time to catch up = what's waiting ÷ (what you can do − what's coming in)**

The important part is in the brackets. Look at what happens when a program is only just big enough:

| It can do | Comes in | Left over | Time for 6,048 lines |
|---|---|---|---|
| 120 | 42 | 78 | 1 hour and 18 minutes |
| 120 | 100 | 20 | 5 hours |
| 120 | 115 | 5 | 20 hours |
| 120 | 120 | 0 | Never |

A program that's *just big enough* works beautifully, until it stands still for ten minutes for the first time. After that, it's late for the rest of the day. **So the space that seems to be empty isn't wasted. It's what you catch up with.**

You can use the same sum in the other direction. How far behind will it be? At the stadium, 192 came in and 120 went out. So the queue grew by 72 a minute, and after 84 minutes, that's 6,048. On Friday, it would have taken him one minute to find that out.

## Try it yourself: eighty-four minutes in the stadium

This small program plays the evening from 17:00 to 18:24. It needs no file. It uses the simple rule from chapter 2: *divide the number by the number of books, and take what's left over.* Real logs calculate differently, but here, that makes no difference. Save it as `busy.py`:

```python
from datetime import datetime, timedelta

KEY, EVERY = "cart", 10                # which number chooses the book? one reading every ... seconds
WORK, BOOKS = 0.5, 3                   # seconds of work for one reading, and the number of books

start, now = datetime(2026, 6, 28, 17, 0), 84 * 60          # it's 18:24, that's 84 minutes later
books = {b: [] for b in range(BOOKS)}
for second in range(now):
    for box in range(1, 31):                                # thirty boxes in the stadium, all of cart 8
        if (second + box) % EVERY == 0:
            books[(8 if KEY == "cart" else box) % BOOKS].append(second)
    for cart in range(1, 41):                               # the other carts, in the city
        if cart != 8 and (second + cart) % 60 == 0:
            books[cart % BOOKS].append(second)

for b, readings in books.items():
    free, done = 0, 0                                       # one reader for each book
    for second in readings:
        free = max(free, second) + WORK
        if free > now:
            break
        done += 1
    waiting = len(readings) - done
    page = start + timedelta(seconds=readings[done] if waiting else now)
    print(f"book {b}: {len(readings) / 84:4.0f} a minute, {waiting:5} waiting, the page shows {page:%H:%M:%S}")
```

Run it with `python3 busy.py`, or with `python`, if your computer doesn't know `python3`. You see Rahul's evening. Now change the settings in the first lines, one after the other, and look at the fullest book:

| `KEY, EVERY, WORK, BOOKS` | Fullest book, a minute | Waiting | The page shows |
|---|---|---|---|
| `"cart", 10, 0.5, 3` | 192 | 6,048 | 17:52:31 |
| `"cart", 10, 0.5, 6` | 186 | 5,544 | 17:54:12 |
| `"cart", 10, 0.5, 30` | 181 | 5,124 | **17:55:41** |
| `"box", 10, 0.5, 3` | 74 | 0 | 18:24:00 |
| `"cart", 60, 0.5, 3` | 42 | 0 | 18:24:00 |
| `"cart", 10, 0.1, 3` | 192 | 0 | 18:24:00 |

Look at the third line for a moment. Ten times as many books, ten times as many readers, and the page is still 28 minutes behind! The city carts have moved away into other books. But the 8 is still the 8, and it still goes through one single gate.

The last three lines are the three real ways out: **a better key, fewer readings, or less work for each one.**

What's the longest that the work for one reading may take, if you leave the key and the three books as they are?

<details><summary>Show answer</summary>

192 readings a minute have to go through. 60 seconds divided by 192 is about 0.31 seconds. Try it with `WORK = 0.31`, and the page is up to date. With `0.32`, it's already behind, by about two minutes. And at 0.31, there's nothing left over for catching up. So take much less.

</details>

No Python? The [lab for this chapter](#labs/lab-st-busy) runs in your browser.

## Wait, keep, or throw away

On Monday morning, Rajesh is showing him the long table in the kitchen. He heard about the evening, and he's only said one sentence about it: "Come with me."

Three people are working there. One fills in the milk, one puts the pistachios on top, one puts in the sticks. Today, the one with the sticks has a bandage on a finger, and is slow.

At first, you don't see anything. Then a few moulds stand between the pistachios and the sticks. Then ten. Then there's no space left on the table. The one with the pistachios has to stop, because there's nowhere to put a full mould. A moment later, the one with the milk stops as well.

> **Rajesh:** "Who's slow?"
>
> **Rahul:** "The first one. No milk is coming."
>
> **Rajesh:** "That's the one who's waiting."

This is called **back pressure**. The slow part at the end makes all the parts before it wait, one after the other, up to the beginning. It looks like a problem. But it's a good thing: without it, the moulds would fall off the table.

And it tells you where to look. **The one who's standing still isn't the slow one. Go along the line until you find somebody who's working without a break.** On the side where the work comes from, everything's full. On the side where it goes, it's empty, and somebody is waiting for work.

Flink shows you exactly that. In its web page, a part that has to wait turns black, and a part that's working without a break turns red. A part that has nothing to do is blue. So look for the red one behind the black ones. More computers for a black one change nothing.

When something is full, there are only three honest answers:

| Answer | What happens | It fits | Its danger |
|---|---|---|---|
| **Wait** | The part before it has to stop | Inside one program, or when the sender can wait | At the very beginning, there's somebody who can't wait. A person, for example |
| **Keep** | It goes onto a pile, and is done later | Payments, orders, night reports | The pile isn't endless, and what's in it gets old |
| **Throw away** | A part is left out, on purpose | Screens, positions on a map, measurements | You have to know what you may lose |

There's a fourth one, and it's the most common of all: not to decide. Then the program keeps everything in its memory, until the memory is full. Then it falls over, and it throws away *everything*.

A log like Event Hubs is a very big *keep*. That's why it's so useful: the carts notice nothing of a slow reader. But it has two limits:

- **At the end of the log, pages are torn out.** With seven days of retention, a reader may be seven days behind at most. In real life, much less.
- **At the beginning, there's a door.** If more comes in than you've paid for, Event Hubs says no for a moment: *server busy*. Then the sender has to keep the reading, wait a little, and try again. Rahul's boxes can do that. They keep their last 600.

Spark has an answer of its own. With `maxOffsetsPerTrigger`, you tell it how much it may take in one go, at most. Then after a long break, it doesn't try to read everything at once.

## Do less for each line

Now the repair. The first idea is always *more*: more books, more readers, bigger computers. Rahul looks at his function instead, and asks what it does all day.

It reads a line. It opens a connection to the page. It writes one temperature. It waits for the answer. It reads the next line. It's like Sonu bringing thirty bags of ice, and going down 94 steps for each single one.

And most of it is for nothing! If there are six readings of box 12, the page only needs the last one. So the function now takes up to a hundred lines at once, keeps the newest reading of each box, and writes them all together:

```python
import json
from typing import List
import azure.functions as func

app = func.FunctionApp()

@app.event_hub_message_trigger(
    arg_name="events", event_hub_name="readings-repaired", connection="HUB",
    consumer_group="box-page", cardinality="many")
def box_page(events: List[func.EventHubEvent]):
    newest = {}
    for event in events:
        reading = json.loads(event.get_body())
        old = newest.get(reading["box"])
        if old is None or reading["happened_at"] > old["happened_at"]:
            newest[reading["box"]] = reading   # keep the one that was measured last
    save_all(list(newest.values()))            # one write for all the boxes together
```

- `cardinality="many"` means: give me several lines at once, and not each one alone. How many it can be at most is a setting, `maxEventBatchSize`. In the current version of the extension, it's 100 if you don't say anything.
- `newest` has one place for each box. If a box comes six times, only the reading that was measured last stays. A later line isn't always a newer one, as you know from chapters 5 and 6. (You can compare the times like this if they're all written in the same form.)
- `save_all` is your own code. It writes all of them into the table in one go. And it only replaces a value if the new one was measured *later*. After a restart, old lines come once more.
- **One broken line may not take the other 99 with it.** In Functions, the ribbon moves on even if your function fails. So your real function also catches the error for each line, puts the broken one aside, and tries again if `save_all` fails.

What does that change? If one write for a hundred lines still takes half a second, one reader can do 12,000 a minute instead of 120.

And there's something beautiful in it. When there's little to do, two or three lines come at a time, and the page is up to date at once. When the function is behind, it gets a hundred at a time. **The further it's behind, the faster it gets.** The 6,048 lines from Sunday would have been done in about half a minute.

So this is the order. Try the cheap things first:

```mermaid
flowchart TD
  A{"Is one book fuller?"} -- "yes" --> B["Look at the key"]
  A -- "no" --> C{"Much work per line?"}
  C -- "yes" --> D["Write in groups"]
  C -- "no" --> E{"Can you skip some?"}
  E -- "yes" --> F["Send less"]
  E -- "no" --> G["Add books, readers"]
```

"Send less" is worth a look, too. Nobody had asked why it had to be every ten seconds. A box needs many minutes until it's warm. Once a minute was always enough. The cheapest line is the one that nobody has to send.

## A key that spreads the work

With the groups, everything is quick again, even with one full book. But the next evening will be bigger. So Rahul also repairs the real mistake.

What does the order have to be right for? In chapter 2, the answer was: *for each cart.* Since Friday, it's: *for each box.* Nobody asks if box 12 was warm before box 13. So the key has to be the box, and not the cart.

He doesn't have to change the senders for that. The job that repairs the times writes the readings into a second log, and there, it's one single setting: *Partition key column*. It used to say `cart`. Now it says `box`. For all the normal carts, it's the same number as before. (In the first log, the 8 still goes into one book. That's no problem there. Its only reader is this job, and four lines a second are nothing for it.)

A good key has three properties now. You know two of them from chapter 2:

- **It fits the question.** What has to stay in the right order goes into one book.
- **It has many different values.**
- **No single value has much more than the others.** That's the one that was missing. Forty values are a lot. But if one of them has 80 percent of the lines, it doesn't help.

Look for the third one *before* you choose. Count the lines for each value, over one normal day, and then over the biggest day of the year. Large customers, big cities, and the value *unknown* are the usual ones.

### Change it when it's quiet

If you change the key while everything is running, the old readings of box 12 are in book 2, and the new ones are in book 0. Two readers have them at the same time, and the order is broken. So he does it like this:

1. He waits until the carts are switched off, at night.
2. He lets all the readers read to the end. The lag has to be zero, in each book.
3. He stops the job that repairs the times, changes the setting, and starts it again with *When last stopped*.
4. In the morning, the first readings go to their new places. The alarm job only looks back ten minutes, so it begins with an empty memory, as on every morning. He still looks at the page himself for the first five minutes, because something is new.

It's similar if you need more books. In Event Hubs Standard, you can't change the number afterwards. You make a new event hub with more partitions, let the senders write there, and let the readers finish the old one first. In Premium and Dedicated, you can add some, but you can never take them away again. And with each new number, the keys move to other books. In Kafka, it's the same.

So take a few more than you need today. In Event Hubs, the number of partitions doesn't change the bill. But don't take hundreds of them either, because each one needs somebody who reads it.

## When one name alone is too big

On the phone, Rahul tells Manoj about it. Manoj laughs, but not for long.

> **Manoj:** "We've got a shop that makes 30,000 payments a second. The shop *is* the key. I can't give it thirty names."
>
> **Rahul:** "Why not?"

You can. You cut the name into pieces. The sender puts a small number after it, from 0 to 9, in turn: `shop-77#0`, `shop-77#1`, and so on. Now one big shop is ten smaller ones, and they spread over the books. That's called **salting** the key, because it's like a pinch of salt that you add to it.

How many pieces do you need? Take what the shop sends, divide it by what one partition and its reader can do, and add a few more. Two pieces may still meet in the same book, so look at the result.

Then you need two steps. First, each part counts for itself. Then, somebody adds up the small results. With three pieces, it looks like this:

```mermaid
flowchart LR
  S["Big shop"] --> P0["Piece 0"]
  S --> P1["Piece 1"]
  S --> P2["Piece 2"]
  P0 --> A["Add up"]
  P1 --> A
  P2 --> A
  A --> T[("Shop totals")]
```

And this is the query, for ten pieces and for every ten seconds:

```sql
WITH parts AS (
    SELECT shop, shop_part, COUNT(*) AS payments
    FROM payments_in                       -- its partition key is shop_part
    GROUP BY shop, shop_part, TumblingWindow(second, 10)
)
SELECT shop, System.Timestamp() AS until, SUM(payments) AS payments
INTO shop_totals
FROM parts
GROUP BY shop, TumblingWindow(second, 10)
```

- **The input** needs `shop_part` as its partition key. It's a setting of the input, and without it, nothing is divided.
- **The first step** has nearly all the work. It has to look at 30,000 payments a second. But it's spread over ten parts, and they can work side by side.
- **The second step** only gets ten lines every ten seconds for this shop. One computer can do that without any effort.

It has its price: you lose the order inside the shop. So it only works for things that you can put together again:

| You can split it | You can't split it like this |
|---|---|
| Counting, adding up | "Five in a row" |
| The largest, the smallest | "What came just before this one?" |
| The average, if you keep the sum *and* the number | How many *different* customers? Each part may have seen the same one |

And that's why it wouldn't have been the right thing for Geeta's box. For *five in a row*, all the readings of a box have to be with one reader. But one box alone will never be too much.

## What can you turn up in Azure?

After all of that, there are still days when you really need more. Then it's good to know what you're turning up. Each part has a wheel of its own, and they don't know about each other:

| Part | What you turn up | What it gives you | By itself? |
|---|---|---|---|
| Event Hubs Standard, the door | Throughput units, up to 40 for the whole namespace | For each one: 1 MB or 1,000 events a second in, 2 MB or 4,096 events a second out | *Auto-inflate* turns it up, but **never down again** |
| Event Hubs, the books | Partitions, up to 32 in Standard | About 1 MB a second in and 2 MB out for each one. And one more reader | No |
| Stream Analytics | Streaming units: ⅓, ⅔, 1, 2, 3 and so on | More memory and computing power | *Autoscale* does it, up and down, by a rule or by the clock |
| Azure Functions | Readers | One more function that works at the same time, up to the number of partitions | Yes, in most plans |

With three things, people often go wrong:

- **Throughput units don't help one hot partition.** They're for the whole house. If you buy ten, the single book is still limited.
- **More than one streaming unit only helps if the query can be divided.** All the steps that can't be divided share one single computer. So if nothing can be divided, you can turn as much as you like, and nothing changes. For a job that's divided from beginning to end, the input, the query and the output all have to work with the same key. Good numbers divide the partitions evenly: with four partitions, take 1, 2 or 4.
- **Sometimes it's the target that's slow.** If the database can't take any more, ten readers only make it worse. That's back pressure from the very last station.

Does Thandi Gali need any of this? They measure it. Forty carts and thirty boxes at once are 219 readings a minute, not even four a second. One throughput unit takes 1,000. The alarm job is using a small part of its memory. It's running with one streaming unit, because that's what you get if you don't say anything. A third would be enough.

So Rahul turns the wheel. In the *other* direction.

## The light that's burning for nobody

On Wednesday, 1 July, the bill comes. Rajesh puts on his glasses. He's a man who goes back up the stairs because he isn't sure if he's turned off the light in the storeroom. He reads the paper line by line, and he puts his finger on one of them.

> **Rajesh:** "What's `cart-alarm-test`?"

Nobody says anything. Then Kiran turns red.

> **Kiran:** "That was me. On the sixth of June. I was only trying something out."

It's been running for 25 days. It reads each reading, it calculates each alarm, and it writes the results to a place where nobody looks. It works perfectly.

With streams, you usually don't pay for what you *use*. You pay for what's *switched on*. That's the big difference to a nightly report, which is finished at some time:

- **Stream Analytics:** for the streaming units, as long as the job is running. Even if nothing comes in. When it's stopped, it costs nothing.
- **Event Hubs Standard:** for the throughput units, by the hour, and for each hour the highest number counts. Also for the number of events that come in. Reading them costs nothing extra.
- **Azure Functions:** it depends on the plan. If you pay for each run, one run for a hundred lines is cheaper than a hundred runs. Being quick and being cheap is often the same thing.

They go through it together, and it takes them half an hour:

1. **What's running, and who's using it?** `cart-alarm-test` goes off. It cost as much as the real alarm job.
2. **What's too big?** The jobs go down to a third of a streaming unit, one after the other. For one week, they look at them each day.
3. **What went up, and never came down?** *Auto-inflate* only knows one direction. After a big evening, somebody has to turn it down, or a small script.
4. **What does really have to be that quick?** The ice list is needed once an hour. It doesn't need a new result every second.

And the night? From nine in the evening until eleven in the morning, no cart is outside. You could stop the jobs at night, with a clock. Microsoft even describes how. For a big job, that can be more than half of the bill. For these small ones, Rahul decides against it. What's switched off at night has to be switched on again in the morning. If that fails one day, a whole street is without an alarm. **Saving money is good. But write down what you're paying for it.**

> **Rajesh:** "And this one here? *Event Hubs.* What's that?"
>
> **Rahul:** "That's the book that forgets nothing."
>
> **Rajesh:** "That one stays."

## Four numbers on the wall

*The page is lying.* It was Kiran who found out, with a phone at each ear, and sixty kulfis were lost by then. Next time, the system should say it first.

So since Tuesday, there's a small screen on the wall in the office, and it only shows four numbers:

| The number | It answers | It calls somebody when |
|---|---|---|
| **The age** of the oldest line that's waiting, for each book | How late is my answer? | It's over two minutes, and it's been growing for five |
| **In and out**, readings a minute, for each book | Will it get worse? | More comes in than goes out, for ten minutes |
| **How full** the job is | How much space is left? | It's over 80 percent |
| **The heartbeat** | Is it all still alive, from one end to the other? | It doesn't come for three minutes |

Where do you find them?

- **In Stream Analytics**, they're called *Watermark Delay*, *Backlogged Input Events*, and *SU (Memory) % Utilization*. You can split the first two by *Partition ID*. Split *Input Events* in the same way, and you see Gate 3 at once: it gets the most, and it's the latest. Without that, you only see one number for all of them. Be careful with *Watermark Delay*: it also grows if nothing comes in at all. That's one more reason for the heartbeat.
- **For your own reader**, there's no ready-made metric in the Standard tier of Event Hubs. You calculate it: the number of the last line in the book, minus the number of the line where the ribbon is. Your function can write down the age itself, for each group that it reads.
- **At the door of Event Hubs**, look at *Throttled Requests*. If it isn't zero, somebody had to wait outside.

And the **heartbeat**? That's a box that doesn't exist. It has a name like `test-1`, and once a minute, it sends a reading, like a real one. It goes through the log, through the jobs, and onto the page. There, a small program looks at how long it took. If all the carts are switched off and everything is quiet, there's still this one line. **Then you know: quiet means quiet. And it doesn't mean dead.**

(One name always goes into one book. So with three books, you need three such boxes, and you try out names until there's one in each book. Otherwise, you only know that Gate 1 is open. And tell the alarm and the night report that these boxes don't count.)

### Tuesday: this time, all thirty

On Tuesday, thirty boxes are standing in the yard. Not three. And they aren't sending every minute, or every ten seconds, but every *second*. 1,800 readings a minute, ten times as much as on Sunday. Asha is there, too. Rahul has asked her to come, and she's got a stopwatch.

> **Rahul:** "Take a sensor out of the ice. Any one. And don't tell me which."

She takes one out. She presses the button. On his phone, a square turns red.

> **Asha:** "Two seconds."

They leave it running for two hours. On Sunday, after two minutes, the page was only 45 seconds late, and nobody would have noticed anything. Then he does the sum for Rajesh's old question, the one from the beginning of June. *And with four hundred carts?*

400 readings a minute, spread over three books, are about 133 for each. The old function could do 120.

He looks at the number for a long time. With four hundred carts, the page would have been an hour late every evening. On each normal day, and without any final. **The stadium didn't break anything. It only showed them next year, on one evening, with sixty kulfis.**

The SQL and the function on this page were checked with the documentation. They weren't run in Azure. The Python program was run, and its results are the ones in the table.

## Production checklist: before the big evening

- You know what comes in during the busiest hour, for each partition, and not only for all of them together.
- You've measured what one reader can do.
- There's space left over, and you've calculated how long it takes to catch up after a break.
- You've counted how many lines each key has. No key has much more than the others.
- The number of partitions is enough for the readers that you'll need in two years.
- Your reader works in groups, and it writes once for each group.
- For each reader, you've decided what it does when it's full: wait, keep, or throw away.
- Each page shows the time of its value.
- The lag is measured in minutes, for each partition, and it calls somebody.
- A heartbeat goes from one end to the other.
- You've tested with the real number of senders, for longer than five minutes.
- You know what's switched on, who uses it, and who turns it down again.

## Interview corner

"The lag is growing. What do you do?" It's one of the most common questions about streams. Don't begin with *scale out*. Begin with *where*.

**1. Your consumer lag is growing. How do you go about it?**

<details><summary>Show answer</summary>

First I check if it's stuck or only slow: errors, restarts, one message that's tried again and again. Then I look at the lag for each partition. If only one is behind, it's a hot key, and more consumers won't help. If all of them are behind, I compare the input rate with what one consumer can do, and I look for the slow step. It's often a call for each single event. I send many events in one call. Or if it's a question to a table, I keep a copy in memory. Only then I add consumers, up to the number of partitions. And I tell the users how old the data is, because they're deciding something with it right now.

</details>

**2. You've got 8 partitions and 20 consumers in one group. What happens?**

<details><summary>Show answer</summary>

Eight of them work, and twelve have nothing to do. In one consumer group, a partition has one active consumer at a time. If one of the eight fails, one of the others can take over. For more speed, I need more partitions, or less work for each event. In Event Hubs Standard, I can't change the number of partitions later, so I'd have to create a new event hub and move over.

</details>

**3. What is a hot partition, and how do you get rid of it?**

<details><summary>Show answer</summary>

One partition gets much more than the others, because one key has much more, or because the key has only a few values. I choose a finer key that still keeps the order that I need, for example the device instead of the customer. If one key alone is too big, I split it with a suffix, aggregate each part, and add up the parts in a second step. That works for counts and sums. It doesn't work if I need the order inside the key.

</details>

**4. A stream was down for one hour. How long until it's up to date again?**

<details><summary>Show answer</summary>

The backlog divided by the spare capacity. If 1,000 events come in each second, one hour is 3.6 million. If I can process 1,500, I've got 500 to spare, and that takes two hours. If I can process 1,050, it takes twenty hours. So I plan the capacity for catching up, and not only for the normal load. For the time of catching up, I can scale out, if there are enough partitions.

</details>

**5. What is back pressure, and is it good or bad?**

<details><summary>Show answer</summary>

A slow step makes the steps before it wait, so that nothing overflows. Inside a job, that's good, because the memory stays limited. But at the end of the chain, there's a source, and it has to be able to wait. With a log in between, the log takes the load, as long as the retention is long enough. To find the reason, I go downstream from the steps that are waiting to the first one that's fully busy. That's the bottleneck, and it's often the database at the end.

</details>

**6. The streaming bill is too high. Where do you look first?**

<details><summary>Show answer</summary>

At what's running and isn't used: test jobs and old environments. Then at what's bigger than its load, for example streaming units at ten percent, or throughput units that auto-inflate has turned up and nobody has turned down. Then at the question of how fresh the result really has to be. If once an hour is enough, a batch is cheaper than a stream. Last of all, I look at the code: writing in groups, and sending fewer events. Before I switch off anything at night, I think about what happens if it doesn't start again in the morning.

</details>

## Check your understanding

**1. A job is 20,000 events behind. Is that bad?**

<details><summary>Show answer</summary>

You can't say that from this number alone. Ask how old the oldest waiting event is, and if the lag is growing. With 50,000 events a second, it's less than half a second. With five a second, it's more than an hour.

</details>

**2. All the events have the country as their key. 70 percent come from one country. There are 16 partitions, and one is always behind. Your colleague wants 32. What do you say?**

<details><summary>Show answer</summary>

It won't help. The 70 percent have one key, so they stay in one partition, also with 32. Take a finer key, for example the customer, if the order is only needed for each customer.

</details>

**3. A map shows where the delivery vans are. After a break, 90,000 old positions are waiting. What does the reader do with them?**

<details><summary>Show answer</summary>

It jumps to the end, or it keeps only the newest position of each van. A map shows now. But if somebody else needs the whole way of a van, for example for a bill, that needs a reader of its own, and that one reads everything.

</details>

**4. In a chain of four steps, steps 1 and 2 are waiting nearly all the time. Step 3 is working without a break. Step 4 has nearly nothing to do. Where do you help?**

<details><summary>Show answer</summary>

At step 3. It's the bottleneck. Steps 1 and 2 are only waiting for it, and step 4 gets too little from it.

</details>

## Key takeaways

Thursday, 2 July, ten in the morning. When Rahul comes into the kitchen, Rajesh is sitting at the table. In front of him, there are three telephones, in a row. He's looking at them as if they were a pot of milk.

> **Rahul:** "Where's Kiran?"
>
> **Rajesh:** "Free."
>
> **Rahul:** "Free? *Kiran?*"
>
> **Rajesh:** "Until tomorrow. She doesn't know where she's going. She said she'll see when she gets there."

They both look at the phones.

> **Rajesh:** "They don't ring."
>
> **Rahul:** "No."
>
> **Rajesh:** "What am I supposed to do?"
>
> **Rahul:** "Nothing. If they don't ring, all is well."

Rajesh thinks about it. He pushes the middle one straight.

> **Rajesh:** "And that's what we've built, the whole summer? That *nothing* happens?"

Rahul wants to say something about logs, and about partitions. Then he sees the pot, the freezer, and forty hooks on the wall without a single key on them. Everybody's outside, and it's 41 degrees.

> **Rahul:** "Yes. Exactly that."

Rajesh nods slowly. He takes an old piece of paper out of his shirt pocket. It says *400*, in big numbers, and it's been folded many times.

> **Rajesh:** "Could it do that? Four hundred?"
>
> **Rahul:** "Since Tuesday, yes."
>
> **Rajesh:** "Good."

He crosses it out, and he writes another number beside it. He turns the paper round, so that Rahul can read it. *42.* There are forty carts, and 41 is the spare one. So this is a new number.

> **Rajesh:** "The girl with the pen on her arm. She stayed with her box. She waved for half an hour, and she didn't leave it alone. *She* gets a cart."

And then, the left telephone rings.

They both jump. Rajesh looks at it. He lets it ring twice, wipes his hands, and picks it up as if it were hot.

> **Rajesh:** "Thandi Gali."

He listens. It doesn't take long. Then he puts the phone back, very carefully, exactly into its place in the row.

> **Rahul:** "Who was it? What's wrong?"
>
> **Rajesh:** "Kiran. She's sitting by a lake." *(He's trying hard not to smile.)* "She only wanted to know if somebody picks up."

- A lag in lines tells you how much is waiting. The lag in minutes tells you how old your answer is.
- Always show the time beside the value. A late page looks like a good one.
- Calculate for the fullest partition, and not for all of them together.
- One key goes into one partition. More partitions don't divide a key.
- In one consumer group, more readers than partitions have nothing to do.
- When it's full: wait, keep, or throw away. Decide it before the evening.
- Catching up needs space. A program that's just big enough never gets there.
- Do less for each line, then spread the work, and only then turn something up.
- What goes up by itself often doesn't come down by itself.
- Test with all thirty, and not with three.
- If it's quiet, make sure that it isn't dead. Sometimes, just call.

That was the last chapter. It began on a hot Sunday in May, with 160 soft kulfis and a report that was never late. You know now what an event is, where it's kept, which of its two clocks is right, how a program remembers and forgets, and how it gets up again when it has fallen over. The next heat will come. But somebody will hear about it in time.

And Rahul still doesn't know who won the final. Nobody has told him. He hasn't asked.

## Next steps

- Practise now, in the browser: [Thirty parcels for one door](#labs/lab-st-busy). One person has nearly all the work, and you spread it.
- Read again how a key chooses its book: [Ch 2 · Ninety minutes that nobody can read](#st-log).
- See how Kafka people watch their lag, in more detail: [Kafka and Azure Event Hubs](#messaging-kafka).
- The same problem in a big data job, with one task that never ends: [Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming).

## Sources

- Microsoft Learn: [Throughput units, partitions and scaling in Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability)
- Microsoft Learn: [Quotas and limits of Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas)
- Microsoft Learn: [Auto-inflate, up but not down](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-auto-inflate)
- Microsoft Learn: [Questions about Event Hubs, with billing](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-faq)
- Microsoft Learn: [Metrics of Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/monitor-event-hubs-reference)
- Microsoft Learn: [Performance and scale with Event Hubs and Azure Functions](https://learn.microsoft.com/en-us/azure/architecture/serverless/event-hubs-functions/performance-scale)
- Microsoft Learn: [Target-based scaling in Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-target-based-scaling)
- Microsoft Learn: [Settings of the Event Hubs trigger](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-event-hubs)
- Microsoft Learn: [Parallel jobs in Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-parallelization)
- Microsoft Learn: [Streaming units, and when you need more](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-streaming-unit-consumption)
- Microsoft Learn: [Finding data skew with metrics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-job-analysis-with-metric-dimensions)
- Microsoft Learn: [Autoscale for Stream Analytics jobs](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-autoscale)
- Microsoft Learn: [Pausing a job on a schedule](https://learn.microsoft.com/en-us/azure/stream-analytics/automation-powershell)
- Apache Flink: [Monitoring back pressure](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/monitoring/back_pressure/)
- Apache Spark: [Structured Streaming with Kafka, `maxOffsetsPerTrigger`](https://spark.apache.org/docs/latest/streaming/structured-streaming-kafka-integration.html)
