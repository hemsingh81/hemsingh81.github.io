---
title: Ch 8 · A kulfi in each hand
track: Streaming Data from Zero
date: 2026-12-29
summary: Build your first real streaming job in Azure, from the empty form to the alarm on a phone. Learn input, query and output, how to test before you start, where a job begins to read, and how to see that it's healthy. Told with a black screen, two melting kulfis, and a man who isn't allowed to touch the keyboard.
---

A rule that works on your computer is a good beginning. But a real job runs on a Sunday, too, when you aren't there. This page builds one, step by step, in Azure Stream Analytics. You'll see what it's made of, how you test it before anybody depends on it, and what happens when it stands still. And you'll write the one page that somebody else needs, so that you can take a day off.

## Learning objectives

After reading this page, you'll be able to:

- Name the three parts of a Stream Analytics job, and connect them without a password.
- Write a rule that gives one message, and not one every minute.
- Test the rule with small cases before the job runs.
- Choose where a job begins to read: now, at a time in the past, or where it stopped.
- See with four numbers if a job is healthy, and get a message if it isn't.
- Decide between *retry* and *drop* when one line doesn't fit.
- Write one page that helps somebody else to run your job.

## In short

A job reads a stream, applies a query to it, and writes the result somewhere. It never ends by itself.

1. **Input, query, output.** A job has only these three parts. Each one can be tested alone.
2. **The job has its own identity.** You give it rights, like a person. So there's no password in it.
3. **Test with cases that somebody knows by heart.** The best ones come from the person who knows the street.
4. **At the start, you choose from when.** A start in the past gives old results again.
5. **A running job isn't always a working job.** Look at the delay, and let it call you.
6. **One line that doesn't fit can stop everything after it.** Decide before that happens what should be done with it.
7. **You're finished when somebody else can run it.**

## Words you need

| Word | Simple meaning |
|---|---|
| Job | A query that keeps running |
| Input | Where the job reads from |
| Output | Where the job writes its results to |
| Managed identity | An identity card for a service, so that it needs no password |
| Role | What somebody with this card may do |
| Streaming unit (SU) | A piece of computing power and memory for a job |
| Output start time | The moment from which you want results |
| Watermark delay | How far the results are behind |
| Data conversion error | A value doesn't fit into its column |
| Error policy | What the job does with such a line: retry or drop |
| Runbook | A page that says what to do when something happens |

## Saturday, ten past nine: a black screen

It's Saturday, 6 June 2026. The carts go out at eleven. Kiran is standing under the stairs with a glass of tea, in front of an old computer. It's the second one, the one with the alarm program on it.

The screen is black. In the top corner, there's one word, and beside it, a small line is blinking.

> `login:`

Yesterday at half past nine in the evening, Rajesh needed a socket for his big fan. The new milk had to cool down quickly. There was a plug under the stairs, and he didn't know what it was for. He's very sorry. Nothing happened, because the carts were already at home.

Kiran has put the plug in again. The computer is running. But the program isn't.

She calls Rahul. He's on the bus, and there's no signal. So she types *kulfi*. Then she types *Rahul*. Then she types *please*.

At ten to ten, he comes in. He sits down, types three lines so quickly that she can't read them, and stands up again.

> **Rahul:** "It's running."
>
> **Kiran:** "What did you do?"
>
> **Rahul:** "I started it."
>
> **Kiran:** "And who starts it tomorrow?"

Tomorrow is Sunday. It's his first free day since April, and she wrote it into the calendar herself.

He looks at the old computer. Each program of the last four weeks is in his head. He's the only one who knows where they are, what they're called, and what they need. He was always a little proud of that.

> **Rahul:** "I'll build it again, in Azure. There's no plug there. I'll be quick."
>
> **Kiran:** "No. *I'll* build it. You tell me how."

She sits down at the keyboard.

> [!NOTE]
> In this story, a box is "too warm" above minus 10 degrees. This number was made up for this kulfi company. It isn't a rule for food.

## Three parts, and nothing more

It doesn't go well. She's only looking for the right button when Rahul already has his hand on the mouse. "Here. And then there." *Click, click.* She hasn't seen anything.

After the third time, Rajesh comes in from the kitchen. He looks at the two of them for a moment. Then he puts a kulfi into Rahul's left hand, and another one into his right hand.

> **Rajesh:** "Cardamom, and cardamom with a little salt. Tell me which one is better. But slowly."

Now Rahul has both hands full. He can only talk.

> **Kiran:** "So. What does the thing need?"

He has to think how to say it. It has three parts, he says. One where it reads, one where it thinks, and one where it writes.

```mermaid
flowchart LR
  E["Event Hubs"] --> J["Alarm job"]
  J --> T[("Alarm table")]
  J --> F["Send function"]
```

- **The input** is the log with the readings. It's in Event Hubs, and they set it up in chapter 2.
- **The query** is the rule. *Five warm readings in a row, and only one message.*
- **The output** is where the result goes. A job can have several of them. Here, it's a table where each alarm is written down, and a small function that sends it to the seller's phone.

Input, query, output. Kiran writes the three words on a sheet of paper. It's the first line of a page that will be hanging on the door in the evening. But she doesn't know that yet.

> [!NOTE]
> The names of the buttons on this page come from the Microsoft documentation of December 2026. The portal changes from time to time. The three parts stay.

## An empty job and its identity card

In the Azure portal, she looks for *Stream Analytics jobs* and clicks **Create**. The form is short:

| Field | What she takes | Why |
|---|---|---|
| Name | `cart-alarm` | It says what it does. *job1* doesn't help anybody on a Sunday |
| Region | The same one as Event Hubs | The readings don't have to travel far |
| Hosting environment | Cloud | The other one is for small computers close to the machines |
| Streaming units | 1 | It's the default. Forty readings a minute are very little |

After a minute, the job is there. It's empty, and it isn't running. Then she wants to connect it with the log.

> **Kiran:** "Which password do I put in?"
>
> **Rahul:** "None."
>
> **Kiran:** "None? And if anybody walks in?"

A password would have to be written down somewhere, he says. Then somebody copies it, and nobody ever changes it. So the job gets its own identity card instead. In Azure, that's a **managed identity**. The card belongs to this job, and it can't be lent to anybody.

But a card alone doesn't open a door. For each place, somebody has to say what the owner of this card may do there. That's a **role**:

| Place | Role for the job | It may |
|---|---|---|
| Event Hubs | Azure Event Hubs Data Receiver | Read, and not write |
| Azure SQL Database | A user in the database with the name of the job | Look at one table, and add lines to it |

The first role takes three clicks. For the database, somebody who may look after its users has to write three lines, once:

```sql
CREATE USER [cart-alarm] FROM EXTERNAL PROVIDER;
GRANT CONNECT TO [cart-alarm];
GRANT SELECT, INSERT ON OBJECT::alarms TO [cart-alarm];
```

*External provider* means that the database doesn't check a password. It asks Microsoft Entra, the office for identity cards in Azure. For that, the server needs an Entra admin, and it must let Azure services in.

She gives the job its first role and clicks on the button for the connection test. *No access.*

She checks everything again. It's all correct. Rahul would like to scratch his head, but he can't.

> **Rahul:** "You have to wait. It can take up to eight minutes until everybody knows about a new role."

So they drink tea. More exactly, Kiran drinks tea. Some milk is running over Rahul's left wrist. At the second try, it works.

> [!TIP]
> Give the job as little as possible: read *this* log, write into *this* table. If a role is new and the test fails, wait a few minutes before you change anything. Many people then change three things at once, and afterwards they don't know which one helped.

## Its own ribbon in the book

The input wants to know one more thing: the **consumer group**. It's the ribbon in the milk book from chapter 2. Each reader has its own one, and so each one knows how far it has read.

There's already one in the field, called `$Default`.

> **Kiran:** "I'll take that one."
>
> **Rahul:** "Mmh! *Mmh!*"

He's just tasting the one with salt. The old alarm program uses that ribbon. In one group, at most five readers can look at the same partition, and the sixth one gets an error. It's better if each job has a group of its own. She makes a new one and calls it `cart-alarm`, like the job.

Which stream does she take? There are two of them in Event Hubs: the raw readings, and the ones with a repaired time from chapter 3. She takes the second one. The input gets the name `readings_repaired`, and with this name, the query will find it.

Then she clicks on **Sample data**. The portal takes a few real events from the log and shows them:

| cart | temp | happened_at |
|---|---|---|
| 30 | -15.1 | 2026-06-05T15:29:00Z |
| 31 | -14.2 | 2026-06-05T15:29:00Z |

The `Z` means world time. In Jaipur, it's five and a half hours later, so it was 20:59. (On this page, all the other times are the ones in Jaipur.)

> **Kiran:** "31, that's Lata. That's her box, yesterday evening."

She's seen this list a hundred times on Rahul's screen. But now, she's fetched it herself.

## The rule, read aloud

In chapter 1, there was already a query for this rule. It used a window: every minute, look at the last five minutes. On the hot Sunday, it would have sent 396 messages about cart 17, one for each minute that the box was warm. Kiran remembers that very well.

What they want is the *moment* when it begins. The last five readings are warm, and the one before them was still cold. You've met the word for that in chapter 6: `LAG` looks back at an earlier event.

```sql
WITH steps AS (
  SELECT cart, temp, measured_at, happened_at,
    LAG(temp, 1) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t1,
    LAG(temp, 2) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t2,
    LAG(temp, 3) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t3,
    LAG(temp, 4) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t4,
    LAG(temp, 5) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t5
  FROM readings_repaired
)
SELECT cart, temp, happened_at
INTO alarms
FROM steps
WHERE temp > -10 AND t1 > -10 AND t2 > -10 AND t3 > -10 AND t4 > -10
  AND t5 <= -10
```

> **Kiran:** "And what's *t5*?"
>
> **Rahul:** "How warm it was five readings ago."
>
> **Kiran:** "So: now warm, and one, two, three, four, all warm. And before that, cold."

She's read the query aloud, and it was the rule. That's a good test for every query.

- `WITH steps` is a step in between. It puts the five earlier readings beside each reading.
- `PARTITION BY cart` means that each cart only looks at itself.
- `LIMIT DURATION` says how far back the job may look. It's required here, because the job has to keep these readings in its memory.
- `t5 <= -10` makes one message out of many. A minute later, `t5` is warm, too, and the rule is quiet.

One thing is missing, and you may have noticed it. There's no `TIMESTAMP BY`. After three chapters about the right time!

It's on purpose. Without it, the job takes the readings in the order in which they came in. For *how many warm minutes from two to three*, that would be wrong. But this rule doesn't ask about an hour. It only asks: *five in a row?* Each cart sends its readings in the right order, also after a gap under the bridge. So for this rule, the order is enough. There's no late limit to set, and no reading of Babu's is thrown away. The real time travels along in `happened_at`, and the function throws away news that's older than an hour, as agreed in chapter 3.

It has a small price. The ten minutes in `LIMIT DURATION` are now counted by the clock of arrival. After a longer gap, the job has forgotten the box, and a box that's still warm is reported once more. The same can happen if a sender sends its readings twice. For an alarm, one message too many is all right.

**First ask what your rule really needs: the time, or only the order.**

## Four boxes on paper

The query is ready. Rahul nods towards the button **Start job**.

> **Kiran:** "And how do we know that it's right?"
>
> **Rahul:** "We start it, and we look."
>
> **Kiran:** "With Raju's phone? With *Geeta's* phone?"

She takes the sheet of paper and turns it over. She's talked to forty sellers every day for years, and she knows how boxes behave. So she writes down four of them, one reading a minute, and beside each one, what she expects. She does that *before* anybody runs the query.

| The box | What happens | What Kiran expects |
|---|---|---|
| School is out | The lid is open for two minutes | No message |
| Raju's Sunday | It gets warm and stays warm | One message, at the fifth warm reading |
| Warm since the morning | It's never been cold | One message, at the fifth warm reading |
| Warm, cold, warm | Two times on one day | Two messages |

In the portal, you can test a query without starting the job. You take a few events from the log, or you upload a file of your own. Rahul turns the paper into a file. For that, he's allowed to put down one kulfi. Three boxes are right. And one isn't:

*Warm since the morning: no message.*

> **Rahul:** "That can't happen. In the morning, each box is cold."
>
> **Kiran:** "On Tuesday, Shyam forgot to plug his in at night. He came to me with a warm box at eleven in the morning."

He looks at the query for a long time. If a box is warm from the first reading on, there's no colder reading before that. `t5` is empty. And in SQL, a comparison with nothing is never true. **The alarm would have been silent exactly for the warmest box of all.**

His old program had always done it right. It just counts from zero to five. In the new language, it looked like the same rule. But it wasn't.

The answer is in chapter 6, and Rahul even wrote it himself, only four days ago. He'd just forgotten it. `LAG` has a third place. There, you write what it should take if there's no earlier reading:

```sql
LAG(temp, 5, -20.0) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t5
```

If there's nothing, act as if it had been cold. Now all four boxes are right.

> [!IMPORTANT]
> The test in the portal is quick, but it isn't the real world. It runs with a small part of the data and for one minute at most. Microsoft writes that a window of more than one minute gets no data there. `LAG` isn't a window, but we haven't tried it in Azure. Late events can't be tested there at all.
>
> There's one more difference. A file has no arrival time. So for this test, add `TIMESTAMP BY happened_at`, and take it away again afterwards. Then you've tested nearly the same query, but not exactly the same. That's why there's a second test further down, with the real log. For longer tests, there's also an extension for Visual Studio Code. It runs the query on your own computer.

## Test your own four boxes

Here's the same rule in Python, with Kiran's four boxes. Save it as `boxes.py`:

```python
FIRST = None             # what t[5] is when there's no reading yet

def alarms(temps):
    found = []
    for i in range(len(temps)):
        t = [temps[i - n] if i >= n else None for n in range(6)]    # t[0] is now, t[5] five before
        if t[5] is None:
            t[5] = FIRST
        if None not in t and min(t[:5]) > -10 and t[5] <= -10:      # five warm ones, and a cold one before
            found.append(i + 1)
    return found

boxes = [                # name, one reading a minute, and what Kiran expects
    ("School is out", [-16, -15, -8, -9, -13, -14, -15, -16], []),
    ("Raju's Sunday", [-12, -11, -9, -9, -8, -8, -7, -6], [7]),
    ("Warm since the morning", [-8, -8, -7, -7, -6, -6, -5, -5], [5]),
    ("Warm, cold, warm", [-11, -9, -9, -8, -8, -7, -12, -9, -9, -8, -8, -7], [6, 12]),
]
for name, temps, expected in boxes:
    found = alarms(temps)
    print("ok   " if found == expected else "WRONG", name, "- expected", expected, "- got", found)
```

Run it with `python3 boxes.py`. You get three times *ok*, and one *WRONG*:

| `FIRST` | School is out | Raju's Sunday | Warm since the morning | Warm, cold, warm |
|---|---|---|---|---|
| `None` | ok | ok | **WRONG**, no message | ok |
| `-20` | ok | ok | ok | ok |

Set `FIRST` to `-20`, and all four are right. With the whole hot Sunday from chapter 1, the rule gives one message: cart 17, at 14:24. That's the same as in the old program.

Now add a fifth box of your own. What about a box that's *exactly* minus 10 for ten minutes?

<details><summary>Show answer</summary>

It brings no message. The rule says *above* minus 10, and minus 10 isn't above it. Is that right? Only a person can decide it, and not the program. Ask such questions about every limit, because that's where two people often mean two different things.

</details>

No Python? The [lab for this chapter](#labs/lab-st-stream-analytics) runs in your browser.

## Where does an alarm go?

A Stream Analytics job can write to many places: databases, files, another Event Hub, a queue. But it can't send a message to a phone by itself. For that, it calls an **Azure Function**. It's a small program that only runs when somebody calls it.

- **The table** `alarms` gets one line for each alarm. It must already be there, and its columns must have the same names and types as in the query.
- **The function** gets the same alarms in small packets. It looks up the seller, sends the message, and answers with a 200. That means *I've got it*. If the answer doesn't come within 100 seconds, the job sends the packet again.

You know what that means from chapter 6: **an alarm can come twice.** The job itself counts each event once. But if it isn't sure that the result has arrived, it writes it again. So each alarm gets a name, made of the cart and `measured_at`, as in chapter 6. In the table, this name may only be there once:

```sql
CREATE TABLE alarms (
  alarm_id    nvarchar(60) PRIMARY KEY WITH (IGNORE_DUP_KEY = ON),
  cart        int,
  temp        float,
  happened_at datetime2
)
```

The query makes this name itself. It gets two more lines, one for the name, and one that turns the time from a text into a time:

```sql
SELECT
  CONCAT(CAST(cart AS nvarchar(max)), '-', measured_at) AS alarm_id,
  cart, temp,
  TRY_CAST(happened_at AS datetime) AS happened_at
INTO alarms
FROM steps
```

`TRY_CAST` gives an empty field if a text isn't a time. With `CAST`, one bad time would stop the whole job.

If the same alarm comes a second time, the database quietly ignores it. The function looks at the same name before it sends anything. There's one exception to the rule about passwords: to call the function, the job still needs a key.

For two outputs, the query has two `SELECT` at the end, one with `INTO alarms`, and one with `INTO send`.

<details><summary>Show the whole query</summary>

```sql
WITH steps AS (
  SELECT cart, temp, measured_at, happened_at,
    LAG(temp, 1) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t1,
    LAG(temp, 2) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t2,
    LAG(temp, 3) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t3,
    LAG(temp, 4) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t4,
    LAG(temp, 5, -20.0) OVER (PARTITION BY cart LIMIT DURATION(minute, 10)) AS t5
  FROM readings_repaired
),
found AS (
  SELECT
    CONCAT(CAST(cart AS nvarchar(max)), '-', measured_at) AS alarm_id,
    cart, temp,
    TRY_CAST(happened_at AS datetime) AS happened_at
  FROM steps
  WHERE temp > -10 AND t1 > -10 AND t2 > -10 AND t3 > -10 AND t4 > -10
    AND t5 <= -10
)
SELECT alarm_id, cart, temp, happened_at INTO alarms FROM found
SELECT alarm_id, cart, temp, happened_at INTO send FROM found
```

</details>

In the menu of the job, there's one more setting, **Error policy**. It counts for all the outputs together. You can choose between two words: *Retry* and *Drop*.

> **Kiran:** "What's that?"
>
> **Rahul:** "What it does if it can't write a line. Leave it on *Retry*. Then nothing gets lost."

She writes it on the back of the paper: *Retry = it tries again until it works.* She thinks for a moment.

> **Kiran:** "And if it never works?"

But Rajesh has just come in with the next pair, the same two with less sugar. Rahul's right hand is still dripping from the last one. He doesn't answer.

She puts a small question mark behind the line. Remember it.

## From when should it read?

It's half past twelve. The carts have been outside for an hour and a half, and the old program is looking after them. Kiran clicks on **Start job**. Another question comes: the **output start time**.

| Choice | It gives results | When it's right |
|---|---|---|
| Now | From this moment on | A new job, and the past isn't important |
| Custom | From a time that you choose, also in the past | You want to calculate something again, and the log still has the readings |
| When last stopped | From where it stopped | After a break, so that nothing is missing |

The job looks a bit further back by itself if it needs to. For its first result at half past twelve, it also reads the minutes before that.

> **Kiran:** "From eleven. Then we can compare it with the old one."
>
> **Rahul:** "Good. But then the alarms of the last hour ring again. On the phones, all at once."

She takes her hand off the mouse.

In chapter 2, that happened to them once, with alarms that were three days old. So for today, the job gets **only the table** as its output, and not the function. It calculates, and it writes, and it calls nobody. The old program rings the phones, as always. Two programs do the same work side by side, and only one of them is allowed to speak. That's called a **shadow run**.

A few minutes later, the job is running. Three lines come into the table at once, from 11:04, 11:52 and 12:16. It's exactly what the old program had found. And look at the first one: *cart 36, 11:04*. It's a box that was warm since the morning. Kiran laughs.

> **Rahul:** "That can't happen, I said."
>
> **Kiran:** "I told you that it happens."

They let both programs run until nine in the evening. The old one has five alarms on this day, and the new one has five. They're the same carts and the same minutes.

## Is it running, or is it working?

At the top of the page, it says **Running**, in green. Rahul is satisfied. Kiran isn't.

> **Kiran:** "On Thursday, the message to Shyam said *sent*."

She's right. *Sent* isn't *read*, and *running* isn't *working*. The green word only says that the job is switched on. It doesn't say if anything comes out. For that, there are numbers, and four of them are enough for the beginning:

| Number | The question | When you should look |
|---|---|---|
| Input Events | Does anything come in? | It's zero, although the carts are outside |
| Watermark Delay | How far are the results behind? | It grows and grows |
| Data Conversion Errors | Does a line not fit into the output? | Each time that it isn't zero |
| SU (Memory) % Utilization | Is there enough memory? | Above 80 percent for some time |

The second one is the most important one. If the job stands still for any reason, the watermark delay grows, one minute each minute. It's like the queue in front of a counter. You don't have to know *why* it's getting longer. You only have to see it.

But who looks at four numbers on a Sunday? Nobody should have to. She sets up an **alert**, and then the number calls her:

- *Watermark Delay above five minutes*: send a message to Kiran's phone.
- *Input Events is zero for ten minutes, while the carts are outside*: the same. It's the thing that doesn't come, from chapter 7.
- *The job has failed*: the same.
- *Data Conversion Errors above zero*: an e-mail to Rahul. It can wait until Monday, he thinks.

An alert has two parts: a rule, and a list of the people who get the message. In Azure, this list is called an **action group**. It can send e-mails and text messages, and it can also call somebody.

Then Rahul remembers something. The numbers say *how many* lines were wrong, and not *which ones*. For that, there are the **resource logs**, and they're switched off at first. Kiran switches them on. It costs a little, and it's like a lamp in the cellar. You need it before it's dark.

> [!TIP]
> How strong must the job be? The picture below shows the simulation of a larger job. For forty carts, a smaller size than 1 is probably enough. Look at the memory number for a week, and then decide.

**Stream Analytics.** Job simulation with a slider for streaming units.

<img src="shots/stream-analytics-units.webp" width="1263" height="809" loading="lazy" alt="Stream Analytics: Job simulation with a slider for streaming units.">

- **Streaming Units**: compute power of the job, and its price.
- **Partition IDs**: each node handles its own part of input.
- **Parallel job**: partitions work side by side, so it scales.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/stream-analytics/media/job-diagram-simulator/job-diagram-simulator-adjust-su.png">source</a>, 2022, made smaller. The portal changes over time.</p>

You pay for the streaming units as long as the job is running, also at night, when no cart is outside. So stop a job that's only for trying something out. This one keeps running. If somebody had to start it each morning, they'd forget it one day.

## One page on the door

At ten past nine, the carts are at home. The query and the outputs can't be changed while a job is running. So they stop it, add the function as a second output, and start it again with *When last stopped*. The alarms of the day don't come again, because the job goes on where it stopped.

From tomorrow on, it rings the phones. The old alarm program is switched off, and Rahul pulls out the plug himself. (The program that waits for the answers of the sellers has moved to the other computer. It's the next one on his list.)

> **Rahul:** "Good. If anything happens tomorrow, just call me."
>
> **Kiran:** "No."

She turns the paper over once more and writes it out neatly. She doesn't ask what the job *is*. She only asks what *she* has to do. When she doesn't understand something, she doesn't write it down before he's explained it in other words. Twice, he has to begin again.

It takes them an hour, and that's longer than the whole query. In the end, there's one page:

| | If the phone says that the job is standing still |
|---|---|
| 1 | Open `cart-alarm`. What does it say at the top? *Stopped* or *Failed*: **Start**, *When last stopped*. *Degraded*: wait five minutes, it often repairs itself. |
| 2 | Look at Data Conversion Errors. Not zero? Look into the log. Which cart, and which word? |
| 3 | Look at Input Events. Zero, although the carts are outside? No readings are coming in. Call Rahul. |
| 4 | To change something: **Stop**, change it, **Start**, *When last stopped*. It takes a few minutes. |
| 5 | As long as it's standing still, write to all the sellers: *Look into your box yourselves.* |

Such a page is called a **runbook**. A good one is short, and somebody who didn't build the job has written it. **What the builder writes, the builder understands.**

Above the table, there are the three words from this morning: *input, query, output*, and beside them, in her own words, *it reads, it thinks, it writes*. At the very bottom, there's the line about *Retry*, with the small question mark.

She hangs the page on the door under the stairs, where the black screen was.

## Sunday: it stands still

Sunday, 7 June. It's the wedding season, and at the bus station, there are more people than ever. Raju can't manage it alone. So his brother comes at one o'clock and helps him with a spare cart. Kiran sets up the sender for it herself. It needs a number, and it's standing right beside cart 17. So she types *17B*.

> **Kiran:** "B for brother."

At 14:19, one of her phones makes a sound. It isn't a seller. *cart-alarm: Watermark Delay above five minutes.*

She opens the job. *Running*, in green. She looks at the page on the door. Line 1 doesn't help. Line 2: Data Conversion Errors isn't zero. It's forty, and while she's looking, it's forty-one.

First, she does line 5. She writes to all the sellers at once. A minute later, Geeta calls.

> **Geeta:** "I've just put ice in. My *hand* noticed it! Why didn't your machine say anything?"

Then she looks into the log. She doesn't understand most of it. Two things are clear: the word `cart`, and behind it, `17B`.

It's as if somebody had said her own words back to her. The number of a cart isn't a number any more. In the table, there's a column for whole numbers, `int`. And *17B* isn't one.

```mermaid
sequenceDiagram
  participant J as Alarm job
  participant T as Alarm table
  participant F as Send function
  J->>T: 14:10, cart 17B is warm
  T-->>J: 17B is not a number
  J->>T: 14:10, cart 17B, once more
  T-->>J: 17B is not a number
  J->>F: 14:41, cart 8 is warm
```

At 14:10, the spare cart got too warm. The job wanted to write the line into the table, and the table said no. *Retry* means: try again. That's what it did, again and again. Geeta's alarm was waiting behind it and didn't get through. The function on the other side didn't get anything either, because both outputs get their data from the same input. **One single line was standing in the door, and everybody else was waiting behind it.**

She looks at the bottom of the page. *Retry = it tries again until it works.* And behind it, there's the question mark.

If it never works, it waits forever.

## Retry or drop?

She doesn't call Rahul. She does line 4. *Stop.* Then she opens the error policy, and she takes the other word, *Drop*. The job throws away a line that doesn't fit, and it goes on. *Start*, *When last stopped*.

What about cart 17B? The table throws its line away. The function gets this alarm, but there's no 17B in the list of the sellers. So it doesn't know whom to call. And now Kiran understands something else: her message to all the sellers didn't reach Raju's brother either. He isn't on any list.

She calls Raju. In the spare cart, the top layer is soft already. Twelve kulfis go into the bin, and the ice goes in. Then she gives the cart a new number, 41, in the sender and in the list of the sellers.

At 14:41, the job is running again. The first thing that comes out is Geeta's alarm. It wasn't lost. It had only been waiting.

Which word is right? Look at what happens if a line is missing, and what happens if everything is waiting:

| | Retry | Drop |
|---|---|---|
| A line doesn't fit | The job waits, and everything behind it waits, too | This line is lost, and all the others get through |
| Good for | Payments and invoices. No line may be missing. Even better: the query sends lines that don't fit to a second output | Alarms. An alarm that's an hour old doesn't help anybody |
| You also need | An alert on the delay, and somebody who can repair it quickly | An alert on the conversion errors, or nobody notices the hole |

If the database is only busy or away for a short time, the job tries again in both cases. The setting is only about lines that will *never* fit.

The deciding question isn't technical: **is it worse if one is missing, or if all of them are late?** Rahul had answered it with "nothing gets lost". That sounds good. But for an alarm, it was the wrong answer.

On Monday, they repair the real reason, too. The column `cart` becomes a text. It looks like a number, but you never calculate with it. You don't add cart 8 to cart 23. The same goes for phone numbers, postcodes and customer numbers. **What you don't calculate with is a text.** And the alert for conversion errors goes to Kiran's phone now.

## Why not the old program, only without a plug?

You could also put Rahul's Python program on a server in the cloud. The rule would be the same, and he wouldn't have to learn anything new. Look at who does which work then:

| | Your own program on a server | Azure Functions on the log | Stream Analytics |
|---|---|---|---|
| The rule | Any code | Any code, a few events at a time | SQL |
| Remember the last five readings | You build it, and you save it | You keep it in a database | It's part of the service |
| Go on after a break | You save the place in the log | It saves the place, but not your memory | It reads back what it needs |
| Windows, late events, joins | You build them | You build them | They're there |
| Updates of the computer | You | Azure | Azure |
| Somebody else can read it | If they know Python | If they know the code | If they know SQL |

The deciding line is the second one. **As soon as a rule has to remember something, you want somebody else to look after the memory.** For a rule without a memory, like *each reading above zero*, a function is enough. For a rule that SQL can't express, or with very much state, there are other tools. That's chapter 10.

Then there's one more question that Azure can't answer for you: who can help on a Sunday? Kiran can read the query aloud. She can't do that with three lines that somebody types very fast.

## The job as a file

They clicked everything together today, and for learning, that's right. But a click leaves no trace. If somebody changes the limit from minus 10 to minus 9 next week, who sees it?

So on Monday, Rahul makes files out of the job. The extension for Visual Studio Code can fetch a job from Azure and save it as a small project: the query, the inputs, the outputs and the settings. He puts it into Git, where each change has a name and a date. From there, the job can be built again, for example with Bicep, and the four boxes can run as an automatic test before each change.

Kiran's page is for people, and the files are for machines. You need both.

The queries on this page were checked with the Microsoft documentation. They weren't run in Azure. The rule itself was run in Python, with the four boxes and with the hot Sunday.

## Production checklist: before somebody else runs it

- The name of the job says what it does.
- The job has a managed identity, and only the roles that it needs.
- It has a consumer group of its own.
- You know if your rule needs the time or only the order.
- The test cases were written by somebody who knows the real world, and with the expected result, before the test.
- One of the cases is "there was nothing before".
- The first run writes into a table, beside the old program, and calls nobody.
- You know which start time you choose, and what comes a second time then.
- Each result has a name, and it can come twice without harm.
- *Retry* or *Drop* was decided on purpose, for each job.
- An alert goes out if nothing comes in, if the delay grows, if the job fails, and if lines don't fit.
- The logs are switched on.
- Somebody who didn't build it has written the runbook, and has used it once.

## Interview corner

"Tell me about a streaming job that you've brought into production." Many candidates talk about the query for ten minutes. Talk about the first Sunday, too.

**1. What are the parts of a Stream Analytics job, and how does it get access to its sources?**

<details><summary>Show answer</summary>

It has inputs, a query and outputs. The inputs are streams like Event Hubs, IoT Hub or Blob Storage, and also reference data. The query is SQL with windows and time. The outputs are, for example, a database, a data lake, another event hub or a function. For access, I use a managed identity with the smallest role, such as Event Hubs Data Receiver on this one hub. So there's no key that could be copied. Where an output only supports a key, I keep it in one place and change it from time to time.

</details>

**2. You have to replace an alarm program that's running. How do you do it without a risk?**

<details><summary>Show answer</summary>

I first test the query with a few small cases where I know the result. Then I let the new job run beside the old one, with its own consumer group, and it only writes into a table. I compare both for at least one full day, and I look at each difference. After that, I connect the real output and switch off the old one. I keep the old one ready for some days, so I can go back. If something is missing, I replay it from the log, as long as the events are still there.

</details>

**3. What do the three start options of a job mean?**

<details><summary>Show answer</summary>

*Now* gives results from this moment on. *Custom* begins at a time that I choose, so I can calculate the past again, as far as the log still has the events. *When last stopped* goes on from the last output, so nothing is missing. For windows and `LAG`, the job reads some older events by itself. After a restart, some results can come twice, so the output must be able to handle that.

</details>

**4. The job says "Running", but the table gets no new rows. What do you do?**

<details><summary>Show answer</summary>

I go from the left to the right. Are input events coming in? If they aren't, it's the source or the access. If they are, I look at the watermark delay. If it grows, the job is stuck or too small. Then I check the conversion errors and the memory. A line that doesn't fit into the output can block everything behind it if the error policy is *Retry*. The resource logs show the column and a part of the value. If everything looks fine, perhaps the query just finds nothing, so I test it with a sample.

</details>

**5. Retry or drop: how do you decide?**

<details><summary>Show answer</summary>

I ask what's worse: one missing row, or a late stream. For invoices, I choose *Retry*, with an alert on the delay, because no row may be missing. For alarms or live numbers, I choose *Drop*, with an alert on conversion errors, so that somebody sees the hole. In both cases, I prevent it earlier: the query converts the types itself, for example with `TRY_CAST`, and rows that don't fit go to a second output for checking.

</details>

**6. Can Stream Analytics write each row exactly once?**

<details><summary>Show answer</summary>

Inside the job, each event is counted once. But a result can be written again, for example after a restart or when the connection breaks. So the delivery is at least once. With Azure SQL, a natural key and a unique constraint, the second copy is skipped, so the row is there exactly once. A function has to check the key itself.

</details>

## Check your understanding

**1. A new job reads from the consumer group `$Default`, and so do some other programs. What can happen?**

<details><summary>Show answer</summary>

At most five readers of one group can read the same partition at the same time. If one more comes, somebody gets an error, and perhaps it isn't the new one. Each job should have its own group.

</details>

**2. You stop a job at noon, and you start it again at two o'clock with "Now". What's missing?**

<details><summary>Show answer</summary>

The results from noon until two are missing. The events are still in the log, but the job gives no results for them. With *When last stopped*, it would have gone on at noon.

</details>

**3. A query looks at the reading before with `LAG`. What does it see at the very first reading of a new cart?**

<details><summary>Show answer</summary>

It sees nothing, `NULL`, if you didn't give it a default value. A comparison with `NULL` is never true. So decide what the first reading should mean, and test it.

</details>

**4. A web shop writes orders into a table. The column for the postcode is a number. What will happen one day?**

<details><summary>Show answer</summary>

One day, there'll be an order from a country with letters in the postcode. With *Retry*, no order gets into the table any more. With *Drop*, this one order is missing. And even before that, numbers lose a zero at the beginning. A postcode is a text.

</details>

## Key takeaways

Sunday, four o'clock. Rahul is standing at the big fair behind the old fort. His sister has gone to look for tea, and she's left her twins with him. They're five years old. One of them is pulling at his left hand, because of the elephants. The other one is pulling at his right hand, because of the big wheel.

His phone is in his pocket. It made a sound at twenty past two, and again twenty minutes later, and once more right after that. He knows it's Kiran. He knows that something's standing still, and that he's the only one who can start it.

But he's got both hands full. If he lets go of one of them, he'll be looking for a child among a thousand people. So he goes to the elephants, and then to the big wheel, and then to the elephants again.

At a quarter past four, his sister comes back. He finally has a hand free. There are three messages:

> **Kiran, 14:20:** "It's standing still. Don't come."
>
> **Kiran, 14:41:** "It's running again. Don't call."
>
> **Kiran, 14:42:** "Is the big wheel nice?"

There's also an e-mail, from thirteen minutes past two. *Data Conversion Errors above zero.* It had known the reason before everybody else. But at a fair, nobody reads e-mails.

At the very end, there's a photo. It's the page on the door. At the very bottom, she's crossed out the question mark, and she's written a new line behind it, in her round handwriting: *If it never works, it waits forever. So take Drop.*

He reads it twice. It had gone wrong, and it was all right again, and nobody had needed him. For a moment, he doesn't know if he should be sad about that.

Then somebody pulls at his left hand. It's sticky.

> **The left twin:** "You're not looking!"

He puts the phone away, and he looks.

- A job has three parts: input, query, output. Test each one alone.
- Give the job an identity and small roles. Then there's no password to lose.
- Ask if your rule needs the time or only the order.
- Write the expected result down before you test. One case is always "there was nothing before".
- Let the new job run in the shadow of the old one, and let it call nobody.
- *Running* isn't *working*. Watch the delay, and let it call you.
- One line that doesn't fit can stop all the others. Choose *Retry* or *Drop* on purpose.
- What you don't calculate with is a text.
- Your work is finished when you can put your phone away.

On Monday, Rajesh is standing in the office door, with a letter in his hand. It's from a man with four shops. He wants to sell their kulfi, and he only has one question: *how many do you have, right now?* Rahul knows where that number is. It's in the database of the orders, and this database doesn't send anything to anybody. It just gets changed, hundreds of times a day, without a sound. How do you make a stream out of that? That's chapter 9.

And with salt, by the way. The one with a little salt was better.

## Next steps

- Practise now, in the browser: [The oven that calls the baker](#labs/lab-st-stream-analytics). You build a small job with a memory, a stubborn line and a new start, and the page checks it.
- Read again how two streams meet: [Ch 7 · The phone that rang at a wedding](#st-joins).
- Read again why each reader has its own ribbon: [Ch 2 · Ninety minutes that nobody can read](#st-log).

## Sources

- Microsoft Learn: [Create a Stream Analytics job in the portal](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-quick-create-portal)
- Microsoft Learn: [Event Hubs as an input, consumer groups](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-define-inputs)
- Microsoft Learn: [Managed identity for Event Hubs](https://learn.microsoft.com/en-us/azure/stream-analytics/event-hubs-managed-identity)
- Microsoft Learn: [Managed identity for Azure SQL Database](https://learn.microsoft.com/en-us/azure/stream-analytics/sql-database-output-managed-identity)
- Microsoft Learn: [Test a query in the portal, with its limits](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-test-query)
- Microsoft Learn: [LAG, with a default value](https://learn.microsoft.com/en-us/stream-analytics-query/lag-azure-stream-analytics)
- Microsoft Learn: [Start a job: now, custom, when last stopped](https://learn.microsoft.com/en-us/azure/stream-analytics/start-job)
- Microsoft Learn: [Output error policy: retry or drop](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-output-error-policy)
- Microsoft Learn: [Azure Functions as an output](https://learn.microsoft.com/en-us/azure/stream-analytics/azure-functions-output)
- Microsoft Learn: [The metrics of a job](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-job-metrics)
- Microsoft Learn: [What a job guarantees when it writes](https://learn.microsoft.com/en-us/stream-analytics-query/event-delivery-guarantees-azure-stream-analytics)
