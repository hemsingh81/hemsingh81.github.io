---
title: Ch 6 · Nine people for one umbrella
track: Python for Data, from Zero
date: 2026-12-31
summary: Join two tables with pandas, and learn why 57 rows can become 296. Merge, left and outer, validate and indicator, and empty fields that fit together. Suresh calls sixteen people and says "We have it!". In the evening they stand in the yard, and more than half of them want the same thing.
---

On one side are 57 people who have lost something. On the other side are 122 things that nobody has fetched. One line of code puts them together. After this page, you can write this line, and you know how it can go wrong without an error. You can check both sides of a join, and you can say who gets nothing.

## Learning objectives

After reading this page, you'll be able to:

- Join two tables with `merge`, and choose the right columns for it.
- Say why there are suddenly more rows than before, and stop it with `validate`.
- Repair two columns that don't fit because of their type.
- Know what pandas does with empty fields in a join, and what a database does.
- Find the rows that have no partner, on the left and on the right.
- Choose between `merge`, `map`, `concat` and a join in SQL.

## In short

A **join** puts the rows of two tables side by side when they have something in common. In pandas, it's called `merge`:

| You want | You write |
|---|---|
| Only the pairs that fit | `calls.merge(things, on=["what", "colour"])` |
| Every call, also without a thing | `…, how="left")` |
| Everything from both sides | `…, how="outer")` |
| See where each row comes from | `…, indicator=True)` |
| Stop if a key is there more than once | `…, validate="one_to_one")` |

The line is short, and it nearly always runs. So the work isn't in the line. It's in the question before it: how often can each row find a partner?

## Words you need

| Word | Simple meaning |
|---|---|
| Join, merge | Put the rows of two tables side by side |
| Key | The columns that must be equal, so that two rows belong together |
| Inner join | Keeps only the rows that have a partner. That's what `merge` does if you say nothing |
| Left join | Keeps all rows from the left table. Where there's no partner, the fields stay empty |
| Outer join | Keeps all rows from both tables |
| Many-to-many | A key is there several times on both sides. Then each row meets each other one |
| Anti join | Only the rows that have **no** partner |

## Fifty-seven calls in an exercise book

It's Wednesday, 29 July 2026, half past five. On Friday at noon, everything without an owner is given away. The last buses that can bring something from the other three rooms come tomorrow. So tonight, Suresh has to know who gets what.

On his table lies a school exercise book. It smells of tea.

> **Suresh:** "It's Gopal's. Well, it's mine. The first page is mine."

For three weeks, he's been on the telephone with the other rooms, and his line was always busy. So people walked over to the tea stall at the gate. Gopal wrote down what they had lost, and promised that Suresh would call them. Last night, the book was full. Gopal put it on the table, and since then Suresh has typed. With two fingers.

> **Suresh:** "Sixty-five calls. Eight are crossed out, because these people have their things. So there are 57. And nobody has ever looked for them. Gopal doesn't know my shelves."

The other table is ready since last night. It has all the things from the four rooms, numbered through from 1 to 124. Two have gone, so there are 122.

```python
import pandas as pd

calls = pd.read_csv("calls.csv")
things = pd.read_csv("things.csv", dtype={"number": str, "bus": str})

print(len(calls), "calls,", len(things), "things")
print(calls.head(4))
print(things.head(4))
```

```text
57 calls, 122 things
   call      what colour   bus      called
0     5  umbrella  green  14.0  2026-07-06
1    10     phone  black  72.0  2026-07-07
2    11      keys   gold  61.0  2026-07-07
3    12  umbrella  black   3.0  2026-07-07
  number     what colour bus    room remark
0      1  slipper  black   7  Jaipur    NaN
1      2      hat  white   9  Jaipur    NaN
2      3  glasses   grey  14  Jaipur    NaN
3      4     book  black  14  Jaipur    NaN
```

Nobody adds up numbers of things or bus lines, so Nisha has read them as text. For the calls, she hasn't done it. Suresh sees it at once.

> **Suresh:** "Bus 14.0! It's back!"
>
> **Nisha:** "I see it. But we don't need the bus today. People mix up the lines, above all when it rains. If somebody says 61 and it was the 16, he'd get nothing. Let's compare what it is and which colour. I'd rather find too much than too little."

That sounds sensible. Suresh nods.

At the top stands call number 5, in his own handwriting. It's the only one from the first page that's still open. He knows it by heart.

> **Suresh:** "Lata, green umbrella, bus 14. You can leave her out. There's a green one in Udaipur, number 103. I asked her on Monday if she's ever been there. She laughed. *And who waters my plants then?* And the 14 doesn't go to Udaipur. It isn't hers."

## One call, three phones

Up to now, you compared two lists with a loop inside a loop. pandas does it in one step. You say which columns must be equal:

```python
pairs = calls.merge(things, on=["what", "colour"], suffixes=("_call", "_thing"))

one = pairs["call"] == 10
print(pairs.loc[one, ["call", "what", "colour", "bus_call", "number", "bus_thing", "room"]])
```

```text
   call   what colour  bus_call number bus_thing     room
1    10  phone  black      72.0     63        52     Kota
2    10  phone  black      72.0     75        71  Jodhpur
3    10  phone  black      72.0     80        72  Jodhpur
```

- `calls` stands on the left, and `things` on the right.
- `on` names the **key**: the columns that must be equal in both tables. Here it's two of them.
- Both tables have a column `bus`. So pandas has to give them two names. If you say nothing, they're called `bus_x` and `bus_y`. With `suffixes`, you choose better endings.

Call number 10 is there three times. That isn't a mistake. There are three black phones, and `merge` makes **one row for each pair that fits**. It doesn't choose one. It shows you all of them.

> [!NOTE]
> Always write `on`. Without it, pandas takes all columns that have the same name in both tables. Tomorrow, somebody adds a column `remark` to the calls, and then your join quietly asks for the same remark, too. If the names differ, write `left_on="kind", right_on="what"`.

How many rows are there in all?

```python
print(len(calls), "calls in,", len(pairs), "rows out")

calls_black = (calls["what"] == "umbrella") & (calls["colour"] == "black")
things_black = (things["what"] == "umbrella") & (things["colour"] == "black")
print(calls_black.sum(), "x", things_black.sum(), "=", calls_black.sum() * things_black.sum())
```

```text
57 calls in, 296 rows out
9 x 26 = 234
```

> **Suresh:** "Two hundred and ninety-six? We don't even have so many things!"

Nine people are looking for a black umbrella, and there are 26 black umbrellas. Each of the nine calls meets each of the 26 umbrellas. That alone makes 234 rows.

```mermaid
flowchart LR
  A["9 calls: black umbrella"] --> C["9 x 26 = 234 rows"]
  B["26 black umbrellas"] --> C
```

That's called **many-to-many**: the key is there more than once on the left **and** on the right. With 57 calls, it's only a long list. With two tables of a million rows, it can fill the whole memory.

## One thing for each caller

It's five to six. 296 rows are too many to read, and a person can only take one thing home. So Nisha keeps the first pair for each call. `drop_duplicates` does that, as in chapter 4:

```python
first = pairs.drop_duplicates("call")

print(len(first), "rows, each call only once:", first["call"].is_unique)
```

```text
45 rows, each call only once: True
```

`is_unique` answers the question: is each value there only once? It's `True`. So 45 of the 57 callers have exactly one thing. For the other 12, there's nothing of this kind and colour in any of the four rooms.

> **Nisha:** "Forty-five!"

Suresh gets up and sits down again. Then he has an idea. Tomorrow, the things come from Kota, Jodhpur and Udaipur, and there'll be a crowd. But what's in his own room can go tonight.

```python
tonight = first[first["room"] == "Jaipur"]

print(len(tonight), "people can come tonight")
print(tonight[["call", "colour", "what", "number", "remark"]].head(4))
```

```text
16 people can come tonight
    call colour      what number         remark
4     12  black  umbrella     17  wooden handle
30    13    red  umbrella     20            NaN
37    18  black  umbrella     17  wooden handle
66    21    red      book     10            NaN
```

Everything goes quickly now. Nisha prints the list and cuts it into sixteen slips of paper. She folds them, so that the rain can't get at the writing. On the outside of each slip, she writes the number of the call. Gopal gets them all, because he knows the faces.

Suresh has the exercise book in front of him, with the telephone numbers. He calls all sixteen, and he's never enjoyed his telephone so much:

> **Suresh:** "We have it! Yes, we have it! Come at half past seven. Gopal at the gate will give you a slip of paper with your number."

Have you looked at the last list? Then you know already what's coming.

## Half past seven, in the rain

At half past seven, it's raining so hard that you can't see stand number 5. Sixteen people are standing under the small roof of the tea stall.

A woman gives Suresh her slip. Number 20, the red umbrella. She opens it, and there's the small burnt hole. It's hers! A man gets his brown hat and puts it on at once. After ten minutes, seven people are on their way home, and Suresh is a happy man.

The next one has a cello on his back, and he's put his own coat over it. His slip says 17. Suresh fetches number 17, a black umbrella with a wooden handle. He holds it out. Then a hand comes from the side.

> **A woman:** "Excuse me. I've got seventeen, too."

Suresh thinks that Gopal has mixed up two slips. He lifts the umbrella over his head and calls out into the rain:

> **Suresh:** "Who's got number 17?"

Nine hands go up. In each hand, there's a wet piece of paper.

> **Suresh:** "And whose umbrella has a wooden handle?"

Five of the hands stay up.

Of course none of the nine has an umbrella with them. That's why they've come.

> **The man with the cello:** "Then give me any black one. You've got more of them in there!"
>
> **Suresh:** "Ten more. And each one belongs to somebody. If I give you the wrong one, then tomorrow *that* person is standing here."

Now he'd have to ask each of them for the bus and the day, and then look on four shelves in four cities. But most of them have to catch their own bus at ten to eight. So he does something that he's never done in eleven years. He makes a promise.

> **Suresh:** "Please come again tomorrow at six. Then there'll be an umbrella here for each of you. And it'll be your own."

Gopal says nothing. He takes the blue plastic sheet off his stall. Nine people and a cello walk under it to their buses.

## The side that nobody has checked

Nisha has seen it all from the door.

> **Nisha:** "I cut out these slips myself. I folded them. Nine times the same number."
>
> **Suresh:** "And I said *we have it* nine times. I only looked into the book."

There was no error. There was even a check, but only for one of the two sides. Each **call** is there once. What about each **thing**?

```python
print(first["number"].is_unique)
print(first["number"].value_counts().head(4))
```

```text
False
number
17    9
63    3
92    2
95    2
Name: count, dtype: int64
```

Number 17 was promised nine times, and number 63, a phone in Kota, three times. Why always the 17? It's the first black umbrella in the table, and `drop_duplicates` keeps the first row. Suresh's room stands at the top. If Kota stood there, it'd be another umbrella, and again the same one for all nine.

pandas can check such a promise by itself. With `validate`, you say what you expect **before** the tables are joined:

```python
calls.merge(things, on=["what", "colour"], validate="one_to_one")
```

```text
Traceback (most recent call last):
  File "block 7", line 1, in <module>
    calls.merge(things, on=["what", "colour"], validate="one_to_one")
    ~~~~~~~~~~~^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
pandas.errors.MergeError: Merge keys are not unique in either left or right dataset; not a one-to-one merge.
Duplicates in left:
     what colour
umbrella  black
umbrella  black
   scarf   grey
umbrella  black
   phone  black ...
Duplicates in right:
     what colour
umbrella  black
umbrella  black
umbrella  black
umbrella  black
umbrella  black ...
```

It's a `MergeError`. The keys aren't unique on the left, and they aren't unique on the right. It even shows the first few of them. At five to six, this one word would have stopped the program.

| `validate=` | It stops if | Take it when |
|---|---|---|
| `"one_to_one"` | A key is there twice on the left or on the right | One caller, one thing |
| `"many_to_one"` | A key is there twice on the right | Many things, and each one gets the address of its room |
| `"one_to_many"` | A key is there twice on the left | One room, and all of its things |

`"many_to_many"` exists as well, but it checks nothing.

> **What decides it?** Ask one question before each join: may one row on the left meet more than one row on the right? If not, say so with `validate`. And if you can't answer it yet, compare the number of rows before and after.

Now they know what went wrong. But the nine umbrellas still aren't found. *Black umbrella* fits 26 things. So the key has to say more.

> **Suresh:** "Nearly all of them told Gopal which bus it was. It's in the book!"

## The bus has a point again

The bus was on the screen the whole time. Look at the three phones again: `bus_call` said 72.0, and beside it stood `bus_thing` with 52, 71 and 72. Nisha puts it into the key:

```python
key = ["what", "colour", "bus"]

fits = calls.merge(things, on=key)
```

```text
Traceback (most recent call last):
  File "block 8", line 3, in <module>
    fits = calls.merge(things, on=key)
ValueError: You are trying to merge on float64 and str columns for key 'bus'. If you wish to proceed you should use pd.concat
```

In `calls`, the bus is a number with a point. In `things`, it's text. `14.0` and `"14"` are never equal, and pandas knows that. So it stops, instead of giving you an empty table.

The first sentence of the message is right. The second one isn't good advice here. `pd.concat` puts tables **under** each other. You'd get 179 rows in one long table, and no pairs.

The better repair is where the mistake began, when the file was read:

```python
calls = pd.read_csv("calls.csv", dtype={"bus": str})
fits = calls.merge(things, on=key)

print(len(calls), "calls in,", len(fits), "rows out")
```

```text
57 calls in, 49 rows out
```

Why not change the column afterwards, with `astype(str)`? Because it would make the text `"14.0"` from 14.0. Then there's no error any more, but `"14.0"` and `"14"` still don't fit.

> **Rule:** Before a join, compare the types of the key columns on both sides. An error is the good case. The bad case is two texts that look nearly the same.

From 296 rows, 49 are left. That's fewer than the 57 calls, and it looks very healthy.

> **Suresh:** "Then I'll begin to call!"
>
> **Nisha:** "No. Not this time."

## Two empty fields that fit together

Five people didn't know their bus. In the table, this field is empty. In chapter 3, you learned that an empty field never equals anything, not even another empty field. So these five calls should have no partner. Do they?

```python
no_bus = fits["bus"].isna()

print(no_bus.sum(), "rows without a bus")
print(fits.loc[no_bus, ["call", "what", "colour", "bus", "number", "room", "remark"]])
```

```text
8 rows without a bus
    call      what  colour  bus number     room               remark
18    34  umbrella   black  NaN     34   Jaipur                  NaN
19    34  umbrella   black  NaN     40   Jaipur               broken
20    34  umbrella   black  NaN     55     Kota                  NaN
21    34  umbrella   black  NaN     74  Jodhpur           red string
22    34  umbrella   black  NaN    119  Udaipur                  NaN
23    35      keys  silver  NaN     95  Jodhpur    with a small bell
24    35      keys  silver  NaN    114  Udaipur            four keys
40    55       toy    blue  NaN    104  Udaipur  a car, three wheels
```

They do have partners, and one of them even has five. **In a `merge`, pandas puts empty keys together.** An empty field on the left fits every empty field on the right, if the rest is equal. The documentation warns about it, because databases do it differently. In SQL, an empty key finds no partner in a normal join.

> **Suresh:** "But that's nonsense! One of them says *I don't know which bus*. And the other thing was perhaps never on a bus at all."

That's the point. Two empty fields say two different things here, and pandas makes a pair of them. The last row is the most dangerous one. One blue toy, one call, exactly one partner. It looks like a sure thing. But it only says that nobody knows the bus.

So the calls without a bus need their own list, before the join:

```python
known = calls[calls["bus"].notna()]
unknown = calls[calls["bus"].isna()]

print(len(known), "with a bus,", len(unknown), "without")
```

```text
52 with a bus, 5 without
```

`notna()` is the opposite of `isna()`. One empty side is enough to stop these pairs. The things without a bus can stay in their table, because nothing on the left fits them now.

## Who gets no answer?

Up to now, `merge` was an **inner join**. It keeps only the pairs that fit. Whoever has no partner is gone, without a word. So at five to six, 12 people disappeared from the list. Nisha saw it only because she compared 45 with 57.

With `how="left"`, all rows from the left table stay. And with `indicator=True`, you get one more column, `_merge`. It says where each row comes from:

```python
result = known.merge(things, on=key, how="left", indicator=True)

print(result["_merge"].value_counts())
print(result.loc[result["call"] <= 12, ["call", "what", "colour", "bus", "number", "_merge"]])
```

```text
_merge
both          41
left_only     15
right_only     0
Name: count, dtype: int64
   call      what colour bus number     _merge
0     5  umbrella  green  14    NaN  left_only
1    10     phone  black  72     80       both
2    11      keys   gold  61    NaN  left_only
3    12  umbrella  black   3     21       both
```

- `both` means: the row has a partner.
- `left_only` means: this call has found nothing. The fields from the right side are empty.
- `right_only` would be things that nobody has asked for. In a left join, there are none. For that, you'd need `how="outer"`, which keeps both sides. (There's also `how="right"`. It's the same as left, with the tables the other way round.)

Fifteen people get nothing, and Lata is one of them. The short key had given her number 103, the umbrella that Suresh doesn't believe in. Now she has none. Nisha keeps these fifteen calls for later.

> **Rule:** If every row on the left needs an answer, take `how="left"`. An inner join answers only the ones that fit, and it doesn't mention the others.

## One call and one thing

Is each of the 41 pairs now a sure one? Not yet. Two people from the same bus can be looking for a black umbrella. So Nisha asks both sides, the calls and the things. She uses `duplicated`, as in chapter 4. With `keep=False`, it marks **every** row that's there more than once, also the first one:

```python
pairs = result[result["_merge"] == "both"]

call_again = pairs.duplicated("call", keep=False)
thing_again = pairs.duplicated("number", keep=False)
sure = pairs[~call_again & ~thing_again]
ask = pairs[call_again | thing_again]

print(len(sure), "sure pairs")
print(ask[["call", "what", "colour", "bus", "number", "room", "remark"]])
```

```text
31 sure pairs
    call      what colour bus number     room              remark
8     18  umbrella  black  14     17   Jaipur       wooden handle
9     18  umbrella  black  14     23   Jaipur  tape on the handle
17    27       hat   grey  45     67  Jodhpur                 NaN
18    28       bag  brown  61     49     Kota           one strap
19    28       bag  brown  61     61     Kota     a letter inside
30    41  umbrella  black  14     17   Jaipur       wooden handle
31    41  umbrella  black  14     23   Jaipur  tape on the handle
41    51       hat   grey  45     67  Jodhpur                 NaN
46    57       bag  brown  61     49     Kota           one strap
47    57       bag  brown  61     61     Kota     a letter inside
```

Thirty-one calls have exactly one thing, and nobody else wants this thing. The seven people from the yard are among them. They really did get their own.

The other ten rows belong to six calls. No program can decide them, because the two umbrellas from bus 14 are the same in all three columns. But the last column shows how they differ. So each of these six gets **one more question** on the telephone, and not a thing.

```mermaid
flowchart LR
  A["57 calls"] --> B["31 sure"]
  A --> C["11 with one more question"]
  A --> D["15 without a thing"]
```

The five calls without a bus belong to the middle pile, too. 31 plus 11 plus 15 is 57. Nobody is missing.

It's twenty past eight. Suresh takes the telephone, and this time he doesn't say *we have it*. He asks.

> **Suresh:** "Your black umbrella from the 14. What does the handle look like?"
>
> **Call number 18:** "Wood. And it has a crack that looks like a river."
>
> **Call number 41:** "There's tape on it. I put it there myself. It isn't beautiful."

So number 17 belongs to call 18, and number 23 to call 41. The two people with the grey hat need only one call. It's a husband and wife. He's asked Gopal, and she's asked Gopal, and neither of them has told the other. One hat, one family. For the two brown bags, nobody answers the telephone. Suresh will try again tomorrow morning.

And then there's number 34, who didn't know the bus.

> **Suresh:** "Where did you lose it?"
>
> **Call number 34:** "If I knew that, I'd have fetched it."
>
> **Suresh:** "Then tell me something about it that only you can know."
>
> **Call number 34:** "My grandson has tied a red string to it. So that I don't lose it."

*Red string.* That's number 74, in Jodhpur. Six umbrellas were sure already. With these three, it's nine.

## The one that doesn't fit on any shelf

Fifteen people are left, and it's ten to nine. Suresh wants to call them and say no. A real no, this time.

> **Nisha:** "Wait. First I want to see what's left over on the other side."

A **left anti join** keeps only the rows from the left that have no partner. Nisha does it twice, once from each side:

```python
no_thing = known.merge(things, on=key, how="left_anti")[["call"] + key]
no_call = things.merge(known, on=key, how="left_anti")[["number"] + key + ["room", "remark"]]

print(len(no_thing), "calls and", len(no_call), "things without a partner")
```

```text
15 calls and 86 things without a partner
```

`left_anti` is new since pandas 3.0. In an older version, you take `how="left"` with `indicator=True`, and keep the rows with `left_only`. The columns from the other table come along, but they're all empty. So Nisha keeps only the ones that she needs. `["call"] + key` is one list with four names, because the plus joins two lists.

Now she lets the two leftovers meet once more, with the short key:

```python
nearly = no_thing.merge(no_call, on=["what", "colour"], suffixes=("_call", "_thing"))

print(nearly[["call", "what", "colour", "bus_call", "bus_thing", "number", "remark"]])
```

```text
   call      what colour bus_call bus_thing number                    remark
0     5  umbrella  green       14       NaN    103  doesn't fit on any shelf
1    32       bag   blue       16        61     53                       NaN
2    44   glasses  brown       45        85    122                       NaN
3    60   slipper   grey       71        72     88                       NaN
```

It's the same key as at five to six. But now it can't do any damage, because everything that has found a partner is gone. And it isn't an answer any more. It's a list of questions: four pairs where everything fits, only not the bus. For the other eleven calls, there's really nothing in any room.

Suresh takes his pencil and begins at the bottom.

> **Suresh:** "71 and 72, perhaps somebody has mixed them up. I'll ask. The glasses, I'll ask, too. And bus 16? There is none. Gopal wrote 61, and I typed it the wrong way round."

Then he comes to the first line, and he shakes his head.

> **Suresh:** "That's Lata again. I told you, the 14 has never been..."

He stops. He's reading the last column. *Doesn't fit on any shelf.*

> **Suresh:** "Nisha, for eleven years I've been putting umbrellas on a shelf. Every umbrella fits on a shelf."

He calls Udaipur. Kiran is still there.

> **Kiran:** "The green one? Please, take it! It was standing behind the door when I came. I walk round it twenty times a day."
>
> **Suresh:** "How big is it?"
>
> **Kiran:** "Bigger than me."
>
> **Suresh:** "And why is there no bus in the list?"
>
> **Kiran:** "Because nobody knows it. There's only a note on it: *From the roof. Workshop.*"

Suresh closes his eyes. He isn't looking for a thing now. He's looking for a morning.

> **Suresh:** "On the seventh of July, the 14 didn't come. I stood at my stop for forty minutes. It had been taken to the workshop, for new tyres. The workshop is in Udaipur."

The **line** 14 has never been in Udaipur. But the bus has. And up on its roof was an umbrella that nobody had seen from below.

> **Suresh:** "Kiran, is there earth on it?"
>
> **Kiran:** "How do you know that? There's more than earth. Something's growing in it."

Two minutes later, he has Lata on the line.

> **Suresh:** "Your umbrella. Where was it on the bus?"
>
> **Lata:** "On the roof. Where else? It's the one from my plant stall. Four chairs fit under it. I had eleven pots in my arms, and it was raining, and then the bus was gone."
>
> **Suresh:** "Why didn't you say that it's so big?"
>
> **Lata:** "You never asked. You asked for the colour."

## Nine callers, nine numbers

Now the plan for tomorrow. The 31 sure pairs come first, and seven of these people have been here already. Below them go the five answers that Suresh got by asking. That's the right work for `concat`: the same columns, more rows. The small table is made from a dictionary. Each label is a column, and beside it stands the list of its values.

```python
answers = pd.DataFrame({"call": [5, 18, 27, 34, 41],
                        "number": ["103", "17", "67", "74", "23"]})
final = pd.concat([sure[["call", "number"]], answers])

plan = final.merge(things, on="number", validate="one_to_one")
print(len(final), "rows in,", len(plan), "rows out")
```

```text
36 rows in, 36 rows out
```

It's a `merge` again, but a quiet one. The key is the number of the thing, and each number is there only once, on both sides. `validate` has checked it and has nothing to say. This is how a join looks when it has a real key.

One thing is missing: when does each thing arrive? That depends only on the room, and there are four rooms. For such a small list, you don't need a second table. A dictionary and `map` are enough:

```python
arrives = {"Jaipur": "here", "Kota": "16:40", "Jodhpur": "17:15", "Udaipur": "18:00"}
plan["arrives"] = plan["room"].map(arrives)

black = (plan["what"] == "umbrella") & (plan["colour"] == "black")
print(plan.loc[black, ["call", "number", "bus", "room", "arrives", "remark"]].sort_values("call"))
```

```text
    call number  bus     room arrives              remark
1     12     21    3   Jaipur    here                 NaN
32    18     17   14   Jaipur    here       wooden handle
7     23     52   61     Kota   16:40                 NaN
10    29     19   21   Jaipur    here                 NaN
34    34     74  NaN  Jodhpur   17:15          red string
35    41     23   14   Jaipur    here  tape on the handle
18    47     43   52     Kota   16:40                 NaN
25    56     76   71  Jodhpur   17:15                 NaN
29    63    115   88  Udaipur   18:00                 NaN
```

Nine callers, and nine **different** numbers. Suresh goes through them with his finger. He does it twice, first from the left side, and then from the right one.

Then he calls the three rooms, and he reads out what should be on the buses tomorrow. In Udaipur, he needs a little longer.

> **Suresh:** "And the green one."
>
> **Kiran:** "And how? It doesn't fit into any bus!"
>
> **Suresh:** "The same way that it came."

## merge, map, concat or a join in SQL

All four of them bring data together. They do different work:

| Tool | Good at | Weak at | Take it when |
|---|---|---|---|
| `merge` | Several key columns, all kinds of joins, and it can check the keys | It can multiply rows, and it puts empty keys together | Two tables in Python have something in common |
| `map` with a dictionary | It never changes the number of rows. An unknown value stays empty | One key and one new column, not more | You look up one value, like the arrival time of a room |
| `concat` | Puts tables with the same columns under each other | It compares nothing | More rows of the same kind, like the lists of two rooms |
| A join in SQL | The data stays where it is, and the database can find a partner with an index | No `validate`. A rule for the keys belongs in the table itself | Both tables are already in the same database |

The fact that decides: **may one row on the left meet more than one on the right?** If not, and you only need one value, `map` is the safest, because it can't add rows. If not, and you need more columns, take `merge` with `validate`. If yes, take `merge` and count the rows, because then they *should* become more.

Do you know `XLOOKUP` from Excel? It does what Nisha did at five to six. It gives you the first match, and it doesn't tell you that there are more. For a list of prices with one row for each product, that's fine. For black umbrellas, it isn't.

In a database, a table normally has a **primary key**, a number that can't be there twice. How joins look there, you can read in [Ch 2 · Join two tables](#sql-joins).

## Production checklist: before you trust a join

- [ ] I can say in one sentence what one row is, on the left and on the right.
- [ ] `on` is written out. I don't leave it to the column names.
- [ ] The key columns have the same type on both sides, and the same spelling.
- [ ] I know how many keys are empty, and they've got their own list.
- [ ] `validate` says what I expect.
- [ ] The program prints the number of rows before and after.
- [ ] I've looked at the rows without a partner, on both sides.
- [ ] If I keep only one of several matches, I can say why this one.
- [ ] I've checked that nothing has been given away twice.

## Interview corner

**1. After a join, the total of the orders is too high. What do you check?**

<details><summary>Show answer</summary>

I compare the number of rows before and after. If there are more, the key isn't unique on the side where I expected only one row, for example two addresses for one customer. I find them with `duplicated(key, keep=False)`. Then I ask why there are two, and choose one with a real rule, such as the newest address. And I add `validate="many_to_one"`, so that the program stops next time.

A weak answer calls `drop_duplicates()` after the join. The total gets smaller, but perhaps two real orders with the same amount have become one.

</details>

**2. What's the difference between an inner, a left and an outer join?**

<details><summary>Show answer</summary>

An inner join keeps only the pairs. A left join also keeps the rows of the left table that have no partner, with empty fields. An outer join does that for both sides. I choose by asking who needs an answer. For *all customers with their orders*, it's a left join. To compare two systems, I take an outer join with `indicator=True`, because I want to see what's missing on each side.

</details>

**3. Your join in pandas gives more rows than the same join in SQL. What could be the reason?**

<details><summary>Show answer</summary>

Empty keys. pandas puts NaN together with NaN, and a normal join in SQL never puts NULL together with NULL. With a hundred empty keys on each side, that's ten thousand rows more. I count the empty keys on both sides first. Then I take them out before the join and decide what they mean. If the number still differs, I compare the types and the spelling of the keys.

</details>

**4. How do you find the customers who have never ordered anything?**

<details><summary>Show answer</summary>

With an anti join. In pandas 3, it's `customers.merge(orders, on="customer_id", how="left_anti")`. Before that, it's a left join with `indicator=True`, and I keep `left_only`. If I only need the yes or no, `customers[~customers["customer_id"].isin(orders["customer_id"])]` is enough, and it can't add any rows. In SQL, I'd write `NOT EXISTS`.

</details>

## Check your understanding

**1. The left table has the key A twice and B once. The right one has A three times. How many rows does an inner join have? And a left join?**

<details><summary>Show answer</summary>

The inner join has 2 times 3, so 6 rows. B has no partner. The left join keeps B as well, so it has 7.

</details>

**2. After the join, `is_unique` for the calls is `True`. Is each thing given out only once?**

<details><summary>Show answer</summary>

You don't know yet. You've checked one side. Ask the same question about the number of the thing.

</details>

**3. You join on `postcode`. There's no error, and there are no pairs at all. What do you look at?**

<details><summary>Show answer</summary>

At real values from both sides, for example with `head(3).tolist()`. Perhaps one side has `"0417"` and the other one `"417"`, or there's a space at the end. Both are text, so pandas sees no problem.

</details>

**4. When does `how="left"` give you more rows than the left table has?**

<details><summary>Show answer</summary>

When a key is there more than once on the right. *Left* only promises that no row from the left is lost. It doesn't promise that each one stays single. For that, you need `validate="many_to_one"`, or `"one_to_one"`.

</details>

## Key takeaways

On Thursday at six, it's raining again. Nine people are standing in the yard, without umbrellas. The tenth person is Lata. She's brought a folding chair.

The bus from Udaipur comes round the corner, and all of them look up. On its roof lies something long and green, tied with four ropes. Between the ropes, a marigold is flowering.

Four men lift it down. Lata puts it up in the middle of the yard, and the rain stops. Not in Jaipur. Only under the umbrella.

> **Suresh:** "Number 18!"

He calls out one number after the other, and he shows each umbrella first. The wooden handle. The tape. The red string. The last one is for the man with the cello, and he opens it at once. He holds it over the cello.

Now everybody has their own. The last buses go at ten to eight, and they could all walk to the stands. But nobody goes. Nine people with nine black umbrellas under their arms are standing dry under Lata's green one, and Gopal brings the tea.

Nisha's phone hums. It's Anita. Nisha reads the message twice. Then she puts the phone back into her pocket, and takes a glass of tea first.

- `merge` makes one row for each pair that fits. If a key is there 9 times on the left and 26 times on the right, that's 234 rows.
- "Keep the first one" makes the number of rows right, and the answer wrong.
- Check both sides: each call once, and each thing once.
- `validate` stops a join before it multiplies. It costs one word.
- An inner join doesn't mention who's missing. `how="left"` and `indicator=True` show it.
- pandas puts empty keys together, and SQL doesn't. Take them out first.
- What's left over on both sides is worth a second look, and then a telephone call.

## Next steps

- Do it yourself, here in the browser: [A cement mixer for Sonu](#labs/lab-py-merge). It takes 25 minutes.
- The same work in a database: [Ch 2 · Join two tables](#sql-joins).
- Before this page: [Ch 4 · The same book twice](#py-clean) and [Ch 5 · A suit from the seventh of March](#py-dates).
- Next in this track: [Ch 7 · The worst room of the four](#py-groups). Anita's message says that one of the four rooms has to close. Tomorrow at nine, she'll decide which one.

Do you want to go on with this page on your own computer? Then you need its files. These lines make them:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block. They write down the two tables as short text, and mix the rows with a fixed start number. So you get the same order each time.

```python
# files
import csv, random
rooms = {  # kind, colour, bus. A - means: no bus is known
    "Jaipur": """umbrella blue 3, umbrella red 7, bag green 7, scarf yellow 3, book red 21, bottle blue 14, hat brown 9,
        umbrella blue 9, umbrella grey 14, umbrella grey -, umbrella yellow 21, umbrella brown 3, umbrella red 61,
        umbrella blue 14, bag black 3, bag black 14, bag black -, slipper black 7, slipper black 21, slipper green 14,
        hat white 9, hat white 3, glasses grey 14, scarf blue 21, scarf black 61, lunch_box green 7, toy green 3,
        book black 14, shoe white 9, bottle white -, umbrella black 14 wood, umbrella black 14 tape, umbrella black 3,
        umbrella black 21, umbrella black 7, umbrella black 7, umbrella black 9, umbrella black 9, umbrella black 19,
        umbrella black -, umbrella black - broken""",
    "Kota": """lunch_box silver 61, keys yellow 52, slipper blue 8 left, phone black 52, jacket blue 61, bag brown 61 letter,
        bag brown 61 strap, bag blue 61, umbrella black 61, umbrella black 52, umbrella black 8, umbrella black -,
        umbrella red 8, umbrella blue 61, umbrella grey 52, book red 52 maths, bag black 61, scarf black 8,
        slipper black 52, toy green 61, shoe white 8, hat white 61""",
    "Jodhpur": """phone black 71, phone black 72, glasses black 45, scarf grey 72, shoe brown 71, bottle silver 72,
        book green 45, hat grey 45, slipper grey 72, keys silver - bell, umbrella black 71, umbrella black 45,
        umbrella black 45, umbrella black 72, umbrella black 72, umbrella black 73, umbrella black - string,
        umbrella red 45, umbrella grey 71, umbrella blue 72, umbrella yellow 45, umbrella brown -, bag black 45,
        bag black 72, bag black 71, bag grey 45, slipper black 45, slipper white 71, hat white 72, hat white 45,
        glasses grey 72, scarf black 45, scarf blue 71, shoe white 45, book blue 45 maps, book black 72,
        toy green 71, bottle white 45""",
    "Udaipur": """lunch_box silver 88, keys silver 85, book green 88, jacket black 85, phone silver 45, glasses brown 85,
        toy blue - wheels, keys silver - four, umbrella black 88, umbrella black 45, umbrella black 85, umbrella black -,
        umbrella green - shelf, umbrella red 85, umbrella grey 45, bag black 45, bag grey 88, scarf black 88,
        hat white 85, slipper white 88, shoe white 45"""}
notes = {"wood": "wooden handle", "tape": "tape on the handle", "broken": "broken", "left": "only the left one",
         "letter": "a letter inside", "strap": "one strap", "maths": "maths, class 9", "bell": "with a small bell",
         "string": "red string", "maps": "with maps", "wheels": "a car, three wheels", "four": "four keys",
         "shelf": "doesn't fit on any shelf"}
rnd = random.Random(35)
split = lambda text: [thing.split() + [""] for thing in text.split(",")]
table, number = [], 0
for room, text in rooms.items():
    lot = sorted(split(text), key=lambda _: rnd.random())
    if room == "Jaipur":  # the umbrella from the sack is the first black one, number 17
        black = [t for t in lot if t[:2] == ["umbrella", "black"]]
        black.sort(key=lambda t: t[3] != "wood")
        other = [t for t in lot if t not in black]
        lot = other[:16] + black[:1] + sorted(other[16:] + black[1:], key=lambda _: rnd.random())
    for what, colour, bus, note, *_ in lot:
        number += 1 + (number + 1 in (50, 110))  # the grey suit and the blue book have gone
        table.append((number, what.replace("_", " "), colour, bus.strip("-"), room, notes.get(note, "")))
with open("things.csv", "w", encoding="utf-8", newline="") as f:
    csv.writer(f).writerows([("number", "what", "colour", "bus", "room", "remark")] + table)

fixed = {5: "umbrella green 14", 12: "umbrella black 3", 18: "umbrella black 14", 23: "umbrella black 61",
         29: "umbrella black 21", 34: "umbrella black -", 41: "umbrella black 14", 47: "umbrella black 52",
         56: "umbrella black 71", 63: "umbrella black 88"}
rest = """umbrella blue 3, umbrella red 7, bag green 7, scarf yellow 3, book red 21, bottle blue 14, hat brown 9,
    lunch_box silver 61, keys yellow 52, slipper blue 8, phone black 52, jacket blue 61, phone black 71, phone black 72,
    glasses black 45, scarf grey 72, shoe brown 71, bottle silver 72, book green 45, lunch_box silver 88, keys silver 85,
    book green 88, jacket black 85, phone silver 45, bag brown 61, bag brown 61, hat grey 45, hat grey 45, bag blue 16,
    glasses brown 45, slipper grey 71, keys silver -, toy blue -, scarf grey -, jacket red -, phone white 14, shoe black 3,
    keys gold 61, hat red 7, book brown 45, scarf white 52, lunch_box blue 14, toy yellow 21, bottle red 61, bag white 72,
    glasses red 88, slipper white 71"""
rest = iter(sorted(split(rest), key=lambda _: rnd.random()))
lines = []
for call in [5, *range(10, 66)]:
    what, colour, bus, *_ = fixed[call].split() if call in fixed else next(rest)
    day = 6 if call == 5 else 7 + (call - 10) * 22 // 55
    lines.append((call, what.replace("_", " "), colour, bus.strip("-"), f"2026-07-{day:02}"))
with open("calls.csv", "w", encoding="utf-8", newline="") as f:
    csv.writer(f).writerows([("call", "what", "colour", "bus", "called")] + lines)
```

</details>

## Sources

- pandas documentation: [DataFrame.merge](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.merge.html)
- pandas documentation: [Merge, join, concatenate and compare](https://pandas.pydata.org/docs/user_guide/merging.html)
- pandas documentation: [Comparison with SQL](https://pandas.pydata.org/docs/getting_started/comparison/comparison_with_sql.html)
- pandas documentation: [What's new in 3.0.0](https://pandas.pydata.org/docs/whatsnew/v3.0.0.html)
- pandas documentation: [Series.map](https://pandas.pydata.org/docs/reference/api/pandas.Series.map.html)
- pandas documentation: [concat](https://pandas.pydata.org/docs/reference/api/pandas.concat.html)
- PostgreSQL documentation: [Comparison functions and operators](https://www.postgresql.org/docs/current/functions-comparison.html)
- Microsoft Support: [XLOOKUP function](https://support.microsoft.com/en-us/office/xlookup-function-b7fd680e-6d10-43e6-84f9-88eae8bf5929)
