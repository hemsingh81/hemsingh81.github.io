---
title: Ch 7 · The worst room of the four
track: Python for Data, from Zero
date: 2026-12-31
summary: Turn 1,200 rows into four lines with pandas, compare groups, make a pivot table, and draw one honest chart. One of four rooms has to close, the one that gives back the smallest share. The number is found within an hour, and it's correct.
---

One of four rooms has to close, and a table will decide which one. After this page, you can turn 1,200 rows into one line for each room. You can put two questions into one table. You can draw a chart that doesn't exaggerate. And you know what to ask before you call one group better than another.

## Learning objectives

After reading this page, you'll be able to:

- Put rows into groups with `groupby`, and count and compare them.
- Say why the groups sometimes don't add up to the whole table.
- Choose between the mean and the median.
- Make a pivot table with two questions in it.
- Explain how a total and its parts can say the opposite, and find it before others do.
- Draw one bar chart with matplotlib that people can trust.

## In short

`groupby` makes piles. All the rows with the same value go onto one pile, and then each pile gets its own number:

| You want | You write |
|---|---|
| The share for each room | `history.groupby("room")["fetched"].mean()` |
| Several numbers for each room | `.agg(found=("fetched", "size"), …)` |
| Rooms across, kinds down | `history.pivot_table(index="what", columns="room", …)` |
| Also the rows without a kind | `groupby("what", dropna=False)` |
| The number of the pile, beside each row | `.transform("mean")` |
| Bars that lie on their side | `.plot.barh()` |

One thing needs care: a number for a group doesn't say what's in the group.

This page is easier after [Ch 3 · Not one red thing in four hundred](#py-table). You should know masks, `loc` and empty fields. When a block draws a chart, **Run it** shows it, too. The first one takes a little longer.

## Words you need

| Word | Simple meaning |
|---|---|
| Group | All the rows that have the same value in one column |
| Aggregate | Make one number out of many: a sum, a count, a mean |
| Share | A part of the whole, for example 41 of 100 |
| Mean | The average: add everything up, and divide by how many there are |
| Median | The value in the middle, when all the values stand in a row by size |
| Pivot table | A table with one question at the left side and another one along the top |
| Axis | The line with the numbers at the edge of a chart |
| matplotlib | The best-known Python tool for charts. pandas uses it, too |

## Money for three rooms

It's Thursday, 30 July 2026, half past six in the evening. Nine people have just gone home, each of them with a black umbrella. Their wet shoes have left marks all over the floor.

Nisha takes her phone out of her pocket. While they were all standing in the yard with their tea, a message came. She's read it, and she hasn't said a word. She wanted nine people to go home happy first. Now she reads it aloud:

> **Anita:** "From August, I can pay for three rooms, not for four. So one of them has to close. I'll close the one that gives back the smallest share of its things. Please send me the numbers by nine tomorrow."

Suresh asks her to read it again. There are four rooms. Jaipur is his. Kota is Kavya's. In Jodhpur, five people take turns. And in Udaipur, there's Kiran. Her old room in Ajmer closed ten days ago, so it isn't in the numbers.

> **Suresh:** "Kiran has just lost one room! And the new one has a window."
>
> **Nisha:** "Nobody says that it's hers. We don't know yet."
>
> **Suresh:** "And if I call Anita and say that all four are good?"
>
> **Nisha:** "Then she'll ask *how* good. She has to choose, and she wants to be fair about it. She could've just closed the smallest one."

Nisha opens her laptop. For the half-year report, all four rooms sent in their lists last week: each thing that was found, and how long it took until the owner came. She's put them into one file, and she's cleaned the words with the dictionary from Monday. Otherwise, Jodhpur would now have seven piles of umbrellas.

## An empty field is an answer here

```python
import pandas as pd

history = pd.read_csv("history.csv")

print(history.shape)
print(history.head(4))
print("from", history["found"].min(), "to", history["found"].max())
```

```text
(1200, 4)
     room      what    found  days
0    Kota       NaN  2026-01   7.0
1    Kota     phone  2026-01   0.0
2  Jaipur  umbrella  2026-01   NaN
3  Jaipur  umbrella  2026-01   NaN
from 2026-01 to 2026-06
```

- There are 1,200 rows, one for each thing. `found` is only the month.
- `min()` and `max()` give the smallest and the largest value. With text like `2026-01`, that's the first and the last month.
- `days` says how many days it took until the owner came. A 0 means that it was the same day.

The file ends in June, and that's good. Somebody who lost a bag on Tuesday may still come on Saturday. If July were in here, each new bag would look like a failure.

> **Nisha:** "480 of these things are from here. But on Tuesday, there were only 41 on your list. Where are all the others?"
>
> **Suresh:** "At the end of June, the school shop asked for old things. When somebody asks, a thing may leave."

And the empty fields in `days`? In chapter 3, you learned to ask what an empty field means. Here, all four rooms give the same answer: nobody came. So Nisha can make a yes-or-no column from it with `notna()`, the opposite of `isna()`:

```python
history["fetched"] = history["days"].notna()

print(history["fetched"].head(4).tolist())
print(history["fetched"].sum(), "of", len(history))
print(history["fetched"].mean())
```

```text
[True, True, False, False]
576 of 1200
0.48
```

`sum()` counts True as 1 and False as 0. `mean()` divides this sum by the number of rows. So **the mean of a yes-or-no column is the share of yes**. Here it's 0.48, and that's 48 percent.

> **Suresh:** "Not even half."
>
> **Nisha:** "That's all four rooms together. Now each one alone."

## One line for each room

She could write four filters. But there's a tool that does it for all the rooms at once:

```python
print(history.groupby("room")["fetched"].mean())
```

```text
room
Jaipur     0.408333
Jodhpur    0.465385
Kota       0.579167
Udaipur    0.545455
Name: fetched, dtype: float64
```

Read it from left to right: *take the history, make a pile for each room, look at the column fetched, and give me the mean.*

```mermaid
flowchart LR
  A["1,200 rows"] --> B["4 piles, one for each room"]
  B --> C["One mean for each pile"]
  C --> D["One table with 4 lines"]
```

If you stop after `groupby("room")`, there's no table yet. The piles are ready, but you haven't said what to do with them. And always name the column. pandas can't make a mean of words.

Suresh is looking at the first line. He doesn't say anything.

A share doesn't say how many things are behind it. So Nisha asks for several numbers at once. For that, there's `agg`, short for *aggregate*:

```python
rooms = history.groupby("room").agg(
    found=("fetched", "size"),
    with_kind=("what", "count"),
    fetched=("fetched", "sum"),
    share=("fetched", "mean"),
)
rooms["share"] = (rooms["share"] * 100).round(1)
rooms = rooms.sort_values("share", ascending=False)

print(rooms)
```

```text
         found  with_kind  fetched  share
room
Kota       240        232      139   57.9
Udaipur    220        214      120   54.5
Jodhpur    260        252      121   46.5
Jaipur     480        466      196   40.8
```

- Each line in `agg` makes one new column: `new name=("column", "what to do with it")`.
- `size` counts all the rows of the pile. `count` counts only the rows with a value in this column. So 480 things were found in Jaipur, but only for 466 of them somebody has written down what it was.
- `round(1)` keeps one digit after the point.
- The rooms have become the index at the left edge.

> **Suresh:** "Count mine again."

She does, with a filter and without `groupby`. 196 of 480. It's 41 percent, and it's the smallest share of the four. The program is right.

> **Suresh:** "But look at the other column. 196! Nobody gives back more than I do."
>
> **Nisha:** "You also get twice as many. She's asked for the share."

## Make my bar longer

For Anita, Nisha wants to draw it. In a chart, you see at once what you'd have to calculate in a table.

```python
import matplotlib.pyplot as plt

rooms["share"].plot.barh()
plt.show()
```

Three lines, and you have a chart. `barh` draws bars. The *h* stands for horizontal, so they lie on their side, and long names have room. The first row is at the bottom. `plt.show()` puts the chart on the screen.

> **Suresh:** "Then make my bar longer."
>
> **Nisha:** "I can't do that. But I can show you how somebody would make it shorter."

She draws the same four numbers twice more. Only the beginning of the axis is different:

```python
plt.rcParams["font.size"] = 13
fig, (cut, honest) = plt.subplots(2, 1, figsize=(5, 6))

for ax, start in [(cut, 38), (honest, 0)]:
    rooms["share"].plot.barh(ax=ax, color="steelblue")
    ax.set_xlim(start, 60)
    ax.set_xlabel("fetched, in percent")
    ax.set_ylabel("")
    kota, jaipur = rooms["share"].max() - start, rooms["share"].min() - start
    times = (kota / jaipur).round(1)
    print("Axis from", start, "on: Kota's bar is", times, "times as long")

fig.tight_layout()
plt.show()
```

```text
Axis from 38 on: Kota's bar is 7.1 times as long
Axis from 0 on: Kota's bar is 1.4 times as long
```

- `subplots(2, 1)` makes one picture, `fig`, with two places for a chart, one above the other. `ax` is one of these places.
- `set_xlim` says where the axis begins and where it ends.
- `rcParams` sets the size of the letters, and `tight_layout` moves everything so that no text is cut off.
- `fig.savefig("rooms.png")` would write the picture into a file. Then you can send it.

In the upper chart, Jaipur has a tiny bar, and Kota's is seven times as long. In the lower chart, it's only 1.4 times as long. No number is wrong in either of them.

A bar shows its value by its **length**. Cut off the beginning, and the length says something that isn't true. A line shows a value by its *place*, so there the axis may begin somewhere else.

> **Rule:** The axis of a bar chart begins at zero. If you don't touch it, matplotlib does that by itself.

> **Suresh:** "And who draws it like the one at the top?"
>
> **Nisha:** "Somebody who has decided already."

## The family with the six bags

Suresh isn't happy with the honest bar, either.

> **Suresh:** "Then look at how fast I am. When somebody comes, I know where the thing is."

It's a fair wish. This time, `agg` gets a list. Then the columns are simply called like the functions:

```python
days = history.groupby("room")["days"].agg(["count", "mean", "median", "max"])

print(days.round(1))
```

```text
         count  mean  median    max
room
Jaipur     196   8.2     3.0  160.0
Jodhpur    121   4.4     4.0   11.0
Kota       139   4.7     5.0   11.0
Udaipur    120   5.0     5.0   11.0
```

> **Suresh:** "Eight days? On average? Never!"

Kota needs 4.7 days, and Suresh needs 8.2. But look at the last column. Something waited here for 160 days. Nisha sorts his things by days:

```python
jaipur = history[history["room"] == "Jaipur"]

print(jaipur.sort_values("days", ascending=False).head(7))
```

```text
        room what    found   days  fetched
75    Jaipur  bag  2026-01  160.0     True
131   Jaipur  bag  2026-01  160.0     True
190   Jaipur  bag  2026-01  160.0     True
180   Jaipur  bag  2026-01  160.0     True
82    Jaipur  bag  2026-01  160.0     True
20    Jaipur  bag  2026-01  160.0     True
1160  Jaipur  bag  2026-06    8.0     True
```

Six bags, all from the same month, and all of them for 160 days. Suresh begins to laugh.

> **Suresh:** "The family with the six bags! They got off the bus in January, and each of them thought that somebody else had the bags."
>
> **Nisha:** "For 160 days?"
>
> **Suresh:** "Until June. Then they wanted to go on holiday again."

The **mean** adds up all the days and divides the sum by 196 things. These six bags alone bring 960 days with them. Without them, the mean would be 3.5 days, and not 8.2. The **median** does something else. It puts all 196 values in a row by size and takes the one in the middle. Six very old bags hardly move it. There, Suresh has 3 days, and nobody is faster.

> **What decides it?** Do you want to know how long a *normal* thing waits? Take the median. Do you want to plan how much room you need? Take the mean, because the six bags really did stand there. If the two are far apart, look for the few values that do it.

Both leave out the empty fields. So these numbers are only about things that somebody has fetched.

> **Suresh:** "Write to Anita that I'm the fastest!"
>
> **Nisha:** "I'll put it below the chart. But she hasn't asked who's the fastest."

It's twenty to eight. Suresh looks at the four bars again. Then he nods.

> **Suresh:** "Send it. A thing leaves this room when somebody has asked for it. And she's asked for it."

Nisha sends the table and the lower chart. The answer comes after five minutes:

> **Anita:** "Thank you. That's clear, so it's Jaipur. I'm sorry. I'll come at nine tomorrow and tell Suresh myself."

## Who takes the umbrellas?

For a while, you can only hear the rain. Nisha looks for her keys, because she doesn't know where else to look.

Suresh has begun to pack. He doesn't pack his own things. He takes the umbrellas from the wall and ties them together, five at a time.

> **Suresh:** "These will go to Kota, I think. The 61 takes them. Do you know how many hooks Kavya has for umbrellas?"
>
> **Nisha:** "No."
>
> **Suresh:** "Twenty! And here, I get more than three hundred in half a year. All the city buses end here. People sit in them for ten minutes, they look at their phone, they jump out, and the umbrella goes on alone."

He pulls the string tight.

> **Suresh:** "Poor Kavya. Next summer, she'll be the one who gets this message."
>
> **Nisha:** "Why? She works well. She'll work in the same way next summer."
>
> **Suresh:** "But she'll have my umbrellas! A phone rings. In a bag, there's a letter with a name. An umbrella doesn't say anything, and there's a new one at the next corner. So hardly anybody comes. Nine on one day, like today, that has never happened in eleven years."
>
> **Nisha:** "Why haven't you told me that?"
>
> **Suresh:** "Told you what? That it rains? Everybody knows that!"

Nisha has stopped looking for her keys. She's asked how good the four rooms are, but never what's in them. So now she makes a pile for each kind of thing:

```python
kinds = history.groupby("what")["fetched"].agg(["size", "mean"])

print(kinds.sort_values("mean").round(3))
print(kinds["size"].sum(), "things in all groups")
```

```text
          size   mean
what
umbrella   508  0.228
keys       174  0.603
bag        278  0.655
glasses     28  0.714
phone      176  0.807
1164 things in all groups
```

Of 100 phones, about 81 go home. Of 100 umbrellas, only 23 do. That's a much bigger difference than between the rooms!

But Suresh has been adding up with his pencil.

> **Suresh:** "1,164. And before, it was 1,200. Who's got the other 36?"

`groupby` has left them out, and it doesn't tell you. When the field is empty, the row is on no pile. You have to ask for these rows with `dropna=False`:

```python
kinds = history.groupby("what", dropna=False)["fetched"].agg(["size", "mean"])

print(kinds.sort_values("mean").round(3))
print(kinds["size"].sum(), "things in all groups")
```

```text
          size   mean
what
umbrella   508  0.228
NaN         36  0.306
keys       174  0.603
bag        278  0.655
glasses     28  0.714
phone      176  0.807
1200 things in all groups
```

In all four rooms, somebody was sometimes in a hurry and wrote no kind. It was visible the whole evening, in the difference between `size` and `count`, and even in the very first row of the file. Today, nobody can say what these 36 things were. They stay in the numbers for the rooms, and here they get their own line.

> [!NOTE]
> SQL does it differently. There, `GROUP BY` puts all the rows with an empty key into one group of their own. So the same question can give one line more there.

> **Rule:** After each `groupby`, add up the sizes. If the sum isn't the number of rows, some keys are empty.

## The same rooms, kind by kind

Now Nisha needs both questions at once: which room, and which kind of thing? With a list, `groupby` makes a pile for each combination:

```python
both = history.groupby(["what", "room"])["fetched"].agg(["size", "mean"])
print(both.head(5).round(3))

flat = both.reset_index()
print(flat.head(2).round(3))
print(len(flat), "groups")
```

```text
                 size   mean
what    room
bag     Jaipur     60  0.700
        Jodhpur    66  0.606
        Kota       80  0.662
        Udaipur    72  0.653
glasses Jaipur      6  0.833
  what     room  size   mean
0  bag   Jaipur    60  0.700
1  bag  Jodhpur    66  0.606
20 groups
```

In the first table, the index has two levels: the kind, and inside it the room. `bag` is written once, but it belongs to four rows. `reset_index()` makes normal columns out of the index again.

Twenty lines are hard to compare. It's easier when the rooms stand side by side. That's a **pivot table**:

```python
shares = history.pivot_table(index="what", columns="room",
                             values="fetched", aggfunc="mean")

print((shares * 100).round(1))
```

```text
room      Jaipur  Jodhpur  Kota  Udaipur
what
bag         70.0     60.6  66.2     65.3
glasses     83.3     66.7  75.0     62.5
keys        65.0     58.3  56.8     61.9
phone       87.5     83.3  75.0     80.0
umbrella    25.9     17.7  20.0     15.4
```

- `index` goes down the left side, and `columns` goes along the top.
- `values` is the column that you want to calculate with, and `aggfunc` says how. If you leave `aggfunc` out, it's the mean.
- `pivot_table` leaves out the empty keys, too, so the 36 aren't in here.

Suresh puts on his glasses and reads the first line aloud, from left to right. Then the second one. Then he goes more slowly.

> **Suresh:** "Bags, 70. That's the highest. Keys, 65. The highest. Phones, 87 and a half. Umbrellas... Nisha, your program has mixed up the rooms."

So Nisha checks it. `idxmax` gives the name of the column with the highest value in each line, and `idxmin` the one with the lowest. Here, `axis="columns"` means: go from column to column. It isn't the axis of a chart.

```python
print(pd.DataFrame({
    "highest": shares.idxmax(axis="columns"),
    "lowest": shares.idxmin(axis="columns"),
}))
```

```text
         highest   lowest
what
bag       Jaipur  Jodhpur
glasses   Jaipur  Udaipur
keys      Jaipur     Kota
phone     Jaipur     Kota
umbrella  Jaipur  Udaipur
```

In every kind of thing, Jaipur gives back the largest share. And taken together, it gives back the smallest one. It's the same file. Only Suresh's 14 things without a kind are missing here, and they don't change the picture.

## Both tables are true

How can the best room in every line be the last one in the total? Nisha takes a pencil and makes it small: two rooms, and ten things in each.

| Fetched | First room | Second room |
|---|---|---|
| Umbrellas | 2 of 8 | 1 of 5 |
| Phones | 2 of 2 | 4 of 5 |
| Together | 4 of 10 | 5 of 10 |

Begin at the bottom. Four of ten against five of ten. The second room looks better.

Now take only the umbrellas. Two of eight is a quarter. One of five is only a fifth. The first room is better.

Now the phones. The first room gives back both of them. The second one gives back four of five. The first room is better again.

It's better both times. It just has more umbrellas, and umbrellas pull the total down.

Is it the same in the real rooms? Nisha counts how many things of each kind they have. `margins=True` adds the sums at the edge:

```python
counts = history.pivot_table(index="room", columns="what", values="fetched",
                             aggfunc="count", margins=True)
print(counts)
print((counts["umbrella"] / counts["All"] * 100).round(1))
```

```text
what     bag  glasses  keys  phone  umbrella   All
room
Jaipur    60        6    40     40       320   466
Jodhpur   66        6    48     36        96   252
Kota      80        8    44     60        40   232
Udaipur   72        8    42     40        52   214
All      278       28   174    176       508  1164
room
Jaipur     68.7
Jodhpur    38.1
Kota       17.2
Udaipur    24.3
All        43.6
dtype: float64
```

`count` is right here, because `fetched` is never empty. And now look at the column *umbrella*. In Kota, about one thing in six is an umbrella. In Jaipur, it's two of three.

So Suresh's 41 percent are mostly made of umbrellas. He gives back 26 of 100 umbrellas. That's more than anybody else, but it's a small number, and it counts for two thirds of his room. Kavya's 58 percent are mostly made of bags and phones, and most people come back for those.

When each group says one thing and the total says the opposite, it's called **Simpson's paradox**. Nobody has made a mistake in the calculation. The groups are just not filled with the same things.

These are two answers to two questions:

| The question | Where the answer is | The answer |
|---|---|---|
| Which room gives back the smallest share of its things? | One line for each room | Jaipur, 41 percent |
| Which room gives back less than others, if they get the same things? | Kind by kind | Not Jaipur. And no other room is last in every kind |

Anita has asked the first question. But why does she ask? She wants to close the room that works worst. The first number can't tell her that, because the rooms don't get the same things. So she needs the second one.

> **What decides it?** Ask what somebody wants to do with the number. To know how many things went home, take the total. To compare how well the rooms work, compare the same things with the same things.

Split by something that a room can't choose, like the kind of thing that people lose. Don't try one column after the other until you like the result.

## Move the umbrellas and count again

> **Suresh:** "But will she believe that? It sounds like an excuse. *My umbrellas are to blame.*"
>
> **Nisha:** "Then I'll do what you said about Kavya. I'll give her your umbrellas, and I'll count again."

She does it in a copy of the table. And she makes it easy for Kota. There, only 20 of 100 umbrellas are fetched. But she lets all 83 that were fetched here find their owner in Kota, too.

```python
after = history.copy()
his = (after["room"] == "Jaipur") & (after["what"] == "umbrella")
after.loc[his, "room"] = "Kota"

print(his.sum(), "umbrellas go to Kota")
print((after.groupby("room")["fetched"].mean() * 100).round(1))
```

```text
320 umbrellas go to Kota
room
Jaipur     70.6
Jodhpur    46.5
Kota       39.6
Udaipur    54.5
Name: fetched, dtype: float64
```

Earlier this evening, Kota was the best room with 58 percent. Now it's the worst one, with 40. And the best one is Jaipur, with 71! Not one more thing has found its owner, and not one less. *The worst room* has just moved, together with the umbrellas. And next year, Anita would close Kota.

One question is still open. What would be a fair number for a room? For that, Nisha needs to know beside each single thing how often this *kind* of thing is fetched. `agg` gives one line for each pile, but `transform` gives every row the number of its pile:

```python
known = history.dropna(subset=["what"]).copy()
known["usual"] = known.groupby("what")["fetched"].transform("mean")
print(known[["room", "what", "fetched", "usual"]].head(3).round(3))

fair = known.groupby("room").agg(fetched=("fetched", "sum"), usual=("usual", "sum"))
fair["more"] = fair["fetched"] - fair["usual"]
print(fair.round(1))
```

```text
     room      what  fetched  usual
1    Kota     phone     True  0.807
2  Jaipur  umbrella    False  0.228
3  Jaipur  umbrella    False  0.228
         fetched  usual  more
room
Jaipur       191  173.0  18.0
Jodhpur      119  127.4  -8.4
Kota         137  142.2  -5.2
Udaipur      118  122.3  -4.3
```

- `dropna(subset=["what"])` leaves out the 36 things without a kind.
- Beside each umbrella stands 0.228, and beside each phone 0.807. Add them up for one room, and you know how many things *usually* go home from a shelf like this one.
- With Suresh's shelf, 173 would be usual. He's given back 191. The other five of his 196 have no kind.
- His own umbrellas are in this *usual*, too. If Nisha compared him only with the other three rooms, he'd look even better.

> **Suresh:** "Eighteen more! So I have the best room. Write that at the top."
>
> **Nisha:** "I can write that yours isn't the worst. The best, I don't know. For phones, you have 35, and 32 would be usual. Three phones can also be luck. And six of your bags belong to one family. Without them, your share for bags is nearly the same as Kota's."

The other three rooms are 4 to 8 things below. In Jodhpur, it's 8 things in 26 weeks, so one thing in about three weeks. That isn't a bad room.

> **Suresh:** "And if the second table had been bad for me, too?"
>
> **Nisha:** "Then I'd have sent Anita that one, too."

## One chart for nine o'clock

It's nine in the evening. Anita has already read one chart today, and it was clear. The new one has to be just as clear. Before Nisha writes any code, she answers six questions:

1. **What's the question?** Does it depend on the room, or on the thing?
2. **Which form?** Shares are compared by their length, so it's bars. The names need room, so the bars lie on their side.
3. **Where does the axis begin?** At zero. It ends at 100, because a share can't be larger.
4. **Which order?** From the smallest share to the largest.
5. **Which colour?** One, for the room that it's about. The others are grey.
6. **What's the title?** The answer, in one sentence. *Share by room and kind* only says what's in the chart.

```python
big = history[history["what"].isin(["umbrella", "keys", "bag", "phone"])]
table = big.pivot_table(index="what", columns="room", values="fetched") * 100
table = table.loc[["phone", "bag", "keys", "umbrella"],
                  ["Kota", "Udaipur", "Jodhpur", "Jaipur"]]
grey = ["#d2d2d2", "#bcbcbc", "#a6a6a6"]

fig, ax = plt.subplots(figsize=(5, 6))
table.plot.barh(ax=ax, width=0.85, color=grey + ["#e8833a"], legend=False)
for room, bars in zip(table.columns, ax.containers):
    ax.bar_label(bars, labels=[room, "", "", ""], label_type="center", fontsize=12)

ax.set_title("It depends on the thing\nmore than on the room", loc="left", fontweight="bold")
ax.text(30, 3, "Orange is Jaipur:\n320 of its 480 things\nare umbrellas", va="center")
ax.set_xlim(0, 100)
ax.set_xlabel("fetched by the owner, in percent")
ax.set_ylabel("")
ax.spines[["top", "right"]].set_visible(False)
fig.tight_layout()
plt.show()
```

The code draws this chart:

![A chart with horizontal bars in four groups, one bar for each room. Umbrellas: 15 to 26 percent. Keys: 57 to 65. Bags: 61 to 70. Phones: 75 to 88. In each group, the bar of Jaipur is the longest one. The title says: It depends on the thing more than on the room. Beside the umbrellas, it says: Orange is Jaipur, 320 of its 480 things are umbrellas](files/py-groups-chart.webp)

- The `loc` of the table chooses the kinds and the rooms, and it puts them into this order. `barh` begins at the bottom, so *umbrella* stands last.
- `ax.containers` holds the bars of each room. `zip` walks through two lists at the same time.
- `bar_label` writes the names of the rooms into the lowest group. `labels` has one text for each group, and three of them are empty.
- In `set_title`, `loc` only means the place. It has nothing to do with the `loc` of a table.

First look at the umbrellas at the top. They're far away from all the others. Then look inside one group. There, the bars are much closer together, and the orange one is the longest, each time.

Nisha also says what isn't in it: *Behind each grey bar, there are between 36 and 96 things. The 28 pairs of glasses aren't shown, because that's too few to compare. For 36 things, nobody wrote down what they were.*

At ten to ten, the chart goes out. She doesn't hide the first number. It's still correct:

> **Nisha:** "Your question was: which room gives back the smallest share? That's Jaipur, with 41 percent. Please look at this chart before you close it."

Three minutes later, there's a very short answer.

> **Anita:** "I'll come at nine."

## pandas, SQL, Excel or Power BI

Nearly every tool for data can make groups. Which one should Nisha take?

| Tool | Good at | Weak at | Take it when |
|---|---|---|---|
| `groupby` and `pivot_table` in pandas | Steps that build on each other, like *move the umbrellas and count again* | Only people who write Python can ask the next question | You're still looking for the right question |
| `GROUP BY` in SQL | Millions of rows, and they stay where they are | Many small steps, one after the other, become a long query | The data is in a database, and you know the question |
| A pivot table in Excel | You drag a field, and you see the answer at once | What you did to the data before that isn't written down | It's a small table, and you're alone with it |
| A report in Power BI | Many readers, always new data, and everybody can filter | Somebody has to build it and look after it | The same question comes back each week |

The fact that decides: **who asks the next question, you or the reader?** Tonight, it was always Nisha or Suresh, and each answer brought up a new question. So pandas was right. If Anita wants to look by herself each month, she needs a report where she can click.

Honestly: for four rooms and five kinds, a pivot table in Excel would've shown the same surprise, if you give it a column with 1 for fetched and 0 for not fetched. The tool wasn't the difficult part. Somebody had to say the word *umbrella*.

The same piles in a database: [Ch 3 · Groups and sums](#sql-grouping). In a report: [Ch 4 · Forty dresses at the average price](#pbi-measures).

## Production checklist: before you compare groups

- [ ] I can say what somebody will do with the number.
- [ ] The sizes of all groups add up to the number of rows. If not, I've looked with `dropna=False`.
- [ ] Beside each share, there's the number of things behind it.
- [ ] I've asked what's in the groups, and if they're filled with the same things.
- [ ] Things that are too new to have a result aren't counted, and I say so.
- [ ] I've compared the mean with the median.
- [ ] The bars begin at zero, and the title says the message.
- [ ] I'd have sent the result to the same people if it had been the opposite.

## Interview corner

**1. What's the difference between `size` and `count` after a `groupby`?**

<details><summary>Show answer</summary>

`size` counts the rows of each group. `count` counts, for a column, only the rows that have a value there. In SQL, that's `COUNT(*)` and `COUNT(column)`. If the two are different, there are empty fields.

</details>

**2. The groups of a `groupby` don't add up to the whole table. Why?**

<details><summary>Show answer</summary>

Some rows have an empty key. pandas leaves them out, and it gives no message. With `dropna=False`, they become a group of their own. In SQL, they're one group without asking. So I compare the sum of the sizes with the number of rows, and I report the rest.

</details>

**3. Team A solves 70 percent of its tickets in one day, and team B only 50. Is team A better?**

<details><summary>Show answer</summary>

I can't say it yet. I'd ask which tickets each team gets. Perhaps team B gets the hard ones. So I compare the same kind of ticket with the same kind. If team B is better in each kind, but worse in total, that's Simpson's paradox. I'd show both tables, together with the number of tickets, and ask what the comparison is for.

A strong answer adds: I also ask *how* a ticket gets to a team. That tells me which column to split by. If I try enough columns, sooner or later I'll find one that shows what I'd like to see.

</details>

**4. When do you use `transform` and not `agg`?**

<details><summary>Show answer</summary>

`agg` makes the table smaller: one line for each group. `transform` keeps all the rows, and each row gets the value of its group. I use it when I want to compare a row with its own group, for example a thing with what's usual for its kind. In SQL, a window function does the same: `AVG(...) OVER (PARTITION BY ...)`.

</details>

## Check your understanding

**1. The column `paid` holds True and False. How do you get the share of paid orders for each shop?**

<details><summary>Show answer</summary>

`orders.groupby("shop")["paid"].mean()`. True counts as 1 and False as 0, so the mean is the share. Take the size with it: 100 percent of one order says little.

</details>

**2. The mean waiting time is 26 minutes, and the median is 4. What has happened?**

<details><summary>Show answer</summary>

A few people waited very long, and they pull the mean up. Sort by the waiting time and look at the largest values. Perhaps they're real, like the six bags. Perhaps somebody forgot to press *finished*.

</details>

**3. A bar chart shows 95 and 97 percent, and one bar is three times as long as the other. How is that possible?**

<details><summary>Show answer</summary>

The axis begins at 94. Then the bars have the lengths 1 and 3. From zero on, they'd be nearly the same.

</details>

**4. Why does Jaipur have the smallest total, although it has the largest share in each kind?**

<details><summary>Show answer</summary>

Two thirds of its things are umbrellas, and umbrellas are hardly ever fetched. In the total, the kind with the most things counts most.

</details>

## Key takeaways

On Friday at nine, Anita is standing in the door with a folder. Her hair is wet, and so are her shoes. Suresh gives her a towel.

> **Suresh:** "Don't you have an umbrella?"
>
> **Anita:** "I had one until half past eight. It's still on the bus."
>
> **Suresh:** "Which bus? What colour? I'll call them!"
>
> **Anita:** "Oh, leave it. I'll just buy a new one."

It's very quiet. Then Nisha turns her laptop round. Anita looks at the chart for a long time, and longest at the top, where the four bars are so short.

> **Anita:** "So there's no bad room. There's one that's full of umbrellas."
>
> **Suresh:** "Three hundred and twenty. And yours."

No room closes. But the money is still missing. So Anita calculates once more. If each of the four rooms gives up a quarter of its space, that's one whole room, too. So the letter on the door comes true for all four, and Anita stays until the evening and measures shelves.

At noon, a van comes and takes what's older than thirty days. From this room, it's three things. But the driver also carries something in: 34 umbrellas. They went to the school shop at the end of June, and nobody there wants one more.

A thing leaves only when somebody has asked for it. The school shop had asked for old things, but not for umbrellas. Suresh thinks about that until the next rain begins. Then he hangs all 34 at stand number 5, and above them a sign: *Take one. Bring it back.* When Anita goes home, it's still raining.

On Monday, 31 of them are hanging there again.

> **Suresh:** "Thirty-one of thirty-four! That's 91 percent. Draw it!"
>
> **Nisha:** "Where does the axis begin?"
>
> **Suresh:** "At zero. It's long enough."

The other three are on the new list of lost things. In the first line, it says: *umbrella, black, stand number 5, taken on Friday by Anita.*

- `groupby` makes a pile for each value, and then one number for each pile.
- The mean of a yes-or-no column is a share. Show the number of rows beside it.
- Rows with an empty key are on no pile. `dropna=False` brings them back.
- A few very large values pull the mean up. The median hardly moves.
- A total can say the opposite of all its parts, when the groups are filled with different things.
- `agg` gives one line for each group, and `transform` gives each row the number of its group.
- Bars begin at zero, one colour has a meaning, and the title says the message.

## Next steps

- Do it yourself, here in the browser: [The man who dropped the most balls](#labs/lab-py-groups). It takes 25 minutes.
- Before this page: [Ch 6 · Nine people for one umbrella](#py-merge).
- Next in this track: [Ch 8 · Forty-seven cells](#py-program), about programs. Anita wants the new list every morning at eight, from all four rooms, and without Nisha. She'll find herself in the first line. But the list lives in 47 small pieces of code on Nisha's laptop. They only work if you run them in the right order, and only Nisha knows it.

Do you want to go on with this page on your own computer? Then you need its file. These lines make it:

<details><summary>How the file on this page is made</summary>

The page has run these lines for you before each block. In `numbers`, there are two numbers for each room and kind: things found, and things fetched.

```python
# files
import random
import pandas, matplotlib  # the tools that read and draw
rnd = random.Random(77)
# room: for each kind (things found, things fetched)
numbers = {
    "Jaipur":  {"umbrella": (320, 83), "bag": (60, 42), "phone": (40, 35), "keys": (40, 26), "glasses": (6, 5), "": (14, 5)},
    "Kota":    {"umbrella": (40, 8), "bag": (80, 53), "phone": (60, 45), "keys": (44, 25), "glasses": (8, 6), "": (8, 2)},
    "Jodhpur": {"umbrella": (96, 17), "bag": (66, 40), "phone": (36, 30), "keys": (48, 28), "glasses": (6, 4), "": (8, 2)},
    "Udaipur": {"umbrella": (52, 8), "bag": (72, 47), "phone": (40, 32), "keys": (42, 26), "glasses": (8, 5), "": (6, 2)}}
rows = []
for room, kinds in numbers.items():
    for what, (found, fetched) in kinds.items():
        for i in range(found):
            month, days = 1 + int(rnd.random() * 6), ""
            if i < fetched:
                days = int(rnd.random() ** 1.3 * (9 if room == "Jaipur" else 12))
            if room == "Jaipur" and what == "bag" and i < 6:
                month, days = 1, 160  # the six bags of one family
            rows.append((month, rnd.random(), room, what, days))
with open("history.csv", "w", encoding="utf-8") as f:
    f.write("room,what,found,days\n")
    for month, _, room, what, days in sorted(rows):
        f.write(f"{room},{what},2026-{month:02},{days}\n")
```

</details>

## Sources

- pandas documentation: [Group by: split-apply-combine](https://pandas.pydata.org/docs/user_guide/groupby.html)
- pandas documentation: [DataFrame.groupby](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.groupby.html)
- pandas documentation: [pivot_table](https://pandas.pydata.org/docs/reference/api/pandas.pivot_table.html)
- pandas documentation: [DataFrameGroupBy.transform](https://pandas.pydata.org/docs/reference/api/pandas.api.typing.DataFrameGroupBy.transform.html)
- pandas documentation: [DataFrame.plot.barh](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.plot.barh.html)
- matplotlib documentation: [Quick start guide](https://matplotlib.org/stable/users/explain/quick_start.html)
- matplotlib documentation: [Axes.bar_label](https://matplotlib.org/stable/api/_as_gen/matplotlib.axes.Axes.bar_label.html)
- Microsoft Learn: [GROUP BY in T-SQL](https://learn.microsoft.com/en-us/sql/t-sql/queries/select-group-by-transact-sql)
