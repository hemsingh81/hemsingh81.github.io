---
title: Ch 4 · The hour that hid ten minutes
track: Streaming Data from Zero
date: 2026-12-29
summary: How do you add up something that never ends? You cut it into pieces. Learn the four ways to cut a stream, tumbling, hopping, sliding and session, and what each of them hides. Told with three new boxes, a pistachio under the knife, and a lunch box that nobody opens.
---

A stream never ends, so you can't wait for the total. You cut the stream into pieces, and you add up each piece. After this page, you know four ways to cut. You can say what falls into two pieces, and what is counted six times. And you'll ask one question before you choose: what is it for?

## Learning objectives

After reading this page, you'll be able to:

- Explain why a sum over a stream needs a window.
- Tell tumbling, hopping, sliding and session windows apart.
- Say into which window an event on the border falls.
- Find out why the hours of a cloud service begin at half past in India.
- Add up small windows to larger ones, and know when that's wrong.
- Choose the gap and the longest duration of a session.
- Choose the right window for a question.

## In short

A **window** is a piece of the stream, with a beginning and an end. You calculate inside the piece.

1. **Tumbling:** pieces of the same size, one after the other. Each event is in exactly one piece.
2. **Hopping:** pieces of the same size that overlap. One event is in several pieces.
3. **Sliding:** always the last ten minutes. You get a new result when something changes.
4. **Session:** the piece lasts as long as something happens. A pause ends it.
5. **A fixed border can cut something important in two.** Then you see two small things, and not the big one.
6. **First ask what the answer is for.** Then choose the window.

## Words you need

| Word | Simple meaning |
|---|---|
| Window | A piece of the stream, from one time to another |
| Tumbling window | Fixed pieces, one after the other, with nothing between them |
| Hopping window | Fixed pieces that overlap: a new one begins before the old one has ended |
| Sliding window | The last ten minutes, for example, seen from each moment |
| Session window | A piece that lasts as long as events keep coming |
| Size | How long a window is |
| Hop | How far it is from one beginning to the next |
| Gap, or timeout | The pause that ends a session |
| Maximum duration | About the longest time that a session may last |
| Aggregate | One number for many events, for example a sum, a count or an average |
| UTC | World time. In India, the clock shows five and a half hours more |

## Saturday, nine o'clock: three new boxes

Three boxes are standing in the yard of Thandi Gali Kulfi. They're blue, they have thick walls, and they're new. Rajesh, the founder, bought them yesterday. There was money for three. But he has forty carts.

It's Saturday, 23 May 2026, in Jaipur. In the kitchen, Rajesh is cutting kulfi for a wedding. It's one long roll, as long as his arm. He puts the knife down every two fingers, without measuring. *Tock. Tock. Tock.* All the pieces have the same size.

Behind him, the phones are ringing. There are three of them, and all three belong to Kiran, who looks after the carts. "Cart 12, go to the shade! No, the *other* shade!" On the windowsill stands her steel lunch box. She put it there at six. It's closed.

> **Rajesh:** "Rahul, tell me for each hour how many minutes each box was too warm."
>
> **Rahul:** "For the new boxes?"

But one of the phones rings, and Rajesh is already on his way out to buy milk. So Rahul, who works with the data, answers his own question. *Of course* it's for the new boxes. The three warmest carts get them.

He sits down. It sounds easy. In each lid, a small sender measures the temperature every minute. So one warm reading is one warm minute, and he only has to count.

He writes the first line, and then he stops. Count until when?

In his nightly report, it was simple. The day was over, the file was complete, and he added up everything in it. But a stream has no last line. While he's counting, the next reading comes in. If he waits for the end, he'll wait forever.

*Tock,* goes the knife in his head. *Tock.*

> **Rahul:** "I don't have to add up the whole roll. Only one piece."

> [!NOTE]
> In this story, a box is "too warm" above minus 10 degrees. Rajesh chose this number for his own kulfi, because then it begins to get soft. It isn't a rule for food.

## One piece for each hour

A piece of the stream is called a **window**. The simplest kind is like Rajesh's roll of kulfi. All the pieces have the same size, and they lie side by side. There's nothing between them. It's called a **tumbling window**, because it's like a box that you roll along the floor. It falls onto its next side, and it never lies on the same place twice.

- From 13:00 to 14:00 is one window. From 14:00 to 15:00 is the next one.
- Each reading is in exactly one window. Nothing is lost, and nothing is counted twice.
- When the hour is over, the window closes, and the result is ready. Then you can forget the readings.

The last point is the beautiful one. The program doesn't have to remember the whole summer. It only remembers one number for each cart, and after an hour, it begins again at zero.

At noon, Rahul has the table for Friday. These are the five warmest carts:

| Cart | 12 to 1 | 1 to 2 | 2 to 3 | 3 to 4 | 4 to 5 |
|---|---|---|---|---|---|
| 9 | **8** | 0 | 0 | 0 | 0 |
| 14 | 0 | 5 | 5 | 0 | 0 |
| 20 | 0 | 0 | 0 | 0 | **9** |
| 27 | 0 | 0 | 0 | **9** | 0 |
| 31 | 0 | 0 | 0 | 6 | 0 |

He thinks of a rule. *Eight warm minutes or more in one hour: this cart needs a new box.* There are exactly three: carts 9, 20 and 27. Three carts, three boxes. He couldn't have drawn it more beautifully.

> **Rahul:** "Finished!"

Kiran writes the numbers of the three carts on the blue boxes, with a phone between her ear and her shoulder.

## Usha puts the key on the table

In the evening, the sellers bring back their carts. The three blue boxes are given out, and there's a little applause.

Usha, with cart 14, waits until the others have gone. From Monday to Saturday, she stands in front of the gate of the cloth factory. She has done that for eleven years.

> **Usha:** "And mine?"
>
> **Kiran:** "Your box is fine, Usha. Look, five minutes in an hour. Others had nine."
>
> **Usha:** "At two o'clock, my upper row is soft. On every hot day. Those kulfis get hard again, but then they're full of ice, like sand. I throw them away. I told you that in April."

Kiran turns the laptop around so that Usha can see it. She doesn't mean it badly. But it's there on the screen, for everybody to read: *5*. And beside it, *5*.

Usha looks at the table for a long time. Then she takes the key of her cart out of her bag, and she puts it down beside the laptop.

> **Usha:** "Then let the table sell the kulfi."

The door closes. For once, no phone is ringing. The lunch box is still on the windowsill, and it's still closed.

## The knife went through it

Rahul doesn't go home. He leaves his beautiful table alone, and he looks at the raw readings of cart 14, minute by minute.

It was too warm from 13:55 to 14:04. That's ten minutes in one go: without a single pause. It's more than any other cart had.

| | 13:55 | 13:56 | 13:57 | 13:58 | 13:59 | 14:00 | 14:01 | 14:02 | 14:03 | 14:04 |
|---|---|---|---|---|---|---|---|---|---|---|
| Too warm | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Belongs to the hour | 1 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 2 |

The border of the hour goes right through the middle. Five minutes fell to the left, and five fell to the right. Neither piece was big enough for his rule. The longest warm time of the whole day was in the table, but nobody could see it. Of course, you can add 5 and 5. But then you only know *how much*. You still don't know if it was all at once.

> **Rahul:** "The numbers are right. All of them. And together, they show something that isn't true."

Kiran has been standing behind him for a while.

> **Kiran:** "Two o'clock, the factory. Since Monday, it has been so hot that your alarm says it every day, at one minute to two. On the first two days, I called her. She didn't answer. And ten minutes later, it was cold again. So I stopped calling." She sits down. "I knew it, Rahul. I knew it the whole time. And I showed her the table."

A tumbling window asks: *how much was there between these two borders?* It doesn't ask: *how long did it last?* These are two questions. As long as something lies in the middle of a piece, the answers look the same. When it lies on a border, they don't.

You could move the border, for example to half past. Then Usha's ten minutes are in one piece. But cart 20 was warm from 16:26 to 16:34, and now the knife goes through that one. **Wherever you put a fixed border, it cuts through somebody.**

## Who gets the pistachio?

Sunday morning. There's another wedding, and there's another long roll of kulfi on Rajesh's board. This one is full of pistachios. Rahul watches the knife. It's coming down exactly on top of a green one.

> **Rahul:** "Wait! Who gets that one? The left piece or the right piece?"

Rajesh pushes the pistachio to the side with his thumb.

> **Rajesh:** "The left one. Always the left one."
>
> **Rahul:** "Why?"
>
> **Rajesh:** "So that nobody has to ask me."

It isn't a joke. A reading that was measured at exactly 14:00 lies under the knife. Is it the last one of the old hour, or the first one of the new hour? Both are possible. But it has to be the same one each time, or it's counted twice, or not at all.

And the tools don't agree on it:

| Tool | A reading at exactly 14:00 belongs to | Usha's two hours, with exact minutes |
|---|---|---|
| Rahul's Python program | The new hour, from 14:00 to 15:00 | 5 and 5 |
| Azure Stream Analytics | The **old** hour, from 13:00 to 14:00 | 6 and 4 |
| Apache Flink and Spark | The new hour, from 14:00 to 15:00 | 5 and 5 |

By default, Stream Analytics is like Rajesh: the left piece gets the pistachio. It has a setting called *offset*, and with it, you can give the border to the right piece. If you compare two systems, and there's a difference of just one event here and there, look at the border first.

There's a second trap beside it, and that's the name of the piece. Stream Analytics writes the **end** of the window beside each result. A line that says "14:00" is about the time from one to two. If you read it as "the hour that begins at 14:00", your whole report is one hour wrong.

> [!NOTE]
> After the repair from chapter 3, Rahul's times are about one second later: 14:00:01, and not 14:00:00. So in his real data, hardly anything lies exactly on the border. With times that are rounded to minutes, it happens all day long.

## An hour that begins at half past

During the night, Rahul gave the same work to the cloud. It's a job in Azure Stream Analytics, with a tumbling window of one hour. He wanted to be sure that he had made no mistake. Now he opens the result, and he puts down his tea.

| Cart | His table on Saturday | The table from the cloud |
|---|---|---|
| 9 | 8 | 8 |
| 14, Usha | 5 and 5 | **10** |
| 20 | 9 | 4 and 5 |
| 27 | 9 | 6 and 3 |

It's the same day, the same readings and the same rule. (The border from this morning isn't the reason. The real times are a second later.) But the cloud says that Usha needs a box, and that carts 20 and 27 don't.

> **Kiran:** "Which one is right?"

Rahul looks at the times beside the results. 07:00. 08:00. 09:00. They look like normal hours. But they're in world time, so he adds five and a half hours: 12:30, 13:30, 14:30. In this table, every hour begins and ends at half past!

Then he sees it, and he covers his face with both hands. It's the same five and a half hours as last week, with cart 5. Stream Analytics calculates in world time, in **UTC**. Its hours begin when it's a full hour there. But when it's exactly 8:00 in world time, it's 13:30 in Jaipur. In India, the clock is five and a **half** hours ahead. So every full hour of the cloud is at half past here.

> **Rahul:** "Both are right. The cloud has the same knife. It only put it down somewhere else."

Flink begins its hours in world time, too. In a country with a difference of full hours, you never notice it with windows of one hour. But you notice it with windows of a whole day. In Jaipur, a day in world time begins at half past five in the morning.

What can you do?

- **Take smaller pieces that fit both clocks.** With windows of 30 minutes, there's a border at every full hour in Jaipur, too. Then add two of them together for each hour.
- **Move the border.** Flink has an *offset*, too, and its documentation uses it for time zones. The example there is a whole day in China: minus eight hours. For Stream Analytics, Microsoft only describes the offset for the question of who gets the border. So test it before you use it for a time zone.

Rahul takes the 30 minutes. Now both tables say the same. Both say 5 and 5, and Usha still has no box. It's right, and it doesn't help her at all.

## Small pieces make a big one, sometimes

One number for many events is called an **aggregate**: a count, a sum, an average. Adding the small ones together is a good trick, and you'll need it often. You keep the small pieces, and later you make an hour, a day or a week out of them. But it only works with some numbers.

Take two half hours of one cart. In the first one, 30 readings came in. In the second one, there was a hole in the network, and only 10 came in:

| | First half hour | Second half hour | Together |
|---|---|---|---|
| Number of readings | 30 | 10 | 40, right |
| Warmest reading | -14 | -8 | -8, right |
| Average | -16 | -10 | **-13 is wrong.** It's -14.5 |

The average of the two averages is -13. But the first half hour has three times as many readings, so it counts three times as much. 30 times -16 is -480. 10 times -10 is -100. Together, that's -580, and divided by 40, it's -14.5.

- **Counts and sums** can be added.
- **The smallest and the largest** can be compared again.
- **Averages** can't. Keep the sum and the count, and divide at the very end.
- **"How many different customers?"** can't be added either. Somebody who comes in both halves would be counted twice.

## Windows that overlap

> **Kiran:** "Then don't cut at all! Just find her worst hour. It can begin whenever it wants."

It's a good idea, and there's a window for it. Rahul lets a new window of one hour begin **every ten minutes**: at 13:00, at 13:10, at 13:20, and so on. This is a **hopping window**. It has two numbers: the size, 60 minutes, and the hop, 10 minutes.

For Usha, it looks like this:

| The window begins at | 13:00 | 13:10 | 13:20 | 13:30 | 13:40 | 13:50 | 14:00 |
|---|---|---|---|---|---|---|---|
| Warm minutes | 5 | 10 | 10 | 10 | 10 | 10 | 5 |

The first window still cuts through her ten minutes, and so does the last one. But that doesn't matter any more. Between them, there are five windows that hold all ten. **If something is cut by one window, another one has it in one piece.** You can be sure of it as long as it isn't longer than the size minus the hop. Here, that's 50 minutes.

Now he takes the largest number for each cart:

| Cart | Its worst hour |
|---|---|
| 14, Usha | 10 |
| 20 | 9 |
| 27 | 9 |
| 9 | 8 |

Usha is at the top. "There!" says Kiran.

It has a price. With hours that don't overlap, forty carts give 400 results a day. With a hop of ten minutes, it's 2,600. And with a hop of one minute, it would be 26,360. Each reading is also in several windows at once, so the program has more to calculate, and more to remember.

And there are now four carts with eight minutes or more, but only three boxes.

## Sixty warm minutes

Kiran doesn't wait for that. She has taken the laptop, and she has added up the line of cart 14. Then she writes to Usha, with two thumbs, very fast:

*You were right!!! 60 warm minutes on Friday! I'm so sorry!*

It takes a while. Then the phone buzzes.

*60? It was 10. Can nobody count there?*

> **Kiran:** "But look! 5 and 10 and 10 and 10 and 10 and 10 and 5!"

Rahul shuts his eyes. He should have told her.

In a hopping window, one reading is in several pieces. With a size of 60 and a hop of 10, it's in **six** of them. So her ten warm minutes are counted six times. That makes sixty.

**You can never add up windows that overlap.** You can only look at them one by one, or take the largest one. It's the most common mistake with hopping windows, and it often happens much later. Somebody finds a table with a column called *warm_minutes*, and there's a button for the sum.

- Give the table a name that says it, for example `last_60_minutes_every_10`.
- Write the beginning **and** the end of the window into each line.
- If people want sums, give them a second table with tumbling windows.

> **Kiran:** "And what do I write to her now?"
>
> **Rahul:** "The truth?"

She types for a long time, and she deletes most of it. What's left is: *10. Rahul will come to you tomorrow.*

## Only when something changes

There's a third way to look at the last ten minutes, and it's the one that Kiran uses with her eyes. She doesn't look every ten minutes. She looks up when something changes.

That's a **sliding window**. In Stream Analytics, it means: take the last ten minutes, seen from *each* moment. But only give a result when something comes in, or when something falls out at the back.

So look at Usha's Friday, with a sliding window of ten minutes that only counts the warm readings:

| Time | What happens | Warm in the last ten minutes |
|---|---|---|
| 13:55 | The first warm reading comes in | 1 |
| 13:56 to 14:03 | One more comes in each minute | 2, 3, 4 … 9 |
| 14:04 | The last warm one comes in | **10** |
| 14:05 | The one from 13:55 falls out | 9 |
| 14:06 to 14:13 | One falls out each minute | 8, 7, 6 … 1 |

The whole morning, there's nothing. The whole evening, nothing. The results come when you need them, and not one minute later. That's why it's a good window for alarms: *tell me as soon as there are eight warm minutes within the last ten.* On Friday, that would have been at 14:02.

And the tumbling window of one hour? It would have said nothing at all. It had five at two o'clock, and five more at three.

> [!WARNING]
> Be careful with the name. Flink and Spark also have a *sliding window*. But it's what Stream Analytics calls a **hopping** window: a fixed size and a fixed step. If two people talk about sliding windows, ask first which tool they mean.

## Monday, five to two, at the factory gate

"You can also just go there," says Kiran.

So Rahul goes. On Monday, at ten to two, he's standing in front of the cloth factory. Sweat is running into his glasses. Cart 14 is there. Usha is there, too. She took the key from the table in the morning, without a word.

> **Usha:** "I'm here because the early shift is waiting for me. Not because of you."

At five to two, there's nobody in the street but a dog. Then the small door in the gate opens. The early shift stops a little earlier, to wash their hands. First three people come out, then ten, and then he can't count them any more. Usha has both hands in the box. The lid is open, and it stays open. Kulfi, coins, kulfi, coins. So that's why she never answered.

Then there's a howl, so loud that Rahul jumps. It's the siren. Two o'clock. Now others are coming from the *left*, the late shift, and they're in a hurry. "One, quickly! Two!" At five past two, the door closes. The street is empty, and the dog lies down again.

Usha shuts the lid. She wipes her hands, and she looks at him.

> **Usha:** "Ten minutes. Half of my money for the whole day."
>
> **Rahul:** "And always at two."
>
> **Usha:** "When else? It's a shift."

He stands there with his mouth open. Of course. Schools end at a full hour. Trains leave, shops open, and shifts change at a full hour. People begin and end things at a full hour. **And that's exactly where he had put his knife.** It wasn't bad luck. With a border at two o'clock, he'd have cut through these ten minutes every single day.

> **Rahul:** "Why didn't you say that it was ten minutes in a row?"
>
> **Usha:** "I told a person, in April. On Saturday, you asked a table."

## As long as it lasts

In the bus on the way back, Rahul writes it down. The question was never *how much in an hour*. A box doesn't know what an hour is. The question is: **how long was the lid open in one go?**

For that, the window can't have a fixed size. It has to begin when it gets warm, and it has to end when it's cold again. It's a **session window**. It isn't cut with a knife at all. It breaks where there's a gap.

You tell it one thing, the **gap**: how long must it be quiet before the piece is over? Rahul says two minutes. If the next warm reading comes within two minutes, it belongs to the same piece. If it doesn't, the piece is finished, and the next warm reading begins a new one.

| Cart | Warm in one hour | The pieces, in one go | The longest one |
|---|---|---|---|
| 14, Usha | 5 and 5 | 13:55 to 14:04 | **10 minutes** |
| 20 | 9 | 16:26 to 16:34 | **9 minutes** |
| 9 | 8 | 12:10 to 12:17 | **8 minutes** |
| 31, Lata | 6 | 15:38 to 15:43 | 6 minutes |
| 27, Shyam | 9 | 15:05 to 15:07, 15:21 to 15:23, 15:44 to 15:46 | 3 minutes |

Look at the last line. Shyam, with cart 27, had nine warm minutes in one hour, just like cart 20. But it was three times three minutes. He opened the lid, sold a few kulfis, and closed it again. In between, the box was cold every time. He has a new blue box, and he never needed it.

They don't even have to ask him. He pushes his cart into the yard that evening, and he groans.

> **Shyam:** "Can I have my old one back? This thing weighs as much as my scooter."

And then Kiran carries the blue box to cart 14 herself. She has written the number on it, with a marker, very neatly: *14*. Below it, she has written: *since April.* Usha reads it. She runs her thumb over the last word, and then she begins to put in the ice.

## How long is a pause?

With a session window, everything depends on the gap. Nobody can calculate it for you. You must know what a pause means in the real world.

- **Too small:** with a gap of one minute, a single lost reading breaks a piece in two. Ten minutes become four and five, and Usha is invisible again.
- **Too large:** with a gap of 20 minutes, Shyam's first two short times become one piece, from 15:05 to 15:23. It looks like 18 minutes, but only six of them were warm.

So for each piece, write down when it began, when it ended, **and** how many warm readings were really in it. If these numbers don't fit together, you can see it.

There's a second danger. What if there's never a pause? Think of Raju on that hot Sunday, 10 May. His box got warm at 14:20, and it stayed warm until the evening. That's one piece with 400 warm readings. As long as it doesn't end, a session window says nothing. It waits politely for a pause. The worst box of all would be the quietest one!

That's why Stream Analytics also wants a **maximum duration** from you. After that time, the piece is closed, and a new one begins. But it isn't exact to the minute. The service only looks at it from time to time, so a piece can get up to twice as long. In other tools, you may have to build this limit yourself.

And never use a session for the alarm. It speaks when everything is over. For the alarm, take a sliding window. For the question "how long did it last?", take a session.

## Which window for which question?

Now all four are on the table. Look at what the question needs, and not at what sounds clever:

```mermaid
flowchart TD
  A{"What do you want to know?"} -- "How much in each hour or day?" --> B["Tumbling"]
  A -- "How is it now, every few minutes?" --> C["Hopping"]
  A -- "Tell me as soon as it happens" --> D["Sliding"]
  A -- "How long did it last?" --> E["Session"]
```

| Question at Thandi Gali | Window | Why |
|---|---|---|
| How many kulfis do we sell in each hour? | Tumbling, 1 hour | Each sale counts exactly once, and you can add up the hours |
| How warm were the boxes in the last 15 minutes, on the screen? | Hopping, 15 minutes, every minute | The number is always fresh, and it doesn't jump at the full hour |
| Which box had eight warm minutes within ten? | Sliding, 10 minutes | It says it at once, and otherwise it's quiet |
| How long was the lid open in one go? | Session, gap 2 minutes | Only the pause decides when it's over |
| How much did a shop sell on Friday that's open at night? | Tumbling, 1 day | But look where the day begins |

If you can't decide, ask the person: "What will you do when you have this number?" On Saturday, Rahul asked, but he didn't wait for the answer. Keep that in mind until the end of this page.

There's one thing that you must know about all of them. **In Stream Analytics, a window gives its result at its end, and never a half-finished one before.** An hour that isn't over has no result. Some other tools can also show early results. And after it's over? Imagine Babu under the railway bridge again, without a signal, from 15:45 to 16:04. At 16:05, the hour from three to four is closed, and the result is on the screen. Then his 20 readings come in at once, and 15 of them are from before four o'clock. What now? That's a chapter of its own, the next one.

## Try it with Sunday's file

Take the file from chapter 1, [thandi-gali-sunday.csv](files/thandi-gali-sunday.csv). It has 24,000 readings from Sunday, 10 May. This program cuts them in two ways at the same time. Save it as `windows.py`, in the same folder:

```python
import csv
from collections import defaultdict

SIZE, GAP = 60, 2                     # minutes
hours = defaultdict(int)              # tumbling: one number for each cart and hour
sessions = defaultdict(list)          # session: first warm, last warm, how many

for row in csv.DictReader(open("thandi-gali-sunday.csv")):
    if float(row["temp"]) <= -10:
        continue
    cart = int(row["cart"])
    hour, minute = row["measured_at"].split(":")
    t = int(hour) * 60 + int(minute)  # minutes since midnight
    hours[cart, t // SIZE] += 1
    mine = sessions[cart]
    if mine and t - mine[-1][1] <= GAP:
        mine[-1][1] = t               # the piece goes on
        mine[-1][2] += 1
    else:
        mine.append([t, t, 1])        # a new piece begins

clock = lambda t: f"{t // 60}:{t % 60:02d}"
for cart in (17, 21, 35):
    print(cart, "each hour:", {h: n for (c, h), n in hours.items() if c == cart})
    print(cart, "in one go:", [f"{clock(a)}-{clock(b)}, {n}" for a, b, n in sessions[cart]])
```

- `t // SIZE` is the whole tumbling window. It divides by 60 and throws away the rest, so 13:55 and 13:10 both become hour 13.
- `mine[-1]` is the newest piece of this cart. If the last warm reading was at most two minutes ago, the piece gets longer.
- Each cart has its own pieces. If you forget that, the warm minutes of forty carts get mixed up in one long session.

Type `python3 windows.py`, or `python windows.py` on Windows. You'll see this:

```text
17 each hour: {14: 40, 15: 60, 16: 60, 17: 60, 18: 60, 19: 60, 20: 60}
17 in one go: ['14:20-20:59, 400']
21 each hour: {13: 2, 14: 2, 16: 4, 18: 2}
21 in one go: ['13:58-14:01, 4', '16:37-16:40, 4', '18:22-18:23, 2']
35 each hour: {19: 6}
35 in one go: ['19:01-19:02, 2', '19:13-19:16, 4']
```

Look at cart 21. Four warm minutes, from 13:58 to 14:01, become 2 and 2 in the hours. And cart 35 has six warm minutes in one hour, but they're two pieces. Now set `GAP` to 15, and look at cart 35 again.

The program reads the lines in the right order, because the file is sorted. In a real stream, they aren't always sorted. Chapter 5 is about that. No Python? The [lab for this chapter](#labs/lab-st-windows) runs in your browser.

## The four windows in Azure

In Stream Analytics, the window stands behind `GROUP BY`. This is the job for the table with the half hours:

```sql
SELECT
    cart,
    System.Timestamp() AS window_end,
    COUNT(*) AS readings,
    SUM(CASE WHEN temp > -10 THEN 1 ELSE 0 END) AS warm_minutes
INTO half_hours
FROM readings_repaired TIMESTAMP BY happened_at
GROUP BY cart, TumblingWindow(minute, 30)
```

- `readings_repaired` and `happened_at` come from chapter 3. The times are already corrected there.
- `System.Timestamp()` is the end of the window, in world time.
- `readings` is there on purpose. *0 warm of 30 readings* means that the box was cold. *0 of 4* means that you know almost nothing. And if a cart hasn't sent anything at all, there's no line for it.

For the other kinds, only the last line changes. The unit stands in front, and then come the numbers:

| Window | What you write | Meaning |
|---|---|---|
| Tumbling | `TumblingWindow(minute, 30)` | Size 30 minutes |
| Hopping | `HoppingWindow(minute, 60, 10)` | Size 60 minutes, a new one every 10 |
| Sliding | `SlidingWindow(minute, 10)` | The last 10 minutes, at each change |
| Session | `SessionWindow(minute, 2, 60)` | Gap 2 minutes, at most about 60 |

The job for the new boxes is this one:

```sql
SELECT
    cart,
    MIN(CAST(happened_at AS datetime)) AS warm_since,
    MAX(CAST(happened_at AS datetime)) AS last_warm,
    COUNT(*) AS warm_minutes
INTO warm_times
FROM readings_repaired TIMESTAMP BY happened_at
WHERE temp > -10
GROUP BY cart, SessionWindow(second, 150, 3600) OVER (PARTITION BY cart)
```

- `WHERE` comes first. Only the warm readings go into the session, so a cold time is a pause.
- `OVER (PARTITION BY cart)` gives each cart its own sessions.
- The gap is 150 seconds here, and not two minutes. The repaired times aren't exact to the second. So one reading may be missing, and one second more or less doesn't matter.
- `last_warm` is better than the end of the window. The window also contains the quiet time at the end.

There's also a fifth kind, the snapshot window, for events with exactly the same time. We don't need it here. No window in Stream Analytics can be longer than seven days. For the month, add up the days, or let the nightly report do it.

Both queries were checked with the Microsoft documentation. They weren't run in Azure. The documentation says that windows begin at hour zero, but it doesn't say in which time zone. The hours at half past come from our own calculation, because the service calculates its times in UTC. So look at the first results of your own job before you trust them.

## Tuesday: a session without a pause

Tuesday, 26 May. The new version for the senders came yesterday, and the clock of cart 31 says 2026 again. Rahul has a new toy, and he's looking for something else with pauses in it.

> **Kiran:** "Then find out how often your machine calls me! I think it's too often."

She pushes the three phones over to him, and he copies the list of calls from Monday. Only the times, no names. He takes a gap of 30 minutes. *If nobody calls for half an hour, it's a pause.* He expects ten pieces, or maybe twelve.

There's one:

| Session | First call | Last call | Calls |
|---|---|---|---|
| 1 | 5:52 | 23:41 | 214 |

> **Rahul:** "I've made a mistake somewhere."

He looks for the longest time between two calls. On this Monday, it was 17 minutes. He takes Sunday. One piece. He takes Saturday. One piece. He goes back to the first of May. On every day, there's one single session, from before six until late at night.

He looks up. Kiran has one phone at her left ear, and one in her right hand. On the windowsill stands the steel lunch box. It's three o'clock in the afternoon.

> **Rahul:** "Kiran? When do you eat?"
>
> **Kiran:** "Later."

She says that every day.

Rajesh is standing in the door. Nobody heard him come. He's looking at the laptop, at the table with one line. He looks at it for quite a long time. Then he goes out again.

## Production checklist: before you trust a window

- You've asked what the answer is for, and who will do something with it.
- Size, hop and gap come from the real world, and not from a round number.
- You know what often happens at your borders: shifts, trains, school bells.
- You know whether the border belongs to the old piece or to the new one.
- You know in which time zone the hours and the days begin.
- Each line has the beginning and the end of its window, not just one time.
- Nobody can add up windows that overlap by mistake.
- Besides the average, you keep the sum and the count.
- Each result says how many events were in it.
- Each session has a maximum duration, or a limit that you've built. Something else gives the alarm.
- You know what happens to an event that comes after its window has closed.
- Somebody has been there, and has looked at it with their own eyes.

## Interview corner

These questions come up in almost every interview about streaming. Say the kind of window, and then say at once what it's bad at.

**1. Why do you need windows in stream processing?**

<details><summary>Show answer</summary>

A stream has no end, so a total over everything is never finished. A window cuts out a piece with a beginning and an end. Then I can calculate a result, give it out, and forget the events. So a window also limits how much the program has to remember.

</details>

**2. What's the difference between a tumbling and a hopping window?**

<details><summary>Show answer</summary>

Both have a fixed size. Tumbling windows lie side by side, so each event is in exactly one. Hopping windows begin more often than their size, so they overlap, and one event is in several. With 60 minutes and a hop of 10, it's in six. That gives fresh results, but I must never add them up. A hopping window with a hop as large as its size is a tumbling window.

</details>

**3. When would you use a session window, and what can go wrong?**

<details><summary>Show answer</summary>

When the length isn't known before, for example a visit to a website, or the time a machine is too hot. A pause ends it. The gap must come from the real world: too small breaks one visit in two, too large joins two visits. A session that never has a pause never gives a result, so I set a maximum duration, or I build a limit. And I don't use it for alarms, because the result only comes after the pause.

</details>

**4. The daily numbers from your streaming job don't match the report from the database. Where do you look first?**

<details><summary>Show answer</summary>

At the borders. Does the day begin at midnight in UTC, or at midnight in local time? Does an event at exactly midnight belong to the old day or to the new one? Does one system use the event time and the other one the arrival time? After that, I look for late events that came after the window had closed, and for events that were counted twice.

</details>

**5. You have the average for each minute. Can you calculate the average for the hour from it?**

<details><summary>Show answer</summary>

Only if each minute has the same number of events. Otherwise, minutes with few events count too much. So I store the sum and the count for each minute. I add up both, and I divide at the end. It's the same with the number of different users: I can't add it up, because the same user can be in many minutes.

</details>

## Check your understanding

**1. A machine is too hot from 9:50 to 10:10. The report has tumbling windows of one hour, and it warns you at 15 minutes. What do you see, and what would you change?**

<details><summary>Show answer</summary>

You see about ten minutes in each hour, and no warning. The border cuts the time in two. For the question "how long was it too hot in one go?", use a session window. If you want to be warned while it's happening, use a sliding window.

</details>

**2. You have windows of 30 minutes, and a new one begins every 5 minutes. In how many windows is one event? And what happens if somebody adds up all the results?**

<details><summary>Show answer</summary>

In six, because 30 divided by 5 is 6. The sum is six times too large.

</details>

**3. A shop in Mumbai wants the sales for each day. The job uses tumbling windows of one day, and the days begin in UTC. At what time does "the day" begin in Mumbai?**

<details><summary>Show answer</summary>

At 5:30 in the morning. Everything between midnight and 5:30 falls into the day before. If the shop is closed at night, nobody notices it. A shop that's open at night gets wrong numbers. Use windows of 30 minutes, and add them up for the local day. Or move the border, if your tool can do that.

</details>

**4. Shyam and cart 20 both had nine warm minutes in one hour. Why did only one of them need a new box?**

<details><summary>Show answer</summary>

Cart 20 was warm for nine minutes in one go. Shyam's box was warm three times for three minutes, and it was cold in between. The count for the hour is the same, but the longest time in one go isn't. The window has to fit the question.

</details>

## Key takeaways

On Tuesday evening, the carts are all back. Rahul finds Rajesh at the big sink, with his arms in the water.

> **Rahul:** "The table that you wanted on Saturday. For each hour. I gave you the wrong one. For the new boxes, you need to know how long it lasts in one go."
>
> **Rajesh:** "For the boxes?" He turns around. "Why the boxes? For the boxes, I'd have asked who needs one."

Rahul opens his mouth, and nothing comes out.

> **Rahul:** "But then, what did you want it for?"

Rajesh dries his hands, one finger after the other.

> **Rajesh:** "When a box gets warm, Kiran's phone rings. I was looking for an hour when no box is warm." He looks at the windowsill. "So that she can eat."

The lunch box is still there.

> **Rahul:** "That wouldn't have helped. Most of her calls aren't about warm boxes. In the whole day, there isn't one half hour without a call."
>
> **Rajesh:** "I know. I saw your line."

On Wednesday, at one o'clock, Rajesh comes out of the kitchen. He takes the phone out of Kiran's left hand, and then the one out of her right hand. The third one is on the table. He sits down on her chair.

> **Rajesh:** "One o'clock to half past one. Every day."
>
> **Kiran:** "But you don't know where the carts–"
>
> **Rajesh:** "Out."

She sits on the step in front of the door, with the lunch box on her knees. She hears a phone ring, and her hand jumps. She holds it with the other one. "Thandi Gali!" shouts Rajesh, much too loudly. "Who? What shade? *No!* Ask her at half past!" He's terrible at it.

She opens the lid. It isn't the bread from this morning. This one is fresh, and it's still hot. Somebody has been busy at the stove.

At exactly half past one, a phone rings again. She's already on her feet, with the last piece of bread in her mouth, and she stretches out her hand. Rajesh lifts one finger.

> **Rajesh:** "That one is on the border."
>
> **Kiran:** "So?"
>
> **Rajesh:** "The border belongs to the left piece." And he picks up the phone. "Thandi Gali!"

- A stream has no end. Cut out a piece, and calculate in that piece.
- Tumbling: each event exactly once. But a border can cut something big into two small things.
- Hopping: always a fresh look, but never add the results together.
- Sliding: speaks when something changes. It's good for alarms.
- Session: lasts until there's a pause. Choose the gap from real life, and set a maximum.
- Many things happen at a full hour, and that's just where most borders are.
- Ask in which time zone the hour begins, and to which side the border belongs.
- Add up counts and sums, but never averages.
- Before you choose a window, ask: what is it for?

One question is still open. The hour from three to four is closed, and its number is on the wall. Then Babu comes out from under the bridge with 20 readings in his lid. 15 of them are from before four o'clock. Do you change a number that everybody has already seen? Do you throw his readings away? Or should the hour have waited for him, and for how long? Chapter 5 is about waiting.

## Next steps

- Practise now, in the browser: [The swing in the park](#labs/lab-st-windows). You build all the windows yourself, and the page checks them.
- Read again which clock a window should use: [Ch 3 · The phone that didn't ring](#st-time).
- See the first rule, five warm readings in a row: [Ch 1 · The report that was never late](#st-first-stream).
- Look at windows in Spark, with files in a lakehouse: [Streaming with Delta](#de-delta-streaming).

## Sources

- Microsoft Learn: [Introduction to the window functions of Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-window-functions)
- Microsoft Learn: [Windowing, with borders and the limit of seven days](https://learn.microsoft.com/en-us/stream-analytics-query/windowing-azure-stream-analytics)
- Microsoft Learn: [Tumbling window](https://learn.microsoft.com/en-us/stream-analytics-query/tumbling-window-azure-stream-analytics)
- Microsoft Learn: [Hopping window](https://learn.microsoft.com/en-us/stream-analytics-query/hopping-window-azure-stream-analytics)
- Microsoft Learn: [Sliding window](https://learn.microsoft.com/en-us/stream-analytics-query/sliding-window-azure-stream-analytics)
- Microsoft Learn: [Session window, with the maximum duration](https://learn.microsoft.com/en-us/stream-analytics-query/session-window-azure-stream-analytics)
- Microsoft Learn: [System.Timestamp, the end of the window](https://learn.microsoft.com/en-us/stream-analytics-query/system-timestamp-stream-analytics)
- Apache Flink: [Windows, with the offset for time zones](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/)
- Apache Spark: [Window operations on event time](https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html)
- Apache Spark: [The window function, with its borders](https://spark.apache.org/docs/latest/api/sql/datetime-functions/)
