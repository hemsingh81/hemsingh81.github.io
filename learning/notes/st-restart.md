---
title: Ch 11 · Eleven seconds in the dark
track: Streaming Data from Zero
date: 2026-12-29
summary: What does a stream program still know after a power cut, and what has it already done? Learn what a checkpoint keeps, why "exactly once" is a promise about the result and not about the delivery, and three ways to get there. Told with a spoon of sugar that nobody counted, a phone that rings twice, and a boss who has said something in the dark.
---

Sooner or later, each program stops in the middle of its work. The lights go out, a computer gets an update, or somebody trips over a cable. That isn't bad. It's only bad if it doesn't know afterwards what it has already done. This page shows you how a program comes back, and what *exactly once* really means.

## Learning objectives

After reading this page, you'll be able to:

- Say what a program loses in a crash, and what it can't take back.
- Explain why there's a gap between *do it* and *write it down*, and what the order changes.
- Describe what a checkpoint keeps, and why the place and the memory belong together.
- Choose how often a job should save.
- Use three ways to a right result: a key, one transaction, or prepare and confirm.
- Send a message, a payment or a call so that a second one does no harm.
- Answer the question "does your pipeline work exactly once?" without a trap.

## In short

Nobody can promise that something is done only once. But you can build it so that nobody notices the second time.

1. **A crash takes away what's only in the memory.** What the program has already sent stays in the world.
2. **If the work and the note are in two different places, there's always a gap between them.** You can make it smaller, but you can't close it.
3. **First do it, then write it down:** something may come twice. **The other way round:** something may never come.
4. **A checkpoint is a photo.** The place in the log and the counters must be from the same moment.
5. **"Exactly once" is about the result.** Lines are read again after a crash, and that's all right.
6. **Three ways for data:** a key in the table, result and place in one transaction, or prepare first and confirm later.
7. **For a call, a letter or money, send a number along.** Then the other side notices the second copy.

## Words you need

| Word | Simple meaning |
|---|---|
| Checkpoint | A saved photo of a job: its place in the log, and what it has in its memory |
| At most once | Never twice, but perhaps not at all |
| At least once | Never lost, but perhaps twice |
| Exactly once | The result looks as if each event had counted one single time |
| Replay | After a restart, the program reads some lines again |
| Transaction | Several changes that all happen together, or not at all |
| Barrier | A mark that travels through a job and tells each part: save now |
| Idempotency key | A number of your own that you send along, so that the other side notices a second copy |
| Poison message | A line that makes the program fall over each time that it's read |

## Saturday: eleven seconds without light

Saturday, 20 June 2026, eight minutes to nine in the evening. In the kitchen of Thandi Gali Kulfi, it smells of cardamom. Rajesh is standing at the big pot. Forty litres of milk, and nine scoops of sugar go in. He counts them half aloud.

Rahul is standing at the door, with his bag over his shoulder. He only wanted to say goodnight.

> **Rajesh:** "Five. Six." *(He doesn't turn round.)* "Rahul? This thing that you've built, with the boxes. I wanted to tell you –"

And then it's dark.

It isn't only the kitchen. It's the whole street. A dog begins to bark, and somewhere, a glass falls down. Under the stairs, something that has been humming for weeks stops humming.

Eleven seconds.

Then the light comes back. Rajesh is standing exactly where he stood before. He has the scoop in his hand, and it's empty. He looks at it. He looks into the pot.

> **Rajesh:** "Was that six? Or seven?"

Nobody knows. He tastes the milk. He tastes it again. In forty litres, one scoop more or less is hard to taste. So he puts one more in, just to be safe.

Under the stairs, it's humming again. The last old computer has started by itself, and Rahul's program, too. He's a little proud of that. He'd built it in on purpose.

A minute later, one of Kiran's phones rings.

*Cart 14 has been warm since 20:10. Nobody has answered.*

Cart 14 is Usha, at the gate of the cloth factory. Kiran frowns. She knows this message. She got it at twenty past eight. She'd called Usha at once, and Usha had said: "The ice is in. I only forgot the button."

Or was that Shyam? This evening, she's talked to five sellers. She calls Usha. Nobody answers. She looks at the phone again. It says *nobody has answered*, and it's quite sure of it.

> **Kiran:** "Sonu! Factory gate. Take both bags."

They're the last two bags of ice. Sonu drives off.

Three minutes later, the kitchen telephone rings, and it's Geeta. There's a party in front of the school tonight, and all the carts there may sell until ten. Her box is getting warm, and she used up her spare ice at seven. Can somebody come, please?

There's nobody left who could come. And there's no ice.

At twenty past nine, Sonu is standing in front of the factory gate. It's locked. Usha is at home, in her slippers. "Kiran *called* me," she says. "An hour ago. My box is as cold as January."

And in front of the school, 40 kulfis run off their sticks.

> **Kiran:** "I knew that I'd called her. I *knew* it. And then I believed the telephone."

She doesn't say it loudly. It's what Rahul thinks about for the whole night. His program hadn't only sent the wrong van to the wrong place. It had made Kiran think that she couldn't trust her own head.

> [!NOTE]
> The people, the carts and all the numbers in the story are invented, and so is the limit of minus 10 degrees. It isn't a rule for real food. The facts about the tools come from their documentation, and we looked them up in December 2026.

## What's lost when a program falls over?

On Sunday morning at nine, Rahul is sitting under the stairs. It's warm there, and it smells of dust. He has a sheet of paper on his knees. *What did you still know?* he writes at the top, as if he could ask the computer.

A program that works on a stream has three things with it:

1. **Its place.** Which line of the log is next? You know that as the ribbon in the book, from chapter 2.
2. **Its memory.** Five warm readings in a row, the alarms that are still waiting for an answer. That's the state, from chapter 6.
3. **What it has already done outside.** A line in a table. A message. A phone that has rung.

In a crash, the first two are gone, if they were only in its memory. The third one *isn't* gone. That's the point that many people don't see. The phone has rung, and nobody can un-ring it. Only the program doesn't know it any more.

It's the same with the sugar. The scoop is in the milk. Only the number was in Rajesh's head.

And the events that came in while it was dark? They're the smallest problem. The carts send to the log at Microsoft, and the light was on there. They didn't notice anything. **The log still has it all. It's the reader who has forgotten.**

So Rahul looks at what his program had saved. There's one small file on the disk, and in it, there's one line: *20:00*. It saves its place once an hour.

> **Kiran:** "Why once an hour?"
>
> **Rahul:** "An hour is a nice number."

She doesn't say anything. She only looks at him. He's known this look since the ten minutes in May.

So at 20:53, the program began to read again from eight o'clock. It found three alarms. Cart 5, four minutes past eight: there's an answer, all is well. Cart 20: there's an answer, too. And cart 14, ten past eight. No answer, because Usha hadn't pressed the button, and she'd told Kiran on the telephone. More than ten minutes had gone by. So it did exactly what it had been built for. It called Kiran.

```mermaid
sequenceDiagram
  participant L as Alarm log
  participant P as Program
  participant K as Kiran's phone
  L->>P: 20:10, cart 14 is warm
  P->>K: 20:20, nobody has answered
  L->>P: after the restart: 20:10, cart 14 is warm
  P->>K: 20:53, nobody has answered
```

There's no mistake in this program. Each line of it is right. It only didn't write down that it had already called.

## First call, or first write it down?

"That's easy," says Rahul. "I'll write down each call. Not only my place, once an hour." He changes a few lines. Now the program calls, and then it writes down at once: *alarm 212, called.* After a restart, it still begins at the last full hour. But it leaves out the alarms that have this note.

> **Kiran:** "And if the light goes out between the call and the writing?"
>
> **Rahul:** "That's a tenth of a second!"
>
> **Kiran:** "I didn't ask how long it is."

She's right. The gap has become very small. But it's still there. If the light goes out exactly then, Kiran has been called, and it isn't written down anywhere. After the restart, the phone rings again.

So he turns it round. First write it down, then call. Now nothing can ring twice!

> **Kiran:** "And if the light goes out *then*?"

Rahul opens his mouth. Then it's written down that Kiran was called. And nobody has called her. No phone rings, not now, and not after the restart either. The box melts, and in the list, it says: *done.*

| The order | If it goes dark in between | The name for it |
|---|---|---|
| First do it, then write it down | It's done twice | **At least once** |
| First write it down, then do it | It's never done | **At most once** |

You know these two names from chapter 6. There, the sender was the one who didn't know. Now it's the reader. It's the same doubt in both cases, and it always comes at the same place: between two things that are in two different places. The phone is here, and the note is there. **Nothing in the world can do both in the same moment.**

So you have to choose. For the boxes, that isn't hard. A call too many costs a trip. A call too few costs 160 kulfis. So first the call, then the note.

For other things, you might choose differently. If you count how often a button on a website is pressed, one click in a million may be missing. *At most once* is simple, it's quick, and sometimes it's enough.

But most people don't choose at all. They have one of the two, and they don't know which one. Look into your own program: what comes first, the work or the note?

> [!TIP]
> Many libraries save the place by themselves, every few seconds, without asking you. Then *you* don't know what comes first. If a line may not get lost, switch that off, and save the place yourself when the work is done.

## Monday: Kiran may pull the plug

On Monday, 22 June, Rahul wants to know it exactly. He sends one test alarm each minute, and Kiran is sitting beside the computer under the stairs. She has the plug in her hand. She's allowed to pull it whenever she likes.

> **Kiran:** "For Rajesh's fan," she says, and pulls.

They do it forty times. It takes the whole morning. After each time, Rahul counts: how many alarms, and how many calls? Forty times, it's right.

He stands up, and he bumps his head on the stairs. He's very happy.

> **Kiran:** "So now it's good?"

He wants to say yes. Then he does the sum. The gap is a tenth of a second, and he sent one alarm a minute. So the chance to hit it is one in six hundred, each time that she pulls. Even with four hundred tries, they'd miss it about every second time.

**They hadn't found out that it works. They'd only found out that forty tries are far too few.** And in August, it'll happen on a Sunday, and nobody will be sitting beside it.

You can't find such a mistake by hand. But you can do it with a trick. You don't wait for the gap. You put the plug into the program:

- Write down all the steps of your program: *read, call, write down, read, call, write down.*
- Let it stop on purpose after step 1, and start it again. Look at the result.
- Then after step 2, after step 3, and so on, until the end.

A program with twelve steps has twelve moments when the light can go out. You try all twelve, it takes a second, and you never have to be lucky. In the [lab for this chapter](#labs/lab-st-restart), you do exactly this.

## Try it yourself: a crash in the middle of Sunday

Take the file from chapter 1, [thandi-gali-sunday.csv](files/thandi-gali-sunday.csv). It has 24,000 readings from the hot Sunday, and the rule is the old one: *five warm readings in a row, and only one call.* The program also writes each reading into a table. And after line 8,250, somebody pulls the plug. That's at 14:26, two minutes after the call for Raju's cart 17. Save it as `restart.py`, in the same folder:

```python
import csv

SAVE, CRASH = 500, 8250                # save after every 500 readings; the plug is pulled after 8,250
MEMORY, KEY = True, False              # save the counters, too? does the table have a key?

readings = list(csv.DictReader(open("thandi-gali-sunday.csv")))
saved = {"place": 0, "warm": {}}       # this survives a crash
rows, table, calls = [], {}, []        # these are outside: a table, and Kiran's phone

def run(until):
    place, warm = saved["place"], dict(saved["warm"])
    while place < until:
        r = readings[place]
        cart, at = r["cart"], r["measured_at"]
        warm[cart] = warm.get(cart, 0) + 1 if float(r["temp"]) > -10 else 0
        if warm[cart] == 5:
            calls.append(f"cart {cart} at {at}")
        rows.append((cart, at))
        table[cart, at] = r["temp"]
        place += 1
        if place % SAVE == 0:
            saved["place"], saved["warm"] = place, dict(warm) if MEMORY else {}

run(CRASH)                             # the lights go out here
run(len(readings))                     # and here, the program starts again
print(len(table) if KEY else len(rows), "rows,", len(calls), "calls:", ", ".join(calls))
```

Run it with `python3 restart.py`, or with `python`, if your computer doesn't know `python3`. Then change the settings in the first lines. Without a crash (`CRASH = 0`), it's 24,000 rows and one call, at 14:24. That's the right answer. And with one:

| `SAVE, CRASH, MEMORY, KEY` | Rows | Calls |
|---|---|---|
| `500, 8250, True, False` | **24,250** | Two: 14:24, and 14:24 once more |
| `500, 8250, True, True` | 24,000 | Two: 14:24, and 14:24 once more |
| `50, 8250, False, False` | 24,000 | Two: 14:24 and **14:30** |
| `50, 8150, False, False` | 24,000 | One, but at **14:28** |

Go through it line by line:

- **The first line.** The last photo was made after 8,000 lines. So 250 lines are read again, and they're in the table twice. The call goes out twice as well, because it was between the photo and the crash.
- **The second line.** Now the table has a key: the cart and the time. The second copies find their place already taken, and all is well there. But the phone has no key. It rings twice.
- **The third line.** Here, the place was saved at exactly the right moment. No line is read again. But the counters weren't saved. After the restart, the program begins to count at zero, the box is still warm, and so it calls again, six minutes later.
- **The last line is the worst one.** The plug is pulled a minute *before* the call. Four warm readings were nearly together, and they're forgotten. So the call comes four minutes too late. Nothing is there twice, nothing is missing, and there's no error. And the box is four minutes warmer.

Now try `10, 8250, True, False`. All at once, everything is right: 24,000 rows, and one call. So is it enough to save after every ten readings?

<details><summary>Show answer</summary>

No, it's only luck. 8,250 can be divided by ten, so the crash comes exactly after a photo. Take `SAVE = 7`, and there are 24,004 rows. And in the other direction: with `SAVE = 1`, it's always right here, because this program can only be stopped between two lines, and never in the middle of one. A real light doesn't wait for that.

</details>

No Python? The [lab for this chapter](#labs/lab-st-restart) runs in your browser.

## The red lid: a photo of everything at once

So a program needs both: the place, *and* the memory. And they have to be from the same moment. If the counters are from 14:26 and the place is from 14:20, six minutes are counted twice. If it's the other way round, six minutes are missing.

Such a photo is called a **checkpoint**. In chapter 2, the word only meant the ribbon in the book. Here, it means more: *the place in the log, and everything that the job has in its head at this place.* After a crash, the job doesn't begin again at the beginning. It takes the last photo, puts the ribbon back to the same place, and goes on from there.

Be careful: in the library for Event Hubs, *checkpoint* means only the ribbon. It saves the place, for example in Blob Storage. The memory of your own program is your own job.

```mermaid
flowchart LR
  E["Event Hubs"] --> J["Stream job"]
  J --> M[("Counters")]
  M -- "memory" --> C[("Checkpoint")]
  J -- "place" --> C
```

With one program, that's easy. But a big job has many parts that work at the same time, on different computers. How do you make *one* photo of all of them? You could shout "Stop!" Then everybody stands still, and you take the picture. But then nothing is moving any more.

In the kitchen, they do it better. On Sundays, three people work at the long table. One fills in the milk, one puts the pistachios on top, one puts in the sticks. The moulds go from hand to hand. Rajesh wants to know how much everybody has done, and he doesn't want to stop anybody.

So he puts one mould with a **red lid** into the row. When it comes to the first one, they write down how many they've done so far, and they pass it on. Then the second one does the same, and then the third one.

They write at three different times. But all three numbers belong together: *everything before the red lid, and nothing after it.* And nobody had to stop the whole table.

That's exactly how Flink does it. The red lid is called a **barrier**. From time to time, the boss of the cluster gives the order. Then each source writes down its place, and it puts a barrier into its stream. Each part of the job saves its memory when the barrier comes by. When all of them have reported, the photo is complete, and only then does it count. If the light goes out before that, the photo from before is used.

(If a part gets moulds from two tables, it waits until the red lid has come from both. Otherwise, there'd be something in the photo that belongs after it.)

And where is the photo kept? **Not on the computer that can crash.** It has to be in a place that's still there afterwards, for example in Blob Storage.

> [!WARNING]
> In Flink, checkpoints are switched off if you don't say anything. And when you switch them on, they're at first kept in the memory of the boss. That's all right for trying it out. For a real job, tell it how often, and give it a safe place.

## How often should it save?

If you save rarely, there's a lot to read again. If you save all the time, the job does more saving than working. Between the two, there's no nice number, but there's a question: **how much may it have to do again, and how long may that take?**

| A photo | Thandi Gali must read again, at most | Manoj, with 80,000 a second |
|---|---|---|
| Every 10 seconds | 7 readings | 800,000 payments |
| Every minute | 40 readings | 4.8 million payments |
| Every hour | 2,400 readings | 288 million payments |

For forty carts, even an hour isn't much. A computer reads 2,400 lines in less than a second. So Rahul's hour wasn't wrong because of the amount. It was wrong because of what the program does with it: it calls somebody.

For Manoj's company, it's the time that counts. While the job is reading old lines again, new ones keep coming in. If it can do twice as much as what's coming in, it needs one more minute after a break of one minute, and then it's up to date again. If it can only just manage what's coming in, **it never catches up again.** So a job must always be able to do clearly more than what's coming in, even in the busiest hour.

Microsoft does it for you. A Stream Analytics job makes such a photo every few minutes, by itself. If one of its computers fails, a new one takes over, loads the last photo, and reads the few minutes after it again.

Two more things belong here:

- **The log has to reach further back than the photo.** If a job was off for eight days, and the log only keeps seven, there's a hole of one day. And the ribbon points to a page that has been torn out.
- **Nobody has seen a photo work until somebody has used it.** Stop the job on purpose, on a quiet morning. See if it comes back, and how long it takes.

## Three ways to a right result

Now the inside of the job is right. Each reading is in the counters exactly once, even if it was read twice. But the results go out into the world, into a table, into a file, into another stream. And there, the photo doesn't help. When the job goes back to its last photo, the table doesn't go back with it.

On Sunday, by the way, the mango kulfi is a little too sweet. Rajesh doesn't talk about it. But on Monday, there are small steel bowls beside the pot. There are nine of them.

### A key: do it again, without harm

You know the first way. It's the stamp on the hand, from chapter 6. The target table has a **key**, and the program says: *write it here, or replace it.* The second copy lands in the same place, and it says the same thing. Nothing happens.

For that, the second copy really has to have the same key and the same content. Be careful with two things that change by themselves:

- **The time of now.** If the program puts "written at 14:26" into the key, the second copy has another key.
- **A random number.** If the program makes up a new ID each time that it writes, it's a new row each time.

So take what comes from the event itself: the cart, and the time of measuring. For a window, it's the cart and the end of the window. And don't write "add 5". Write "it's 14 now".

One more thing: if you write a counter that's still growing, it goes back for a moment after a restart, from 14 to 9, and then up to 14 again. At the end, it's right. If nobody may see that, write only finished windows.

It's the simplest way, and most of the time, it's enough. **If you can take this one, take it.**

### One transaction: the result and the place together

Let's look at Rajesh's bowls. Before he begins, he fills all nine. Then he empties one after the other into the pot. If the light goes out now, he looks at the table: three are full, so six are in. He doesn't have to remember anything, and he doesn't have to taste.

Why does that work? Because the sugar and the note are the same thing. **The moment when the sugar is in the milk is also the moment when the bowl is empty.** There's no gap in between.

You can do the same thing if your result goes into a database. Don't put the ribbon into a file somewhere else. Put it into the *same database*, and change both in the same transaction. Then both are there, or neither:

```sql
SET XACT_ABORT ON;              -- if something fails, undo everything
BEGIN TRANSACTION;

UPDATE reader_place
SET    next_line = 8500
WHERE  reader = 'night report' AND partition_no = 2 AND next_line = 8000;

IF @@ROWCOUNT = 1               -- nobody else has done these lines
    INSERT INTO warm_readings (cart, measured_at, temp)
    SELECT cart, measured_at, temp FROM #new_lines;

COMMIT;
```

- **The ribbon moves from 8,000 to 8,500.** But only if it's really still at 8,000.
- **If it was, the lines are written.** If it wasn't, somebody else has already done them, and nothing is written.
- **At `COMMIT`, both of them count, at once.** If the light goes out one line earlier, nothing has happened. The ribbon is at 8,000, and the table is as it was before.

When the program starts, it reads its place from this table, and not from a file.

And remember two things. Before the very first start, put a line with `next_line = 0` into the table. If it's missing, nothing is ever written, and there's no error. And if no line was changed, the program must stop and read its place again.

And why the third condition, `next_line = 8000`? Because sometimes, a program isn't dead. It's only slow, or the network was gone. In the meantime, a second one has taken over its work. Then the first one wakes up, and it goes on as if nothing had happened. Now there are two of them! With this condition, the late one finds the ribbon in another place, and it doesn't break anything.

### Prepare first, confirm later

Sometimes the results don't go into a database, but into another stream, for example with Kafka. And there are many parts that write at the same time. Then there's a third way, and big engines use it.

Think of the bottom drawer of the big freezer. Finished kulfis are put there under a cloth. *Under the cloth* means: they're there, but nobody may take them yet. When the red lid has gone through the whole row, and all the numbers are written down, Rajesh takes the cloth away. If something goes wrong before that, what's under the cloth is thrown away and made again.

It has two steps, and that's why it's called a **two-phase commit**:

1. **Prepare.** All parts write their results, but as *not yet valid*.
2. **Confirm.** When the photo is complete, each part makes its results valid.

And if the light goes out exactly between the two? The photo also remembers what's still under the cloth. After the restart, the job confirms these results first. That's why they must still be there.

Flink does it like this when it writes to Kafka, but only if you ask it for *exactly once*. If you don't say anything, it promises nothing at all: results can be lost, or come twice. It's a good thing, but it has its price:

- **It's later.** A result only becomes visible with the next photo. If there's one every minute, you wait up to a minute.
- **The reader has to play along.** It has to be told: read only what's confirmed. In Kafka, the setting is called `isolation.level`, and you set it to `read_committed`. Whoever doesn't do that also sees what's under the cloth.
- **The cloth has a time limit.** Kafka throws away results that wait too long for their confirmation. If your job is off for longer than this time, they're lost. So the time has to be longer than the longest photo and the longest restart together.

Kafka can also do this without Flink: read from one topic, write into another one, and move the ribbon, all in one transaction. Event Hubs supports these transactions as well, but in December 2026, that's a preview, and it's only for the tiers Premium and Dedicated.

### Which one do you take?

Look at the target, the place where your results go, and ask three questions:

```mermaid
flowchart TD
  A{"Can it replace a row?"} -- "yes" --> B["Give it a key"]
  A -- "no" --> C{"Is it all in one database?"}
  C -- "yes" --> D["One transaction"]
  C -- "no" --> E{"Can it hold results back?"}
  E -- "yes" --> F["Prepare, then confirm"]
  E -- "no" --> G["Send a number along"]
```

You haven't seen the last box yet. It's the one for Kiran's phone.

## What you can't take back

A phone that has rung is no table. You can't replace it, you can't undo it, and you can't put a cloth over it. It's the same with a letter, a parcel, a kulfi, and with money.

Here, only one thing helps. **The other side has to notice that it's the same one again.** And for that, you have to tell it. You send a number along, one that belongs to this one thing, and that's the same each time:

- *Call Kiran because of alarm 212.*
- *Call Kiran because of alarm 212.* It's the same number, so it's the same call. Say "yes, done", and don't call.

This number is called an **idempotency key**. Many services take one:

- **A payment.** Most payment services let you send such a key. If the answer got lost, you ask again with the same key, and the money goes only once.
- **A text message.** Azure Communication Services has two fields for it: `repeatabilityRequestId`, a long ID, and `repeatabilityFirstSent`, the time of your first try. Save both, and send both again. Then you get an answer, and the message isn't sent a second time.
- **A message in a queue.** Azure Service Bus can throw away second copies with the same `MessageId`, in the tiers Standard and Premium. But you have to switch it on when you create the queue. Later, it isn't possible.

There are two mistakes that nearly everybody makes here at first.

**The first one: a new number for each try.** Then the second copy has another number, and nobody notices anything. The number has to come from the thing itself. If a service wants a long ID, calculate it from your own number. In Python, that's one line, and the same words always give the same ID:

```python
import uuid

OURS = uuid.UUID("5b0f7e0c-2f4d-4b57-9c55-0a1f6f0d2a11")     # made up once, and never changed

def name_of(alarm, reason):
    return str(uuid.uuid5(OURS, f"{alarm}/{reason}"))

print(name_of(212, "nobody has answered"))
print(name_of(212, "nobody has answered"))                   # the same ID again
print(name_of(212, "box is getting warm"))                   # another message, another ID
```

Look at the last line. The reason has to be part of it. One alarm can lead to two messages, one to the seller and one to Kiran. If both of them had the same number, Kiran would never get hers.

**The second one: not asking how long the other side remembers.** It has a list of the numbers, and this list has a limit, as you know from chapter 6. For Service Bus, it's ten minutes if you don't say anything, and seven days at most. If your restart takes an hour, ten minutes are too short.

And if the other side can't do anything of the kind? Then write the message so that a second one does no harm. Rahul's message said: *nobody has answered.* It should have said: **"Alarm 212, from 20:10, first message at 20:20."** Kiran would have needed one look to know that it's an old one. That's the cheapest trick on this page, and it works for each e-mail.

## What do the tools promise?

Many tools promise *exactly once* on their website. That's never quite wrong. But ask: **exactly once up to where?** Think of a chain with three parts:

- **The beginning** must be able to go back. That's the log. If something only comes once and isn't kept, no photo helps.
- **The middle** needs photos of its place and its memory. The engine does that.
- **The end** needs one of the ways from above. That's your job.

| | In the middle | At the end |
|---|---|---|
| **Stream Analytics** | Each event counts exactly once, by itself | At least once. With a key in Azure SQL, second copies are skipped. In Cosmos DB and Azure Table storage, they replace the first one. Into Delta Lake, it's exactly once. For other files, there's a write mode for it, still a preview |
| **Flink** | Exactly once, if checkpoints are on | With a transaction in Kafka, or with a key in the table |
| **Spark** | Exactly once, if you give it a folder for its checkpoint | Files: exactly once. With your own code (`foreachBatch`): at least once, and you get the number of the group to notice second copies |
| **Kafka, from topic to topic** | Exactly once, with a transaction | As soon as something leaves Kafka, it's your job |
| **Azure Functions, with Event Hubs** | It doesn't keep a memory | At least once, if the function is cut off in the middle. But after an error, it goes on to the next events. Without a rule for trying again, or a `catch` of your own, the event is lost |

Flink says it very openly in its own documentation: exactly once doesn't mean that each event is worked on one single time. It means that each event *has an effect on the memory* one single time.

So when somebody says "our pipeline works exactly once", there's one good question: **"And if it crashes after writing, but before saving its place?"** If they smile and tell you about a key, you can trust them.

## A restart that isn't an accident

A power cut is rare. But a program is stopped and started again much more often than you think: for a new version, for a security update, because there's more to do and it moves to a bigger computer. **A restart isn't an exception. It's a normal Tuesday.**

With Stream Analytics, there are two different cases, and they don't behave the same:

- **Microsoft restarts it**, after a failure or for an update. Then the job uses its photo where it can. If it can't, it reads the old events again, and the results come later.
- **You stop it and start it again**, for example because you've changed the rule. Then it doesn't use the photo. It reads the old events again and builds up its memory from them. You know that from chapter 10.

When you start it yourself, you choose *when last stopped*, and then nothing is missing.

Two things are the same in both cases. The log has to reach back at least as far as your longest window. And Microsoft writes that some results can come twice. So the table needs its key, even if you do everything right.

And before you stop your own program, let it finish properly. If the system asks it to stop, it should end the current line, save its place, and only then go. That doesn't replace all the rest, because a power cut doesn't ask. But on all the normal Tuesdays, nothing has to be read twice.

## The program that falls over again and again

On Tuesday, Rahul finds one more thing. For the test, he puts a broken line into the log. Instead of the number of an alarm, there's a word in it.

The program reads it and falls over. It starts again by itself, as it should. It takes its ribbon, which is just before this line. It reads the line, and it falls over. It starts again.

After ten minutes, it has done that 200 times. It's only a test, on a quiet morning. But on a real evening, nobody would be watching any more if the sellers answer. Not for one single cart.

That's the dark side of *at least once*: **what's never given up is tried forever.** Such a line is called a **poison message**. You need three things against it:

1. **Count the tries.** After the third time, it's enough. And think about where this number is kept! If it's only in the memory of the program, it's gone after each crash, and it's always the first try.
2. **Put it aside.** The line goes to a special place, together with the error, and the ribbon moves on. This place is called a *dead-letter queue*.
3. **Tell somebody.** A place that nobody ever looks at is only a slower way to lose something.

You've seen it on Sunday the 7th with cart 17B, when a cart number with a letter in it stopped the whole job. Stream Analytics calls it *Retry* or *Drop*. In your own program, you have to build it.

## Thursday: the last computer goes off

On Thursday, 25 June, the last program moves to Azure, the one that notices when nobody has answered. It's a small job of its own now, as they'd written down in the decision record.

It doesn't call anybody itself any more. It only writes a line into a table, and the table has a key: the number of the alarm, together with the reason. A small function reads this table, and it sends the message, with this number along with it. If you know the [outbox](#messaging-outbox): it works in nearly the same way.

```mermaid
flowchart LR
  J["Stream job"] --> T[("Call table")]
  T --> F["Function"]
  F --> S["Phone service"]
  S --> K["Kiran's phone"]
```

If the job writes the line twice, the table notices it. If the function sends it twice, the phone service notices it. Each of them may fall over at any time and begin again. **Nobody has to be perfect. It's enough if the next one can say: I've already got that.**

They try it. Not by hand this time. They let the function crash after each of its steps, one after the other, and they put the lines of the job into the table twice. 16 tries. Each time, the phone rings once. And then, Kiran wants to be the light herself. She stops the job, and she starts it again. The phone rings once.

Then they go under the stairs. The old computer is humming. Rahul shuts it down, very properly. The little lamp goes out.

> **Kiran:** "May I?"

She pulls the plug. And this time, nothing happens at all.

The SQL on this page was checked with the documentation. It wasn't run in Azure. The two Python programs were run, and the results of the first one are the ones in the table.

## Production checklist: before the lights go out

- You know for each program what comes first: the work, or the note.
- The place and the memory are saved together, and not on the computer that can crash.
- Checkpoints are really switched on. You've looked.
- You've calculated how much has to be read again, and how long that takes.
- The job can do clearly more than what's coming in, so that it can catch up.
- The log keeps the events for longer than your longest break.
- Each target has a key that comes from the event, and not from the clock or from chance.
- Each message, each payment and each call has a number, and it's the same on each try.
- You know how long the other side remembers these numbers.
- A broken line is put aside after a few tries, and somebody hears about it.
- You've let the program crash after each single step, and you've compared the results.
- The message to a person says when it was sent for the first time.

## Interview corner

"Exactly once" is a favourite question, because it's easy to say too much. Don't say yes, and don't say no. Say up to where.

**1. Is exactly-once delivery possible?**

<details><summary>Show answer</summary>

Not over a network that can fail. If the answer gets lost, the sender doesn't know if the message arrived. It can send it again, or let it be. That's at least once or at most once. What's possible is exactly-once *processing*, or better, an effect that happens exactly once. For that, I need a source that I can read again, a checkpoint with the offset and the state together, and a sink that's idempotent or transactional.

</details>

**2. What belongs in a checkpoint, and why together?**

<details><summary>Show answer</summary>

The position in each input partition, and the state of each operator at exactly this position. If the state is newer than the offset, events are counted twice after the restart. If the offset is newer, events are missing. Flink sends barriers through the stream for this, so that all parts save the same point without stopping. The checkpoint must be in durable storage, and not on the machine that can fail.

</details>

**3. Your consumer writes to Azure SQL. It crashes after the write and before the checkpoint. What happens?**

<details><summary>Show answer</summary>

After the restart, it reads the last events again and writes them a second time. So I make the write safe to repeat. Either the table has a natural key and I use an upsert, or I store the offset in the same database and update it in the same transaction as the results. In the second case, I read the offset from the database at the start. I'd also add a condition on the old offset, so that a slow old instance can't write over the new one.

</details>

**4. A customer was charged twice after a restart. How do you make sure that it doesn't happen again?**

<details><summary>Show answer</summary>

A charge can't be rolled back by my checkpoint. So I create an idempotency key when the order is made, and I store it with the order. Each try sends the same key, and the payment provider answers a repeated request with the first result. The key belongs to this one payment, and it isn't a new random value for each try. But if the customer takes another card, that's a new payment, and it needs a new key. I also check how long the provider keeps the keys, because my retries must be inside this time.

</details>

**5. What does exactly-once in Flink cost, if you write to Kafka?**

<details><summary>Show answer</summary>

Latency, first of all. The results are written in a transaction, and it's only committed when the checkpoint is complete. So with an interval of one minute, a reader waits up to a minute. The reader must use `read_committed`, or it sees results that aren't valid yet. And the transaction timeout must be longer than the longest checkpoint plus the longest restart, or data can be lost. If the target can do upserts, at least once with a key is often simpler and quicker.

</details>

**6. How do you test that a stream job survives a crash?**

<details><summary>Show answer</summary>

Not by hand, because the dangerous gap is only milliseconds long. I run the same input twice: once without a crash, and once with a crash after each single step. Both results have to be the same. In a test environment, I also kill whole machines while the job is running, and I measure how long it takes to catch up. And I test the planned restart, with a new version, because that happens much more often.

</details>

## Check your understanding

**1. A program first saves its place and then writes the result. It crashes in between. What's wrong afterwards?**

<details><summary>Show answer</summary>

A result is missing, and nobody notices it. The place says that the line is done, so it's never read again. That's at most once.

</details>

**2. The table shows the right number of rows after a crash, but an alarm came four minutes late. What wasn't saved?**

<details><summary>Show answer</summary>

The memory. The place was right, so no row is there twice. But the counter for "five in a row" began at zero again.

</details>

**3. A program sends "add 5 points to customer 12". It uses at-least-once delivery. Name two ways to make it safe.**

<details><summary>Show answer</summary>

Send the new total instead of the change: "customer 12 has 45 points now", with the number of the change, so that an older one can't replace a newer one. Or give each change its own number, and let the target write this number down together with the points. If the number is already there, nothing is added.

</details>

**4. A job was off from Friday evening until Monday morning. The log keeps the events for one day. What do you do?**

<details><summary>Show answer</summary>

There's a hole: everything from Friday evening until Sunday morning is gone from the log, and no checkpoint brings it back. So I look for another source, for example the raw events in a storage account, if somebody has kept them. For the next time, the log must keep the events for longer than the longest break that can happen, and an alert must say on Friday evening that the job is off.

</details>

## Key takeaways

On Thursday evening, Rahul tells her. They're sitting on the steps in the yard, and each of them has a glass of tea.

> **Rahul:** "On Saturday, he wanted to tell me something. Just before it went dark. About the boxes. 'I wanted to tell you', he said. And then, there was only the dog."
>
> **Kiran:** "And?"
>
> **Rahul:** "Perhaps he said it. In the dark. I didn't hear anything."
>
> **Kiran:** "Then ask him."
>
> **Rahul:** "And if it was something bad?"

Kiran puts down her glass. She goes into the kitchen, and she doesn't close the door behind her. So he can hear it all.

> **Kiran:** "On Saturday, when it was dark. Did you say something to Rahul?"
>
> **Rajesh:** "Of course."
>
> **Kiran:** "He didn't get it."
>
> **Rajesh:** "I said it."
>
> **Kiran:** "That's what his program says, too."

It's quiet for a while. A spoon goes round in a pot. Then the spoon stops.

Rajesh comes out into the yard. He dries his hands on his apron for a very long time. He looks at the scooter, at the stairs, and at the little door behind which nothing is humming any more.

> **Rajesh:** "It's good. What you've built. I wouldn't have thought it."

Then he goes in again.

Rahul doesn't say anything. He drinks his tea, although there's none left in the glass.

On Friday morning, he comes into the kitchen, and Rajesh is standing at the pot. There are nine little bowls beside him. Five are empty. He doesn't turn round.

> **Rajesh:** "It's good, what you've built."
>
> **Rahul:** "You already said that yesterday."
>
> **Rajesh:** "I know." *(He empties the sixth one.)* "I only wanted to be sure that it's arrived."

- A crash takes the place and the memory. It doesn't take back what you've already done.
- If the work and the note are in two places, there's a gap between them. Choose which side you want to be wrong on.
- A checkpoint keeps the place and the memory from the same moment, in a safe place.
- *Exactly once* means the result. Ask: up to where?
- A key in the table is the simplest way. One transaction for the result and the place is the second one. Prepare and confirm is the third one.
- For everything that you can't take back, send a number along. And it's the same number on each try.
- Don't wait for the bad moment. Stop the program after each step, and look.
- A restart is a normal Tuesday. A broken line isn't tried forever.
- Some messages may come twice. It's the good ones that you should say again.

There's nothing running under the stairs now. Rajesh has put his fan there. And on Friday afternoon, Geeta comes into the yard, and she's completely out of breath. On Sunday, there's the cricket final. They're showing it in the stadium, on a big screen, and she's allowed to sell there! She'll need thirty boxes. "And what number do they get?" asks Rahul. "Mine, of course," says Geeta. "Eight." Thirty boxes, a whole stadium, and all of it under one single number. What happens to a log if one page gets nearly everything? That's chapter 12.

## Next steps

- Practise now, in the browser: [The post office with the tired lamp](#labs/lab-st-restart). The lamp goes out after each step, and at the end, each letter has to be in the book once.
- Read again why something comes twice at all: [Ch 6 · The hour with eighty-two minutes](#st-memory).
- See how a message and a change in the database go out together: [the outbox](#messaging-outbox).

## Sources

- Microsoft Learn: [Checkpoints and replay in Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-concepts-checkpoint-replay)
- Microsoft Learn: [What Stream Analytics promises, and where duplicates come from](https://learn.microsoft.com/en-us/stream-analytics-query/event-delivery-guarantees-azure-stream-analytics)
- Microsoft Learn: [Starting a job, and "when last stopped"](https://learn.microsoft.com/en-us/azure/stream-analytics/start-job)
- Microsoft Learn: [Checkpoints of an Event Hubs reader](https://learn.microsoft.com/en-us/azure/event-hubs/event-processor-balance-partition-load)
- Microsoft Learn: [Kafka transactions in Event Hubs, preview](https://learn.microsoft.com/en-us/azure/event-hubs/apache-kafka-transactions)
- Microsoft Learn: [Duplicate detection in Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- Microsoft Learn: [Sending a text message, with an ID for repeating](https://learn.microsoft.com/en-us/rest/api/communication/sms/sms/send)
- Microsoft Learn: [Azure Functions and Event Hubs, without losing events](https://learn.microsoft.com/en-us/azure/azure-functions/functions-reliable-event-processing)
- Apache Flink: [Snapshots, barriers and exactly once](https://nightlies.apache.org/flink/flink-docs-stable/docs/learn-flink/fault_tolerance/)
- Apache Flink: [Switching on checkpoints](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/checkpointing/)
- Apache Flink: [Kafka, with its three guarantees](https://nightlies.apache.org/flink/flink-docs-stable/docs/connectors/datastream/kafka/)
- Apache Spark: [Checkpoints, sinks and `foreachBatch`](https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html)
- Apache Kafka: [Design, message delivery semantics](https://kafka.apache.org/41/design/design/)
