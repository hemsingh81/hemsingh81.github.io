---
title: Ch 10 · A lorry in a narrow lane
track: Streaming Data from Zero
date: 2026-12-29
summary: Stream Analytics, Flink, Spark or Fabric? Learn to choose an engine with five questions instead of a long list of points, and to say which fact decides it. Told with a perfect lorry that's stuck between two walls, a cousin with eighty thousand events a second, and a delivery note that nobody can read.
---

There are many tools for streams, and each of them is the best one, if you ask the right person. This page shows you how to choose without such a person. You'll measure your own problem first. Then you'll see what each tool does differently, and most of the time, one single fact decides it.

## Learning objectives

After reading this page, you'll be able to:

- Measure your problem with five questions, before you look at any tool.
- Calculate how many events come in each second.
- Explain the difference between *one by one* and *small groups*, and what it means for your alarm.
- Say in two sentences what Stream Analytics, Flink, Spark and Fabric are good at.
- Read the same window in three languages.
- Say what happens to the memory of a job when you change its rule.
- Write a decision on one page, with the fact that would change it.

## In short

Don't ask which engine is the best. Ask how wide your lane is.

1. **Measure first.** How many events, how late, how much memory, what's already there, and who looks after it?
2. **Most streams are small.** Forty carts send less than one event a second.
3. **Cross out, and don't add up points.** Five good marks don't help if the lorry is too wide.
4. **One by one, or in small groups.** The result is the same, if the program remembers. Only the waiting time is different.
5. **SQL is enough for most rules.** You need code with timers when a rule has several steps.
6. **What's left? Take the one that needs the least care.**
7. **Write down what would change your mind.** Then you can change it without a quarrel.

## Words you need

| Word | Simple meaning |
|---|---|
| Engine | A program that runs the rules for a stream |
| Throughput | How many events go through in one second |
| Micro-batch | A small group of events that are worked on together |
| State | What a rule has to remember |
| Timer | An alarm clock inside a rule: "wake me in ten minutes" |
| Checkpoint | A saved copy of the memory and the place in the log |
| Savepoint | The same in Flink, but made on purpose, for example before a change |
| Cluster | Several computers that work like one |
| Capacity | Computing power in Fabric that you pay for, and that everything shares |
| Deciding fact | The one point that makes the choice clear |
| Shadow run | The new job runs beside the old one, and nobody gets its messages |

## Monday: nothing moves in the brass lane

Monday, 15 June 2026, twenty-five to eleven. In the lane of the brass workers, in the old city of Jaipur, nothing is moving any more.

There's a lorry in the middle of it. It's white, it's new, it can cool down to minus 25 degrees, and it can carry four tonnes. On the left, there's room for a hand between the lorry and the wall. On the right, there's no room at all.

Sonu is sitting at the wheel. He can't open the doors. Only the glass at his side goes down. And because there's a barber's shop exactly there, he's getting a shave.

Until last week, the man with four shops fetched his kulfis himself, in a cool box on the back seat. From today on, the kitchen brings them. Rajesh didn't sleep for two nights because of it. Then he rented the best lorry in the whole city.

Kiran has come on foot. She has to climb over a goat.

> **Kiran:** "How wide is this thing?"
>
> **Sonu:** "Two metres ten." *(There's foam in his mouth.)*
>
> **Kiran:** "And the lane?"

Nobody says anything. Then an old brass worker comes out of his shop, with a ruler in his hand. He doesn't even have to use it.

> **The brass worker:** "Here, it still fits. At my door, it's two metres four. For the last hundred years."

In front of the lorry, there's a man in a very clean shirt. His hands are behind his back, and he's looking at the lorry the way that he looks at his screens. It's the first of his four shops, and they can't get to it. It's only thirty metres away.

> **The man with four shops:** "I always leave my car on the main road. I walk the last bit."
>
> **Kiran:** "You *knew* that it's too narrow?"
>
> **The man with four shops:** "Of course. You didn't ask. I thought that you had a plan."

The back door of the lorry can still be opened. So the brass workers stand in a line, and the boxes go from hand to hand, over the goat, and out of the lane. There are four boxes, one for each shop. In each of them, there are 60 kulfis. Rahul takes the last one. It's surprisingly light.

He does the sum in his head. 240 kulfis, a hundred grams each. That's 24 kilos.

**They'd rented four tonnes for twenty-four kilos.** Two boys on a scooter could have done it.

> [!NOTE]
> The people, the lanes and all the numbers in the story are invented, and so is the limit of minus 10 degrees. It isn't a rule for real food. The facts about the tools come from their documentation, and we looked them up in December 2026.

## A table with twenty-three rows

Rahul has a bag over his shoulder. In it, there's a table. He worked on it all of Sunday, until one in the morning.

On Saturday, at the party, a cousin asked him why he doesn't take Flink, or Spark. Since then, he can't stop thinking about it. So he's compared five tools. His table has twenty-three rows: speed, languages, connections, community, documentation. Each tool gets one to five points in each row. Some rows count double. At the bottom, there's a sum.

He shows it to Kiran, on the steps of the brass shop, while six men are pushing the lorry back out.

> **Kiran:** "Flink, 84. So that's the best one?"
>
> **Rahul:** "Spark has 82."
>
> **Kiran:** "And who had the most points at midnight?"

He looks at the goat.

> **Rahul:** "Spark. Then I let *community* count double."
>
> **Kiran:** "Why?"
>
> **Rahul:** "Because the cousin said Flink."

It's very easy to do this, and hardly anybody notices it in his own table. If you may choose the points *and* how much they count, the table says what you'd already wanted.

But there's a bigger mistake in it. In such a table, a good point can make up for a bad one. Kiran looks over at the lorry. Cooling, five points. Load, five points. Condition, five points. Colour, very nice. It would have won every table in the world. **And the width isn't in it.**

> **Kiran:** "Your table has twenty-three rows about lorries. Where's the lane?"

He turns the sheet over. On the back, it's empty.

## First measure the lane

So they begin with what they know, and that's their own street. Kiran asks, and Rahul writes. In the end, there are five questions on the back of the sheet, and there isn't a single name of a tool among them:

| Question | Why it matters | What it can cross out |
|---|---|---|
| **1. How much?** Events in a second, today and in two years | Nearly everybody guesses it far too high | A tool that needs a team, if you have one event a second |
| **2. How late may it be?** And who does something then? | Seconds, minutes, or tomorrow morning | A real stream, if nobody reads the answer before breakfast |
| **3. What must it remember?** Nothing, an hour, or a story with several steps | That's the hard part of each stream | Tools without a memory. Or tools that only speak SQL |
| **4. What's already there, and where must it run?** Data, contracts, languages, other teams, other clouds | Each new thing has to be learned and paid for | What nobody here can read |
| **5. Who gets up at night?** | A job runs on a Sunday, too | What only one person understands |

Then you go through the tools with these answers. You don't give any points. You only ask: *does it fit through the lane, yes or no?* What doesn't fit is out, even if it's wonderful.

Mostly, two or three are left. And for them, there's a simple rule: **take the one that needs the least care.** Not the one that can do the most. What you don't use has to be updated all the same.

That's not a rule against big tools. Somebody who has to move four tonnes needs a lorry. A scooter would be just as wrong for him.

## How much is it, really?

The first question is the easiest one, and still nobody at Thandi Gali had ever asked it. Not even Rajesh, when he wanted to know what happens with four hundred carts.

You need three numbers: how many things send something, how often, and how big is one message?

| | Things | How often | Events in a second |
|---|---|---|---|
| Thandi Gali today | 40 carts | Once a minute | 40 ÷ 60 = **0.67** |
| Rajesh's dream | 400 carts | Once a minute | 400 ÷ 60 = **6.7** |
| The cousin's company | Card machines in shops | At each payment | **80,000** |

Rahul stares at the first line. Less than one. In five weeks, he's built a log, windows, a memory with two days, and joins. And in every second, there isn't even one whole event.

At seven events a second, *throughput* doesn't decide anything any more. Each tool on this page can do that, on its smallest size. So he crosses out the first five rows of his table. They were the ones with the most points.

Three things can make a small stream bigger than it looks:

- **The busiest moment, and not the average.** If all the carts come home at nine and send ten hours at once, that's 24,000 events in a few minutes. Ask for the peak.
- **Reading again.** If you want to calculate a whole month once more, you have to do it faster than it happened.
- **The memory.** Forty small numbers are nothing. A list with forty million customers is a lot, even if only ten events a second come in.

## How late may it be?

There are two ways to work on a stream. You can see them in each shopping centre.

**An escalator** takes each person at once. Whoever comes goes up. That's how Flink works: *one by one*. The event comes in, and the rule looks at it.

**A lift** waits for a moment, closes its door, and takes everybody who's standing there. That's how Spark works in its normal way. It collects the events of a short time, and it works on them together. Such a group is called a **micro-batch**. You know the word from chapter 1.

The lift isn't worse. For many people, it needs less power, because it only starts and stops once for the whole group. But if you've just missed it, you wait. In the documentation of Spark, the time for micro-batches is about a tenth of a second at best. In practice, many people let it go every ten seconds, or every minute.

And Stream Analytics? Microsoft writes that an event can go from one event hub through the job into the next one in less than a tenth of a second. For a seller with a bag of ice, there's no difference to the escalator.

So which one do they need? Rahul asks the second question for each of his four programs: *who does something then, and until when?*

| Program | Who does something? | It's still good if it comes |
|---|---|---|
| Box is getting warm | The seller, he takes the spare ice | A few minutes later |
| Nobody has pressed the button | Kiran, she phones | A minute later |
| Screens in the four shops | The customer who's standing there | Half a minute later |
| Night report | Kiran, at half past eight in the morning | At six in the morning |

None of them needs a tenth of a second. And the last one doesn't even need a stream.

This is the difference that people talk about the most, and here, it decides nothing. A seller needs two minutes to walk back to his cart. **The slowest part of the way is a person.**

## Try it yourself: every minute or every hour

But is the result really the same? Or does the lift lose somebody? Rahul wants to see it. Take the file from chapter 1, [thandi-gali-sunday.csv](files/thandi-gali-sunday.csv). It has 24,000 readings from the hot Sunday. The rule is the one that you know: *five warm readings in a row, and only one call.* Save the program as `engine.py`, in the same folder:

```python
import csv

EVERY, REMEMBER = 0, True      # minutes between two looks (0: at once), and: keep the memory?

groups = {}                    # time of the look: the readings that have come by then
for row in csv.DictReader(open("thandi-gali-sunday.csv")):
    hour, minute = row["measured_at"].split(":")
    t = int(hour) * 60 + int(minute)
    look = (t // EVERY + 1) * EVERY if EVERY else t
    groups.setdefault(look, []).append((int(row["cart"]), float(row["temp"])))

warm, calls = {}, []           # warm: for each cart, how many warm readings in a row
for look in sorted(groups):
    if not REMEMBER:
        warm = {}              # like a program that forgets everything between two looks
    for cart, temp in groups[look]:
        warm[cart] = warm.get(cart, 0) + 1 if temp > -10 else 0
        if warm[cart] == 5:
            calls.append(f"cart {cart} at {look // 60}:{look % 60:02d}")

print(len(calls), "calls", calls[:3])
```

Run it with `python3 engine.py`, or `python engine.py` on Windows. Then change the first line, and run it again. 1440 minutes are a whole day:

| `EVERY` | With a memory (`True`) | Without a memory (`False`) |
|---|---|---|
| 0, at once | 1 call, at 14:24 | **0 calls** |
| 10 minutes | 1 call, at 14:30 | **40 calls** |
| 60 minutes | 1 call, at 15:00 | **7 calls** |
| 1440, once at midnight | 1 call, at 24:00 | 1 call, at 24:00 |

Look at the left column first. It's always the same call for the same cart. Only the time is different. **If the program remembers, the size of the group doesn't change the answer. It only changes how late it is.**

And now the right column. With one reading at a time and no memory, nobody ever gets to five. The box melts, and the phone is silent. With ten minutes, the program finds the same warm box again in each group, forty times until the evening. It's the same rule, and it's the same file. Only once a day, it's right again. Then everything is there at the same time, and there's nothing to remember.

So the question isn't really *stream or small groups?* It's *who looks after the memory?*

One more thing. Try 30 minutes, with a memory. The call comes at 14:30, just like with ten. Why mustn't you believe this number?

<details><summary>Show answer</summary>

It's only luck. The fifth warm reading was at 14:24, and the next look was six minutes later. If the box had got warm at 14:31, it would have waited until 15:00. You have to count with the worst case, and that's the whole time between two looks. If Kiran may lose 20 minutes at most, a look every 30 minutes is out.

</details>

No Python? The [lab for this chapter](#labs/lab-st-engines) runs in your browser.

## Tuesday: the cousin and his squirrel

On Tuesday at five in the afternoon, the cousin comes to visit. His name is Manoj. He's wearing a T-shirt with a squirrel on it, because that's the animal of Flink. He calls the man with four shops *big brother*, and Kiran's a little disappointed. She'd hoped to learn a name at last.

He's nice. He tastes everything that Rajesh puts in front of him. And when Rahul asks him about Flink, his eyes shine.

At his company, each payment with a card goes through it. It checks if the same card has just been used in two cities, and it has to know the answer before the customer has put the card back into the wallet. 80,000 times a second.

> **Manoj:** "Your whole Sunday, how many readings was that?"
>
> **Rahul:** "24,000."
>
> **Manoj:** "That's a third of a second."

What makes Flink special, he explains with three kitchen timers that are standing on the shelf:

- **One by one.** Each event goes through at once. Nobody waits for a group.
- **A small box for each key.** For each cart or card, your code has a memory of its own. You decide what's in it.
- **An alarm clock for each key.** Your code can say: *wake me in ten minutes.* And it can stop this clock again.

With the third one, you can write rules that have a story. Take the rule from chapter 7: if nobody presses the button within ten minutes, Kiran's phone rings. In Flink, that's nearly what you'd say aloud. This is the heart of it, in Python. The lines that read and write are left out:

```python
class WaitForAnswer(KeyedProcessFunction):       # one memory for each alarm number

    def open(self, runtime_context):
        self.bell = runtime_context.get_state(
            ValueStateDescriptor("bell", Types.LONG()))

    def process_element(self, event, ctx):
        clock, bell = ctx.timer_service(), self.bell.value()
        if event["kind"] == "alarm" and bell is None:       # a second copy changes nothing
            at = clock.current_processing_time() + 10 * 60 * 1000
            clock.register_processing_time_timer(at)
            self.bell.update(at)
        elif event["kind"] == "answer" and bell is not None:
            clock.delete_processing_time_timer(bell)
            self.bell.clear()

    def on_timer(self, timestamp, ctx):          # ten minutes are over
        self.bell.clear()
        yield ctx.get_current_key()              # call Kiran about this alarm
```

- An alarm comes in: set the clock to ten minutes, and write down when it rings. If the same alarm comes a second time, the clock is already running, and nothing happens.
- An answer comes in: stop the clock.
- The clock rings: nobody has answered. Call Kiran.

Here, the clock on the wall counts, and not the time in the event. That's on purpose. If no new event comes in, the time of the events stands still, and then such a clock would never ring.

> **Rahul:** "We have the same rule in SQL. It's eight lines."
>
> **Manoj:** "And if it has to go on? After ten minutes Kiran, after twenty Rajesh. If it gets cold by itself, forget it all. After the third time in one day, the workshop."

That's the border. SQL is good at *what belongs together*. As soon as a rule is a story with several steps, code with timers is easier to read. Flink isn't the only one that has this. But it's what Flink was made for.

> **Rahul:** "Do we need that?"
>
> **Kiran:** "After me, there's nobody. So, no."

## Who holds the squirrel?

At twenty to six, a phone rings. It's Manoj's. He looks at it, he says "one moment", and he types very fast with two thumbs. After four minutes, he puts it away again.

> **Manoj:** "One of the machines was full. It's all right now."
>
> **Kiran:** "Do you do that alone?"
>
> **Manoj:** "There are four of us. Each one has a week. This is mine."

A Flink cluster has a boss, the *JobManager*. It gives out the work, and it says when the memory is saved. Under it, there are several workers, the *TaskManagers*. There's also a store outside, where the saved memory goes. If there's only one boss and it fails, the running jobs fail, too. So for important jobs, you switch on *high availability*: a second boss waits, and it goes on from the last saved memory.

Somebody has to keep all this running and updated. On Azure, there are two ways for it:

- **You do it yourself,** mostly on Kubernetes. There's an official helper for it, the *Flink Kubernetes Operator*. It starts the jobs, repairs them, and moves them to a new version.
- **You buy it from a company** that runs it for you. Confluent offers Flink on Azure, for example, together with its own Kafka.

Microsoft once had a Flink of its own, in *HDInsight on AKS*. It never got out of the preview, and it was closed on 31 January 2025. We didn't find a new one in December 2026.

> [!TIP]
> Don't take the version from last week. Flink 2.4 came out on 22 December 2026. On the same page, the newest helper for Kubernetes and the newest connector for Kafka named only versions up to 2.3. So look at *all* the parts that you need, and take the newest version that they have in common.

Before he goes, Manoj reads the sheet of paper on the door. *What does it say at the top? Stopped? Start it. Which cart, and which word? Screens are old? Look at Debezium.* Six lines, in round handwriting. He reads it twice.

> **Manoj:** "And that's all?"
>
> **Kiran:** "Line 7 is on the back. It's for the fan."

He laughs. Then he asks how many events a second they have. Rahul says it very quietly. *0.67.*

> **Manoj:** "Then I gave you bad advice on Saturday."
>
> **Rahul:** "It wasn't advice. You asked me why not, and I didn't know."

## Spark: the lift that can also stay off

Spark wasn't made for streams in the beginning. It was made for large tables: a hundred computers share the work, and at the end, there's one result. Its part for streams is called **Structured Streaming**, and its idea is simple. *A stream is a table that gets longer.* You write the same kind of query as for a table, and Spark runs it again and again, only for the new rows.

That's its big advantage. A team that already calculates its nightly numbers with Spark can use nearly the same code for a stream. The old data and the new data go through the same rule. Then there aren't two programs that say two different things.

You also choose how often the lift goes:

- **As soon as it can.** The next group begins when the last one is finished.
- **At fixed times,** for example every ten seconds.
- **Once, and then off.** It's called `availableNow`. The program starts, it takes everything that's new since the last time, and it stops. It knows its place, because it keeps a checkpoint.

The third one is the most useful one for many companies, and few people know it. The computers only run for ten minutes a night. And if somebody wants the numbers every hour tomorrow, you only start it more often. You don't change the code.

What about really fast answers? Since March 2026, Azure Databricks has had a *real-time mode* as a finished product. It answers in milliseconds. The free Spark has such a mode, too, but there, it can do less so far. And the one in Databricks has its limits. For example, it can't read or write Delta tables, and in Databricks, that's the normal format for a table. So look at the list of limits first.

Code with timers is there, too. It's called `transformWithState`, and it does something similar to Manoj's three kitchen timers.

*Who is it right for?* For a company that already has Spark, in Databricks or in Fabric, and a lot of data in a lake. *Who isn't it right for?* For somebody who'd have to start a cluster for forty small numbers. If you want to know more, there's a chapter about [streams with Delta](#de-delta-streaming), and one about [how Spark works inside](#de-spark-internals).

## Fabric: one carries, one remembers, one shouts

Microsoft Fabric is a big house for data, with many rooms. Reports are in it, tables, and also a room for streams. It's called **Real-Time Intelligence**. In the beginning, it's confusing, because there isn't one tool in it, but three. Each of them does one thing:

- **Eventstream carries.** It fetches events, for example from your event hub. On the way, it can filter them, add them up and join them. You put this together from boxes with the mouse, or you write SQL. And here's a nice surprise: it's the same SQL as in Stream Analytics.
- **Eventhouse remembers.** It's a database for events. You can ask it anything, also what you didn't think of yesterday: *how many mango went out on Saturday between four and five?*
- **Activator shouts.** It looks at the events, and if something happens, it sends an e-mail or a message in Teams, or it starts something else. It can also notice that nothing comes any more.

```mermaid
flowchart LR
  H["Event Hubs"] --> S["Eventstream"]
  S --> D[("Eventhouse")]
  S --> A["Activator"]
  D --> R["Report"]
  A --> T["Teams message"]
```

For somebody who doesn't write programs, that's the shortest way from an event to a picture on a screen. And if the company already pays for Fabric, there's no new contract.

But measure the lane here, too:

- **How late may it be?** Activator is mostly quick. But Microsoft writes that it can take up to ten minutes in some cases. For a report, nobody minds. For a warm box with 160 kulfis, that's a lot.
- **Who gets the message?** The e-mails go to people in your own company. Sellers with a private phone aren't in it. For them, you'd have to build another way, for example with Power Automate.
- **Can the same event come twice?** Yes. Eventstream promises *at least once*. So whatever comes after it must be able to live with that. You know how, from chapter 6.
- **What does it cost?** You pay for a capacity, and all the rooms of the house share it. The meter for a quiet stream only stops when nothing has come for two hours. And the capacity itself costs money until somebody pauses it, also when no event comes.

## The small ones: a function, or your own program

Not everything needs an engine. There are two more ways, and Rahul had both of them.

**Azure Functions** wakes up when events come in, runs a few lines of your code, and goes to sleep again. You don't look after any computer. But it forgets everything in between. You've just seen in the program what that means for a rule with *five in a row*: no call at all, or forty. If you keep the memory in a database, it works, but then you've begun to build an engine yourself. For a rule that only needs one event, it's perfect: *if a button was pressed, write a line.*

> [!WARNING]
> If your function fails with an error, it goes on with the next events all the same. Without a rule for trying again, the event is lost, and nobody hears about it. Microsoft says this clearly in its documentation. So catch the errors yourself, and put these events aside.

**Your own program** can do everything. That's its advantage, and it's also the problem. In chapters 1 to 7, Rahul built it all himself: the place in the log, the windows, the late events, the memory, the list of names, the joins. It took him three weeks, and he learned a lot. But all of it's in his head, and it was running on a computer under the stairs.

Build it yourself once, to understand it. Then let somebody else run it for you.

## The same hour in three languages

> **Kiran:** "And if you ever change the tool? Do you have to learn it all again?"

He's asked himself the same thing. So he writes down one rule from chapter 4 in three languages: *how many warm readings did each cart have in each hour?* First, in Stream Analytics. In Eventstream, it looks the same:

```sql
SELECT cart, System.Timestamp() AS hour_end, COUNT(*) AS warm
INTO warm_hours
FROM readings_repaired TIMESTAMP BY happened_at
WHERE temp > -10
GROUP BY cart, TumblingWindow(hour, 1)
```

In Flink, the window is a table of its own. The stream goes in, and each row comes out with the beginning and the end of its hour:

```sql
SELECT cart, window_end, COUNT(*) AS warm
FROM TUMBLE(TABLE readings_repaired, DESCRIPTOR(happened_at), INTERVAL '1' HOUR)
WHERE temp > -10
GROUP BY cart, window_start, window_end;
```

And in Spark, in Python:

```python
warm = (readings_repaired
    .withWatermark("happened_at", "10 minutes")
    .where("temp > -10")
    .groupBy("cart", window("happened_at", "1 hour"))
    .count())
```

Put your finger on the same thing in all three. *The time of the event*: `TIMESTAMP BY`, `DESCRIPTOR`, `window("happened_at", …)`. *The piece*: one hour. *For each cart.* *How long to wait for late ones*: in Spark, it's in the code. In Flink, it's written where the table is defined. In Stream Analytics, it's a setting of the job.

**The words are different, and the ideas are the same.** Whoever understands event time, windows, late events and state can learn the next tool in a few days. Whoever has only learned the buttons begins at zero.

There are small traps, though. All three normally count their hours in world time. So in Jaipur, these hours begin at half past, as you know from chapter 4. And who gets the reading that lies exactly on the border? In Stream Analytics, it's the hour before, and in the other two, it's the hour after. So never compare two engines without looking at the borders.

## What happens when you change the rule?

This question isn't in any advertisement, and it was missing in Rahul's table, too. A job has been running for weeks. It has a lot in its memory. And now Kiran wants minus 9 instead of minus 10. You stop the job, you change one line, and you start it again. **Where's the memory now?**

Each engine does that differently:

| | What happens to the memory | So you have to |
|---|---|---|
| **Stream Analytics** | After your change, it doesn't use the old saved memory. It reads the log again and builds it up from there | Keep the events in the log for at least as long as your longest window |
| **Spark** | It goes on from its checkpoint, but only after some changes. A different filter is allowed. A different grouping isn't | Know the list. For a big change, begin with a new checkpoint |
| **Flink** | You make a *savepoint* before, and the new program begins with it. In your own code, that works if each part has a fixed name. In Flink SQL, it isn't certain: a changed query can get a new plan inside, and then the old memory doesn't fit | In code: give each part a name, from the first day on. In SQL: test it with a copy, or build the memory again from old data |
| **Your own program** | Whatever you've built | Build it |

Be careful with a memory that comes along. It was made with the old rule. If an hour is half over, its first part was counted with minus 10, and the rest is counted with minus 9. If the memory is built again from the log, the whole hour gets the new rule.

For Fabric Eventstream, we didn't find a clear answer in the documentation. Then there's only one way: try it, with a small stream, before you need it.

For Thandi Gali, that's easy. The longest rule looks back a few hours, and the log keeps seven days. So Stream Analytics can read everything again, and after a few minutes, it knows what it knew before.

For Manoj, it's different. In his memory, there are the habits of millions of cards, over months. His log doesn't keep that for so long. If the memory is lost, they begin at zero. So he needs an engine that can carry it through a change.

There's a second wall, too. In Stream Analytics, a rule can look back seven days at most, and Fabric uses the same SQL. So both are out. **For him, that's the deciding fact, and not the 80,000.** Flink and Spark are left. His team knows Flink, so it's Flink.

## All of them side by side

Now they have what they need for a table. It's shorter than the one from Sunday, and there are no points in it:

| | Stream Analytics | Fabric Eventstream | Spark | Flink | Functions |
|---|---|---|---|---|---|
| You write | SQL, and small functions in JavaScript | Boxes, or the same SQL | Python, Scala, Java, SQL | SQL, Java, Python | Nearly any code |
| It works | As a service, all the time | As a service, all the time | In small groups, or once a night | One by one | When events come |
| Memory | Windows, joins, earlier events, up to 7 days | With boxes: windows, joins. With SQL: the same as Stream Analytics | Everything, also your own with timers | Everything, also your own with timers | None between two calls (*Durable Functions* can keep some) |
| It runs | On Azure, and in a smaller form on IoT Edge devices | Only in Fabric | Databricks, Fabric, or anywhere | Anywhere | On Azure |
| Who looks after the machines | Microsoft | Microsoft | A service, or you | You, or a company that you pay | Microsoft |
| You pay for | Streaming units, by the hour | A share of your Fabric capacity | Computers, as long as they run | Computers and people, or a service | Depends on the plan |
| Good for | A clear rule in SQL, without a team for it | A company that already lives in Fabric | A lot of data in a lake, old and new together | Rules with several steps, a very big memory, very quick | One event, one small thing to do |

And this is how you walk through it, if you're on Azure:

```mermaid
flowchart TD
  A{"Must somebody act within minutes?"} -- "no" --> B["A program, once a night"]
  A -- "yes" --> C{"Must the rule remember something?"}
  C -- "no" --> D["Azure Functions"]
  C -- "yes" --> E{"Can SQL say it, with at most 7 days of memory?"}
  E -- "no" --> F["Flink, or Spark with timers"]
  E -- "yes" --> G{"What does the company have already?"}
  G -- "Fabric" --> H["Fabric Eventstream"]
  G -- "Databricks" --> I["Spark"]
  G -- "none of them" --> J["Stream Analytics"]
```

This picture is for rules. The screens in the shops have no rule, they only need a copy. For that, you don't need an engine, only something that carries, like Debezium.

And the fourth question can decide it before you even begin: *where must it run?* If you need the same job in two clouds, Stream Analytics and Fabric are out. Then you're with Flink or Spark at once. Microsoft says so itself about Stream Analytics.

## Thursday: one page for four jobs

On Thursday, 18 June, they sit down in the office. Kiran has one condition: it has to fit on one page. And behind each choice, there has to be the fact that decided it, and the one that would change it.

| Job | Choice | It was decided by | We'd change it when |
|---|---|---|---|
| Box is getting warm | **Stays** in Stream Analytics | SQL can say it, and Kiran can read it | A rule gets several steps |
| Nobody has answered | **Moves** from Rahul's program to Stream Analytics, as a small job of its own | SQL can say it, and there's one computer less under the stairs | After Kiran, somebody else has to be called |
| Screens in the shops | **Stays**: Debezium and Event Hubs | It works, and there's no rule in it, only a copy | Database changes come straight to Event Hubs, with a first photo |
| Night report | **Isn't a stream.** A small program in Azure, started once a night | Nobody reads it before half past eight | Somebody wants to see it during the day |

(The job that repairs the times and the one for the ice list aren't on the page. They're already in Azure, and nobody wants to change them.)

Why does the second rule get a job of its own? Because it has to notice that something is missing. One bad line can stop a whole job, as you know from chapter 8. If both rules lived in the same job, they'd stop together, and then nobody would be watching any more. For this, the first job now also writes its alarms into an event hub, so that the second one can read them there.

Rahul reads it once more from top to bottom. He'd compared five tools, for days. And what came out of it? There's no new one. There's even one less.

> **Rahul:** "That's a bit disappointing."
>
> **Kiran:** "What's running on Sunday, if you're at the fair?"
>
> **Rahul:** "Two small jobs. Debezium. And a report that doesn't need anybody."
>
> **Kiran:** "I think it's beautiful."

Such a page is called a **decision record**. It's short, it has a date, and it's kept with the code. In a year, a new colleague will come and ask: *why not Flink?* Then nobody has to talk for ten minutes.

And the last column is the most important one. A choice isn't right forever. If it says on the page what would change it, then you can change it one day, and nobody has lost.

## If you were wrong

The lorry went back on Monday evening. The man at the rental asked if anything had been wrong with it.

> **Rajesh:** "It was very good. The lane was bad."

It could go back because nobody had built anything around it. Do the same with an engine. Choose it so that you can give it back:

- **The log belongs to you, and not to the engine.** The events are in Event Hubs, and each reader has its own ribbon. A second engine can read the same events, and the first one doesn't notice it.
- **The rule is written down in plain words,** and beside it, there are test cases with the right answer. The four boxes from chapter 8 are the same for every engine.
- **The result goes to a neutral place,** like a table or an event hub, and not directly into something that only this engine knows.

Then a change isn't a jump. It's a shadow run:

```mermaid
flowchart LR
  H["Event Hubs"] --> S["Stream job"]
  H --> F["Flink job"]
  S --> A[("Alarm table")]
  F --> B[("Shadow table")]
```

Both of them read the same stream for a week. Only the old one calls somebody. Every morning, you compare the two tables. If they're the same, the new job may call people, and you switch off the old one. If they aren't, you've found something that isn't in any documentation.

The queries and the Flink code on this page were checked with the documentation. They weren't run. The program with the file from Sunday was run, and its results are the ones in the table.

## Production checklist: before you choose

- You know how many events come in each second, on average and at the busiest moment.
- For each result, you know who does something with it, and until when.
- You've asked first if it has to be a stream at all.
- The rule is written down in one sentence, and it says what has to be remembered, and for how long.
- You've crossed out what doesn't fit. You haven't added up points.
- At least two people can read the rule and start the job again.
- You know what happens to the memory when you change the rule, and you've tried it.
- The log keeps the events for longer than your longest window.
- You know what you pay for when nothing is happening.
- You've looked for "preview" beside each part that you need.
- The decision is on one page, with its date and with the fact that would change it.
- You know how you'd get out again.

## Interview corner

"Which streaming engine would you choose?" It's a trap, because there's something missing in the question. Ask for the lane first.

**1. Stream Analytics, Flink, Spark or Fabric: how do you choose?**

<details><summary>Show answer</summary>

I don't start with the tools. I ask how many events a second, how late the result may be, what the rule has to remember, what the company already has, and who looks after it. Then I cross out what doesn't fit, and from the rest, I take the one that needs the least care. On Azure, with a rule that SQL can say, that's often Stream Analytics. With Fabric in the house, it's Eventstream. With a lakehouse on Databricks, it's Spark. With rules in several steps and a very large state, it's Flink.

</details>

**2. What's the difference between one by one and micro-batch?**

<details><summary>Show answer</summary>

One by one means that each event goes through the rule as soon as it comes in, like in Flink. A micro-batch collects the events of a short time and works on them together, like Spark in its normal mode. The result can be the same if the state is kept between the groups. The difference is the waiting time: in the worst case, an event waits for a whole interval. If a person reacts to the result, that hardly ever matters. For a payment that must be stopped, it does.

</details>

**3. When would you say no to Flink, although it can do the most?**

<details><summary>Show answer</summary>

If nobody uses what it can do. A cluster needs people who update it, watch it and get up at night. For seven events a second and a rule in SQL, that's too much. I'd say yes if rules need their own timers and several steps, if a very large state has to survive a change of the program, or if the same job has to run in different clouds. Then I'd also ask who runs it: our own team on Kubernetes, or a provider.

</details>

**4. You have to change the rule of a running job. What do you think about?**

<details><summary>Show answer</summary>

About the state. In Stream Analytics, my change means that the state is built again from the log, so the log must keep the events for at least the longest window. In Spark, some changes work with the old checkpoint, for example a filter, and others don't, for example the grouping. In Flink, I make a savepoint and start the new version from it, and for that, every operator needs a fixed ID. With Flink SQL, I can't rely on it, because a changed query may get a different plan. In all cases, I'd let the new version run beside the old one first and compare the results.

</details>

**5. Could you use Azure Functions for "five warm readings in a row"?**

<details><summary>Show answer</summary>

Not without a store for the state. A function doesn't keep anything between two calls, so it would never see five in a row, or it would report the same thing again in each group. I could keep a counter for each cart in a database, or use Durable Functions, which can keep state. But then I have to handle duplicates, order and restarts myself, and that's what an engine does for me. For rules that look at a single event, Functions is a very good choice.

</details>

**6. Your team has compared five tools with points, and the result is very close. What do you say?**

<details><summary>Show answer</summary>

That the points don't answer the question. The weights are chosen by us, and a small change turns the result around. I'd look for conditions where a no is a no, even if everything else is good: the longest delay, the state, where it has to run, who can operate it. Usually, that crosses out most of them. If two are left, both of them are good enough, and I take the one that we know better. Then I write down which fact would change the decision.

</details>

## Check your understanding

**1. 3,000 lifts send one message every ten seconds. How many events a second is that?**

<details><summary>Show answer</summary>

3,000 divided by 10 is 300 events a second. That's still a small stream. Ask for the peak, too: what happens after a power cut, when all the lifts send what they've collected?

</details>

**2. A rule gives one alarm with a memory, and forty without one. Why?**

<details><summary>Show answer</summary>

Without a memory, each group begins at zero. The box is still warm, so the program finds five warm readings again in each group of ten minutes. It doesn't know that it has already called.

</details>

**3. A company wants a sales report every morning at seven. The data comes as a stream. Do they need an engine that runs all the time?**

<details><summary>Show answer</summary>

No. Something that starts once a night, reads everything new and stops again is enough. That can be a small program, or Spark with `availableNow`. The data may come as a stream, and the answer still doesn't have to.

</details>

**4. What belongs on a decision record, besides the choice?**

<details><summary>Show answer</summary>

The date, what was needed, the fact that decided it, and the fact that would change it. The last one helps the most, because it turns a quarrel into a check: has this happened, or not?

</details>

## Key takeaways

Friday, 19 June, five past ten. A scooter comes back into the yard. The box on the back seat is empty. Sonu has been to all four shops, and it took him thirty-five minutes. In the brass lane, he even had time to greet the goat.

He gives Kiran the delivery note. At the bottom, there are four signatures. They're all the same. They look like a snake that has seen a mouse.

Kiran looks at them for a long time. She's been selling kulfi to this man for eleven days. She's carried a box to the golden wedding of his parents. She knows what his mother eats, and how many samples he takes. And she still says "sir" to him, or "yes, exactly", and she always hangs up quickly.

In Rahul's phone, he's called *Four Shops*. On the page on the door, too.

At eleven, he comes himself, because of the pistachio. She stands in front of him, and she holds on to her glass of tea with both hands.

> **Kiran:** "I have to ask you something. I should have done it on the first day. Now it's very embarrassing."
>
> **The man with four shops:** "The samples?"
>
> **Kiran:** "What's your name?"

It's quite quiet in the kitchen. Rajesh puts down his spoon. He's wanted to know it for just as long.

The man begins to laugh. He laughs so much that he has to hold on to the freezer. Then he takes out his phone, he looks for something, and he shows her the screen. Three numbers are saved there, one below the other:

> *Kulfi, lady with three phones*
>
> *Kulfi, computer*
>
> *Kulfi, eyebrows*

> **The man with four shops:** "I didn't dare to ask, either."

Then he tells her. It's a short name, and it's quite easy. Kiran writes it on her hand at once. It isn't on this page, because he's asked us for that. He says that he likes himself better as the man with four shops.

It took one question and three seconds.

- Measure the lane before you look at lorries. The most important questions are often so simple that nobody dares to ask them.
- Count the events in one second. It's nearly always less than you think.
- Ask who does something with the result, and until when. Perhaps it isn't a stream at all.
- Small groups or one by one: with a memory, the answer is the same, and only the time is different.
- A good point can hide a bad one. But nothing makes a lane wider.
- SQL for what belongs together. Code with timers for a story with several steps.
- Ask what happens to the memory when the rule changes.
- From what's left, take the one that needs the least care.
- Write down the fact that decided it, and the one that would change it. Then you can give the lorry back.

The program for the answers is still running on the last computer under the stairs. It'll move to Azure next week. But on Saturday night, at eight minutes to nine, all the lights in the street go out, for eleven seconds. The computer starts again by itself. And Kiran's phone rings, because of an alarm that she already took care of, half an hour ago. Or did she? Had the program sent this message before the lights went out, or not? It doesn't know. And what does *exactly once* really mean? That's chapter 11.

## Next steps

- Practise now, in the browser: [The boat for the wedding](#labs/lab-st-engines). You measure a river, you cross out boats, and you write down why, and the page checks it.
- Read again how a memory gets lost, and how long it has to be: [Ch 6 · The hour with eighty-two minutes](#st-memory).
- Choose between Kafka, Service Bus and others in the same way: [which messaging tool](#messaging-choosing).

## Sources

- Microsoft Learn: [Choose a stream processing technology in Azure](https://learn.microsoft.com/en-us/azure/architecture/data-guide/technology-choices/stream-processing)
- Microsoft Learn: [Stream Analytics or something else](https://learn.microsoft.com/en-us/azure/stream-analytics/streaming-technologies)
- Microsoft Learn: [What happens to the state when a job is changed](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-concepts-checkpoint-replay)
- Microsoft Learn: [Eventstream, with its guarantee and its limits](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/event-streams/overview)
- Microsoft Learn: [SQL in an Eventstream](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/event-streams/process-events-using-sql-code-editor)
- Microsoft Learn: [What an Eventstream costs](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/event-streams/monitor-capacity-consumption)
- Microsoft Learn: [How long Activator can take](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/data-activator/activator-latency)
- Microsoft Learn: [Azure Functions and Event Hubs, without losing events](https://learn.microsoft.com/en-us/azure/azure-functions/functions-reliable-event-processing)
- Microsoft Learn: [Real-time mode in Azure Databricks](https://learn.microsoft.com/en-us/azure/databricks/structured-streaming/real-time)
- Microsoft Learn: [HDInsight on AKS, closed](https://learn.microsoft.com/en-us/previous-versions/azure/hdinsight-aks/overview)
- Apache Flink: [Functions with timers](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/process_function/)
- Apache Flink: [Savepoints](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/state/savepoints/)
- Apache Flink: [Windows in SQL](https://nightlies.apache.org/flink/flink-docs-release-2.4/docs/sql/reference/queries/window-tvf/)
- Apache Flink: [Downloads, with the versions that fit together](https://flink.apache.org/downloads/)
- Apache Spark: [Structured Streaming, overview](https://spark.apache.org/docs/latest/streaming/index.html)
- Apache Spark: [Triggers, and changes that a checkpoint allows](https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html)
