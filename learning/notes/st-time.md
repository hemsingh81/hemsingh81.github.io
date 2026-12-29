---
title: Ch 3 · The phone that didn't ring
track: Streaming Data from Zero
date: 2026-12-29
summary: One clock says 2026, and the other one says the year 2000. Learn which clock answers which question, how to repair a wrong time without touching the clock, and why you must correct it only once. Told with 110 soft kulfis, a pan of milk, and an old kitchen clock that nobody may repair.
---

Every event carries a time. But who wrote it down, and was that clock right? After this page, you can find a wrong clock in a list of forty. You can repair its times with two small subtractions. And you'll know why a wrong clock can still measure perfectly.

## Learning objectives

After reading this page, you'll be able to:

- Name the three times of an event, and say who writes each of them.
- Explain why a rule for old news can hide a real alarm.
- Say what goes wrong if you only believe the arrival time.
- Repair the time of an event with a second time from the same clock.
- Recognize three kinds of wrong clocks by their numbers.
- Write a time in a way that nobody can misunderstand.
- Choose the right clock for a question.

## In short

In chapter 1, there were two clocks. Now a third one comes in: the clock of the computer where your program runs.

1. **Event time:** when it happened. The sender writes it.
2. **Arrival time:** when the log got it. The log writes it.
3. **Processing time:** when your program works on it. After a replay, that can be days later.
4. **A wrong clock can still measure how long something takes.** Both times are wrong in the same way.
5. **So let the sender write two times:** measured at, and sent at. Then you can repair the first one.
6. **Correct a time only once, and in one place.** Keep the original beside it.

## Words you need

| Word | Simple meaning |
|---|---|
| Event time | When it happened, by the clock of the sender |
| Arrival time | When the log received it, by the clock of the log |
| Processing time | When a program works on it, by the clock of that computer |
| Clock skew | The difference between two clocks at the same moment |
| Clock drift | A clock runs a little too fast or too slow, so the difference grows |
| UTC | The world time. All time zones are counted from it |
| UTC offset | How far a time zone is from world time. India is at +05:30 |
| Monotonic clock | A stopwatch inside a computer. It never goes back, and nobody sets it |

## Tuesday, four o'clock: 110 soft kulfis

The big clock over the kitchen door says ten past four. So it's four o'clock. It has been ten minutes fast for as long as anybody can remember, and everybody at Thandi Gali Kulfi knows it.

It's Tuesday, 19 May 2026, in Jaipur, and it's very hot. Forty kulfi carts are on the road. In each lid, a small sender measures the temperature every minute. When a box gets warm, a program calls Kiran, who looks after the carts, and Kiran calls the seller. It has already saved one box.

The door opens. It's Lata, with cart 31. She stands in front of the cinema every day. In her left hand, she's holding her phone. In her right hand, there's a kulfi stick with nothing on it.

> **Lata:** "All 110 of them. Soft."

Kiran jumps up.

> **Kiran:** "Why didn't you call me?"
>
> **Lata:** "Why didn't *you* call *me*?"

Nobody answers. Lata puts the phone on the table.

> **Lata:** "Before you had these senders, I lifted the lid every half hour, and I put my hand in. Then you said: *You don't have to look any more. If something is wrong, we'll call you.* So I didn't look. I held this phone the whole afternoon. At two, the sun came around the corner of the cinema. The film had begun, and nobody bought anything. The lid was closed the whole time. I thought that was good!"

Kiran turns around to the new screen on the wall. Since Saturday, it has shown the newest reading for each of the forty carts. Cart 31 is green: *-14.6*.

> **Kiran:** "I looked at it at three. It was green then, too."

Lata pushes the cart to the screen, and opens the lid. A little sweet milk runs over the edge.

> [!NOTE]
> In this story, a box is "too warm" above minus 10 degrees. Rajesh, the founder, chose this number for his own kulfi, because then it begins to get soft. It isn't a rule for food.

## Two good rules and one bad clock

Rahul, who works with the data, looks for cart 31 in the log. The readings are all there. Not one is missing:

| Came in at | The sender wrote | Temperature | Warm in a row |
|---|---|---|---|
| 14:10 | 2 January 2000, 18:31 | -9.9 | 1 |
| 14:11 | 2 January 2000, 18:32 | -9.6 | 2 |
| 14:12 | 2 January 2000, 18:33 | -9.1 | 3 |
| 14:13 | 2 January 2000, 18:34 | -8.8 | 4 |
| 14:14 | 2 January 2000, 18:35 | -8.4 | **5, message!** |

So the alarm did its work. At 14:14, it had a message for Kiran. The kulfis were lost at twenty past three. There was more than an hour!

Then Rahul finds a second list. He built it himself, on Friday, and nobody has ever opened it. It's called *not sent*:

*Cart 31, too warm since 2 January 2000, 18:31. This news is 26 years old. Not sent.*

Do you remember Raju and his soap? Last Friday, Kiran called him because of an alarm that was 41 hours old. So Rahul added a rule: **if the news is older than an hour, nobody gets a call.** It's a good rule.

And the green number on the screen? For that, there's a second rule: **an old reading never replaces a newer one.** It's there because of Babu, whose readings sometimes come late. It's a good rule, too. But the last reading with a right time was from Sunday, 19:38. After that, everything from cart 31 looked 26 years older. So the screen kept the "newest" one. For almost two days, it showed Sunday evening.

Two good rules, and one bad clock. Together, they made a box invisible.

> **Rahul:** "I saw it. On Monday. There was one line with the year 2000. I thought it was funny."

He takes a small yellow note out of his pocket, and puts it beside the phone. *Cart 31: clock? Look at it sometime.*

Nobody laughs.

> **Rahul:** "You did nothing wrong, Lata. It was my rule."

Rajesh pays Lata for all 110. That's quickly done. But she looks at the sender in her lid as you look at somebody who has lied to you.

## Where does a clock get its time?

"The year 2000," says Kiran. "Who sets a clock to the year 2000?"

Nobody does. That's the point. A simple device counts seconds, and it needs a day to begin with. When it has no better idea, it takes the first day that it knows. For many small devices, it's 1 January 2000. For many computers, it's 1 January 1970. If you ever see one of these two dates in your data, it doesn't mean that something happened then. It means: **I don't know what time it is.**

The forty senders got their time in April, in this kitchen. On Sunday evening, the battery of cart 31 was empty. Lata put in a new one at 19:39, and the clock began at midnight, 1 January 2000. So at 19:46, it said seven minutes past midnight.

A clock can be wrong for many reasons:

- **It was never set,** or it lost its time with the battery.
- **It drifts.** A clock that's two seconds a day too slow is one minute behind after a month. Nobody notices it.
- **Somebody set it by hand,** and looked at a wrong clock.
- **It has the right time, but the wrong time zone.**

Phones and servers ask a time server on the network again and again. This is called **NTP**, the Network Time Protocol. That's why they're almost right. "Almost" is enough for kulfi. But even two good servers can differ by some milliseconds. So never use the times of two computers to say which of two events was first, if they're very close together.

> **Kiran:** "Then set the clock right, and that's it."
>
> **Rahul:** "I will. But there are forty of them, and the next battery is empty next week. I don't want to need forty right clocks."

## First idea: we believe the log

There's one clock that Rahul can trust. It belongs to the log. Since Saturday, the log has been in Azure Event Hubs. For each event, it writes down when it came in. It's one clock for all forty carts, and somebody looks after it.

> **Rahul:** "So we don't ask the carts any more. We only believe the log!"

It sounds perfect. For cart 31, it is. The alarm would have come at 14:14, with an age of one or two seconds.

But this time, he tests it on an old day first. He plays last Tuesday once more, the day when Babu stood under the railway bridge. There was no signal for 13 minutes, and then all the readings came in at once:

| Measured at | Came in at | Temperature |
|---|---|---|
| 15:10 | 15:23 | -15.8 |
| 15:12 | 15:23 | -9.3 |
| 15:16 | 15:23 | -9.0 |
| 15:18 | 15:23 | -12.7 |
| 15:22 | 15:23 | -15.5 |

If the program only knows the second column, it says: "Cart 23, warm since 15:23. This news is brand new." It's wrong twice. The box was warm from 15:12 to 15:17. And at 15:23, it had been cold again for some time. Kiran would call Babu, and he'd have his hand in the ice again.

How long was the box warm? By the log, from 15:23 to 15:23. That's zero minutes.

So now he has two clocks, and neither of them is enough:

| | Lata, wrong clock | Babu, no signal |
|---|---|---|
| Believe the sender | **Wrong, by 26 years** | Right |
| Believe the log | Right | **Wrong, by up to 13 minutes** |

> **Rahul:** "One of them lies about the date. The other one doesn't know what happened on the way. Whom do I believe?"

It's nine in the evening. He writes the question on a yellow note. This time, he doesn't put it into his pocket. He sticks it on the screen.

## The milk on the fire

Wednesday, seven in the morning. Rahul didn't sleep well. In the kitchen, Rajesh is standing in front of a wide pan. For good kulfi, milk must cook slowly, for a long time, and somebody has to stir it. He never lets anybody else do it.

> **Rajesh:** "When I put it on the fire, that clock said half past six. How long is it now?"

Rahul looks up at the big clock over the door.

> **Rahul:** "It says ten past seven. So, forty minutes."
>
> **Rajesh:** "By that clock? It's ten minutes fast!"

Rahul begins to calculate. Ten minutes less, so that's thirty. Or fifty? Then he stops. When it showed half past six, it was twenty past. Now it shows ten past seven, and it's seven. It was ten minutes fast at the beginning. It's ten minutes fast now.

> **Rahul:** "It's still forty minutes."
>
> **Rajesh:** "Of course it is. The milk doesn't care what day it is."

And he goes on stirring. But Rahul has already run to his laptop.

**A wrong clock can measure perfectly how long something takes.** You only have to look at the same clock twice. It must run at the normal speed, and nobody may set it in between. The mistake is in both numbers, and when you subtract one from the other, it's gone.

It's the same with a stopwatch. It has no idea what day it is. Nobody has ever complained about that.

## Three times instead of one

So what does the clock of cart 31 know? It doesn't know when it is. But it knows exactly **how long a reading has waited** in the lid.

For that, it must look at its clock twice: once when it measures, and once when it sends. If sending doesn't work, it tries again later, and then it looks at its clock again. Only the last try counts. Kiran finds a setting in the senders: *add the time of sending*. She switches it on for all forty. Now each event has three times:

```mermaid
flowchart LR
  A["Lid sensor"] -- "measured at" --> B["Sender"]
  B -- "sent at" --> C["Event log"]
  C -- "arrived at" --> D["Processor"]
```

The first two come from the clock in the lid. The third one comes from the clock of the log. And now a small calculation repairs everything:

1. How long did the reading wait? *Sent at* minus *measured at*. Both are from the same clock, so its mistake disappears.
2. When did it happen? *Arrived at* minus this time.

Try it with three carts. On the two older days, there was no *sent at* yet. So Rahul fills in what the senders would have written:

| Cart | Measured at | Sent at | It waited | Arrived at | So it happened at |
|---|---|---|---|---|---|
| 8, Geeta | 14:20:00 | 14:20:01 | 1 second | 14:20:02 | 14:20:01 |
| 23, Babu, 12 May | 15:12:00 | 15:23:00 | 11 minutes | 15:23:01 | 15:12:01 |
| 31, Lata, 19 May | 2 Jan 2000, 18:35:00 | 2 Jan 2000, 18:35:01 | 1 second | 14:14:02 | 14:14:01 |

All three are right, except for about one second. Babu's late reading is back at its place. And in Lata's line, the year 2000 has disappeared, although nobody has touched her clock.

> **Kiran:** "So we take the *how long* from her, and the *when* from the log."
>
> **Rahul:** "Each clock only has to say what it really knows."

This idea isn't new. Snowplow, a well-known tool that collects events from websites and apps, does it in the same way. There, the clocks belong to millions of strangers, and nobody can set them right.

Where does this second come from? The calculation doesn't know how long the message was on its way from the lid to the log. For a kulfi, a second is nothing.

> [!TIP]
> Programmers make the same mistake in their own code. If you measure how long something takes, don't use the normal clock of the computer. It may be set right in the middle of your measurement. Take the **monotonic clock**. In Python, it's `time.monotonic()`. It works like a stopwatch, and it never goes back.

## When the repair doesn't work

"And if the battery is empty while a reading is waiting?" asks Kiran.

It's a good question. Imagine Sunday evening under the bridge. A reading is measured at 19:36, with the old, right clock. Then the battery is changed, and there's still no signal. When the reading is finally sent, the new clock says 1 January 2000, 00:02.

*Sent at* minus *measured at*: minus 26 years. The reading was sent long before it was measured!

The repair only works if **both times come from the same clock, and nobody has set it in between.** So check the result before you believe it:

- **It's less than zero?** Nothing can wait for less than no time. The clock has jumped.
- **It's more than a day?** The senders keep at most 600 readings, one working day. Even if a cart has no signal the whole evening, it sends the rest the next morning. More than one day is so unlikely that Rahul doesn't believe it.

These checks only find big jumps. If somebody sets the clock by four minutes while a reading is waiting, you won't see it. So Rahul asks the maker of the senders for a better way: measure the waiting time with a stopwatch, and not with the clock.

What do you do with a reading that fails the check? You don't throw it away. The temperature is still true. You take the arrival time, because it's the best that you have. And you write beside it that you're not sure. A number that says "I'm not sure" is worth more than a wrong one that looks fine.

So Rahul's events have one more field now: `time_from`. It says *repaired* or *arrival*. A careful alarm can look at it. And if there are suddenly many with *arrival*, somebody should ask why.

> [!IMPORTANT]
> Never write over the original time. Keep *measured at*, *sent at* and *arrived at* as they came, and add the new time beside them. If your calculation has a mistake, you can do it again. If you've written over the original, you can't.

## Three kinds of wrong clocks

On Wednesday at noon, Rahul wants to know it exactly. For each cart, he compares *sent at* with *arrived at*. For a good clock, there's only a second or two between them.

37 of the 40 clocks are fine. Three aren't:

| Cart | Sent at | Arrived at | The clock is |
|---|---|---|---|
| 31 | 3 January 2000, 16:21 | 20 May 2026, 12:00 | 26 years behind |
| 12 | 20 May 2026, 12:04 | 20 May 2026, 12:00 | 4 minutes ahead |
| 5 | 20 May 2026, 17:30 | 20 May 2026, 12:00 | 5 hours and 30 minutes ahead |

> **Kiran:** "Cart 12 measures the temperature four minutes before it happens? Give me that one! I'll play the lottery with it."

The size of the difference tells you what's wrong, almost like a doctor who looks at your tongue:

- **Many years:** the clock was never set. Look for 1970 and 2000.
- **Exactly five and a half hours, or exactly some full hours:** the clock is fine, but the time zone is wrong.
- **Some seconds or minutes, and it grows:** the clock drifts.

Which kind is the most dangerous? Not the year 2000. That one is so wrong that somebody notices it, sooner or later. A clock that's **ahead** does more harm, and it does it quietly. Remember the rule for the screen: an old reading never replaces a newer one. If just one reading says "tomorrow, five o'clock", the screen keeps it until tomorrow, five o'clock. Everything that's true comes in, and it looks old.

So check each time on both sides. Too old is suspicious. Newer than now, by more than a few seconds, is always wrong.

## Right time, wrong zone

Cart 5 is strange. Its clock is right. When it's 14:20 in Jaipur, it says 14:20. So where do the five and a half hours come from?

Rahul looks at the whole text:

| Cart | What it writes at 14:20 | What it means in Jaipur |
|---|---|---|
| 8 | `2026-05-20T14:20:00+05:30` | 14:20 |
| 5 | `2026-05-20T14:20:00Z` | 19:50 |

It's the last letter. `Z` means world time, called **UTC**. "14:20 in world time" is ten to eight in the evening in Jaipur. The sender of cart 5 was replaced last week. Somebody typed in the time from a phone, and didn't look at the zone.

The alarm didn't notice it. "This news is minus five and a half hours old" isn't older than an hour. But the nightly report did something strange. It turns world time into Indian time, so it adds five and a half hours. Then it sorts the readings by day. For cart 5, 18:30 became midnight. From then on, every reading belonged to the next day. That's 150 of 600 readings, each day. Since last week, the best hours of the evening have been in the wrong report.

There's a worse kind, and that's a time without any zone: `2026-05-20T14:20:00`. It's not wrong. It just doesn't say what it means. Each program on the way can read it differently. On your laptop in Jaipur, it's Indian time. On a server in the cloud, it's probably UTC. So the test is fine, and the real system is five and a half hours wrong.

Three rules save you from it:

- **Send every time with its zone,** as `+05:30` or with `Z`.
- **Store everything in UTC.** Then all the times can be compared.
- **Show it in the time of the person who reads it,** and only at the very end, on the screen.

In India, it's simple, because the clock is never changed there. Many countries change it twice a year. In Germany, for example, there's half past two twice on one night in autumn. In UTC, that never happens.

## Correct it only once

Wednesday evening, eight o'clock. All forty clocks are in Rahul's list. The repair is working. He has never felt so good. He leans back, and he looks up at the door.

The big clock. Ten minutes fast.

He gets a chair, takes the clock from the wall, and compares it with his phone. He does it very carefully. Then he hangs it up again. Now everything in this kitchen has the right time.

On Thursday morning, forty sellers are standing in front of the door at eleven. There's no ice. Sonu, who drives the ice van, is ten minutes late. He's never late.

> **Sonu:** "Late? I left at half past ten, like every day! I looked at the clock. It said twenty to eleven. So I drove off."

For years, twenty to eleven on this clock has meant half past ten. Sonu took away ten minutes in his head, as always. But today, the clock was right. It really *was* twenty to eleven.

Kiran had only gone out to buy sugar for the tea. She did the same calculation, and she came back ten minutes late, too. All of them have these ten minutes in their heads. So now the clock was corrected twice: once by Rahul, and once by everybody else. Only the milk was perfect. Forty minutes are forty minutes.

> **Kiran:** "The clock was wrong, and everything worked. Now it's right, and we're late!"

This happens with data every day. The time in the event is 8:50, in world time. The first program adds five and a half hours. That's 14:20, and it's right. Another program behind it doesn't know that, and it adds them again. Now the screen says 19:50.

- **Correct a time in one place only,** as early as possible. Everybody after that gets the finished time.
- **Give the corrected time a new name,** for example `happened_at`. Then nobody thinks that it's still the raw one.
- **Before you repair something old, ask who already lives with it.**

Rajesh has been standing at his pan since early morning. He must have seen it hours ago, and he hasn't said a word about it. Now he looks up at the door.

> **Rajesh:** "Who did that?"

He doesn't say it loudly. Rahul raises his hand, like at school. Rajesh nods, and goes out. His tea is still on the table, and it's full.

## Which clock answers which question?

So is the event time always the best one? No. Kiran's screen showed that. She must also know if a cart is still sending *now*, and for that, the time in the lid doesn't help her at all.

First ask what you want to know, and then choose the clock:

```mermaid
flowchart TD
  A{"What do you want to know?"} -- "When did it happen?" --> B["Event time, repaired"]
  A -- "Is it still sending?" --> C["Arrival time"]
  A -- "Is my program busy?" --> D["Processing time"]
```

| Question | Clock | Why |
|---|---|---|
| How cold was cart 8 on Sunday at 19:45? | Event time | It's about the box, and not about the network |
| How long was the box warm? | Event time | Start and end must be from the same clock |
| Which day does this reading belong to? | Event time | Babu's late readings belong to the day when he sold |
| Has cart 31 sent anything in the last ten minutes? | Arrival time | It must also work when the sender's clock is wrong |
| From which line do I play the log again? | Arrival time | The log is sorted by it |
| How late does our news come? | Both | It's the difference between them |
| Is my program fast enough? | Arrival and processing time | It's the time between coming in and being done |

The **processing time** is the third clock. It's the time on the computer where your program runs. Be careful with it. If Rahul plays last Tuesday once more on a Thursday, the event time and the arrival time stay the same. But the processing time is now Thursday. A rule with "now" in it gives another result each time. So use it for the program itself. There's one exception: how old is this news for Kiran, at this moment? For that, you need *now*. And that's one more reason why a replay must never call anybody.

That's why Rahul repairs the two rules from Tuesday like this:

- **The age of the news** is now minus the repaired time. It's never minus the time in the lid.
- **The screen** compares the repaired times. And below each number, it says how old this number is: *-14.6, two days old*. Beside it stands when the cart was last heard. Then green isn't simply green.

> **Kiran:** "If that had been there on Tuesday, I'd have seen it at three."

Every number on a screen needs its age. Without it, you can't see the difference between "all is well" and "nobody has told me anything for two days".

## The repair in Python

The whole repair is one small function. Save this as `clocks.py`:

```python
from datetime import datetime, timedelta

def happened_at(event, arrived_at):
    measured = datetime.fromisoformat(event["measured_at"])
    sent = datetime.fromisoformat(event["sent_at"])
    arrived = datetime.fromisoformat(arrived_at)
    waited = sent - measured                     # both from the same clock
    if timedelta(0) <= waited <= timedelta(days=1):
        return arrived - waited, "repaired"
    return arrived, "arrival"                    # the clock has jumped

events = [
    ("Geeta", "2026-05-20T14:20:00+05:30", "2026-05-20T14:20:01+05:30", "2026-05-20T14:20:02+05:30"),
    ("Babu", "2026-05-12T15:12:00+05:30", "2026-05-12T15:23:00+05:30", "2026-05-12T15:23:01+05:30"),
    ("Lata", "2000-01-02T18:35:00+05:30", "2000-01-02T18:35:01+05:30", "2026-05-19T14:14:02+05:30"),
    ("New battery", "2026-05-17T19:36:00+05:30", "2000-01-01T00:02:00+05:30", "2026-05-17T19:41:01+05:30"),
]
for name, measured, sent, arrived in events:
    time, how = happened_at({"measured_at": measured, "sent_at": sent}, arrived)
    print(name, time.strftime("%d %B %Y, %H:%M:%S"), how)
```

- `datetime.fromisoformat` turns the text into a time, together with its zone. It understands the letter `Z` only since Python 3.11. In an older version, write `+00:00` instead.
- `sent - measured` gives back a length of time, a `timedelta`. The year doesn't matter any more.
- The `if` checks both borders: not less than zero, and not more than a day.
- The function gives back two things: the time, and where it comes from.

Type `python3 clocks.py`, or `python clocks.py` on Windows. You'll see this:

```text
Geeta 20 May 2026, 14:20:01 repaired
Babu 12 May 2026, 15:12:01 repaired
Lata 19 May 2026, 14:14:01 repaired
New battery 17 May 2026, 19:41:01 arrival
```

Now do something bad to Geeta. Change the year in both of her first two times to 1970. The result stays the same. Then change it in only one of them, and look at the last word of the line.

No Python? The [lab for this chapter](#labs/lab-st-time) runs in your browser.

## The clocks in Azure

In the cloud, the same three clocks have their own names:

| Clock | Event Hubs, in Python | Stream Analytics |
|---|---|---|
| Event time | Your own field, `measured_at` | Your own field, with `TIMESTAMP BY` |
| Arrival time | `event.enqueued_time` | `EventEnqueuedUtcTime` |
| Processing time | The clock of your computer | `EventProcessedUtcTime` |

If you say nothing, Stream Analytics takes the arrival time. With `TIMESTAMP BY`, it takes your field. But then it has two borders of its own. Look what happens to four of our carts:

| Cart | The time in the event | What Stream Analytics does |
|---|---|---|
| 12 | 4 minutes ahead | It's accepted. Up to 5 minutes ahead is allowed, and you can't change this |
| 5 | 5 hours and 30 minutes ahead | **Every reading is thrown away** |
| 23, Babu | 11 minutes late | By default, only 5 seconds are allowed. It gets a new time, or it's thrown away |
| 31 | 26 years late | The same. The longest limit that you can set is 20 days |

Nothing turns red. The job runs, and one cart is simply not there. So look at the numbers for *Early Input Events* and *Late Input Events* in the metrics of the job.

It's better to repair the times first. This small job does it, and it writes the events into a second event hub:

```sql
SELECT
    cart,
    temp,
    measured_at,
    sent_at,
    EventEnqueuedUtcTime AS arrived_at,
    DATEADD(millisecond,
        -1 * DATEDIFF(millisecond,
            CAST(measured_at AS datetime),
            CAST(sent_at AS datetime)),
        EventEnqueuedUtcTime) AS happened_at
INTO readings_repaired
FROM readings
```

- `DATEDIFF` calculates how long the reading has waited, in thousandths of a second.
- `DATEADD` with a minus takes this time away from the arrival time.
- `happened_at` is the new name. The three raw times stay beside it.

The two checks aren't in it yet, and you need them. Without them, the reading with the new battery gets a time in the year 2052. In a real job, you add them with `CASE`. And give the second event hub the cart as its key again, so that the order for each cart stays right.

A second job then reads `readings_repaired`, and says `TIMESTAMP BY happened_at`. Why two? A column that you calculate in the `SELECT` can't be used for `TIMESTAMP BY` in the same job. The Microsoft documentation suggests two jobs for such a case. And the second job still needs longer limits for Babu. His readings come late, and they also come after newer ones from other carts. For each of these two cases, there's a limit of its own. Chapter 5 is about them.

> [!WARNING]
> Kafka has only one time for each message. If you don't change the setting, it's the time of the **sender**, and not the time of the log. The setting is called `message.timestamp.type`. Look at it before you trust this time. By default, today's Kafka refuses a message that's more than one hour in the future. Older versions are less strict. For the past, there's no limit.

The query was checked with the Microsoft documentation. It wasn't run in Azure. The numbers come from the same calculation in Python.

## Friday: under the bridge

Friday, 22 May. It's even hotter than on Tuesday. Kiran sends Lata to a cooler place: the railway bridge, beside Babu.

It's the worst place that Rahul can think of. There's no signal under the bridge. And the clock of cart 31 is still in the year 2000. The maker of the senders has promised a new version: each sender will ask for the right time as soon as it has a signal. It comes next week. So today, both problems are there at the same time, late readings *and* a wrong clock.

> **Kiran:** "Shall I send somebody else?"
>
> **Rahul:** "No. I've tested it all night. But tell her that we can't see her there."
>
> **Kiran:** "I've told her. She only laughed."

At 15:31, cart 31 disappears. The screen says it honestly: *last heard 15:30*. Five minutes. Ten. Kiran walks up and down. Rahul looks at the yellow note, which is still on the screen. *Whom do I believe?*

At 15:53, Lata pushes the cart out from under the bridge, and 22 readings come in at once. And for this one afternoon, Rahul lets three programs run side by side:

| The program believes | What it says at 15:53 |
|---|---|
| Only the sender | Nothing. The news is 26 years old |
| Only the log | "Warm since 15:53, brand new. Call her!" |
| Both, with the repair | "Warm since 15:38, cold again since 15:44" |

The first one is Tuesday once more. The second one sends Kiran to the phone for a box that's fine. The third one tells the story as it was: at 15:38, a train came in, and Lata sold and sold. After six minutes, she closed the lid.

Kiran could sit down now. But she takes the phone, and she calls Lata.

> **Lata:** "Is it warm?"
>
> **Kiran:** "No. It was, for six minutes. It's cold again. I only wanted you to know that we can see you."

For a moment, there's only the noise of the street.

> **Lata:** "I know it's cold. I've just had my hand in it."
>
> **Kiran:** "You're looking again?"
>
> **Lata:** "Every half hour. Your machine can look, too. But my hand doesn't need a battery."

Kiran wants to say something. Then she takes the marker, and she writes a new line on the list for all forty sellers. *We'll call you. And you look, too.*

## Production checklist: before you trust a time

- Each event has the time when it happened, and the time when it was sent, both from the same clock.
- The log adds the arrival time, and nobody writes over it.
- Every time has its zone. Everything is stored in UTC.
- The repair is done in one place, and the new time has its own name.
- The raw times are still there.
- You check both sides: too old, and newer than now.
- Each event says if its time is repaired or only the arrival time.
- You measure the difference of each sender's clock every day, and somebody sees when one jumps.
- Every number on a screen shows its age.
- What a rule doesn't send goes into a list, and a person reads this list.
- If you repair an old mistake, you've asked first who already corrects it.
- Durations inside a program are measured with a monotonic clock.

## Interview corner

These questions come up as soon as you say the word "streaming". Begin with an example of a late message, and then use the names.

**1. What's the difference between event time and processing time?**

<details><summary>Show answer</summary>

Event time is when something happened, and it's in the event. Processing time is the clock of the machine that works on it. They differ when messages are late, or when I replay old data. For questions about the real world, I use event time. Then a replay gives the same result as the first time. The arrival time in the log lies between them, and it's useful to measure how late things are.

</details>

**2. Your devices have wrong clocks, and you can't set them. What do you do?**

<details><summary>Show answer</summary>

I let each device send two times from its own clock: when it measured, and when it sent. The difference is right, even if the clock is wrong. I subtract it from the arrival time at the server. I check that the difference isn't negative and not too large. If it is, I use the arrival time and mark the event. And I keep the raw values.

</details>

**3. Why is a clock that's ahead more dangerous than one that's behind?**

<details><summary>Show answer</summary>

Many programs keep the newest time that they've seen. One event from the future moves it forward. After that, all the correct events look late or old, and they're dropped or ignored. So I refuse or mark events that are newer than now, plus a small tolerance.

</details>

**4. How do you store times in a system with users in several countries?**

<details><summary>Show answer</summary>

I store points in time in UTC, and I send them with a zone, in the ISO format. I convert them only for the display. If the local time itself matters, for example "the shop opens at nine", I also store the name of the time zone, because the difference to UTC can change with summer time.

</details>

**5. Two servers write an event each. One says 10:00:00.120, the other one 10:00:00.125. Which one was first?**

<details><summary>Show answer</summary>

I can't say. Two clocks can easily differ by more than five milliseconds. If the order matters, I don't take it from two clocks. I let one place decide, for example the sequence number in one partition, or a version number.

</details>

## Check your understanding

**1. The alarm for cart 31 worked, and still nobody got a call. Why?**

<details><summary>Show answer</summary>

The rule found five warm readings and made a message. But a second rule stopped everything that was older than an hour. The clock in the lid said the year 2000, so the news looked 26 years old. Nobody read the list of messages that weren't sent.

</details>

**2. A device writes: measured at 03:10, sent at 03:25. The server gets it at 18:40. When was it measured?**

<details><summary>Show answer</summary>

At 18:25. The reading waited for 15 minutes in the device, and both times are from the same clock. So you subtract 15 minutes from 18:40. The clock of the device is more than 15 hours wrong, but you don't need to know that.

</details>

**3. After a move to the cloud, all orders are five and a half hours wrong. On the laptop in Delhi, everything was right. What's the most likely reason?**

<details><summary>Show answer</summary>

The times are written without a zone. The laptop read them as Indian time, and the server reads them as UTC. The difference is exactly +05:30. Send the zone with each time, and don't simply add five and a half hours somewhere. Otherwise, one day somebody corrects it a second time.

</details>

**4. You want a warning when a sensor has been silent for ten minutes. Which clock do you use, and why?**

<details><summary>Show answer</summary>

The arrival time. The question is when you last heard something from it. With the event time, a sensor with a wrong clock would look silent forever, or it would never look silent at all.

</details>

## Key takeaways

It's Friday evening, and everybody has gone. Rahul wants to switch off the light. Then he sees the clock over the door. It says ten to ten. His phone says twenty to ten.

It's ten minutes fast again.

Rajesh is sitting behind the milk pans, with a cup of tea.

> **Rahul:** "I'm sorry about Wednesday. I thought it was simply wrong."
>
> **Rajesh:** "It is wrong. It's my father's clock, from his milk shop. He put it forward on the day when I started school."
>
> **Rahul:** "So that you wouldn't be late?"
>
> **Rajesh:** "He told everybody that it was for the milk. But that wasn't true. School began at eight. When this clock said eight, my mother called: *You're late, run!* And we ran, he and I. The school was just around the corner. There was a low wall in front of the gate. We sat on it, and he had peanuts in his pocket. Ten minutes, every morning. For the rest of the day, he belonged to the shop."

Rahul looks up at the clock.

> **Rahul:** "And you believed that it was eight?"
>
> **Rajesh:** "There was a second clock, over the door of the school. I could read a clock."
>
> **Rahul:** "You knew it? The whole time? Why didn't you say anything?"

Rajesh drinks the last of his tea. He gets up, and he pushes the chair back to its place.

> **Rajesh:** "Then he would have repaired it."

Rahul stays a little longer. Then he gets the chair once more, and he sticks a yellow note on the back of the clock. *Ten minutes fast. On purpose.*

- An event has three times: when it happened, when it came in, and when you work on it. Say which one you mean.
- 1 January 1970 and 1 January 2000 mean: I don't know what time it is.
- A wrong clock can still measure how long something takes. Let the sender write two times.
- Arrived at, minus how long it waited: that's when it happened.
- Too old is suspicious. Newer than now, by more than a few seconds, is always wrong.
- A time without a zone is only half a time.
- Correct it once, in one place, and keep the original.
- Every number needs its age. Green alone says nothing.

One question is still open. On Saturday morning, Rajesh asks for something that sounds easy: "Tell me for each hour how many minutes each box was too warm." Rahul begins to write, and then he stops. When does an hour begin? What happens to a box that was warm from five to two until five past two? And how do you add up something that never ends? Chapter 4 cuts the stream into pieces.

## Next steps

- Practise now, in the browser: [Five huts and five wrong clocks](#labs/lab-st-time). You repair the times, and the page checks it.
- Read again why a new reader called Raju about soap: [Ch 2 · Ninety minutes that nobody can read](#st-log).
- See the two clocks for the first time, with Babu under the bridge: [Ch 1 · The report that was never late](#st-first-stream).
- Go deeper into order and time between many servers: [Consistency in system design](#sd-consistency).

## Sources

- Microsoft Learn: [Time handling in Azure Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-time-handling)
- Microsoft Learn: [TIMESTAMP BY](https://learn.microsoft.com/en-us/stream-analytics-query/timestamp-by-azure-stream-analytics)
- Microsoft Learn: [Time skew policies](https://learn.microsoft.com/en-us/stream-analytics-query/time-skew-policies-azure-stream-analytics)
- Microsoft Learn: [Inputs of Stream Analytics, with the times that it adds](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-define-inputs)
- Microsoft Learn: [EventData in Python, with enqueued_time](https://learn.microsoft.com/en-us/python/api/azure-eventhub/azure.eventhub.eventdata)
- Snowplow: [Timestamps, and how a wrong device clock is corrected](https://docs.snowplow.io/docs/events/timestamps/)
- Apache Flink: [Event time and processing time](https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/)
- Apache Kafka: [Settings of a topic, message.timestamp.type](https://kafka.apache.org/41/configuration/topic-configs/)
- Python: [time.monotonic](https://docs.python.org/3/library/time.html#time.monotonic)
- MicroPython: [The first day of the clock, 1970 or 2000](https://docs.micropython.org/en/latest/library/time.html)
- RFC 3339: [Date and time on the internet](https://www.rfc-editor.org/rfc/rfc3339)
