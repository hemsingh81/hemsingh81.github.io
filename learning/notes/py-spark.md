---
title: Ch 11 · The last of two hundred
track: Python for Data, from Zero
date: 2026-12-31
summary: Some tables don't fit on one computer, or they already live on many. Learn how Spark shares out the work, why a join can hang for hours at 199 of 200, and what to do about it. A box that says peep is waiting for the answer.
---

With Spark, many computers work on one table. The commands look nearly like pandas, so you'll read them quickly. What's new is what happens behind them: the work is cut into pieces, the rows travel between the computers, and sometimes, one piece gets nearly everything. After this page, you can write a small Spark program, and you know where to look when it hangs.

## Learning objectives

After reading this page, you'll be able to:

- Explain what the driver, the workers and the partitions do.
- Write in PySpark what you already know from pandas: filter, new columns, groups and joins.
- Say why nothing happens until you ask for a result.
- Explain what a shuffle is, and why it costs so much.
- Find out why one task never ends, and repair it without losing rows.
- Decide if a job needs Spark at all.

## In short

| You want to | In code |
|---|---|
| Read a folder of files | `spark.read.parquet("tickets/*.parquet")` |
| Keep some rows | `tickets.filter(F.col("price") > 400)` |
| Add a column | `tickets.withColumn("far", F.col("price") > 400)` |
| Count for each group | `tickets.groupBy("line").agg(F.count("line").alias("people"))` |
| Join a big table with a small one | `big.join(F.broadcast(small), on="line")` |
| Find the rows that have no partner | `things.join(result, on=["room", "number"], how="left_anti")` |
| Look at a few rows | `tickets.limit(5).show()` |
| Ask in SQL | `spark.sql("select ... from tickets")` |

You'll need `merge` from [Ch 6 · Nine people for one umbrella](#py-merge), and Parquet files from [Ch 10 · Forty minutes for one question](#py-big).

## Words you need

| Word | Simple meaning |
|---|---|
| Cluster | A group of computers that work together like one |
| Driver | The computer that runs your program, makes the plan, and shares out the work |
| Worker | A computer that does the work. The program on it that does your tasks is called an **executor** |
| Partition | A piece of the table. Each piece is worked on alone |
| Task | The work for one piece. It runs on one core of one worker |
| Shuffle | The rows travel between the computers, so that rows with the same key come together |
| Key | The column (or columns) that decides which rows belong together |
| Skew | One key has far more rows than the others, so one task gets far more work |
| Broadcast | A small table is sent to every worker, so that the big table doesn't have to travel |
| Action | A command that wants a result, for example `show()`. Only then does the work begin |

## The box that says peep

It's Monday, 24 August 2026, ten to six in the evening. The village bus V12 comes into the yard, and the driver puts a cardboard box on Suresh's counter. It's brown, it has holes in it, and somebody has tied it up with wool.

> **Suresh:** "What's in it?"

The box says: "Peep."

Suresh lifts the lid a little. In the box, there are small yellow chickens, and all of them are looking at him.

> **Suresh:** "Who left them on the bus?"
>
> **Driver:** "Seventy people today, or eighty. Up and down, all day long. It was under the last bench."

Then he's gone. It was his last round, and he wants to go home. V12 stays in the yard until tomorrow. Suresh has kept umbrellas for eleven years, and slippers, and a cello. Nothing on his shelf has ever needed him before. He calls Gopal, because Gopal comes from the country.

> **Gopal:** "They need water, a bit of rice, and it has to be warm. All night."

Warm? Suresh looks at his shelf. There's a thing without an owner, and it's been there for five weeks. It's Kiran's orange light bulb from Ajmer. He screws it into the lamp on his table and pulls the lamp down over the box. The peeping gets quieter.

When Nisha comes in at six, the whole room is orange.

> **Nisha:** "What's that?"
>
> **Suresh:** "Number 21551. And it can't wait until somebody asks for it."

Tonight is a good night for that, because tonight, the new list runs for the first time. Last week, the head office said yes to one list for all 38 rooms. And somebody there had a new idea for it. Until now, people have asked for their things. Now the thing will look for its person.

It works like this. Every ticket has a trip, a seat, and the town where the person gets out. And for every thing, the rooms write down on which trip and under which seat it was lying. Put the two together, and you know in which town you have to ask. There are no names on the tickets, and nobody needs them. The list goes to the right town, and there, somebody puts it up at the bus stand.

> **Suresh:** "So tomorrow morning, there's a list, and it says: the owner of the box got out in this place?"
>
> **Nisha:** "At six o'clock. Rahul has promised it."

## Too much for one computer

Rahul works with data at the head office, and he's the one who looks after the cluster. He's never been in a lost property room. He's on the telephone, and he speaks very quickly:

> **Rahul:** "So, tickets: 30,000 a day, and all of them from the last three years are here. That's 33 million. And then the routes, that's the best part! Five hundred buses, and each of them sends its position every second. That's 35 million rows a day, nearly thirteen billion in a year. Tonight, the list only needs the tickets. But next month, we want the routes, too."
>
> **Nisha:** "Why three years?"
>
> **Rahul:** "Because 19,000 things are still lying in the 38 rooms, and nobody has fetched them. They all get a second chance."
>
> **Suresh:** "And on which computer is that?"
>
> **Rahul:** "On twenty."

That's a **cluster**: many computers that work together like one. The program that shares out the work between them is **Apache Spark**, and you talk to it from Python with **PySpark**. One computer is the **driver**. Your program runs there. It makes the plan, but it doesn't touch the rows. The **workers** do that. Each of them takes a piece of the table, a **partition**, and works on it alone. The work for one piece is a **task**.

```mermaid
flowchart TB
  A[Your program] --> B[Driver: makes the plan]
  B --> C[Worker 1]
  B --> D[Worker 2]
  B --> E[Worker 20]
  F[Files with the tickets] --> C
  F --> D
  F --> E
```

> **Suresh:** "Like when we moved the shelves. I stood at the door and told everybody what to carry."
>
> **Nisha:** "And did you carry anything?"
>
> **Suresh:** "I had the list."

That's the driver. Remember it, because later in this chapter, somebody will want to put all the shelves into the arms of the man with the list.

The files on the cluster are the same Parquet files that you know from the last chapter. Three workers can read three files at the same time, or even three parts of one large file. That's the whole reason for a cluster: the pieces don't wait for each other.

## The same questions in other words

Nisha wants to try it out before the big run at eight. At seven, when the last tickets of the day are typed in, Rahul sends her a small copy with the last eight days. For this, she doesn't need a cluster. DuckDB from the last chapter understands the commands of Spark, too:

```python
from duckdb.experimental.spark.sql import SparkSession, functions as F

spark = SparkSession.builder.getOrCreate()

tickets = spark.read.parquet("tickets/*.parquet")
things = spark.read.parquet("things.parquet")

print(f"{tickets.count():,} tickets, {things.count():,} things")
tickets.printSchema()
tickets.orderBy("trip", "seat", ascending=False).limit(3).show()
```

```text
240,957 tickets, 1,900 things
root
 |-- day: date (nullable = true)
 |-- line: string (nullable = true)
 |-- trip: bigint (nullable = true)
 |-- seat: bigint (nullable = true)
 |-- price: bigint (nullable = true)
 |-- got_out: string (nullable = true)
┌────────────┬─────────┬───────┬───────┬───────┬─────────┐
│    day     │  line   │ trip  │ seat  │ price │ got_out │
│    date    │ varchar │ int64 │ int64 │ int64 │ varchar │
├────────────┼─────────┼───────┼───────┼───────┼─────────┤
│ 2026-08-24 │ 9       │  3600 │    52 │   300 │ Jalore  │
│ 2026-08-24 │ 9       │  3600 │    51 │   390 │ Tonk    │
│ 2026-08-24 │ 9       │  3600 │    50 │   200 │ Dausa   │
└────────────┴─────────┴───────┴───────┴───────┴─────────┘
```

On a real cluster, the files have to lie where all the workers can read them. And in the Spark code, only the first line is different: `from pyspark.sql import SparkSession, functions as F`. In a notebook of Fabric or Databricks, `spark` is even there already, and you don't have to make it.

**So what are you running here?** The commands are Spark's, but behind them, DuckDB does the work, on one computer: yours. That's good for learning the words. It isn't a cluster, and it doesn't know all the commands. DuckDB calls this part *experimental*. It only gets repairs now, and one day, it'll be retired. So use it for practice, not for work. The tables also look a bit different in real Spark. The code of this page hasn't been run on a real cluster. Where a cluster behaves in another way, the text tells you.

Now the questions. What's come into the room in Jaipur today?

```python
(things
 .filter((F.col("room") == "Jaipur") & (F.col("day") == "2026-08-24"))
 .select("number", "what", "colour", "line")
 .orderBy("number")
 .show())
```

```text
┌────────┬────────────────┬─────────┬─────────┐
│ number │      what      │ colour  │  line   │
│ int64  │    varchar     │ varchar │ varchar │
├────────┼────────────────┼─────────┼─────────┤
│  21538 │ jacket         │ red     │ 79      │
│  21539 │ slipper        │ brown   │ 52      │
│  21540 │ umbrella       │ red     │ 28      │
│  21541 │ cap            │ white   │ 28      │
│  21542 │ scarf          │ brown   │ 81      │
│  21543 │ slipper        │ grey    │ 9       │
│  21544 │ shawl          │ red     │ 45      │
│  21545 │ cap            │ green   │ 57      │
│  21546 │ bag            │ grey    │ 60      │
│  21547 │ slipper        │ black   │ 60      │
│  21548 │ keys           │ white   │ 53      │
│  21549 │ phone          │ black   │ 54      │
│  21550 │ keys           │ white   │ V20     │
│  21551 │ box with holes │ brown   │ V12     │
└────────┴────────────────┴─────────┴─────────┘
  14 rows                           4 columns
```

Suresh reads it like an old newspaper.

> **Suresh:** "That's a mask. With brackets and `&`. Only the names are different."

He's right. `F` is the box with the tools for columns, and `F.col("room")` means: the column `room`. Here's the rest of the small dictionary:

| pandas | PySpark |
|---|---|
| `t[t["trip"] > 0]` | `t.filter(F.col("trip") > 0)` |
| `t[["room", "what"]]` | `t.select("room", "what")` |
| `t["far"] = t["price"] > 400` | `t = t.withColumn("far", F.col("price") > 400)` |
| `t.sort_values("price", ascending=False)` | `t.orderBy(F.col("price").desc())` |
| `t.groupby("line").size()` | `t.groupBy("line").count()` |
| `a.merge(b, on="line", how="left")` | `a.join(b, on="line", how="left")` |
| `t["got_out"].isna()` | `F.col("got_out").isNull()` |
| `t.head(3)` | `t.limit(3).show()` |

And here's a question with groups. In which towns did most people get out, and what did they pay on average?

```python
(tickets
 .filter(F.col("got_out").isNotNull())
 .groupBy("got_out")
 .agg(F.count("line").alias("people"), F.round(F.avg("price")).alias("average_price"))
 .orderBy(F.col("people").desc())
 .limit(4)
 .show())
```

```text
┌────────────┬────────┬───────────────┐
│  got_out   │ people │ average_price │
│  varchar   │ int64  │    double     │
├────────────┼────────┼───────────────┤
│ Kota       │   4731 │         214.0 │
│ Ganganagar │   4701 │         183.0 │
│ Jhunjhunu  │   4587 │         193.0 │
│ Banswara   │   4586 │         250.0 │
└────────────┴────────┴───────────────┘
```

Four things are different from pandas, and they surprise everybody once:

- **You never change a table.** `withColumn` gives you a new one, and the old one stays as it was. So write `tickets = tickets.withColumn(...)`, or go on with a new name.
- **There's no index, and there's no order.** The rows lie on twenty computers, and nobody knows which one is "the first". If you want an order, say it with `orderBy`.
- **`count("line")` counts the rows in which `line` isn't empty.** That's the same rule as in SQL.
- **An empty key gets its own group.** pandas leaves it out. That's why there's a `filter` with `isNotNull()` in the example.

And if you'd rather speak SQL, Spark speaks it, too. You'll see it further down.

## First the plan, then the work

Suresh types one line more than he needs, presses Enter, and is proud:

> **Suresh:** "Finished! That was quick."
>
> **Nisha:** "It hasn't done anything yet."

```python
from time import perf_counter

start = perf_counter()
plan = (tickets
        .filter(F.col("trip") > 0)
        .groupBy("line")
        .agg(F.count("line").alias("people")))
print(f"{perf_counter() - start:.4f} seconds for the plan")

start = perf_counter()
bus_lines = plan.collect()
print(f"{perf_counter() - start:.4f} seconds for the work")
print(len(bus_lines), "bus lines, for example", bus_lines[0])
```

```text
0.0028 seconds for the plan
0.0131 seconds for the work
90 bus lines, for example Row(line='19', people=2075)
```

`collect()` gives you a list of rows. `bus_lines[0]` is the first one, and `bus_lines[0][1]` is the second value in it, here the number of people.

The rest you know from Polars. Spark is **lazy**. There are two kinds of commands:

- A **transformation** describes a step: `filter`, `select`, `withColumn`, `join`, `groupBy` with `agg`. Spark only writes it into the plan.
- An **action** wants a result: `show`, `count`, `collect`, or writing a file. Only now does the work begin.

Why does Spark wait? Because it can only make a good plan when it knows everything that you want. If you filter at the end, it moves the filter to the front. If you need two columns, it reads only two. And there are two things that you have to know:

**An error can come late.** The line with the mistake can be far above the line that stops. If something goes wrong while the rows are being read, the message appears at the `show()`. So look at the steps before it, too. (A wrong column name usually stops at once. But with *Spark Connect*, the newer way to talk to a cluster, even this error waits for the `show()`.)

**Each action begins again from the files.** Three times `show()` on the same table is three times the work, because Spark keeps only the plan, not the result. If you need a result in between several times, say `cache()`. That doesn't do anything yet, either. But the next action fills the memory of the workers, and the ones after it are quick.

## When the rows have to travel

Rahul has a lot of time while the two of them practise, so he explains his favourite word.

> **Rahul:** "`filter` is nothing. Each computer looks at its own rows, done. But `groupBy`! There, they have to talk. That's the shuffle."

Think of it with paper. Four people have four stacks of tickets. *Throw away the tickets under 400:* everybody does that alone, at the same time. But: *How many people got out in Kota?* Tickets to Kota are in all four stacks. So somebody has to collect them.

You can build this yourself. Here are the eight files with the tickets. Each one is a piece, and each piece is counted alone. Then the small results travel. A calculation with the name of the town decides which of the four computers gets it. It always gives the same number for the same name, so all the parts of one town meet at the same place:

```python
from pathlib import Path
import pandas as pd

files = sorted(Path("tickets").glob("*.parquet"))
pieces = [pd.read_parquet(file, columns=["trip", "seat", "got_out"]) for file in files]
print("rows in each piece:", [len(piece) for piece in pieces])

# 1. each piece is counted alone
counted = [piece.groupby("got_out", as_index=False).size() for piece in pieces]
for small in counted[:2]:
    print(small.head(1).to_string(header=False, index=False))

# 2. the small results travel: one town, one computer
travel = pd.concat(counted)
travel["goes_to"] = pd.util.hash_array(travel["got_out"].to_numpy(dtype=object)) % 4
print(len(travel), "small rows travel, not", f"{sum(len(piece) for piece in pieces):,}")

# 3. each computer adds up its towns
for computer in range(4):
    mine = travel[travel["goes_to"] == computer]
    total = mine.groupby("got_out")["size"].sum()
    print("computer", computer, "has", len(total), "towns, for example", total.head(2).to_dict())
```

```text
rows in each piece: [30117, 29854, 30118, 30081, 30116, 30267, 30137, 30267]
Ajmer 452
Ajmer 660
304 small rows travel, not 240,957
computer 0 has 13 towns, for example {'Alwar': 4311, 'Baran': 3982}
computer 1 has 10 towns, for example {'Bikaner': 4134, 'Dausa': 4207}
computer 2 has 12 towns, for example {'Anupgarh': 4301, 'Banswara': 4586}
computer 3 has 3 towns, for example {'Ajmer': 3767, 'Jalore': 3997}
```

Look at Ajmer. The first two pieces have counted it alone, and in the end, only one computer has the whole number. (`hash_array` turns a text into a large number, and `% 4` is the rest when you divide it by 4: 0, 1, 2 or 3.)

This journey is the **shuffle**. It's the most expensive thing that Spark does. The rows are written to the disk, sent over the network, and read again. And the next step can't begin before all the pieces of the last one are finished.

```mermaid
flowchart LR
  A[Piece 1: count alone] --> C[Computer 2: Banswara]
  A --> D[Computer 3: Ajmer]
  B[Piece 2: count alone] --> C
  B --> D
  C --> E[The result]
  D --> E
```

- `filter`, `select` and `withColumn` don't need a shuffle. They're cheap.
- `groupBy`, `join`, `distinct` and `orderBy` usually need one.
- For counts and sums, each piece is made small before the journey, as you've just seen. In a `join`, the rows themselves travel. That's much more.

By default, Spark makes 200 pieces for the journey. (`spark.sql.shuffle.partitions` is the name of this setting.) Remember the number 200.

## Stuck at 199 of 200

At eight, everything's ready. Rahul shares his screen. It shows the *Spark UI*, the page on which you can watch Spark at work.

> **Rahul:** "I've switched the automatic help off. I like to see my 200 pieces."

He presses the button. A blue bar runs across the screen: 40 of 200, 120 of 200, 190 of 200. The tickets of three years go past in the time in which Suresh puts on his glasses.

At four minutes past eight, it says: *199 of 200.*

> **Rahul:** "One more, then we're done."

The chickens are asleep. At a quarter past eight, it says 199 of 200. At half past eight, it says 199 of 200. There's a knock at the door, and Gopal puts his head into the orange light. He should have been at home for two hours.

> **Gopal:** "I saw that you're waiting. Is the slow program back?"

He's never been so happy about a computer. He brings tea.

> **Rahul:** "It's always the last one that takes longest. You just have to give it time."
>
> **Nisha:** "What's in the last one?"

Rahul doesn't answer at once, and that doesn't happen often. In a year, he's never looked.

Nisha knows how the rows of a join travel. The key decides, and here, the key is the trip together with the seat. Every row goes to the place that's calculated from these two. If each key has about the same number of rows, all the pieces have about the same size. You can check that with the small copy. Here are 200 pieces, and each ticket goes to the one that its key chooses:

```python
all_tickets = pd.concat(pieces)
one_number = all_tickets["trip"] * 100 + all_tickets["seat"]
goes_to = pd.Series(pd.util.hash_array(one_number.to_numpy()) % 200)

rows = goes_to.value_counts()
print(rows.head(4).to_string())
print("...")
print(rows.tail(1).to_string())
```

```text
0     80776
64      867
72      856
68      853
...
145    723
```

On the left is the number of the piece, on the right are its rows. Nearly all of them have about 800. And one of them has a hundred times as many. That's called **skew**: the work isn't shared out evenly, because one key has far more rows than the others. Think of a house move: 199 people carry a chair each, and the last one carries the piano. And nobody can go home before the piano is upstairs.

So more computers won't help. Rahul could've taken a hundred. Then 99 would be waiting for one.

### How many pairs will it be?

But the other pieces needed only a few seconds. A hundred times a few seconds is a few minutes, and not three quarters of an hour. There must be something worse. Before you start a join, you can calculate how many rows will come out of it. Count each key on the left, count each key on the right, and multiply:

```python
key = ["trip", "seat"]
left = things.groupBy(*key).agg(F.count("room").alias("things"))
right = tickets.groupBy(*key).agg(F.count("line").alias("tickets"))

pairs = left.join(right, on=key).withColumn("pairs", F.col("things") * F.col("tickets"))
pairs.orderBy(F.col("pairs").desc(), "trip").limit(3).show()
```

```text
┌───────┬───────┬────────┬─────────┬──────────┐
│ trip  │ seat  │ things │ tickets │  pairs   │
│ int64 │ int64 │ int64  │  int64  │  int64   │
├───────┼───────┼────────┼─────────┼──────────┤
│     0 │     0 │    633 │   80000 │ 50640000 │
│     1 │     4 │      1 │       1 │        1 │
│     2 │     9 │      1 │       1 │        1 │
└───────┴───────┴────────┴─────────┴──────────┘
```

(The star in `groupBy(*key)` takes the names out of the list, as if you'd written `"trip", "seat"`.)

There it is. Normally, there's one thing and one ticket for a seat on a trip, and that makes one pair. But for trip 0 and seat 0, there are 633 things and 80,000 tickets. In a join, each thing finds each ticket. That makes more than fifty million pairs, and not a single one of them means anything.

And this is only the small copy. On the cluster, there are three years. 6,300 things have trip 0, and eleven million tickets. That's nearly seventy billion rows, and one single task has to write them all down.

> **Suresh:** "So it isn't slow. It's doing nonsense, and very hard."

You know this trap from the chapter about `merge`: rows multiply when a key isn't unique. It's the same mistake here. But on a small table, you see it, because the result is suddenly too long. On a cluster, you only see a bar that says 199 of 200.

And if somebody had typed nothing at all, in place of the 0? In pandas, two empty fields fit together in a `merge`. In Spark, they don't, as in every database. So an empty trip wouldn't have made a single wrong pair. But a 0 is a value like any other, and it finds every other 0.

## Four minutes

> **Rahul:** "Trip 0? Ah, that's only rubbish. When the trip is missing, somebody types a zero. In my reports, that's always the first line that I throw out. Tonight, I forgot it."

He adds one line, `filter(F.col("trip") > 0)`, and starts again. It takes four minutes. 200 of 200. It's six minutes to nine.

> **Rahul:** "There you are! Goodnight!"
>
> **Suresh:** "One moment. Is my box on it?"

It's a small question. Here's what Rahul's program does now, with the small copy:

```python
found_seat = (things
              .filter(F.col("trip") > 0)
              .join(tickets.select("trip", "seat", "got_out"), on=key, how="inner")
              .select("room", "number", "what", "got_out"))

print(f"{things.count():,} things in, {found_seat.count():,} things out")
print("the box:", found_seat.filter(F.col("what") == "box with holes").count())
```

```text
1,900 things in, 1,247 things out
the box: 0
```

1,900 in, 1,247 out. *What goes in must come out, or there must be a list of what's missing.* You've known this rule since the second chapter, and it's the most important one on a cluster. There, nobody can look through the rows. If a third of them is missing, the program still says 200 of 200, and everything's green.

Which ones are missing? You know the tool for this from the evening with the umbrellas. It's the **anti join**. It keeps the rows on the left that find *no* partner on the right. And the key needs the room *and* the number, because each room has its own numbers:

```python
missing = things.join(found_seat, on=["room", "number"], how="left_anti")
(missing
 .withColumn("trip_is_0", F.col("trip") == 0)
 .groupBy("trip_is_0")
 .agg(F.count("room").alias("things"))
 .show())
```

```text
┌───────────┬────────┐
│ trip_is_0 │ things │
│  boolean  │ int64  │
├───────────┼────────┤
│ false     │     20 │
│ true      │    633 │
└───────────┴────────┘
```

So there are two different holes. 20 things have a trip and a seat, but nobody bought a ticket for this seat. Perhaps they rolled under the next one. The `inner` join has thrown them out without a word. And 633 things have trip 0. That's Rahul's rubbish.

> **Suresh:** "What kind of lines are they, the ones with 0?"
>
> **Rahul:** "They all begin with a V. V12, V96 …"

For a moment, you only hear the lamp.

> **Suresh:** "Those are the village buses. They don't have a machine for the tickets. The conductor tears them off a block, and in the evening, somebody types them in. There's no trip on that paper. What should they type?"

A third of all the tickets have a zero. It isn't rubbish. It's a third of all the people.

> **Rahul:** "I've thrown that out for a year. In all my reports."
>
> **Suresh:** "Until today, nobody on V12 has ever asked you where their box is."

The last task of two hundred isn't slow because it's broken. **Most of the time, it's slow because there's something special in it, and nobody has looked.** So look at the key before you throw it away. Perhaps it really is rubbish. But then you know it.

## Two ways to the owner

So what can they do? For these people, there's no seat. No trick in Spark can find something that nobody wrote down. But they know the line, the day, and the price.

> **Suresh:** "The price tells you how far they went! Five is the school, ten is the temple. The farther, the more expensive."

That doesn't give you one person. It gives you a village. And for a village, there's no need to put each thing together with each ticket. It's enough to count the tickets first, and then to join. The head office has a small table with the fares: line, price, stop.

```python
fares = spark.read.parquet("fares.parquet")

paper = (tickets
         .filter(F.col("trip") == 0)
         .groupBy("line", "day", "price")
         .agg(F.count("line").alias("people")))
stops = paper.join(F.broadcast(fares), on=["line", "price"])

print(f"80,000 tickets become {stops.count():,} rows")
print("rows in the table of fares:", fares.count())
```

```text
80,000 tickets become 4,800 rows
rows in the table of fares: 600
```

There are two ideas in here, and they're the two best ways to repair a slow join:

**Make it small before you join.** Out of 80,000 tickets come 4,800 rows, because each line has only five prices on each day. A join with 4,800 rows is nothing. Without this, each thing from V12 would meet each ticket from V12.

**Send the small table to everybody.** The list of the fares has 600 rows. So `broadcast` gives every worker a copy of it, and the other table stays where it is. This join needs no shuffle. Here, it hardly matters, because the tickets are already counted. But if you want to join the fares with all the eleven million tickets, it matters a lot: then not one single ticket has to travel. If Spark knows that a table is smaller than 10 MB, it usually does this by itself.

```mermaid
flowchart LR
  A[Fares: 600 rows] -->|a copy| B[Worker 1 with its tickets]
  A -->|a copy| C[Worker 2 with its tickets]
  A -->|a copy| D[Worker 3 with its tickets]
```

(Why didn't Spark do this with the things? Because Rahul had taken all the columns, also the one in which the rooms write the story of each thing. That made the table too big. So take only the columns that you need, *before* the join. But be careful: that wouldn't have repaired the mistake. Then no single task would hang any more, and all the workers together would write seventy billion wrong pairs. That's worse, because it looks healthy.)

Now they need the most likely stop for each line and each day. Here, Nisha takes SQL, because there's a function that says exactly this: `max_by(stop, people)` gives you the stop from the row with the most people. Then both ways come together again. And one new column says *how* the list knows the place, because a ticket is a fact, and the most likely stop is only a guess:

```python
stops.createOrReplaceTempView("stops")
likely = spark.sql("""
    select line, day, max_by(stop, people) as got_out
    from stops
    group by line, day
""")

columns = ["room", "number", "what", "colour", "line", "day", "got_out", "how"]
seats = tickets.filter(F.col("trip") > 0).select("trip", "seat", "got_out")
with_seat = (things.filter(F.col("trip") > 0)
             .join(seats, on=key, how="left")
             .withColumn("how", F.lit("ticket")).select(*columns))
village = (things.filter(F.col("trip") == 0)
           .join(likely, on=["line", "day"], how="left")
           .withColumn("how", F.lit("guess")).select(*columns))

morning = with_seat.unionByName(village)
print(f"{things.count():,} things in, {morning.count():,} things out")
print(morning.filter(F.col("got_out").isNull()).count(), "of them without a place")
```

```text
1,900 things in, 1,900 things out
20 of them without a place
```

- `createOrReplaceTempView` gives a table a name, so that you can use it in SQL. It doesn't copy anything.
- `F.lit("guess")` writes the same word into each row.
- If two stops have the same number of people, `max_by` gives you one of them, and not always the same one.
- `how="left"` keeps the 20 things without a ticket, too. Their field stays empty. *We don't know* is an honest answer, and it belongs on the list.
- `unionByName` puts one table under the other. It looks at the names of the columns, not at their order.

1,900 in, 1,900 out. At a quarter past nine, Rahul starts the big program. It takes six minutes, two more than the wrong one. In his program, there was a table with the name `rubbish`. While they wait, he gives it a new name: `village`.

## Don't bring everything home

> **Suresh:** "Can I have all the tickets here on my computer? Then I'll look for the box myself."

He means it well. But this is the man with the list, and you're putting all the shelves into his arms. `collect()` and `toPandas()` bring **all** the rows to the driver, to one computer, into its memory. With 20 rows, that's fine. With 33 million, Spark stops with an error, or the memory of the driver is full, and then the whole program is gone.

> **Rahul:** "I did that in my first week. After that, nobody here could work for ten minutes. They still call it the Rahul break."

So make it small first, and only then bring it home. Here's what Suresh really wants to know:

```python
v12 = stops.filter((F.col("line") == "V12") & (F.col("day") == "2026-08-24"))
print(v12.orderBy(F.col("people").desc()).select("stop", "price", "people").toPandas().to_string(index=False))
```

```text
       stop  price  people
     Temple     10      22
Brick Works     15      19
   Old Well     20      15
     School      5       9
  Neem Tree     25       9
```

Five villages, and the temple has the most tickets. But that's only 22 of 74 people. So it's really just a guess.

> **Nisha:** "For the box alone, the small copy would've been enough. Two hours ago."
>
> **Suresh:** "Two hours ago, nobody had asked me about the price."

It's half past nine. Suresh turns the lamp a little bit and picks up the telephone. Then he puts it down again.

> **Suresh:** "Whom do I call at a temple?"
>
> **Gopal:** "The tea stall."
>
> **Suresh:** "What tea stall?"
>
> **Gopal:** "There's a tea stall at every stop. Where there's a bus, somebody has to wait. We all know each other. At the temple, it's the one with the green cups."

Suresh looks at him.

> **Suresh:** "You could've called all five of them at six o'clock!"
>
> **Gopal:** "You didn't ask me. You asked the computer."
>
> **Nisha:** "And the other things from the villages? In the small copy alone, there are 632. Do you know those stalls, too?"
>
> **Gopal:** "How many lines are there?"
>
> **Nisha:** "A hundred and twenty."

He thinks about it. Then he holds out his hand.

> **Gopal:** "Give me the list."

The list goes into a file, because 38 rooms want to read it tomorrow, and Gopal, too. The workers write it down themselves:

```python
morning.write.parquet("morning.parquet")

table = pd.read_parquet("morning.parquet")
print(table[table["what"] == "box with holes"].T.to_string(header=False))
```

```text
room             Jaipur
number            21551
what     box with holes
colour            brown
line                V12
day          2026-08-24
got_out          Temple
how               guess
```

There it is, with a place, and with the word *guess*. (The column `given_back` comes later, when somebody has fetched something.) Here, `morning.parquet` is one file. **On a real cluster, it's a folder**, because each worker writes its own piece: `part-00000`, `part-00001`, and so on. That's no mistake. Spark and DuckDB read the folder like one table: `spark.read.parquet("morning.parquet")`. If the folder already exists, Spark stops with an error, and you have to say `write.mode("overwrite")`. Then the old one is gone, so be sure that you want that.

At the temple, nobody misses a box. At the brick works, nobody does, either. The third call goes to the Old Well.

> **Tea stall:** "A box? At four, a girl came running. But the bus had just passed, and it was the last one. She sat on my bench until it got dark. She said that the bus would bring it back. Then her grandmother fetched her."

The house is next door. It takes some time until she's at the telephone, because she's been asleep. She's staying with her grandmother this week, and the box was a present for her.

> **Suresh:** "Good evening. This is the lost property room in Jaipur."
>
> **The girl:** "I know. You're the man with the shoe."

Do you remember? It was seven weeks ago, on the first Tuesday. She came to his door on one foot, and she left on two. She's Sonu's daughter.

> **Suresh:** "Why didn't your father call me?"
>
> **The girl:** "He doesn't know it yet. I wanted to come by myself tomorrow. I know the way."

A match isn't a proof. So Suresh does what he always does, although he doesn't need to this time.

> **Suresh:** "How many are in there?"
>
> **The girl:** "Six. And one that sleeps standing up."

He lifts the lid. In the orange light, six chickens are lying in a heap. The seventh is standing beside them, and its eyes are closed.

## When is Spark worth it?

Nisha says it to Rahul on the telephone, quite openly: for tonight's question alone, one strong computer would've been enough. DuckDB can do that with 33 million tickets. So why do they still take the cluster?

| | pandas | DuckDB, Polars | Spark |
|---|---|---|---|
| Where the work happens | One computer, in its memory | One computer, all its cores, piece by piece | Many computers |
| How large | Up to about a third of the free memory | More than the memory, as long as one computer can do it in time | Billions of rows, many hundred GB |
| To begin | Nothing | One package | A cluster, or a platform like Fabric or Databricks |
| What makes it slow | Loops over rows | A disk that's too slow | The shuffle, skew, and many tiny files |
| **What decides** | It fits two or three times | It's too big to load, but one computer is enough | **The data already lies there, or one computer can't do it in time** |

The deciding fact is where the data lies. The tickets and the billions of positions are on the cluster, and other people work with them there. Nobody wants to carry them home every night. And next month, the routes belong to the list, too. Then one computer isn't enough any more.

If the data were lying in one folder with 5 GB, the answer would be DuckDB. A cluster has to start, share out the work, and send rows round. For small tables, that takes longer than the work itself. *We might need it one day* isn't a fact.

If you'd like to look deeper into the machine, with real plans and the memory of the workers, go on with [Chapter 4 · Azure Databricks and Apache Spark internals](#de-spark-internals).

### What's different on a real cluster

| | On this page | On a cluster |
|---|---|---|
| The plan | There's no command for it here | `table.explain()` prints it. The word `Exchange` is a shuffle, `BroadcastHashJoin` is a join without a journey |
| Number of pieces | You don't notice them | `repartition(200)` cuts the table again. That's a shuffle, too |
| The files that are written | One file | A folder with many parts |
| Skew | It costs nothing here | Spark can split a large piece in a join by itself. This is part of *Adaptive Query Execution*, and it's on by default |

That's the automatic help that Rahul had switched off. It also puts small pieces together, so you often see fewer than 200. Leave it on. But don't trust it with everything. Spark looks at how large a piece is when it's *read*, and it only splits pieces of more than 256 MB. Eleven million zeros can be packed very well. So the piece looks small, and only its result is huge. And even if Spark shares out the work, it can't know that the pairs are wrong.

(Versions on 31 December 2026: Spark 4.3.0 is the newest one, and it needs Java 17 or newer. With pandas, it wants version 2, so give it a project of its own. Fabric has Spark 4.1 in its Runtime 2.0. This page runs DuckDB 1.5.1.)

## Production checklist: before you press the button

- [ ] I know why this work needs a cluster, and I can say it in one sentence.
- [ ] I've tried the program on a small copy first.
- [ ] I read only the columns and the rows that I need, before the first join.
- [ ] I've counted the rows for each key on both sides, and I know how many rows the join will make.
- [ ] I know what 0, an empty text and "unknown" mean in my key.
- [ ] I count what goes in and what comes out, and I've looked at the rest with an anti join.
- [ ] A small table is sent to everybody with `broadcast`.
- [ ] `collect()` and `toPandas()` only see small results.
- [ ] When one task is much slower than the others, I look at its key before I do anything else.
- [ ] If I leave rows out, it's written beside the result.

## Interview corner

**1. A Spark job shows 199 of 200 tasks, and the last one runs for an hour. What do you do?**

<details><summary>Show answer</summary>

It's probably skew: one key has far more rows than the others. I look at the tasks in the Spark UI and compare how many rows each one has read. Then I count the rows for each join key on both sides, and look at the largest ones. Often it's a placeholder like 0, an empty text or "unknown".

Then I decide what this key means. If it's really unknown, I treat these rows in their own way and put the results together again. If it's a real, large key, a broadcast join helps, or I let Adaptive Query Execution split the piece. I don't just delete the key, and I count the rows before and after.

</details>

**2. What's a shuffle, and how do you avoid it?**

<details><summary>Show answer</summary>

In a shuffle, the rows travel between the workers, so that all rows with the same key come together. It costs disk, network and time. `groupBy`, `join`, `distinct` and `orderBy` usually need one, `filter` and `select` don't.

I filter early, take only the columns that I need, count before I join, and broadcast small tables. I can't avoid every shuffle, but I can make sure that little travels.

</details>

**3. What's the difference between a transformation and an action?**

<details><summary>Show answer</summary>

A transformation, for example `filter` or `join`, only adds a step to the plan. An action, for example `count`, `show` or writing a file, starts the work. So Spark can make a better plan, because it knows all the steps. But errors can come late, and each action calculates everything again, if I don't use `cache()`.

</details>

**4. When should you not use `toPandas()`?**

<details><summary>Show answer</summary>

When the result is large. It brings all the rows into the memory of the driver, and that's one computer. For a small result, after a filter or a group, it's fine, for example for a chart. Large results are written as files by the workers.

</details>

**5. Adaptive Query Execution is on. Do you still have to think about skew?**

<details><summary>Show answer</summary>

Yes. It can split large pieces in a join, join small pieces together, and change to a broadcast join. That helps with a large but correct key. But if a key like 0 stands on both sides, the join makes a huge number of wrong rows. It doesn't know that they're wrong. And a piece can be small when it's read, and only become huge in the result.

</details>

## Check your understanding

**1. In the small copy, trip 0 has 633 things and 80,000 tickets. How many rows does the join make for this key, and how do you know it before you start?**

<details><summary>Show answer</summary>

633 times 80,000 is 50,640,000. In a join, each row on the left finds each row on the right that has the same key. So count both sides for each key, and multiply.

</details>

**2. A friend says: "Let's take 40 computers instead of 20, then the last task is finished sooner." Is that right?**

<details><summary>Show answer</summary>

No. In a normal join, all the rows with one key go to one task, and one task runs on one core. The other 39 computers would only wait. First, the work has to be shared out in another way.

</details>

**3. What would've happened if somebody had left the trip empty (null), and not typed 0?**

<details><summary>Show answer</summary>

In Spark, null doesn't match anything, not even another null. So there wouldn't be any wrong pairs, and the job would be quick. But with an `inner` join, all the things from the village buses would be missing from the list, and nobody would notice it. So count the rows in both cases.

</details>

**4. A table has 2 GB. It lies in one folder, and you need it once a day for a chart. Spark?**

<details><summary>Show answer</summary>

No. One computer can do that with DuckDB or Polars, perhaps even with pandas. The cluster would need longer to begin than the others need for the work. It's different if the folder already lies in a platform where your team works with Spark every day.

</details>

## Key takeaways

On Tuesday at six, 38 lists are lying in 38 rooms. At twenty past six, the first bus from the villages comes into the yard. The girl gets out before it has quite stopped. She's wearing the red shoes. Behind her, very slowly, comes her grandmother.

She looks into the box and counts. Then she looks at the lamp.

> **The girl:** "They've got used to the light. Is it lost, too?"

Suresh opens his book. *Light bulb, orange.* For five weeks, there's been an empty field behind it, under *owner*. He thinks about his rule. A thing only leaves this room when somebody has asked for it.

> **Suresh:** "No. It only had nobody. Until just now."

He unscrews the bulb and wraps it in newspaper. In the empty field, he writes *seven chickens, Old Well*.

At seven, the telephone rings. Rahul speaks very slowly this morning.

> **Rahul:** "I've run all my reports again. With the villages. All the numbers are different." And after a while: "What was in the box?"

Gopal has been calling since five. Forty tea stalls know their part of the list now, and he still isn't finished. He puts a glass on the counter, but it's a very small one.

> **Suresh:** "What's that?"
>
> **Gopal:** "Six minutes. That's how long the new program takes. There isn't time for a large one."

- A cluster is many computers that work together. The driver has the plan, and the workers have the rows.
- PySpark looks nearly like pandas, but the tables have no order and no index, and nothing happens before an action.
- In a shuffle, the rows travel. That's the most expensive part, so let as little as possible travel.
- When one task never ends, look at its key. Count both sides before you join.
- 0 isn't the same as empty. In a join, 0 finds every other 0. An empty field finds nothing.
- What goes in must come out. If something's missing, find it with an anti join. And if something is a guess, write *guess* beside it.
- Send small tables to everybody, and bring only small results home.
- Take Spark when the data already lies there, or when one computer can't do it in time.

## Sources

- [Apache Spark · Cluster mode overview](https://spark.apache.org/docs/latest/cluster-overview.html)
- [PySpark · Quickstart: DataFrame](https://spark.apache.org/docs/latest/api/python/getting_started/quickstart_df.html)
- [Apache Spark · Performance tuning](https://spark.apache.org/docs/latest/sql-performance-tuning.html)
- [Apache Spark · RDD programming guide, with the part about the shuffle](https://spark.apache.org/docs/latest/rdd-programming-guide.html)
- [DuckDB · Spark API](https://duckdb.org/docs/2.0/clients/python/spark_api.html)

## Next steps

- Do it yourself, here in the browser: [Fourteen hundred photos for Shyam](#labs/lab-py-spark). It takes 25 minutes.
- The same trap in a database: [Ch 2 · Join two tables](#sql-joins).
- Before this page: [Ch 10 · Forty minutes for one question](#py-big).
- Next in this track: [Ch 12 · The wrong button at three](#py-night). Rahul has started the program by hand, on Monday evening, with a cup of tea beside him. But the list has to be there every morning. Who presses the button at three o'clock at night?

Do you want to go on with this page on your own computer? Then you need its files. These lines make them:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block. They invent eight days with tickets, things and fares. The numbers come from a random generator with a fixed start, so they're the same each time.

```python
# files
from importlib.util import find_spec
from pathlib import Path
import numpy as np
import pandas as pd
import typing_extensions

rng = np.random.default_rng(1112)
TOWNS = np.array("""Ajmer,Alwar,Anupgarh,Banswara,Baran,Barmer,Beawar,Bharatpur,Bhilwara,Bikaner,Bundi,Chittorgarh,Churu,Dausa,
Dholpur,Didwana,Dungarpur,Ganganagar,Hanumangarh,Jaipur,Jaisalmer,Jalore,Jhalawar,Jhunjhunu,Jodhpur,Karauli,Kishangarh,Kota,
Nagaur,Pali,Phalodi,Pratapgarh,Rajsamand,Sawai Madhopur,Sikar,Sirohi,Tonk,Udaipur""".replace("\n", "").split(","))
WHAT = np.array(["umbrella", "bag", "phone", "keys", "cap", "book", "bottle", "scarf", "glasses", "slipper", "shawl", "jacket", "lunch box"])
COLOUR = np.array(["black", "blue", "red", "green", "brown", "grey", "white", "yellow"])
STOPS = np.array(["Bridge", "Brick Works", "Banyan", "Mill", "Market", "Pond", "Two Rocks", "Blue Gate", "Water Tower", "Railway Crossing", "Sugar Press", "Hill"])
DAYS = np.arange(np.datetime64("2026-08-17"), np.datetime64("2026-08-25"))

# the buses with a ticket machine: 3,600 trips, up to 52 seats
trips = 3_600
line, start, end = rng.integers(1, 91, trips), rng.integers(0, 38, trips), rng.integers(1, 38, trips)
end = (start + end) % 38
trip, seat = [a.ravel() for a in np.meshgrid(np.arange(trips), np.arange(1, 53), indexing="ij")]
sold = rng.random(len(trip)) < 0.86
trip, seat = trip[sold], seat[sold]
stop = np.where(rng.random(len(trip)) < 0.6, end[trip], rng.integers(0, 38, len(trip)))
machine = pd.DataFrame({"day": DAYS[trip * 8 // trips], "line": line[trip].astype(str), "trip": trip + 1, "seat": seat, "price": 40 + np.abs(start[trip] - stop) * 10 + rng.integers(4, 60, len(trip)) // 6 * 10, "got_out": TOWNS[stop]})

# the village buses: paper tickets, only the price says how far
m = 80_000
v, price = rng.integers(1, 121, m), rng.choice([5, 10, 15, 20, 25], m, p=[.16, .24, .2, .22, .18])
paper = pd.DataFrame({"day": DAYS[rng.integers(0, 8, m)], "line": np.char.add("V", v.astype(str)), "trip": 0, "seat": 0, "price": price, "got_out": None})
fares = pd.DataFrame([(f"V{i}", p, s) for i in range(1, 121) for p, s in zip([5, 10, 15, 20, 25], rng.choice(STOPS, 5, replace=False))], columns=["line", "price", "stop"])
fares.loc[fares["line"] == "V12", "stop"] = ["School", "Temple", "Brick Works", "Old Well", "Neem Tree"]

# 1,900 things: with a seat, without a ticket for the seat, and from the village buses
pick = np.sort(rng.choice(len(machine), 1_267, replace=False))
seats = machine.iloc[pick]
lost = seats.iloc[np.sort(rng.choice(1_267, 20, replace=False))]
one = pd.DataFrame({"room": TOWNS[end[seats["trip"] - 1]], "line": seats["line"].to_numpy(), "trip": seats["trip"].to_numpy(), "seat": seats["seat"].to_numpy(), "day": seats["day"].to_numpy()})
machine = machine.drop(lost.index)
k = 632
v = rng.integers(1, 121, k)
two = pd.DataFrame({"room": TOWNS[(v - 1) * 7 % 38], "line": np.char.add("V", v.astype(str)), "trip": 0, "seat": 0, "day": DAYS[rng.integers(0, 8, k)]})
things = pd.concat([one, two], ignore_index=True)
things["what"], things["colour"] = rng.choice(WHAT, len(things)), rng.choice(COLOUR, len(things))
box = pd.DataFrame({"room": ["Jaipur"], "line": ["V12"], "trip": [0], "seat": [0], "day": [DAYS[-1]], "what": ["box with holes"], "colour": ["brown"]})
things = pd.concat([things.sort_values("day", kind="stable"), box], ignore_index=True)
things.insert(1, "number", 21_500 + things.groupby("room").cumcount())

tickets = pd.concat([machine, paper], ignore_index=True).sort_values("day", kind="stable")
for table in (tickets, things):
    table["day"] = table["day"].dt.date
Path("tickets").mkdir()
if find_spec("pyarrow"):
    for day, table in tickets.groupby("day"):
        table.to_parquet(f"tickets/{day}.parquet", index=False)
    things[["room", "number", "what", "colour", "line", "trip", "seat", "day"]].to_parquet("things.parquet", index=False)
    fares.to_parquet("fares.parquet", index=False)
```

</details>
