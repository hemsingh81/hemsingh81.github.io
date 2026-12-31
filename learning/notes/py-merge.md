---
title: Ch 6 · Nine people for one umbrella
track: Python for Data, from Zero
date: 2026-12-31
summary: Join two tables with pandas, and learn why 57 rows can become 296. Merge, left and outer, validate and indicator, and empty fields that fit together. Suresh calls sixteen people and says "We have it!". In the evening they stand in the yard, and more than half of them want the same thing.
---

On one side are 57 people who have lost something. On the other side are 122 things that nobody has fetched. One line of code puts them together. It runs without an error, and in the evening nine people are standing in the rain.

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

The line nearly always runs. The work is in the question before it: how often can each row find a partner?

## Words you need

| Word | Simple meaning |
|---|---|
| Key | The columns that must be equal, so that two rows belong together |
| Many-to-many | A key is there several times on both sides. Then each row meets each other one |
| Anti join | Only the rows that have **no** partner |

## Fifty-seven calls in an exercise book

It's Wednesday, 29 July 2026, half past five. On Friday at noon, a van takes what's older than thirty days. Nobody has checked if somebody is looking for one of these things. And the last buses that can bring something from the other rooms before that come tomorrow. So tonight, Suresh has to know who gets what.

On his table lie two books. One is his own, with the nine calls from the first Monday. The other one is a school exercise book, and it smells of tea. For three weeks, his line was busy, because he was talking to the other rooms. So people called Gopal's tea stall. He wrote down what they had lost, and last night he brought the book.

Today, Suresh has typed both books into one list. With two fingers. For each thing, he's taken the word that Nisha's dictionary knows.

> **Suresh:** "Sixty-five calls. Eight are crossed out. The last one was Raju, with his keys and his suit. So there are 57. And nobody has ever looked for Gopal's people. He doesn't know my shelves."

The other table is yesterday's, with the things from all four rooms. Nisha has numbered them through from 1 to 124. The suit and Shyam's book have gone, so there are 122. And today, the rooms have sent some more remarks.

```python
import pandas as pd

calls = pd.read_csv("calls.csv")
things = pd.read_csv("things.csv", dtype={"number": str, "bus": str})

print(len(calls), "calls,", len(things), "things")
print(calls.head(4))
print(things.head(3))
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
```

Nobody adds up bus lines, or the number on a tag. So Nisha has read both as text. For the calls, she's forgotten it. Suresh sees it at once.

> **Suresh:** "Bus 14.0! It's back!"
>
> **Nisha:** "I see it. But we don't need the bus today. People mix up the lines, above all when it rains. If somebody says 61 and it was the 16, he'd get nothing. Let's compare what it is and which colour. I'd rather find too much than too little."

Suresh nods. It sounds sensible.

At the top stands call number 5. It's the only one from his own book that's still open. (The bottle from Ajmer was really Asha's.) He doesn't need to read it.

> **Suresh:** "Lata, green umbrella, bus 14. You can leave her out. There's a green one in Udaipur, number 113. I asked her this morning if she's ever been there. She laughed. *And who waters my plants then?* And the 14 doesn't go to Udaipur. It isn't hers."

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
2    10  phone  black      72.0     75        66  Jodhpur
3    10  phone  black      72.0     80        72  Jodhpur
```

- `calls` stands on the left, and `things` on the right.
- `on` names the **key**: the columns that must be equal in both tables. Here it's two of them.
- Both tables have a column `bus`. So pandas has to give them two names. If you say nothing, they're called `bus_x` and `bus_y`. With `suffixes`, you choose better endings.

Call number 10 is there three times. There are three black phones, and `merge` makes **one row for each pair that fits**. It doesn't choose one. It shows you all of them.

Two other people are looking for a black phone, too. So three calls meet three phones, each with each. That's nine rows, for three people.

> [!NOTE]
> Always write `on`. Without it, pandas takes all columns that have the same name in both tables. If the names differ, write `left_on="kind", right_on="what"`.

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

The umbrellas do it. Nine people are looking for a black one, and there are 26 of them. That alone makes 234 rows.

```mermaid
flowchart LR
  A["9 calls: black umbrella"] --> C["9 x 26 = 234 rows"]
  B["26 black umbrellas"] --> C
```

That's called **many-to-many**: the key is there more than once on the left **and** on the right.

## One thing for each caller

It's five to six. 296 rows are too many to read, and a person can only take one thing home. So Nisha keeps the first pair for each call. `drop_duplicates` does that, as in chapter 4:

```python
first = pairs.drop_duplicates("call")

print(len(first), "rows, each call only once:", first["call"].is_unique)
```

```text
45 rows, each call only once: True
```

`is_unique` answers the question: is each value there only once? It's `True`. So 45 of the 57 callers have exactly one row. For the other 12, there's nothing of this kind and colour in any of the four rooms.

> **Nisha:** "Forty-five!"

Then Suresh has an idea. Tomorrow, the things come from Kota, Jodhpur and Udaipur, and there'll be a crowd. But what's in his own room can go tonight.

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

Nisha prints the list and cuts it into sixteen slips of paper. She folds them, so that the rain can't get at the writing. On the outside of each slip, she writes the number of the call. Gopal gets them all, because he knows the voices.

Suresh has the exercise book in front of him, with the telephone numbers. He calls all sixteen, and he's never enjoyed his telephone so much:

> **Suresh:** "We have it! Yes, we have it! Come at half past seven. Gopal at the gate will give you a slip of paper with your number."

In the last list, number 17 is there twice. Nobody notices it.

## Half past seven, in the rain

At half past seven, it's raining so hard that you can't see stand number 5. Sixteen people are standing under the small roof of the tea stall.

A woman gives Suresh her slip. Number 20, the red umbrella. She opens it, and there's the small burnt hole. It's hers! A man gets his brown hat and puts it on at once. After ten minutes, seven people are on their way home, and Suresh is a happy man.

The next one has a cello on his back, and he's put his own coat over it. His slip says 17. Suresh fetches number 17, a black umbrella with a wooden handle. He holds it out. Then a hand comes from the side.

> **A woman:** "Excuse me. I've got seventeen, too."

Suresh thinks that Gopal has mixed up two slips. He holds up the umbrella and calls into the rain:

> **Suresh:** "Who's got number 17?"

Nine hands go up. In each hand, there's a wet piece of paper.

> **Suresh:** "And whose umbrella has a wooden handle?"

Five of the hands stay up.

Of course none of the nine has an umbrella with them. That's why they've come.

> **The man with the cello:** "Then give me any black one. You've got more of them in there!"
>
> **Suresh:** "Ten more. If I put them all on the table, each of you finds one that looks right. And tomorrow, its real owner is standing here."
>
> **The man with the cello:** "I'd know mine!"
>
> **Suresh:** "Five of you know this one."

The bus of each caller is in the exercise book. But it's twenty to eight, and most of them have to catch their own bus at ten to eight. So Suresh does something that he's never done in eleven years. He makes a promise.

> **Suresh:** "Please come again tomorrow at six. Then there'll be an umbrella here for each of you. And it'll be your own."

Gopal says nothing. He takes the blue plastic sheet off his stall. Nine people and a cello walk under it to their buses.

## The side that nobody has checked

When Suresh comes in, Nisha is already typing.

> **Nisha:** "I cut out these slips myself, and I folded them. Nine times the same number."
>
> **Suresh:** "And I said *we have it* nine times. I only looked into the book."
>
> **Nisha:** "On Monday, I learned to look at what's gone. Today, I only looked at what's left."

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

Number 17 was promised nine times, and number 63, a phone in Kota, three times. Why always the 17? It's the first black umbrella in the table, and `drop_duplicates` keeps the first row.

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

It's a `MergeError`. The keys aren't unique on the left, and they aren't unique on the right. It even shows some of them. At five to six, this one word would have stopped the program.

But `validate` only checks the keys. It doesn't know that an umbrella can be given away only once. You check that at the end.

| `validate=` | It stops if | Take it when |
|---|---|---|
| `"one_to_one"` | A key is there twice on the left or on the right | One caller, one thing |
| `"many_to_one"` | A key is there twice on the right | Many things, and each one gets the address of its room |
| `"one_to_many"` | A key is there twice on the left | One room, and all of its things |

> **What decides it?** Ask one question before each join: may one row on the left meet more than one row on the right? If not, say so with `validate`. And if you can't answer it yet, compare the number of rows before and after.

But the nine umbrellas still aren't found. *Black umbrella* fits 26 things. So the key has to say more.

> **Suresh:** "Nearly all of them told Gopal which bus it was. It's in the book!"

## The bus has a point again

The bus was on the screen the whole time. For the three phones, `bus_call` said 72.0, and beside it stood `bus_thing` with 52, 66 and 72. Nisha puts it into the key:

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

The second half of the message isn't good advice here. `pd.concat` puts tables **under** each other, so you'd get no pairs.

The better repair is where the mistake began, when the file was read:

```python
calls = pd.read_csv("calls.csv", dtype={"bus": str})
fits = calls.merge(things, on=key)

print(len(calls), "calls in,", len(fits), "rows out")
```

```text
57 calls in, 49 rows out
```

Why not change the column afterwards, with `astype(str)`? It would make the text `"14.0"` from 14.0. Then there's no error, but `"14.0"` and `"14"` still don't fit.

> **Rule:** Before a join, compare the types of the key columns on both sides.

From 296 rows, 49 are left. That's fewer than the 57 calls, and it looks right.

> **Suresh:** "Then I'll begin to call!"
>
> **Nisha:** "No. Not this time."

## Two empty fields that fit together

Five people didn't know their bus. In the table, this field is empty. `==` never finds two empty fields equal. `drop_duplicates` does, as you saw in chapter 4. And `merge`?

```python
no_bus = fits["bus"].isna()

print(no_bus.sum(), "rows without a bus")
print(fits.loc[no_bus, ["call", "what", "colour", "bus", "number", "room", "remark"]])
```

```text
8 rows without a bus
    call      what  colour  bus number     room                   remark
18    34  umbrella   black  NaN     34   Jaipur                      NaN
19    34  umbrella   black  NaN     40   Jaipur                   broken
20    34  umbrella   black  NaN     55     Kota                      NaN
21    34  umbrella   black  NaN     74  Jodhpur               red string
22    34  umbrella   black  NaN    120  Udaipur                      NaN
23    35      keys  silver  NaN     95  Jodhpur        with a small bell
24    35      keys  silver  NaN    115  Udaipur                four keys
40    55       toy    blue  NaN    103  Udaipur  a car with three wheels
```

They do have partners, and one of the calls even has five. **In a `merge`, pandas puts empty keys together.** An empty field on the left fits every empty field on the right, if the rest is equal. Databases do it differently: in SQL, an empty key finds no partner in a normal join.

> **Suresh:** "But that's nonsense! One of them says *I don't know which bus*. And the other thing was perhaps never on a bus at all."

Two empty fields say two different things here. The last row is the most dangerous one. One blue toy, one call, one partner. It looks sure, but it only says that nobody knows the bus.

So the calls without a bus need their own list, before the join:

```python
known = calls[calls["bus"].notna()]
unknown = calls[calls["bus"].isna()]

print(len(known), "with a bus,", len(unknown), "without")
```

```text
52 with a bus, 5 without
```

It's enough to take the empty ones out on one side. The things without a bus can stay, because no call without a bus is left.

## Who gets no answer?

Up to now, `merge` was an **inner join**. It keeps only the pairs that fit. A row without a partner is gone, and pandas doesn't tell you. So at five to six, 12 people disappeared from the list. Nisha saw it only because she compared 45 with 57.

With `how="left"`, it's a **left join**: all rows from the left table stay. And with `indicator=True`, you get one more column, `_merge`. It says where each row comes from:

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
- `left_only` means: this call has found nothing. Its fields from the right side are empty.
- `right_only` would be things that nobody has asked for. You only see them in an **outer join**, with `how="outer"`. It keeps both sides.

Count once more: 41 and 15 is 56, but only 52 calls went in. A left join loses no call, but it can still make more rows. Some calls have found two things.

Fifteen calls have found nothing, and Lata's is one of them. Nisha keeps them for later.

## One call and one thing

Is each of the 41 pairs now a sure one? Not yet. May one call meet more than one thing? Yes: there are two black umbrellas from bus 14. So `validate` would only stop the program, and Nisha has to see the double ones. She asks both sides, with `duplicated` and `keep=False` from chapter 4:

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
18    28       bag  brown  61     50     Kota           one strap
19    28       bag  brown  61     61     Kota     a letter inside
30    41  umbrella  black  14     17   Jaipur       wooden handle
31    41  umbrella  black  14     23   Jaipur  tape on the handle
41    51       hat   grey  45     67  Jodhpur                 NaN
46    57       bag  brown  61     50     Kota           one strap
47    57       bag  brown  61     61     Kota     a letter inside
```

Thirty-one calls have exactly one thing, and nobody else **with a bus** wants it. The seven people from the yard are among them.

The other ten rows belong to six calls. No program can decide them, because the two umbrellas from bus 14 are the same in all three columns. But the last column shows how they differ. So these six people get **one more question** on the telephone, not a thing.

```mermaid
flowchart LR
  A["57 calls"] --> B["31 sure"]
  A --> C["11 with one more question"]
  A --> D["15 without a thing"]
```

The five calls without a bus belong to the middle pile, too. 31 plus 11 plus 15 is 57. But a caller without a bus could want one of the sure things. Call 14 is looking for a grey scarf, and there's only one. So before the scarf leaves, Suresh asks both people.

It's twenty past eight. Suresh takes the telephone, and this time he doesn't say *we have it*. He asks.

> **Suresh:** "Your black umbrella from the 14. What does the handle look like?"
>
> **Call number 18:** "Wood. And it has a crack that looks like a river."
>
> **Call number 41:** "There's tape on it. I put it there myself. It isn't beautiful."

So number 17 belongs to call 18, and number 23 to call 41. The two people with the grey hat need only one call. It's a husband and wife. Both of them have called Gopal, and neither has told the other. One hat, one family. The two brown bags are in Kota, and there's a letter in one of them. But Kavya has gone home. Tomorrow morning, she'll read what's on the envelope.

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

`left_anti` is new in pandas 3.0. In an older version, take `how="left"` with `indicator=True`, and keep `left_only`. `["call"] + key` is one list with four names, because the plus joins two lists.

Now she lets the two leftovers meet once more, with the short key:

```python
nearly = no_thing.merge(no_call, on=["what", "colour"], suffixes=("_call", "_thing"))

print(nearly[["call", "what", "colour", "bus_call", "bus_thing", "number", "remark"]])
```

```text
   call      what colour bus_call bus_thing number                    remark
0     5  umbrella  green       14       NaN    113  doesn't fit on any shelf
1    32       bag   blue       16        61     53                       NaN
2    44   glasses  brown       45        36    123                       NaN
3    60   slipper   grey       36        66     88                       NaN
```

It's the short key again. But everything with a partner is gone now, so this isn't an answer. It's a list of four questions. For the other eleven calls, there's really nothing in any room.

Suresh takes his pencil and begins at the bottom.

> **Suresh:** "The slipper. In Gopal's handwriting, 36 and 66 look the same. The glasses, I'll have to ask. And bus 16? There is none. Gopal wrote 61, and I typed it the wrong way round."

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
> **Kiran:** "Because nobody knows it. There's only a note on it: *From the roof. Workshop.* I've asked there. They have thirty buses a week, and nobody remembers."

Suresh closes his eyes. He isn't looking for a thing now. He's looking for a morning.

> **Suresh:** "On the first Saturday in July, the 14 didn't come. I stood at my stop for forty minutes, until another one came. It had been taken to the workshop, for new tyres. The workshop is in Udaipur."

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

Now the plan for tomorrow. The 31 sure pairs come first. Then come the five that Suresh knows from the telephone. That's work for `concat`: the same columns, more rows.

```python
answers = pd.DataFrame({"call": [5, 18, 27, 34, 41],
                        "number": ["113", "17", "67", "74", "23"]})
final = pd.concat([sure[["call", "number"]], answers])

plan = final.merge(things, on="number", validate="one_to_one")
print(len(final), "rows in,", len(plan), "rows out")
```

```text
36 rows in, 36 rows out
```

In the dictionary, each label is a column with its list of values. Some questions are still open: the bags, the keys, the toy car, the glasses and the slipper. Suresh will ask tomorrow.

The last line is a `merge` again, but now the key is the number of the thing. It's there only once on both sides, so `validate` is quiet.

And when does each thing arrive? That depends only on the room. For four rooms, you don't need a second table. A dictionary and `map` are enough:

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
25    56     76   66  Jodhpur   17:15                 NaN
29    63    116   18  Udaipur   18:00                 NaN
```

Nine callers, and nine **different** numbers. Suresh goes through them with his finger. First he checks the callers: nobody is there twice. Then he checks the numbers: no umbrella is there twice. Tomorrow at six, it's about these nine. The others on the plan can come on Friday morning.

On Thursday at eight, he calls the three rooms, and he reads out what should be on the buses today. In Udaipur, he needs a little longer.

> **Suresh:** "And the green one."
>
> **Kiran:** "And how? It doesn't fit into any bus!"
>
> **Suresh:** "The same way that it came."

## merge, map, concat or a join in SQL

All four bring data together, in different ways:

| Tool | Good at | Weak at | Take it when |
|---|---|---|---|
| `merge` | Several key columns, all kinds of joins, and it can check the keys | It can multiply rows, and it puts empty keys together | Two tables in Python have something in common |
| `map` with a dictionary | It never changes the number of rows. A value that isn't in the dictionary becomes empty | One key and one new column, not more | You look up one value, like the arrival time of a room |
| `concat` | Puts tables with the same columns under each other | It compares nothing | More rows of the same kind, like the lists of two rooms |
| A join in SQL | The data stays where it is, and the database can find a partner with an index | No `validate`. A rule for the keys belongs in the table itself | Both tables are already in the same database |

The fact that decides: **may one row on the left meet more than one on the right?** If not, and you need one value: `map`. If not, and you need more columns: `merge` with `validate`. If yes: `merge`, and count the rows.

`XLOOKUP` in Excel does what Nisha did at five to six. It gives you the first match, and it doesn't tell you that there are more. For a price list, that's fine. For black umbrellas, it isn't.

In a database, a table normally has a **primary key**, a number that can't be there twice. How joins look there, you can read in [Ch 2 · Join two tables](#sql-joins).

## Production checklist: before you trust a join

- [ ] I can say in one sentence what one row is, on the left and on the right.
- [ ] The key columns have the same type on both sides, and the same spelling.
- [ ] I know how many keys are empty, and they've got their own list.
- [ ] `validate` says what I expect.
- [ ] The program prints the number of rows before and after.
- [ ] I've looked at the rows without a partner, on both sides.
- [ ] I've checked that nothing has been given away twice.

## Interview corner

**1. After a join, the total of the orders is too high. What do you check?**

<details><summary>Show answer</summary>

I compare the number of rows before and after. If there are more, the key is there twice on one side, for example two addresses for one customer. I find them with `duplicated(key, keep=False)`. Then I ask why there are two, and choose one with a real rule, such as the newest address. And I add `validate="many_to_one"`, so that the program stops next time.

A weak answer calls `drop_duplicates()` after the join. The total gets smaller, but perhaps two real orders with the same amount have become one.

</details>

**2. Your join in pandas gives more rows than the same join in SQL. What could be the reason?**

<details><summary>Show answer</summary>

Empty keys. pandas puts NaN together with NaN, and a normal join in SQL never puts NULL together with NULL. I count the empty keys on both sides first. Then I take them out before the join and decide what they mean.

</details>

**3. How do you find the customers who have never ordered anything?**

<details><summary>Show answer</summary>

With an anti join. In pandas 3, it's `customers.merge(orders, on="customer_id", how="left_anti")`. If I only need the yes or no, `customers[~customers["customer_id"].isin(orders["customer_id"])]` is enough, and it can't add any rows. In SQL, I'd write `NOT EXISTS`.

</details>

## Check your understanding

**1. The left table has the key A twice and B once. The right one has A three times. How many rows does an inner join have? And a left join?**

<details><summary>Show answer</summary>

The inner join has 2 times 3, so 6 rows. B has no partner. The left join keeps B as well, so it has 7.

</details>

**2. You join on `postcode`. There's no error, and there are no pairs at all. What do you look at?**

<details><summary>Show answer</summary>

At real values from both sides, for example with `head(3).tolist()`. Perhaps one side has `"0417"` and the other one `"417"`, or there's a space at the end. Both are text, so pandas sees no problem.

</details>

## Key takeaways

On Thursday at six, it's raining again. Nine people are standing in the yard, without umbrellas. The tenth person is Lata. She's brought a folding chair.

The bus from Udaipur comes round the corner, and all of them look up. On its roof lies something long and green, tied with four ropes. Between the ropes, a marigold is flowering.

Four men lift it down. Lata puts it up in the middle of the yard, and the rain stops. Not in Jaipur. Only under the umbrella.

> **Suresh:** "Number 18!"

He calls out one number after the other, and he shows each umbrella first. The wooden handle. The tape. The red string. The last one is for the man with the cello, and he opens it at once. He holds it over the cello.

Now everybody has their own, and they could all go home. But nobody goes. Nine people with nine black umbrellas under their arms are standing dry under Lata's green one, and Gopal brings the tea.

Nisha's phone hums. It's Anita. Nisha reads the message, and says nothing. First, she drinks her tea.

- `merge` makes one row for each pair that fits. If a key is there 9 times on the left and 26 times on the right, that's 234 rows.
- "Keep the first one" makes the number of rows right, and the answer wrong.
- `validate` stops a join before it multiplies.
- pandas puts empty keys together, and SQL doesn't. Take them out first.
- What's left over on both sides is worth a second look, and then a telephone call.

## Next steps

- Do it yourself, here in the browser: [A cement mixer for Sonu](#labs/lab-py-merge). It takes 25 minutes.
- The same work in a database: [Ch 2 · Join two tables](#sql-joins).
- Before this page: [Ch 4 · The same book twice](#py-clean) and [Ch 5 · A suit from the seventh of March](#py-dates).
- Next in this track: [Ch 7 · The worst room of the four](#py-groups). Nisha hasn't told anybody yet what's in the message.

For your own computer, these lines make the files of this page:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block.

```python
# files
import csv
rooms = {  # kind, colour, bus, remark. A - means: no bus is known
    "Jaipur": """slipper black 7, hat white 9, glasses grey 14, book black 14, bottle white -, lunch_box green 7, toy green
    3, scarf blue 21, umbrella yellow 21, book red 21, scarf black 61, bag black 14, umbrella brown 3, slipper
    green 14, umbrella blue 3, hat brown 9, umbrella black 14 wooden handle, umbrella black 9, umbrella black
    21, umbrella red 7, umbrella black 3, umbrella black 7, umbrella black 14 tape on the handle, bag black -,
    umbrella grey 14, scarf yellow 3, hat white 3, bag black 3, bottle blue 14, umbrella black 9, umbrella blue
    9, umbrella grey -, umbrella red 61, umbrella black -, umbrella black 19, bag green 7, shoe white 9, slipper
    black 21, umbrella black 7, umbrella black - broken, umbrella blue 14""",
    "Kota": """keys yellow 52, umbrella black 52, shoe white 8, slipper black 52, jacket blue 61, umbrella grey 52, bag
    black 61, bag brown 61 one strap, umbrella black 8, umbrella black 61, bag blue 61, slipper blue 8 only the
    left one, umbrella black -, umbrella blue 61, jacket brown 52, book red 52 class 9, lunch_box silver 61,
    umbrella red 8, bag brown 61 a letter inside, shawl white 61, phone black 52, scarf black 8""",
    "Jodhpur": """shoe brown 66, hat white 72, hat grey 45, toy green 66, umbrella black 45, bag black 45, umbrella black 72,
    book black 72, umbrella red 45, umbrella black - red string, phone black 66, umbrella black 66, bottle white
    45, umbrella blue 72, umbrella black 72, phone black 72, umbrella yellow 45, bag grey 45, glasses grey 72,
    book green 45, scarf blue 66, glasses black 45, bag black 66, slipper grey 66, umbrella brown -, book blue
    45 with maps, scarf black 45, scarf grey 72, slipper black 45, bag black 72, keys silver - with a small
    bell, umbrella black 36, slipper white 66, umbrella black 45, bottle silver 72, hat white 45, shoe white 45,
    umbrella grey 66""",
    "Udaipur": """toy blue - a car with three wheels, scarf black 18, keys silver 36, lunch_box silver 18, umbrella grey 45,
    toy_elephant grey 45, shoe white 45, slipper white 18, phone silver 45, umbrella green - doesn't fit on any
    shelf, bag black 45, keys silver - four keys, umbrella black 18, jacket black 36, book green 18, bag grey
    18, umbrella black -, umbrella red 36, umbrella black 45, glasses brown 36, umbrella black 36"""}
number, table = 0, [("number", "what", "colour", "bus", "room", "remark")]
for room, text in rooms.items():
    for thing in text.split(","):
        what, colour, bus, *remark = thing.split()
        number += 1 + (number + 1 in (48, 111))  # Raju's suit and Shyam's book have gone
        table.append((number, what.replace("_", " "), colour, bus.strip("-"), room, " ".join(remark)))
with open("things.csv", "w", encoding="utf-8", newline="") as f:
    csv.writer(f).writerows(table)

lost = """umbrella green 14, phone black 72, keys gold 61, umbrella black 3, umbrella red 7, scarf grey -, bottle red
    61, scarf white 52, jacket black 36, umbrella black 14, keys silver 36, jacket red -, book red 21, bottle
    silver 72, umbrella black 61, scarf grey 72, slipper white 66, hat red 7, hat grey 45, bag brown 61,
    umbrella black 21, glasses red 18, bag green 7, bag blue 16, phone black 66, umbrella black -, keys silver
    -, phone silver 45, bag white 72, shoe black 3, lunch_box blue 14, bottle blue 14, umbrella black 14, book
    brown 45, jacket blue 61, glasses brown 45, lunch_box silver 18, shoe brown 66, umbrella black 52, lunch_box
    silver 61, umbrella blue 3, book green 18, hat grey 45, keys yellow 52, glasses black 45, book green 45, toy
    blue -, umbrella black 66, bag brown 61, hat brown 9, phone white 14, slipper grey 36, phone black 52,
    slipper blue 8, umbrella black 18, scarf yellow 3, toy yellow 21"""
table = [("call", "what", "colour", "bus", "called")]
for call, text in zip([5, *range(10, 66)], lost.split(",")):
    what, colour, bus = text.split()
    day = 6 if call == 5 else 7 + (call - 10) * 21 // 55
    table.append((call, what.replace("_", " "), colour, bus.strip("-"), f"2026-07-{day:02}"))
with open("calls.csv", "w", encoding="utf-8", newline="") as f:
    csv.writer(f).writerows(table)
```

</details>

## Sources

- pandas documentation: [DataFrame.merge](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.merge.html)
- pandas documentation: [Merge, join, concatenate and compare](https://pandas.pydata.org/docs/user_guide/merging.html)
- pandas documentation: [Comparison with SQL](https://pandas.pydata.org/docs/getting_started/comparison/comparison_with_sql.html)
- pandas documentation: [What's new in 3.0.0](https://pandas.pydata.org/docs/whatsnew/v3.0.0.html)
- pandas documentation: [Series.map](https://pandas.pydata.org/docs/reference/api/pandas.Series.map.html)
- PostgreSQL documentation: [Comparison functions and operators](https://www.postgresql.org/docs/current/functions-comparison.html)
- Microsoft Support: [XLOOKUP function](https://support.microsoft.com/en-us/office/xlookup-function-b7fd680e-6d10-43e6-84f9-88eae8bf5929)
