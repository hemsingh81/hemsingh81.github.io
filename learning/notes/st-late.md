---
title: Ch 5 · The list that couldn't wait
track: Streaming Data from Zero
date: 2026-12-29
summary: The hour is over, the result is out, and then the missing readings come in. Do you wait, correct, or throw them away? Learn watermarks, limits for late events, corrections, and an hour of its own for each sender. Told with an ice van, a puddle in the yard, and a man under a bridge who doesn't want a signal.
---

An hour is over when the clock says so. But its readings aren't all there. Some of them are still on their way, and nobody tells you how many. After this page, you know how a program decides that an hour is finished. You can say what waiting costs, and who pays for it. And you'll see that not everybody has to wait for the same one.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a program can't know that a window is complete.
- Say what a watermark is, and why it never goes back.
- Choose a waiting time from your own data, and not from a feeling.
- Tell three ways apart: wait longer, correct later, put aside.
- Explain why a silent sender can stop all the results.
- Give each sender its own time, so that one doesn't hold up the others.
- Find late events in Azure Stream Analytics, and see where they went.

## In short

A window has an end, but the last event of the window may come much later.

1. **A program never knows that everything is there.** It can only decide not to wait any longer.
2. **A watermark is this decision.** It says: *I don't expect anything older than this any more.* It follows the newest time, a little behind it, and it never goes back.
3. **A long wait gives complete results, but late ones. A short wait gives quick results with holes.** You can't have both for free.
4. **Late events don't come from everybody.** They often come from the same few senders. If you drop them, you always drop the same people.
5. **What comes after the end needs a rule:** correct the result, put the event aside, or drop it. But count it.
6. **Each sender can have its own time.** Then only its own result waits.

## Words you need

| Word | Simple meaning |
|---|---|
| Late event | An event that comes in well after it happened. If its window is already closed, it's *too late* |
| Out of order | Not in the order in which things happened |
| Watermark | A time that says: nothing older is expected any more |
| Tolerance | How much later something may come, and still count |
| To close a window | To give out its result and to forget its events |
| Adjust | To give a late event a newer time, so that it still falls into an open window |
| Drop | To throw an event away |
| Correction | A second result for the same window, which replaces the first one |
| Idle | A sender or a partition from which nothing comes at the moment |
| Substream | The part of a stream that belongs to one key, for example to one cart |

## Thursday, four o'clock: the van leaves

It's Thursday, 28 May 2026, and in Jaipur, even the crows are sitting in the shade. Since this week, Sonu drives the ice van twice a day. The second time, he leaves at four. There isn't enough ice for all forty carts. So he only goes to those who need it most.

Rahul makes the list for him. It's a simple question: *how many minutes was each box too warm between three and four?* Eight or more, and the cart gets three bags of ice. For ice, it doesn't matter if it was all in one go. So this time, a tumbling window is just right, one piece for each hour. He has learned something.

At four o'clock and a few seconds, the list is there. Sonu is already sitting in the van, with the engine running.

| Cart | Warm minutes, 3 to 4 |
|---|---|
| 12 | **11** |
| 33 | **9** |
| 5 | **8** |
| 23, Babu | 3 |

> **Kiran:** "Twelve, thirty-three, five. Go!"

The van rolls out of the yard. It's one minute past four. Rahul leans back. His result is one minute old, and somebody is already doing something with it. His nightly report has never had a feeling like that.

At half past four, one of Kiran's three phones rings.

> **Babu:** "Where's my ice?"
>
> **Kiran:** "You had three warm minutes, Babu."
>
> **Babu:** "Three? I had three before I even opened the lid! I've just thrown away 35 kulfis. The ants next to me are the happiest ants in Jaipur."

Kiran looks at the list. Then she looks at Rahul, over the phone. One of her eyebrows goes up.

> [!NOTE]
> In this story, a box is "too warm" above minus 10 degrees. Rajesh chose this number for his own kulfi, because then it begins to get soft. It isn't a rule for food.

## Forty-five readings in half an hour

Rahul opens the results of his job, all of them. Because of the hours that begin at half past, the job counts in pieces of 30 minutes, and he adds two of them. Beside each number, he can see how many readings were in it. That's a good habit from last week.

A sender measures once a minute. So in 30 minutes, there are 30 readings. For Babu, he finds this:

| Cart 23 | Readings | Too warm |
|---|---|---|
| 15:00 to 15:30 | 30 | 3 |
| 15:30 to 16:00 | **15** | 0 |
| 16:00 to 16:30 | **45** | **12** |

He reads the last line three times. Forty-five readings in half an hour. From a sender that measures once a minute!

> **Rahul:** "Babu has invented new minutes."

Then he sees it. Fifteen are missing above, and fifteen are too many below. They're the same fifteen.

Babu had been under the railway bridge again, without a signal, from 15:45 to 16:04. His sender kept the 20 readings, and at 16:05 it sent them all at once. Five of them were from after four o'clock. The other 15 were older. They belonged to an hour that was already closed.

So what did the job do with them? It has a setting for that. An event that comes too late can be *dropped*, or it can be *adjusted*. Rahul had chosen "adjust", because it sounded friendlier. But it means: the event gets a **new time**, one that's still allowed. The reading from 15:48 came in at 16:05, and so the job counted it at about 16:05. Nothing was thrown away, but everything was written into the wrong hour.

And in the right hour, Babu's box had been too warm for 3 and 12 minutes. That's 15. He'd have been at the very top of the list.

> **Rahul:** "There were only 45 of 60 readings in his line at four o'clock. I even count them. I just never look."

## When is an hour over?

It sounds like a question for a small child. An hour is over when the big hand is at the top.

But look at it from the side of the program. At 16:00:00, the last readings of the old hour are still on their way. The forty senders don't all measure at the same second, and each message needs one or two seconds. So if the program closes the hour at 16:00:00 exactly, it nearly always loses something. How long should it wait? Two seconds? A minute? Until Babu comes out from under his bridge?

And here's the unpleasant part: **nobody tells it that everything is there.** A missing reading doesn't send a message that says "I'm missing". From the inside, "nothing more is coming" and "something is still coming" look exactly the same.

There's a second problem. Which clock should the program look at? If it looks at the clock on the wall, a replay goes wrong. Remember chapter 2: Rahul can play a whole old day once more, in a few seconds. For the clock on the wall, everything is happening now. Every hour of the old day would be "over" long ago.

So the program looks at the times **in the events**. When readings from one minute past four are coming in, it must be after four. The stream itself says how late it is. And from that, you can make a rule:

*Take the newest time that you've seen so far. Go back a little, for those who are a bit slower. Everything before this point is finished.*

That point has a name, and Rahul understands it on Friday morning, with wet shoes.

## Friday morning: a line on the pillar

On Friday, at eleven, he's standing at the railway bridge with his phone in the air. No signal. He walks ten steps to the left, then twenty. Still nothing. After thirty steps, he has a full signal. He draws a cross on the ground with a piece of chalk, and he's quite proud of it.

> **Rahul:** "Here! Just stand here, and everything is solved."
>
> **Babu:** "Gladly. In the morning, I'll stand anywhere you like."
>
> **Rahul:** "And in the afternoon?"
>
> **Babu:** "In the afternoon, I stand there." He points under the bridge.
>
> **Rahul:** "But there's no signal there!"
>
> **Babu:** "I know."

Rahul waits for the joke. With Babu, there's always a joke. This time, there isn't one. Babu wipes the lid of his box, although it's clean.

Rahul doesn't know what to say, so he looks at the bridge. On the thick pillar, there's a brown line, a bit higher than his head. Below it, the stone is dark. Above it, it's light.

> **Babu:** "That's from the rain, four years ago. The whole street was a river. The line shows how high the water was."
>
> **Rahul:** "And when it went down again?"
>
> **Babu:** "The line stayed. It only knows the highest water."

Rahul takes a photo of a dirty pillar, and he steps backwards into the water from Babu's ice.

The line is a **watermark**, and it's what his program needs. It isn't about water, but about time. The program remembers the newest time that it has seen. That's the highest water. When an older reading comes in, the line doesn't go down. And because some readings are a bit slower, the program draws its own line a little lower. Here's an example with easy numbers, two minutes lower:

| A reading comes in. It was measured at | The newest time so far | The watermark, 2 minutes lower |
|---|---|---|
| 15:58 | 15:58 | 15:56 |
| 15:59 | 15:59 | 15:57 |
| 15:57, a slow one | 15:59 | 15:57. It stays |
| 16:01 | 16:01 | 15:59 |
| 16:02 | 16:02 | **16:00. The hour is closed** |
| 15:45, a very slow one | 16:02 | 16:00. It's too late for the old hour |

The third line is the nice one. The reading from 15:57 comes after the one from 15:59, so it's *out of order*. But the hour is still open, so it's counted, and nobody notices anything.

The last line is Babu's trouble.

And do you remember the clock that was ahead, in chapter 3? If one single reading says 17:00, the line jumps to 16:58, and it never comes back. Then all the others are too late at once. So refuse times from the future first. Stream Analytics does it for you, if a time is more than five minutes ahead.

**A watermark says: I don't expect anything older than this any more.** It isn't knowledge. It's a decision, and it can be wrong. You make it with one number: how far below the newest time do you draw the line?

> [!NOTE]
> In other chapters, the word has another meaning. When you load a table into a data warehouse, the "watermark" is the highest value that you've already loaded. It's the same picture, a line that only goes up. But there it's a bookmark, and here it's a decision about time.

## Everybody waits for one

> **Kiran:** "Then wait for him! Twenty minutes. Babu's never longer under that bridge."

It sounds kind, and it's only one number. Rahul lets his own program make the list today, because he can change it faster than the job in the cloud. He writes 20.

At four o'clock, the van is ready. The engine is running. There's no list.

At five past four, Sonu turns the engine off. At ten past four, a small dark spot appears on the ground behind the van. At quarter past, it's a puddle, and a sparrow is taking a bath in it.

> **Sonu:** "Your list is eating my ice."

The phone rings. It's cart 12. It rings again. It's cart 12 again. The hour from three to four closes when the first reading from 16:20 comes in. Then everything is complete, all 2,400 readings, and the list is perfect. Sonu races out of the yard with the ice that's left. For cart 12, it's 20 kulfis too late.

And Babu? Kiran looks it up in the evening. On this day, he was under the bridge from 15:33 to 15:50. At 15:51, all his readings were there. **At four o'clock, nobody was missing.** Three carts and one van had waited 20 minutes for a man who had long been back.

The program couldn't know that. It doesn't wait *for Babu*. It waits 20 minutes, every hour, every day, whether somebody is missing or not. And it isn't only the ice. Every number that comes out of this program is now 20 minutes older than before.

| Waiting time | The list is there at | What Thursday's list says about Babu | Who pays |
|---|---|---|---|
| 0 minutes | 16:00 | 3 warm minutes, from 45 readings. Wrong | Babu |
| 20 minutes | 16:20 | 15 warm minutes, from 60 readings. Right | Everybody else |

That's the deal, and no tool in the world can take it away. **Early or complete.** The waiting time only decides who pays.

## How late is late?

> **Kiran:** "And how did you come up with 20?"
>
> **Rahul:** "You said it."
>
> **Kiran:** "I was guessing!"

So he looks it up. In the log, each reading has the time when it was measured and the time when it came in. The difference says how late it was. He takes three normal days, from Monday to Wednesday. That's 72,000 readings:

| How late | Readings | Share |
|---|---|---|
| A few seconds | 71,794 | 99.71 % |
| 1 to 5 minutes | 98 | 0.14 % |
| 6 to 20 minutes | 53 | 0.07 % |
| 21 to 70 minutes | 55 | 0.08 % |

It's a normal picture. Almost everything comes at once, and then there's a long, thin tail. There's always one who's even later. On Tuesday, cart 11 stood in a cellar for more than an hour, because the seller was having a long lunch at his brother-in-law's. He was back at 15:12, so this time, 12 minutes after three would have been enough. But a hole like that can also begin just before the full hour. If you want to be safe from *that*, you have to wait 70 minutes.

Now the data shows him the price. If he doesn't wait, he has 99.71 percent of the readings. With 5 minutes, it's 99.85, and with 20 minutes, it's 99.92. The last bit would cost 50 minutes more.

> **Rahul:** "99.7 percent, without waiting! We can forget the rest."

He's pleased with this sentence for almost a minute. Then he does something that most people forget. He doesn't only ask how many are late. He asks **who**.

There are 108 readings that were more than five minutes late. 65 of them come from cart 11, from this one lunch. The other 43 come from cart 23, on all three days. From the other 38 carts, there isn't a single one.

But *late* isn't the same as *too late*. On these three days, Babu was back before four each time, and his hour was still open. All his readings were counted. On Thursday, he came back at 16:05. It was a hole like the others, but now the border of the hour was in the middle of it.

So it isn't 0.15 percent of everybody. It's one man, every day. And only the time of day decides if his numbers are wrong. The average doesn't help him. When the program loses something, it doesn't lose a little bit everywhere. It loses nearly always the same person.

**Late events aren't an accident that hits everybody the same way.** They come from the village with the bad network, from the old phones, from the night shift in the cellar. If you drop them, your numbers look fine, and one group of people disappears from them.

## Saturday: until everyone is here

On Saturday, 30 May, Rahul has a better idea. Why wait for a time? He knows his carts, and there are forty. *As soon as each cart has sent something from after four o'clock, everybody is here.* Then he can close the hour at once. No guess, no 20 minutes. If Babu comes back at 15:51, the list is ready at four. If he comes at 16:05, it's ready at 16:05.

It's a beautiful rule. In his test with Thursday's log, the list comes at 16:05, complete. He even shows it to Rajesh, who nods and goes on stirring.

At four o'clock, Sonu starts the engine.

16:01. 39 of 40.

16:05. 39 of 40.

16:15. The sparrow is back. It has brought a friend.

> **Sonu:** "Who is it this time?"

It isn't Babu. He's been back since half past three. It's cart 27, Shyam. Kiran calls him.

> **Shyam:** "Me? I'm at home! I sold everything by half past three. I've cleaned the box and switched it off. What a day! Why, is something wrong?"

No, nothing's wrong. He had the best Saturday of the year. But for the program, there's no difference between a cart that's late and a cart that's gone home. It waits for a reading from Shyam's box. It would have waited until Sunday.

> **Kiran:** "Twelve, five and twenty-one. *Go!*" She has read the numbers off the screen, one by one, with her finger.

This happens in the big systems too, and it's one of the ugliest mistakes, because nothing is broken. If a program takes the slowest one as its clock, then one silent sender stops everybody. No error, no red light. There's just no result. It's called an **idle** source: nothing is coming from there at the moment. So each rule that waits *for somebody* also needs a sentence that begins with "but no longer than …".

In the evening, Rahul sits on the step in front of the kitchen. Behind him, Rajesh is scraping the last pot.

> **Rahul:** "How long do you wait for somebody?"

Rajesh thinks about it. It takes him about half a pot.

> **Rajesh:** "It depends who's coming."

## Say it now, and correct it later

Kiran has another idea, and it comes from her work on the phone.

> **Kiran:** "Why does it have to be *one* answer? Tell me what you know at four. And if it was wrong, tell me again."

There are programs that do exactly this. They close the hour at once, and they give out a result. But they don't forget the hour yet. For a while, for example 30 minutes, late readings may still come in. Each time, there's a new result for the same hour. Rahul plays Thursday's log through it:

| The result comes at | Cart | Hour | Readings | Warm minutes |
|---|---|---|---|---|
| 16:00 | 23 | 3 to 4 | 45 | 3 |
| 16:05 | 23 | 3 to 4 | 60 | 15 |

The list is quick, and in the end, it's right. Kiran would have called Sonu at five past four. He'd still have been on his way to cart 12.

Babu's readings came in all at once, so Rahul's program makes one new result out of them. Other programs give a new result for each late reading. Then it would have been 15 corrections.

Rahul is happy, until he opens his table for the whole day. There, Babu's warm minutes are added up. For the hour from three to four, the table has 18.

He had 15.

Of course: there are two lines now, one with 3 and one with 15, and the table adds up both. **A correction isn't a new number. It replaces the old one.** So whoever gets the results must know which line belongs together:

- The cart and the beginning of the hour are the name of the line. Together, they're the **key**.
- If a line with this key is already there, the new one takes its place. It isn't written below it.
- Beside it stands how many readings were in it: 45, then 60. Then everybody can see which one knows more.

And there's one more question, and it has nothing to do with computers. **Is anybody still listening?** A screen can be corrected at any time. Sonu can be corrected as long as he has a phone and isn't on the other side of the city. A printed bill or a kulfi that's already soft can't be corrected any more.

## Each cart has its own hour

It's Sunday, and it's quiet in the office. Rahul draws forty small lines on a sheet of paper, one for each cart. He wants to see how the program waits.

Thirty-nine lines reach four o'clock at the same moment. One stops at quarter to four. And then there's a long, empty space, and all of them are waiting.

He looks at it for a while. Then he asks himself what these thirty-nine have to do with Babu. Cart 12's readings are complete. Not a single one of them is under a bridge. For cart 12, the hour **is** over.

> **Rahul:** "There isn't one hour from three to four. There are forty of them."

So he gives each cart its own line on the pillar. The newest time of cart 12 closes the hour of cart 12. The newest time of cart 23 closes the hour of cart 23. Nobody looks at the others.

He plays Thursday once more:

| Cart | Its hour closes at | Readings |
|---|---|---|
| All the others | 16:00 | 60 of 60 |
| 23, Babu | 16:05 | 60 of 60 |

Everything is complete. Nobody waits for anybody. And Babu's readings aren't even *late* any more. They come in the right order, one after the other, only all at once. They were only late compared with the others.

In a stream, the part that belongs to one key is called a **substream**. The disorder between forty carts is large. The disorder inside one single cart is almost zero, because one sender sends its readings in the right order. That's why this works so well.

What does it cost?

- The program must remember a time for each cart. With forty, that's nothing. With forty million phones, it's something to think about.
- The result doesn't come as one list any more. 39 lines are there at four, and one is missing. **You have to notice that it's missing.** So the list needs a second list beside it: these are all my carts.
- If a cart has gone home, its hour stays open. You still need a limit for that.
- If you need *one* number for all of them, for example the warm minutes of the whole company, you still have to wait for the slowest one.

## After the last moment

However you do it, there comes a moment when the hour is really closed. And after that moment, somebody still comes. What do you do with that event? There are four answers:

| Answer | What happens | Good when | The danger |
|---|---|---|---|
| Drop | It's thrown away | It's worthless now, like an old alarm | Nobody notices, if you don't count it |
| Adjust | It gets a newer time | You only need the total, and the exact hour isn't important | 45 readings in half an hour |
| Correct | There's a new result for the old hour | The reader can replace a line | It gets added twice |
| Put aside | It goes into its own place, and somebody looks at it later | Money, or anything that must be exact | The pile grows, and nobody looks |

None of them is always right. But one thing is always wrong, and that's not knowing about it. **Count what comes too late, and look at the number.** If it suddenly grows, something has happened out there: a new hole in the network, a wrong clock, a new version that sends less often.

And you have a safety net, if you've built it as in chapter 2. The job can throw away what it wants. The log still has everything. And Rahul's old nightly report reads all the readings again, hours later, when everybody has long been back:

```mermaid
flowchart LR
  A["40 senders"] --> B["Event Hubs"]
  B --> C["Stream job"]
  C --> D["Ice list"]
  B --> E["Blob Storage"]
  E --> F["Night report"]
```

The way at the top is quick, and it has holes. The way at the bottom is slow, and it's complete. At four, the ice list is good enough. For the money, take the night report. Rahul had almost been ashamed of it since he knew streams. Now he's glad that he never switched it off.

## Not every question waits the same time

So how long do you wait? The answer isn't in the data alone. It's in the question. Ask two things: *what does it cost if the answer is late? And what does it cost if it's wrong?*

| Question at Thandi Gali | How long to wait | After that |
|---|---|---|
| Is a box getting warm right now? | Not at all | Drop it. An old alarm only frightens people |
| Which carts get ice at four? | Not at all, but show who's missing | Call the van, if it changes something |
| How warm were the boxes today, on the screen? | A minute or two | Replace the line |
| How many kulfis were thrown away this week, and what did they cost? | Until the next morning | The night report counts everything again |

It's the same stream four times, and there are four different waiting times. A single number for the whole company is always wrong for somebody.

## Hide twenty readings yourself

Take the file from chapter 1 again, [thandi-gali-sunday.csv](files/thandi-gali-sunday.csv). On this Sunday, the senders still kept everything until the night, so the file doesn't say when a reading came in. The program assumes that each one came in at once. Only Babu gets a bridge: his readings from 15:45 to 16:04 come in at 16:05. Save it as `late.py`, in the same folder:

```python
import csv
from collections import defaultdict

WAIT, OWN = 0, False                    # minutes to wait; does each cart have its own hour?
events = []
for row in csv.DictReader(open("thandi-gali-sunday.csv")):
    hour, minute = row["measured_at"].split(":")
    t, cart = int(hour) * 60 + int(minute), int(row["cart"])
    hole = cart == 23 and 945 <= t < 965         # 15:45 to 16:04: no signal
    events.append((965 if hole else t, t, cart))  # came in at, measured at, cart
events.sort()

newest = defaultdict(int)               # the line on the pillar
hours, closed, too_late = defaultdict(int), {}, 0
for came, t, cart in events:
    line = cart if OWN else "all"
    newest[line] = max(newest[line], t)
    for h, c in list(hours):            # which hours are over now?
        if h * 60 + 60 <= newest[c if OWN else "all"] - WAIT:
            closed[h, c] = came, hours.pop((h, c))
    if t // 60 * 60 + 60 <= newest[line] - WAIT:
        too_late += 1                   # its hour is already closed
    else:
        hours[t // 60, cart] += 1

for cart in (22, 23):
    came, n = closed[15, cart]
    print(f"cart {cart}: closed at {came // 60}:{came % 60:02d}, {n} of 60 readings")
print("too late:", too_late)
```

- `max` makes sure that the newest time only goes up, like the line on the pillar.
- `newest - WAIT` is the watermark. An hour closes when the watermark has reached its end.
- With `OWN = True`, there's one line for each cart, and not one for all.

Run it with `python3 late.py`, or `python late.py` on Windows. Then change the line with `WAIT` and `OWN`, and run it again. These are the three results:

```text
WAIT, OWN = 0, False
cart 22: closed at 16:00, 60 of 60 readings
cart 23: closed at 16:00, 45 of 60 readings
too late: 15

WAIT, OWN = 20, False
cart 22: closed at 16:20, 60 of 60 readings
cart 23: closed at 16:20, 60 of 60 readings
too late: 0

WAIT, OWN = 0, True
cart 22: closed at 16:00, 60 of 60 readings
cart 23: closed at 16:05, 60 of 60 readings
too late: 0
```

That's Thursday, Friday and Sunday in twelve lines. (The program doesn't print the first line of each block. It only says what was set.) No Python? The [lab for this chapter](#labs/lab-st-late) runs in your browser.

## Waiting in Azure

Stream Analytics has **two** waiting times, and many people only find the first one. You set both for the whole job:

| Setting | What it compares | Default | What a large number costs |
|---|---|---|---|
| Late arrival | When it happened, and when it came into Event Hubs | 5 seconds | No delay, as long as events come in on every partition. A very large number needs more memory |
| Out of order | When it happened, and the newest time so far | 0 seconds | Each result comes later by this time |

An event must get past both. If it doesn't, it's adjusted or dropped, and you choose which one. Be careful here: Stream Analytics looks at the reading itself, and not at its window. A reading that lies below the line is adjusted or dropped, even if its window is still open.

And here's the trap. You set the late arrival to two hours and think that Babu is safe. But the other carts in his partition have already moved the line on to five past four. His readings are allowed to be old, and they're still *below the line*. So they get the time of the line, and you have 45 readings in half an hour again. With one line for the whole partition, you'd have to make the second number large, too. Then everybody waits, as on Friday.

The way out is one word, `OVER`. It gives each cart its own line:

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

- `OVER cart` does the work. Whether something is out of order is now only decided inside one cart.
- `PartitionId` must be there, because the input has several partitions. All the readings of one cart must be in the same partition. So the first job, the one from chapter 3, writes them with the cart as the key.
- `OVER` only works if the whole job runs partition by partition, or if there's only one partition. And if the query has several inputs, all of them must use it.
- The columns behind `OVER` must also be in the `GROUP BY`.
- The late arrival is two hours now. The out of order can stay at 0, because each sender sends its readings in the right order.
- Rahul has changed "adjust" to "drop". What's too late now is missing, and he can see it in the number of readings. Before, it was in the wrong hour, and nobody saw it.

What this job can't do:

- **It doesn't show half-finished results.** At four o'clock, the line for Babu's second half hour isn't there at all. There's no "15 of 30 so far". So Rahul's list only shows a cart when both half hours are there. The others go onto the second list: *missing*.
- **It doesn't correct anything.** A window gives its result at its end. What comes after that is adjusted or dropped.
- **It needs events to move on.** If a whole partition gets nothing more, the line is calculated from the clock: now, minus the late arrival. So in the evening, when all the carts are switched off, the last half hour may come up to two hours later. For one single silent cart, the documentation only says that the late arrival is the largest distance between two carts. That sounds like two hours here, but there's no example for it. Test it before you rely on it.

Then look at the metrics of the job. *Late Input Events* and *Out-of-Order Events* count what was dropped or got a new time. *Watermark Delay* says how far the line is behind the clock. If it grows and grows, a partition is silent, or the job is too slow for all the data.

Other tools have the same ideas with other names:

| | Apache Flink | Apache Spark |
|---|---|---|
| How far below is the line? | You choose it in the *watermark strategy* | You choose it with `withWatermark` |
| Correct a result later | *Allowed lateness*. The default is 0. Within this time, the window gives a new result | In *update* mode, a changed result comes out again, until the watermark has passed the window. In *append* mode, it comes only once, after that |
| Too late for that, too | It's dropped, or it goes to a *side output* | It may be dropped, but that isn't guaranteed |
| Somebody is silent | *Idleness*: after a time, this input doesn't hold up the others | With several inputs, the slowest one decides, if you don't change it |

For Flink and Spark, these pages describe one line for each input or for each part of it, and not one for each cart. An hour of its own for each cart is something that you'd build yourself there.

The query was checked with the Microsoft documentation. It wasn't run in Azure. The program above shows the same rule with Sunday's file.

## The holes move

It's Sunday evening. The new job is ready, and it starts tomorrow. Only one thing still bothers Rahul. He wants to know how long a man stands under a bridge.

So he makes a list from the log. It has a line for each time when nothing came from cart 23:

| Day | No signal from | To |
|---|---|---|
| Monday, 25 May | 15:24 | 15:41 |
| Tuesday | 15:38 | 15:52 |
| Wednesday | 15:19 | 15:43 |
| Thursday | 15:45 | 16:04 |
| Friday | 15:33 | 15:50 |
| Saturday | 15:12 | 15:29 |
| Sunday | – | – |

> **Rahul:** "That's strange. The bridge doesn't move. But the holes do."

If Babu went there because it's cool, he'd go when it's hottest, and he'd stay for a long time. If it was his lunch break, it would be at the same time every day. But this is always a quarter of an hour, or a bit more, and always at another time. And today, on Sunday, when it was just as hot, there's nothing.

> **Rahul:** "Maybe his sender is broken."

Kiran reads the list, from top to bottom. When she comes to Sunday, she stops. She takes one of her phones and goes out into the yard. Through the window, Rahul sees that she's calling Lata, who once stood beside Babu under that bridge. Kiran listens for a long time. Then she wipes something from her face, and it may be the heat.

When she comes back, she only says one thing.

> **Kiran:** "Tomorrow, the van needs three more bags. For the bridge."
>
> **Rahul:** "But we don't know yet if he–"
>
> **Kiran:** "And Sonu goes there *last*."

## Production checklist: before you close a window

- You've measured how late your events come. You didn't guess it.
- You've also looked at *who* is late, and not only at how many.
- The waiting time comes from the question: what does it cost to be late, and what does it cost to be wrong?
- The program decides by the times in the events, and not by the clock on the wall.
- Each result says how many events were in it, and somebody looks at this number.
- There's a list of everybody who should be there. A missing line is noticed.
- One silent sender or partition can't stop all the results.
- If there are corrections, each result has a key, and a new line replaces the old one.
- You know if late events are dropped or get a new time, and you've chosen it on purpose.
- Late events are counted, and a sudden change is noticed.
- The raw events are kept, and a slower report counts them again.
- You've asked the people out there why they're late.

## Interview corner

If you write "streaming" in your CV, you'll be asked about late events. Say first that waiting has a price. Then come the names.

**1. What is a watermark?**

<details><summary>Show answer</summary>

It's the program's statement about event time: I don't expect any events older than this. Usually, it's the newest event time so far, minus a tolerance. It never goes back. When it passes the end of a window, the window is closed, and the result goes out. It's an assumption and not a guarantee. Later events can still come, and I need a rule for them.

</details>

**2. How do you choose the tolerance?**

<details><summary>Show answer</summary>

From data and from the question. I compare event time and arrival time for a few normal days, and I look at the long tail and at who is in it. Then I ask what a late answer costs, and what a wrong one costs. An alarm gets almost no tolerance. A bill can wait until tomorrow. Often I build two ways: a quick result with a small tolerance, and a complete one later from the raw events.

</details>

**3. An event comes in after its window has closed. What can you do?**

<details><summary>Show answer</summary>

Drop it, give it a newer time, give out a corrected result, or put it aside. If I send corrections, the output must replace the old line, with a key of sender and window. Otherwise, it's counted twice. Whatever I choose, I count these events, and I keep the raw data so that I can calculate again.

</details>

**4. Your streaming job runs without errors, but there are no more results. What do you check?**

<details><summary>Show answer</summary>

I look at the watermark. It often follows the slowest input. If one partition or one source is silent, it stands still, and no window closes. It can also be that the job is too slow for the data. So I look at the watermark delay and at the events for each partition. Then I use idle detection, or a limit for the waiting time. In Stream Analytics, a partition without events moves on after the late arrival time.

</details>

**5. Some devices are often offline for an hour. How do you avoid that all the others wait for them?**

<details><summary>Show answer</summary>

I give each device its own watermark. In Stream Analytics, that's `TIMESTAMP BY ... OVER deviceId`, with a large late arrival tolerance. Then only the result of this one device waits. I also need a list of all devices, because a missing result must be noticed. And a total over all of them still has to wait, or it says how many devices are in it.

</details>

## Check your understanding

**1. The newest reading so far was measured at 10:07. The tolerance is 5 minutes. Then a reading from 10:01 comes in, and another one from 9:58. The windows have ten minutes: 9:50 to 10:00, and 10:00 to 10:10. What happens to the two readings?**

<details><summary>Show answer</summary>

The watermark is at 10:02. The window until 10:00 is closed, and the other one is still open. The reading from 10:01 is older than the watermark, but its window is open, so many tools still count it. (Stream Analytics is stricter. It looks at the reading itself. If you've chosen "adjust", the reading gets the time 10:02, and it still counts in the same window. If you've chosen "drop", it's lost.) The reading from 9:58 is too late for its window.

</details>

**2. A report shows 70 readings for one hour. The sender measures once a minute. What could have happened?**

<details><summary>Show answer</summary>

Late readings may have got a newer time, so they were counted in the wrong hour. Then ten are probably missing in the hour before. Or some readings came twice. The number of readings beside each result shows it. The warm minutes alone wouldn't.

</details>

**3. A bus company counts passengers for each hour. The results are sent at once, and corrected later. The monthly total is far too high. Why?**

<details><summary>Show answer</summary>

The table adds up the first results and the corrections. A corrected line must replace the old one. For that, each line needs a key, for example the bus and the hour.

</details>

**4. Only 0.15 percent of the readings were late. Why was that still a problem?**

<details><summary>Show answer</summary>

Because they weren't spread over all the carts. They came from two carts, and one of them was late every day. In Babu's hour, 15 of 60 readings were missing. A small share of everything can be a large part of one person's day.

</details>

## Key takeaways

Monday, 1 June, four o'clock. The list is there after a few seconds. It has 39 lines.

Rahul holds his breath. Kiran doesn't. She goes through the other list with her finger, the one with all the carts. "Twenty-three is missing," she says, as if she had expected it. She carries three bags out to the van herself.

> **Rahul:** "Can I come along?"
>
> **Sonu:** "If you hold the ice."

Cart 12, cart 33, cart 5. At twenty past four, they stop at the railway bridge. It's dark and cool there. At least thirty people are sitting on the steps to the small station, and all of them have a kulfi in their hands. Babu isn't selling. He's standing beside the pillar with the brown line, with one kulfi in a paper cone, and he's looking up.

> **Rahul:** "What are you waiting for?"
>
> **Babu:** "The ten past three."
>
> **Rahul:** "It's twenty past *four*."
>
> **Babu:** "Yes. She's late. She's late every day." He says it as if he were talking about a person. "When I have a signal, I look on my phone where she is. Then I come down here. Today, she was one station away. And then she stopped, somewhere in the fields."

Rahul looks for his phone, to see if he can find out more. He has no signal, of course.

> **Rahul:** "And when do you give up?"

Babu looks at him, and he really doesn't understand the question.

Sonu has unloaded the bags. Rahul waits for him to start the engine. But Sonu gets out again, sits down on the step, and stretches his legs.

> **Rahul:** "Don't you have to go on?"
>
> **Sonu:** "This is my last stop. Kiran says that here, I've got time."

At half past four, the rails begin to hum. Then there's a whistle, two short ones, and Babu is already on the stairs. Rahul has never seen him run. The train comes in slowly, long and blue and dusty, and it stops. It stops here for one minute.

At the very front, a small window opens. A young woman leans out, in the blue shirt of the train drivers, with oil on her cheek.

> **The driver:** "You didn't have to wait!"
>
> **Babu:** "I was just passing by."

He holds up the kulfi. It's the one with pistachio. She takes it, and she says something that Rahul can't hear, and Babu laughs. Then the signal turns green. Two short whistles. And the train is gone.

He comes down the stairs, one step after the other.

> **Babu:** "My daughter. She's been driving since February. Once a month, she's at home." He wipes the clean lid of his box. "The other days, I've got one minute."
>
> **Rahul:** "Thirty steps from here, you'd have a signal."
>
> **Babu:** "Thirty steps from here, I can't hear if it's her."

They push the cart out from under the bridge together, into the light. At 16:33, in the box, the sender finds its network again.

In the office, a line appears on Kiran's screen. *23. 60 of 60.* She looks at the clock, and at the line, and she makes a tick on her paper.

Now the hour from three to four is over. For Babu, too.

- A program never knows that everything is there. It decides not to wait any longer.
- A watermark is the newest time, minus a tolerance. It never goes back, and it isn't a promise that nothing more will come.
- Waiting costs, and not waiting costs. Ask who pays for it.
- Measure how late your events are, and look at who sends them.
- Don't wait for everybody without a limit. Somebody has always gone home.
- A correction replaces the old line. It isn't added to it.
- Give each sender its own time, and only its own result waits.
- Count what comes too late, and keep the raw events.
- How long do you wait? It depends on the question. And on who's coming.

One thing went wrong at 16:33, and nobody saw it. The network under the bridge is weak. Babu's sender sent its 55 readings, but the answer "I have them" got lost on the way. So it did what a careful sender does. It sent them all again. Now they're in the log twice. For the ice list, it doesn't matter, because the hour is closed. But in the night, the report reads the whole log, and it's the one that you always trust. In Babu's hour, there were 14 warm minutes. The report will say 28. A program that wants to notice this needs a memory. Chapter 6 is about what it has to remember, and when it may forget.

## Next steps

- Practise now, in the browser: [The sparrow count](#labs/lab-st-late). You build the watermark yourself, and the page checks it.
- Read again how to cut a stream into hours: [Ch 4 · The hour that hid ten minutes](#st-windows).
- See why the time in the event is the right one: [Ch 3 · The phone that didn't ring](#st-time).
- Look at late events in Spark, with files in a lakehouse: [Streaming with Delta](#de-delta-streaming).

## Sources

- Microsoft Learn: [Time handling in Stream Analytics, with watermarks and substreams](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-time-handling)
- Microsoft Learn: [The two waiting times, late arrival and out of order](https://learn.microsoft.com/en-us/azure/stream-analytics/event-ordering)
- Microsoft Learn: [TIMESTAMP BY, with OVER for substreams](https://learn.microsoft.com/en-us/stream-analytics-query/timestamp-by-azure-stream-analytics)
- Apache Flink: [Event time and watermarks](https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/)
- Apache Flink: [Windows, with allowed lateness and side output](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/)
- Apache Flink: [Watermark strategies and idle sources](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/event-time/generating_watermarks/)
- Apache Spark: [Late data and watermarking](https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html)
