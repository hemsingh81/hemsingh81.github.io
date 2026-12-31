---
title: Ch 10 · Forty minutes for one question
track: Python for Data, from Zero
date: 2026-12-31
summary: Half a million rows on an old computer. Find out why a program is slow, ask all questions at once, and use Parquet, DuckDB and Polars when a table gets too big. Suresh has a program that takes forty minutes, and a question that he doesn't want to ask.
---

Your program is right, but it's so slow that you stop asking. Most of the time, you don't need a bigger computer. You need another way to ask. After this page, you can find the slow place, make it fast, and work with files that don't fit into the memory of your computer.

## Learning objectives

After reading this page, you'll be able to:

- Measure a small piece of the work, and calculate how long all of it will take.
- Say why a loop over rows is slow, and use whole columns.
- Replace thousands of searches with one `merge`, and prove that the answer is still the same.
- Save a table as Parquet, and explain why it's smaller and quicker than CSV.
- Work out how much memory a table needs before you load it.
- Ask files directly with DuckDB, and say when pandas is enough.

## In short

| You want to | In code |
|---|---|
| Measure time | `start = perf_counter()`, and later `perf_counter() - start` |
| Try it on a small piece | `asked.head(40)` |
| Calculate with whole columns | `found["given_back"] - found["found"]` |
| Ask all questions at once | `asked.merge(found, ...)` |
| Save a table with its types | `found.to_parquet("found.parquet", index=False)` |
| Read only two columns | `pd.read_parquet(file, columns=["room", "found"])` |
| See how much memory a table needs | `table.memory_usage(deep=True).sum()` |
| Ask files without loading them | `duckdb.sql("select ... from 'evening/*.parquet'").df()` |

You'll need `merge` from [Ch 6 · Nine people for one umbrella](#py-merge) and `groupby` from [Ch 7 · The worst room of the four](#py-groups).

## Words you need

| Word | Simple meaning |
|---|---|
| Memory (RAM) | The place where a computer keeps what it's working with. It's fast, but small, and it's empty when you switch the computer off |
| Disk | The place where files stay. It's large, but slower |
| Core | A part of the computer that can work on its own. Most computers have 4 to 16 of them, and pandas usually uses only one |
| Vectorized | One operation for a whole column, with no loop in your Python code |
| Parquet | A file format that keeps a table column by column, with the types |
| Row group | A piece of a Parquet file, for example 100,000 rows |
| DuckDB | A database that runs inside your program. You ask in SQL, and it can read files directly |
| Polars | A library for tables, like pandas, that uses all the cores of your computer |
| Lazy | First collect all the steps, then make a plan, and only then begin |

## The third tea

It's Monday, 17 August 2026, ten to six in the evening. Nisha is back. There's dust on her shoes, and a goat hair on her bag. She opens the door to the lost property room, and it's quiet.

Suresh is sitting in front of the computer with his hands on his knees. On the screen, nothing is happening. Beside him are two empty glasses, and Gopal is just putting down a third one, full and hot.

> **Nisha:** "What are you doing?"
>
> **Suresh:** "I'm waiting. It takes forty minutes."
>
> **Gopal:** "It's a wonderful program. Each time he starts it, he needs a tea."

Gopal has a tea stall outside, across the yard. He takes the two empty glasses and goes. Then Suresh tells her everything.

Anita has shown the morning list to the head office. They liked it. Now they'd like to know if all the 38 rooms in the state should have one list together. Anita has to answer that tomorrow at ten, and she has a good question for it: *how many people have heard a no, while their thing was lying in another room?*

The answer is lying on a stick that the head office has sent. At the end of each month, every room sends its books there, and since August 2015, somebody has typed them in. So there are two long tables: one with the things that were found, and one with the people who heard a no. There are no names in it, only what they were looking for. Nobody has ever laid the two tables side by side.

```python
from time import perf_counter
import pandas as pd

start = perf_counter()
found = pd.read_csv("found.csv", parse_dates=["found", "given_back"])
asked = pd.read_csv("asked.csv", parse_dates=["lost"])
print(f"{perf_counter() - start:.2f} seconds")

print(f"{len(found):,} things, {len(asked):,} questions")
print(found.tail(3).to_string())
print(asked.tail(3).to_string())
```

```text
0.48 seconds
481,361 things, 50,216 questions
           room  number      what  colour  bus      found given_back
481358  Bikaner   24293      keys  yellow   48 2026-08-16        NaT
481359  Udaipur   13394   slipper   green   45 2026-08-16        NaT
481360  Karauli   13430  umbrella   brown    2 2026-08-16        NaT
          room  number    what  colour  bus       lost
50213    Ajmer    1644   shawl   white   26 2026-08-16
50214  Bikaner    2566     cap  yellow   89 2026-08-16
50215  Jodhpur    2555  bottle    blue   77 2026-08-16
```

- `perf_counter()` is a stopwatch. Alone, its number says nothing. The difference between two of them is the time in seconds.
- `{len(found):,}` writes the number with commas, so you can read it.
- `NaT` means *not a time*. It's the empty field for dates. Nobody has fetched these things.

(This page makes the files for you, with invented data. They're as large as the ones on the stick. When you press *Run it* for the first time, your browser has to load a bit more than on the other pages.)

> **Nisha:** "Half a million rows. That isn't much."
>
> **Suresh:** "Not much? Do you know how long I'd need to read that?"

He's written the program himself, and he's proud of it. He used what he's learned in this room, and one new word from the internet. At two o'clock, he started it for the first time. At twenty to three, it stopped with an error, in the very last line. He'd typed `romm` in place of `room`. So he started it again, got a number, and told it to Anita. A little after five, she called back: "And for each year?" But the program had only printed the number. It had thrown all the 50,000 answers away. So now it's running for the third time.

> **Nisha:** "And after that?"
>
> **Suresh:** "After that, there's one more question. But it isn't important."

## A small piece first

> **Nisha:** "Stop it, please."
>
> **Suresh:** "Now? It only needs ten more minutes!"
>
> **Nisha:** "That's why."

Never start a long run if you don't know how long it takes. Take a small piece first, look at the clock, and calculate the rest. That also finds the `romm` in the last line, after a second and not after forty minutes. And if a run has to be long, save its result in a file at the end. Then the next question doesn't begin from zero.

This is Suresh's program. For each question, it looks for a thing of the same kind, with the same colour, from the same bus, found on the day when it was lost. And it must lie in another room. Nisha lets it run for only 40 questions:

```python
def in_another_room(question):
    hits = found[(found["what"] == question["what"])
                 & (found["colour"] == question["colour"])
                 & (found["bus"] == question["bus"])
                 & (found["found"] == question["lost"])
                 & (found["room"] != question["room"])]
    return len(hits) > 0

start = perf_counter()
slow = [in_another_room(question) for _, question in asked.head(40).iterrows()]
seconds = perf_counter() - start

print(sum(slow), "of 40 lay in another room")
print(f"{seconds:.2f} seconds for 40 questions")
print(f"{seconds / 40 * len(asked) / 60:.0f} minutes for all of them")
```

```text
7 of 40 lay in another room
0.31 seconds for 40 questions
6 minutes for all of them
```

`iterrows()` is the new word from the internet. It goes through a table row by row, and each time, it gives you two things: the number of the row, and the row itself. Nobody needs the number here, so it gets the name `_`. That means: I don't use this. `sum(slow)` counts the `True` in the list.

The last line calculates: seconds for one question, times all the questions, divided by 60. That works here, because each question costs the same. If you aren't sure, measure 40 questions and then 80. The time should double.

Your number of minutes will be another one, because each computer is different. The computer in this room is as old as the first line on the stick. There, it's forty.

> **Suresh:** "So it's the computer."
>
> **Nisha:** "A new one would be faster. But it would do the same silly thing."

What does the program do? It takes the first question and looks at all the things in the state, nearly half a million. Then it takes the second question and looks at all of them again. It does that 50,000 times. Think of a shelf with half a million things. For each person at the counter, you walk along all of it, from one end to the other. You never remember anything from the last walk.

Before you repair a slow program, you have to know where the time goes. Here, it's easy to see. Reading takes about half a second. One question takes only a small part of a second, but there are 50,000 of them. So the only place that's worth your work is the loop. If you make the reading twice as fast, nobody will notice it.

## One large pot of tea

There are two kinds of loops that cost time. The first one goes through the rows of a table and calculates something for each of them. Nisha shows it to him with a small question: how many days did each thing wait until somebody fetched it? First with a loop, but only for 5,000 rows. Then with whole columns, for all of them:

```python
start = perf_counter()
days = []
for _, thing in found.head(5_000).iterrows():
    days.append((thing["given_back"] - thing["found"]).days)
print(f"loop:   {perf_counter() - start:.3f} seconds for 5,000 rows")

start = perf_counter()
days_waiting = (found["given_back"] - found["found"]).dt.days
print(f"column: {perf_counter() - start:.3f} seconds for {len(found):,} rows")
```

```text
loop:   0.118 seconds for 5,000 rows
column: 0.012 seconds for 481,361 rows
```

(`5_000` is the same as 5000. The line in the number is only for your eyes.)

The second one is much faster, and it has done almost a hundred times as many rows. Why?

> **Nisha:** "How does Gopal make tea for a hundred people?"
>
> **Suresh:** "In one large pot."
>
> **Nisha:** "And if he made each glass alone? Take the pot, fetch the water, light the fire, wash the pot?"

That's the loop. For each single value, Python has to ask: what is this? A date? Is there a minus for it? Where do I put the result? That's a lot of work around a small calculation. In a column, all the values have the same type, and they lie next to each other in the memory. pandas asks these questions once. Then it does the calculation for the whole column, in fast code that was written in C. This is called **vectorized**.

You've been doing this since chapter 3, each time you wrote `found["bus"] == 14`. So here are the rules for your own code:

- Calculate with columns, not with rows: `+`, `-`, `==`, `.str`, `.dt`.
- To change words with the help of a dictionary, take `replace`, as in chapter 4. You don't need a loop with an `if`.
- `apply(..., axis=1)` looks like a column operation, but it's a loop. It also calls your function once for each row.
- A loop over four rooms or twelve files is fine. It runs four times. A loop over 50,000 rows is where you stop and think.

> **Suresh:** "But my program does calculate with columns! There are five of them in there."

He's right. Inside, each step is fast. But he makes 50,000 large pots, and drinks one glass from each. That's the second kind of slow loop, and columns alone don't help against it.

## All the questions at once

> **Nisha:** "If I ask you for a red cap, you don't walk along the whole shelf. Why not?"
>
> **Suresh:** "Because the caps are all in one place."

That's the idea. Put each thing into the right place once. Then each question only needs one look. And you already know the tool for this. It's `merge`, from the evening with the nine umbrellas:

```python
start = perf_counter()
same = ["what", "colour", "bus"]
pairs = asked.merge(found, left_on=same + ["lost"], right_on=same + ["found"],
                    suffixes=("", "_found"))
other = pairs[pairs["room"] != pairs["room_found"]]
people = other.drop_duplicates(["room", "number"])
print(f"{perf_counter() - start:.2f} seconds")

print(len(pairs), "pairs,", len(other), "of them in another room")
print(f"{len(people):,} of {len(asked):,} people")
```

```text
0.04 seconds
7624 pairs, 7339 of them in another room
7,285 of 50,216 people
```

Suresh looks at the screen. Then he looks at his tea. It's still warm.

> **Suresh:** "It's broken."
>
> **Nisha:** "It's finished."

He turns over a piece of paper beside the keyboard. On it is his number from this afternoon, underlined twice: 7,285.

How can that be? For a `merge`, pandas goes through the things once. It gives each one a label, made of the four values that must be the same: *cap, red, 14, 3 August*. Everything with the same label goes into the same drawer. Nothing has to be sorted for that. Then it goes through the questions once. Each question has a label, too, and opens only one drawer:

```mermaid
flowchart LR
  A[All the things] -->|once| B[Drawers with labels]
  C[All the questions] -->|once| D[One label for each question]
  B --> E[Open one drawer]
  D --> E
  E --> F[The pairs]
```

Before, it was 50,000 times half a million looks. Now it's 50,000 plus half a million. That's the whole secret. The programmers' name for these drawers is a **hash table**, and a Python dictionary works in the same way.

- `left_on` and `right_on` are there because the day has two names: `lost` in one table, `found` in the other.
- `suffixes` gives the second `room` a new name, `room_found`. Otherwise, pandas would call them `room_x` and `room_y`.
- One question can find two things. So `drop_duplicates` counts each person only once. The number of a question is only unique together with its room.
- And the pairs that are missing in the second number? There, the thing was lying in the same room. You know that from chapter 1: the no was true in the morning, and the sack with the things came in the evening.

### Fast, but is it still right?

> **Suresh:** "And how do you know that it's right?"

Nisha has to laugh. Two weeks ago, that was her sentence. A new version that's fast and wrong is worse than the old one. But this time, there's a perfect test: the slow program. The total is the same, that's a good beginning. But two mistakes can hide in one total. So they also compare single answers. The slow program has just answered 40 questions, and the fast one must say the same about each of them:

```python
keys = set(zip(people["room"], people["number"]))
first = asked.head(40)
fast = [key in keys for key in zip(first["room"], first["number"])]

assert fast == slow
print("the same 40 answers,", sum(fast), "times yes")
```

```text
the same 40 answers, 7 times yes
```

`zip` takes the room and the number of each row and makes a pair of them. A `set` can say very quickly if something is in it, because it has drawers, too. Keep a slow and simple version like this one for your tests. You've seen in [Ch 9 · Nearly nothing](#py-tests) how to write it down as a real test.

So it's about one in seven. One in seven people heard a no, while a thing like theirs was lying in another room. *Like theirs*, because a match isn't a proof. There can be two black umbrellas in bus 14 on the same day. But it's a very good reason to pick up the telephone. And some people aren't in this number at all. If a thing came to a room only on the next day, the program doesn't see it. So Anita has to say *about* one in seven, and how they've counted.

## When an answer costs nothing

At twenty to seven, Anita calls. She doesn't know anything about drawers.

> **Anita:** "Suresh, if it takes too long, then only take the last two years. That's enough for me."
>
> **Suresh:** "Yes. Two years. That's a good idea."

He says it very quickly. Nisha looks at him. This is the man who wouldn't give away one single slipper without a fight. Since when does he want less?

> **Nisha:** "We don't need that, Anita. You can have all eleven."

To take less data is often the first idea when something is slow. Sometimes it's right, for example while you're writing the program. But an answer from a part of the data is an answer about that part. If you leave out the years before 2024, you'll never know what was in them. So ask first if the program can be faster. Then you don't have to choose.

Here's Anita's question from five o'clock, the one that needed the third tea:

```python
years = asked["lost"].dt.year
share = people.groupby(people["lost"].dt.year).size() / asked.groupby(years).size()
print((share * 100).round(1).to_string())
```

```text
lost
2015    14.0
2016    13.8
2017    15.2
2018    14.5
2019    15.1
2020    14.9
2021    14.7
2022    14.5
2023    13.6
2024    15.0
2025    14.5
2026    14.0
```

In `share` are two counts for each year: the people whose thing lay in another room, and all the people who asked. pandas divides the numbers that belong to the same year. It's nearly the same in each of them. So it isn't one bad summer, it's the way in which the rooms work. Then Anita asks between which towns it happens most often, and which things it happens with. Suresh asks if it's worse in the months with rain. Each answer takes less time than the question. This one is about the towns, and `nlargest(4)` gives the four largest values:

```python
ways = people.groupby(["room", "room_found"]).size()
print(ways.nlargest(4).to_string())
```

```text
room        room_found
Barmer      Bharatpur     95
Bharatpur   Barmer        86
Jaipur      Bikaner       86
Ganganagar  Tonk          85
```

In the first line, people asked in the left town, and the thing was lying in the right one. Somebody gets out at one end of the line, and the bag stays on its seat and goes back.

Do you notice what's happening here? This afternoon, Suresh asked two questions in four hours. Now, the two of them have asked four in ten minutes. A slow program doesn't only cost time. **People stop asking.** They only ask the large and serious questions. The strange little one at the end, they don't ask at all.

## Columns, not rows

Anita wants to look at the pairs herself tonight, and draw some charts for tomorrow. Nisha wants to send her the big table, too. But Anita's mailbox doesn't take anything above 10 MB. How large is the file?

```python
from pathlib import Path

found.to_parquet("found.parquet", index=False, row_group_size=100_000)

for name in ["found.csv", "found.parquet"]:
    print(name, f"{Path(name).stat().st_size / 1e6:.1f} MB")
```

```text
found.csv 21.1 MB
found.parquet 2.7 MB
```

It's the same table with the same rows. (`stat().st_size` is the size of a file in bytes, and `1e6` is a million.) On your own computer, pandas needs one more package for this: `uv add pyarrow`.

**Parquet** is a file format for tables, and you'll meet it in every data platform. It does three things in another way than CSV.

**It keeps the columns together.** A CSV file is written like a book, line by line: room, number, what, colour, and then the next thing. In a Parquet file, all the rooms come first, then all the numbers, then all the colours. Things that are alike stand side by side, so they can be packed well. In place of "umbrella, umbrella, umbrella", it writes the word once, and then only a short sign for it. And if you need two columns, only these two are read:

```python
start = perf_counter()
small = pd.read_parquet("found.parquet", columns=["room", "found"])
print(f"{perf_counter() - start:.2f} seconds")
print(small.dtypes.to_string())
```

```text
0.07 seconds
room                str
found    datetime64[us]
```

**It knows the types.** Do you see `datetime64`? Nobody wrote `parse_dates` this time. A CSV file is only text, and whoever reads it has to guess: is this a date, is this a number, is `007` a seven? In a Parquet file, the types are written down. So what you've repaired once stays repaired. If the bus is a whole number when you save the table, it's a whole number when somebody opens it.

**It has a table of contents.** The rows are cut into pieces, the **row groups**. Here, `row_group_size` makes a new piece after 100,000 rows. At the end of the file stands where each column of each piece begins, and usually also its smallest and its largest value. If you ask for the year 2015, a program can jump over every piece that begins later. It doesn't have to open it. That helps most if the rows are sorted, like here, by the day.

```mermaid
flowchart LR
  A[Which rooms in 2015?] --> B[Table of contents at the end of the file]
  B -->|read| C[Piece 1: the columns room and found]
  B -->|jump over| D[Piece 1: all the other columns]
  B -->|jump over| E[The last piece: 2024 to 2026]
```

These two tricks have names, and you'll hear them in every interview. Reading only the columns that you need is **projection pushdown**. Jumping over the pieces that can't match is **predicate pushdown**.

And when is CSV still right? When a person wants to open the file with a simple editor, when a program can't read anything else, or when it's so small that nobody cares. You can't read a Parquet file with your eyes. At five to eight, Anita has it. Her program for charts, Power BI, opens it at once.

## The last question

It's five past eight. The work is finished. Nisha puts her notebook into her bag, and the goat hair falls on the floor.

> **Nisha:** "And your last question?"
>
> **Suresh:** "Which last question?"
>
> **Nisha:** "The one that isn't important."
>
> **Suresh:** "It isn't worth forty minutes."
>
> **Nisha:** "It isn't forty minutes any more."

He doesn't say anything for a while. Then he pulls the keyboard over to his side of the table. He types with two fingers, and he doesn't want any help:

```python
mine = people[people["room"] == "Jaipur"]
print(mine.head(1).T.to_string())
```

```text
                                3
room                       Jaipur
number                          1
what                       kettle
colour                      brass
bus                            40
lost          2015-08-11 00:00:00
room_found                Bikaner
number_found                   15
found         2015-08-11 00:00:00
given_back                    NaT
```

(`.T` turns the table on its side, so that one long row becomes a column. It's easier to read.)

> **Suresh:** "Number 1. That was my first no."

It was a Tuesday, his second day in this room. In the afternoon, a young man stood at the counter. He'd come from Bikaner with bus 40, eight hours through the night, and he'd slept very well. His father's brass kettle had been under the seat. He wanted to open a tea stall with it. In the morning, he got out, still half asleep, and the kettle didn't.

Suresh had called Kota and Ajmer, because buses go on from here. Nothing. He'd said: "I'm sorry. Come back tomorrow."

> **Nisha:** "And did he?"
>
> **Suresh:** "Every day. He borrowed a pot. He said, if he has to wait here, he can also sell tea to the other people who are waiting."

Nisha turns round very slowly. Through the open door, you can see the yard. On the other side, there's a light in the tea stall, and Gopal is washing glasses.

> **Nisha:** "It went back. The same day, with the same bus. In the evening, it was in Bikaner again."
>
> **Suresh:** "I never called Bikaner. Who looks for a thing in the place where the journey began?"
>
> **Nisha:** "And he? It's his own town. Did he never ask there?"
>
> **Suresh:** "I don't know. He's never said anything about it."

Look at the output again. `given_back` is empty. Nobody has ever fetched it.

> **Nisha:** "Suresh, that's wonderful! Why didn't you ask that first?"
>
> **Suresh:** "Because of what he says. Every year, at the festival of lights: *When my kettle comes, I'll go home.*"

So that's it. He's been afraid of this answer all afternoon. As long as it took forty minutes, he had a good reason not to ask. And two years would've been enough, too, because then, the kettle wouldn't have been in there.

Now it's on the screen. He could close the window. Only Nisha has seen it, and she wouldn't say a word. Gopal would bring the tea tomorrow, as always. Suresh looks at the kettle, and he looks at the light in the yard. For eleven years, he's told people that a thing belongs to the one who's lost it.

He picks up the telephone.

## Sixty boxes

In Bikaner, Pankaj answers. He keeps the room there, and he's still at work, because it's a bad evening. His cellar is getting a new floor. Tomorrow morning at six, everything old has to be out, and a dealer takes all the metal.

> **Suresh:** "Pankaj, do you have an old brass kettle? Number 15."
>
> **Pankaj:** "Number 15? That must be very old! I never throw anything away, Suresh. There are sixty boxes standing here, and I'm alone. The place is in my list, but my computer is already in the car. Which box?"

The last bus to Jaipur leaves Bikaner at nine. It's bus 40 again. And now it's a quarter past eight.

*Which box?* The table with the things doesn't know that. But on the stick, there's also a folder with the name `evening`. Suresh opened one of its files this afternoon, saw only strange signs, and thought that it was broken. Now he knows better: it's Parquet. In thirty of the rooms, somebody writes down every evening what's there, and in which place. (Jaipur isn't one of them. Suresh has it all in his head.) There's one file for each year.

For the box, they only need the newest file, and in it, only one thing. With `filters`, pandas reads only the rows that match. Each filter has three parts: the column, the comparison, and the value:

```python
newest = pd.read_parquet("evening/2026.parquet",
                         filters=[("room", "==", "Bikaner"), ("number", "==", 15)])
print(newest.tail(1).to_string())
```

```text
       evening     room  number    what colour           place
227 2026-08-16  Bikaner      15  kettle  brass  cellar, box 31
```

> **Suresh:** "Box 31! It's in box 31!"

They hear him put the telephone down on something. They hear steps, then something heavy that's pushed over a stone floor, and then nothing for a long time.

## Too big for this computer

Nobody likes to wait beside a quiet telephone. Suresh looks at the number 15.

> **Suresh:** "Has it been there all the time? From the first evening?"

For that, the newest file isn't enough. They need all the years.

> **Suresh:** "Then load them all!"
>
> **Nisha:** "One moment. First, I want to know how heavy they are."

That's the second rule for large data. **Look at the size before you load it.** The number of rows stands in the table of contents, so it costs nothing. For the memory, load one small file and calculate, as you did with the time:

```python
import pyarrow.parquet as pq

files = sorted(Path("evening").glob("*.parquet"))
rows = sum(pq.read_metadata(file).num_rows for file in files)
print(len(files), "files,", f"{rows:,} rows")

one = pd.read_parquet(files[0])
print(one.tail(2).to_string())
row = one.memory_usage(deep=True).sum() / len(one)
print(f"{row * 40_000_000 / 1e9:.1f} GB for 40 million rows")
```

```text
12 files, 1,422,119 rows
         evening     room  number   what  colour    place
25766 2015-12-31  Bikaner     906   book   black  shelf 8
25767 2015-12-31  Bikaner     907  scarf  yellow  shelf 3
2.9 GB for 40 million rows
```

On this page, you only have the part from Bikaner. On the stick, there are the lists of thirty rooms, and together, they have 40 million rows.

- `pyarrow` is the package with which pandas opens Parquet files. `read_metadata` reads only the table of contents.
- `glob("*.parquet")` finds all the files that end like this.
- `memory_usage(deep=True)` counts the bytes, also the ones of the texts. Divided by the number of rows, that's the weight of one row. And `1e9` bytes are one GB.

The computer in this room has 4 GB of memory. Windows and the browser already need half of it. And pandas often needs more than the table itself, because many steps make a copy. A good rule is: your table should fit into the free memory two or three times. If it doesn't, the computer gets slower and slower, and then the program stops with a `MemoryError`, or it just disappears.

What can you do? Try it in this order:

| Step | In code | When it's enough |
|---|---|---|
| Read only the columns that you need | `columns=[...]` for Parquet, `usecols=[...]` for CSV | Nearly always the first step |
| Read only the rows that you need | `filters=[("what", "==", "kettle")]` for Parquet | You're looking for a few things |
| Use smaller types | `astype("category")` for words that come again and again | The table is only a little too large |
| Read it piece by piece | `for piece in pd.read_csv(file, chunksize=100_000):` | You only count or add up |
| Ask the files, and don't load the table | DuckDB or Polars | Everything else, also groups and joins |

You've just seen the second step, and it would help here, too, because it's only one kettle. But for groups over all the 40 million rows, or a `merge` with them, it's no longer enough. So Nisha takes the last step. It works for both.

## Ask the files

**DuckDB** is a database, but there's no server and nothing to set up. It's a package, like pandas, and it runs inside your program. You add it with `uv add duckdb`. You ask it in SQL. And in the place where you usually write the name of a table, you can write the name of a file. The star means: all the files that end like this.

```python
import duckdb

start = perf_counter()
places = duckdb.sql("""
    select place, min(evening) as first, max(evening) as last, count(*) as evenings
    from 'evening/*.parquet'
    where room = 'Bikaner' and number = 15
    group by place
    order by first
""").df()
print(f"{perf_counter() - start:.2f} seconds")
print(places.to_string())
```

```text
0.18 seconds
            place      first       last  evenings
0         shelf 3 2015-08-11 2016-09-13       400
1  cellar, box 31 2016-09-14 2026-08-16      3624
```

Read the last column slowly. 400 evenings on a shelf, and 3,624 in a box. For 4,024 evenings, somebody has written this kettle on a list. And in all this time, nobody has asked for it there.

The telephone is still quiet. It's twenty-five to nine.

What did DuckDB do in this moment? It didn't load 40 million rows. It looked at the table of contents of each file and read only the four columns from the question. Then it went through them piece by piece, on all the cores of the computer, and kept only the rows of this one kettle. If a result in between gets too large for the memory, it can put a part of it on the disk. So it works with files that are larger than your memory.

- In SQL, `where` keeps the rows that you want, and `group by place` makes one line for each place. For each of them, `min(evening)` and `max(evening)` are the first and the last day, and `count(*)` counts the rows. `order by` sorts the result. There's a whole chapter about this: [Ch 3 · Groups and sums](#sql-grouping).
- `.df()` turns the answer into a pandas table. The heavy work is done by DuckDB, and for the small rest, you have everything that you know.
- It also works the other way round. In the `from`, you can write the name of a DataFrame: `duckdb.sql("select count(*) from found")`.

Then there's a noise in the telephone.

> **Pankaj:** "I have it. It's all green. And the lid is tied on with a red thread."

Suresh hasn't told him anything about a thread. He opens a drawer and takes out his first book. On the first page, in the first line, it says: *kettle, brass, bus 40, lid tied on with red thread.*

A match isn't a proof. But this is one.

> **Suresh:** "Pankaj. Can you run?"

## And Polars?

There's a third name that you'll hear often. **Polars** is a library for tables, like pandas, but it was built later and from zero. It uses all the cores of your computer, and it can be **lazy**. That means: it doesn't do each step at once. It collects them first, makes a plan, and leaves out what nobody needs. Only `collect()` starts the work.

Which rooms have the most umbrellas? Here's the same question in Polars:

```python
import polars as pl

plan = (pl.from_pandas(found).lazy()
        .filter(pl.col("what") == "umbrella")
        .group_by("room")
        .agg(pl.len().alias("umbrellas"))
        .sort("umbrellas", descending=True)
        .head(3))
print(plan.collect())
```

```text
shape: (3, 2)
┌─────────┬───────────┐
│ room    ┆ umbrellas │
│ ---     ┆ ---       │
│ str     ┆ u32       │
╞═════════╪═══════════╡
│ Tonk    ┆ 2084      │
│ Bikaner ┆ 1872      │
│ Jodhpur ┆ 1796      │
└─────────┴───────────┘
```

On your own computer, the first line would be `pl.scan_parquet("found.parquet")`. Then Polars reads only what the plan needs, just like DuckDB. In the browser, Polars can't open Parquet files yet, so here, it gets the table from pandas.

You can read it nearly like pandas. `pl.len()` counts the rows of each group, and `alias` gives the new column its name. But there's no index, and a column is written as `pl.col("what")`. That's the price: it's a new language for something that you can already do.

(Versions on 31 December 2026: DuckDB 2.0.1 and Polars 2.2.0 are the newest ones. This page runs DuckDB 1.5.1 and Polars 1.33.1, because that's what the browser has. The code on this page is the same.)

## When is pandas enough?

| Tool | Good for | What decides |
|---|---|---|
| pandas | Tables that fit into your memory. Cleaning, charts, everything from this track | It fits into the free memory two or three times, and the answer comes quickly enough |
| DuckDB | Large files on one computer. Questions that you can ask in SQL | The files are too big to load, or your team knows SQL |
| Polars | Large tables on one computer, with many steps in Python | You're writing something new, and pandas is too slow or needs too much memory |
| Spark | Data that's too big for one computer, or that already lies in a data platform | It needs many computers, or it's already there |

So you can go this way. (*Fits* means two or three times, as you know now.)

```mermaid
flowchart TB
  A[The program is too slow] --> B{Loop over rows?}
  B -->|yes| C[Use columns or merge]
  B -->|no| D{Fits into memory?}
  D -->|yes| E[Stay with pandas]
  D -->|no| F{One computer enough?}
  F -->|yes| G[DuckDB or Polars]
  F -->|no| H[Spark]
```

The fact that decides is **the memory, not the number of rows**. "We have big data" is a feeling. "We need 3 GB, and 2 GB are free" is a fact. And most tables in this world are smaller than people think. Today, half a million rows sounded like a lot, and pandas needed less than a second. It only had to be asked in the right way.

DuckDB or Polars? Both are fast, and both can do it. If the people around you think in SQL, take DuckDB. If they'd rather write Python, take Polars. You don't have to choose for ever, because both of them read Parquet, and both can give you a pandas table.

And Spark isn't a faster pandas. For a small table, it's even slower, because many computers first have to talk about the work. You'll find out when it's worth it in [Chapter 4 · Azure Databricks and Apache Spark internals](#de-spark-internals).

## Production checklist: before you say "it's too slow"

- [ ] I've measured it, and I know which line needs the time.
- [ ] I've run it on a small piece, up to the last line, and calculated how long all of it takes.
- [ ] There's no loop over the rows of a large table, and no `apply(..., axis=1)`.
- [ ] Nothing searches the same table again and again. A `merge` does it once.
- [ ] A long run saves its result in a file, so that the next question doesn't start it again.
- [ ] A test compares the fast version with the slow one.
- [ ] I know how much memory the table needs, and how much is free.
- [ ] I read only the columns and rows that I need.
- [ ] Tables that a program reads again are saved as Parquet, not as CSV.
- [ ] If I use only a part of the data, I say so next to the result.
- [ ] I take a new tool only when I can say which limit I've reached.

## Interview corner

**1. A pandas program needs forty minutes. What do you do first?**

<details><summary>Show answer</summary>

I measure. I run it on a small piece and look where the time goes: reading, calculating or writing. Then I look for loops over rows, for `apply` with `axis=1`, and for a search in a whole table inside a loop. Column operations and a `merge` often help more than any new tool. I keep the slow version for a test, and compare the results. Only when the memory is the limit do I think about DuckDB, Polars or Spark.

</details>

**2. Why is Parquet better than CSV for analysis?**

<details><summary>Show answer</summary>

It keeps the data column by column. So a question that needs three of fifty columns reads only three, and equal values pack well. The types are stored in the file, so nobody has to guess them. And each row group has statistics, usually the smallest and largest value of a column, so whole pieces can be jumped over.

A strong answer adds the other side: people can't read it directly, and you can't just add a line at the end. For small files that people exchange, CSV is fine.

</details>

**3. What do "projection pushdown" and "predicate pushdown" mean?**

<details><summary>Show answer</summary>

Projection means the columns, and predicate means the filter. Pushdown means that both go down to the place where the file is read. So the program doesn't load everything and throw most of it away. It reads only the columns that the question needs, and jumps over the pieces in which the filter can't be true. DuckDB, Polars in lazy mode and Spark do this by themselves.

</details>

**4. When would you take Spark, and when not?**

<details><summary>Show answer</summary>

When the data or the work is too much for one computer, or when the data already lies in a platform where Spark is the normal tool. For a table of a few gigabytes, one computer with DuckDB or Polars is usually faster and simpler, because nothing has to travel between computers. I'd also ask how fast the data grows, and who looks after the program later.

</details>

## Check your understanding

**1. Inside Suresh's loop, there were only fast column operations. Why did the program still need forty minutes?**

<details><summary>Show answer</summary>

Because it went through the whole table again for each of the 50,000 questions. One look was fast, but there were 50,000 of them. The `merge` goes through each table only once.

</details>

**2. A program needs 3 seconds for 1,000 rows. There are 2 million rows. How long will it take, and what do you have to be careful about?**

<details><summary>Show answer</summary>

2 million is 2,000 times as much, so it's about 6,000 seconds, or 100 minutes. But this only works if the time grows in the same way as the rows. If each row is compared with all the others, twice as many rows need four times as long. So measure two different sizes, for example 1,000 and 2,000 rows.

</details>

**3. Somebody says: "Let's take only the last two years, then it's fast." When is that all right?**

<details><summary>Show answer</summary>

While you're writing and testing the program, always. For the result, only if the question is really about these two years, and if you write it next to the number. Otherwise, you don't know what you've missed. In this chapter, it would've been the kettle.

</details>

**4. A table has 10 million rows, and one row needs 300 bytes. Your computer has 8 GB of memory, and 4 GB are free. Is pandas a good idea?**

<details><summary>Show answer</summary>

10 million times 300 bytes is 3 GB. It fits once, but it should fit two or three times, because many steps make a copy. So it's risky. First, read only the columns that you need, and use `category` for words that come again and again. If that isn't enough, ask the files with DuckDB or Polars.

</details>

## Key takeaways

On Tuesday morning at ten past five, bus 40 stops at its stand. On the front seat, there's a kettle, with the belt across it. The driver says that it was the quietest passenger of the night.

At seven, Gopal comes across the yard to open his stall. The kettle is standing on the counter. He looks at it for a long time. Then he puts one finger on the red thread.

> **Gopal:** "My mother tied that on. So that the lid doesn't get lost."

Suresh is standing behind him. He hasn't slept much.

> **Suresh:** "So now you're going home."
>
> **Gopal:** "Of course. I've always said so."

At ten, Anita needs four minutes. *One in seven.* Nobody asks anything after that. The head office says yes, to one list for all 38 rooms. And the new list gets the column `given_back`, for the day on which a thing was fetched. The old tables always had it, but the morning list didn't.

At six in the evening, Gopal washes the last glass, closes the stall, and takes the kettle under his arm. Suresh shakes his hand and doesn't know what to say. Gopal walks across the yard and over the road, and stops at the house with the blue door. Suresh knows this door. He's always thought that Gopal only rents a bed there. Gopal looks for his key.

> **Suresh:** "The bus to Bikaner is over there."
>
> **Gopal:** "What should I do in Bikaner? I'm going home. I've lived here for ten years. Tomorrow at seven, there's tea."

Suresh needs a moment before he can say anything.

> **Suresh:** "Did you never ask for it in Bikaner?"
>
> **Gopal:** "No. I was always afraid that it's there."

He opens the blue door. Then he turns round again, to Nisha.

> **Gopal:** "The other program, the slow one. Could he have that back? That was three teas in one afternoon."

- Try a small piece first, look at the clock, and calculate the rest.
- A loop over many rows is slow. Calculate with whole columns.
- Don't search the same table again and again. One `merge` answers all the questions at once.
- A fast version must give the same answer as the slow one. Test it.
- Parquet keeps the columns together, knows the types, and lets a program read only what it needs.
- The memory decides, not the number of rows. If the table doesn't fit two or three times, ask the files with DuckDB or Polars.
- When answers are fast, people ask more. Sometimes, the last question is the important one.

## Sources

- [pandas · Scaling to large datasets](https://pandas.pydata.org/docs/user_guide/scale.html)
- [DuckDB · Reading and writing Parquet files](https://duckdb.org/docs/2.0/data/parquet/overview.html)
- [DuckDB · Tuning workloads](https://duckdb.org/docs/2.0/guides/performance/how_to_tune_workloads.html)
- [Polars · Lazy API](https://docs.polars.io/user-guide/lazy/)
- [Apache Parquet · Concepts](https://parquet.apache.org/docs/concepts/)

## Next steps

- Do it yourself, here in the browser: [A red light for the school](#labs/lab-py-big). In this lab, you make a slow program fast. It takes 25 minutes.
- Before this page: [Ch 9 · Nearly nothing](#py-tests).
- Next in this track: [Ch 11 · The last of two hundred](#py-spark), about the same work with Spark. The head office wants the new list for all 38 rooms every night, together with the tickets and the ways of all the buses. That doesn't fit on any computer that Nisha knows.

Do you want to go on with this page on your own computer? Then you need its files. These lines make them:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block. They invent the things, the questions, and the evening lists from Bikaner. The numbers come from a random generator with a fixed start, so they're the same each time.

```python
# files
from importlib.util import find_spec
from pathlib import Path
import numpy as np
import pandas as pd

rng = np.random.default_rng(1108)
ROOMS = np.array("""Ajmer,Alwar,Anupgarh,Banswara,Baran,Barmer,Beawar,Bharatpur,Bhilwara,Bikaner,Bundi,Chittorgarh,Churu,Dausa,
Dholpur,Didwana,Dungarpur,Ganganagar,Hanumangarh,Jaipur,Jaisalmer,Jalore,Jhalawar,Jhunjhunu,Jodhpur,Karauli,Kishangarh,Kota,
Nagaur,Pali,Phalodi,Pratapgarh,Rajsamand,Sawai Madhopur,Sikar,Sirohi,Tonk,Udaipur""".replace("\n", "").split(","))
WHAT = np.array(["umbrella", "bag", "phone", "keys", "cap", "book", "bottle", "scarf", "glasses", "slipper", "shawl", "jacket", "lunch box"])
COLOUR = np.array(["black", "blue", "red", "green", "brown", "grey", "white", "yellow"])
DAYS = np.arange(np.datetime64("2015-08-10"), np.datetime64("2026-08-17"))
place = {name: i for i, name in enumerate(ROOMS)}

# each bus has two ends, and each end has a room
ends = np.array([rng.choice(38, 2, replace=False) for _ in range(91)])
for bus, a, b in [(14, "Jaipur", "Ajmer"), (61, "Jaipur", "Kota"), (45, "Udaipur", "Jodhpur"), (40, "Bikaner", "Jaipur")]:
    ends[bus] = place[a], place[b]

# half a million things
n = 481_360
day, bus, side = np.sort(rng.integers(0, len(DAYS), n)), rng.integers(1, 91, n), rng.integers(0, 2, n)
back = day + rng.integers(1, 40, n)
found = pd.DataFrame({
    "room": ROOMS[ends[bus, side]], "what": rng.choice(WHAT, n), "colour": rng.choice(COLOUR, n), "bus": bus, "found": DAYS[day],
    "given_back": np.where((rng.random(n) < 0.35) & (back < len(DAYS)), DAYS[np.minimum(back, len(DAYS) - 1)], np.datetime64("NaT"))})
kettle = pd.DataFrame({"room": ["Bikaner"], "what": ["kettle"], "colour": ["brass"], "bus": [40], "found": [DAYS[1]]})

# fifty thousand people who heard a no: some of their things lay at the other end of the line
hit = np.sort(rng.choice(n, 7_000, replace=False))
m = 43_217
bus2, side2 = rng.integers(1, 91, m), rng.integers(0, 2, m)
asked = pd.concat([
    pd.DataFrame({"room": ROOMS[ends[bus[hit], 1 - side[hit]]], "what": found["what"].to_numpy()[hit], "colour": found["colour"].to_numpy()[hit],
                  "bus": bus[hit], "lost": DAYS[day[hit]]}),
    pd.DataFrame({"room": ROOMS[ends[bus2, side2]], "what": rng.choice(WHAT, m), "colour": rng.choice(COLOUR, m), "bus": bus2,
                  "lost": DAYS[rng.integers(0, len(DAYS), m)]})])
early = (asked["room"] == "Jaipur") & (asked["lost"] <= DAYS[1])
asked = pd.concat([asked[~early], pd.DataFrame({"room": ["Jaipur"], "what": ["kettle"], "colour": ["brass"], "bus": [40], "lost": [DAYS[1]]})])
asked = asked.sort_values("lost", kind="stable", ignore_index=True)

found = pd.concat([found, kettle]).sort_values("found", kind="stable", ignore_index=True)
for table in (found, asked):
    table.insert(1, "number", table.groupby("room").cumcount() + 1)
found.to_csv("found.csv", index=False)
asked.to_csv("asked.csv", index=False)

# what lay in Bikaner on each evening, one file for each year; only for the blocks that need it
if find_spec("pyarrow"):
    here = found[found["room"] == "Bikaner"].reset_index(drop=True)
    first = here["found"].to_numpy()
    last = np.where(here["given_back"].notna(), here["given_back"], here["found"] + pd.to_timedelta(rng.integers(20, 60, len(here)), unit="D"))
    keep = (here["what"] == "kettle") | (here["given_back"].isna() & (rng.random(len(here)) < 0.02))
    last = np.minimum(np.where(keep, DAYS[-1] + 1, last), DAYS[-1] + 1)
    length = ((last - first) / np.timedelta64(1, "D")).astype(int)
    row = np.repeat(np.arange(len(here)), length)
    age = np.arange(len(row)) - np.repeat(np.cumsum(length) - length, length)
    shelf, box = rng.integers(1, 9, len(here)), rng.integers(1, 60, len(here))
    box[here["what"] == "kettle"], shelf[here["what"] == "kettle"] = 31, 3
    names = np.array([f"shelf {i}" for i in range(10)] + [f"cellar, box {i}" for i in range(61)])
    evening = pd.DataFrame({"evening": first[row] + age.astype("timedelta64[D]"), "room": "Bikaner", "number": here["number"].to_numpy()[row],
        "what": here["what"].to_numpy()[row], "colour": here["colour"].to_numpy()[row], "place": names[np.where(age < 400, shelf[row], 10 + box[row])]})
    evening = evening.sort_values(["evening", "number"], ignore_index=True)
    Path("evening").mkdir()
    for year, table in evening.groupby(evening["evening"].dt.year):
        table.to_parquet(f"evening/{year}.parquet", index=False)
```

</details>
