---
title: Ch 3 · Not one red thing in four hundred
track: Python for Data, from Zero
date: 2026-12-31
summary: Open an Excel file as a table with pandas, ask whole columns a question, and learn what an empty field says and what it doesn't. Ajmer sends 400 rows and a van. By a quarter to nine, somebody has to say what should be kept, and Usha has already been told no.
---

Four hundred rows come from Ajmer, and a van is on its way. Whatever nobody asks for by a quarter to nine is gone. After this page, you can open an Excel file as a table and ask it a question without writing a loop. You can choose rows and columns, and change one field safely. And you know what an empty field says, and what it doesn't.

## Learning objectives

After reading this page, you'll be able to:

- Read an Excel file into a DataFrame, and look at it before you trust it.
- Say why bus 14 becomes 14.0, and stop it.
- Count, filter and combine conditions without a loop.
- Choose rows and columns with `loc`, and write into one field.
- Find empty fields, and say what each kind of them means.
- Choose between a list of dictionaries, a DataFrame, Excel and SQL.

## In short

**pandas** is the best-known Python tool for tables. A table is called a **DataFrame** there. You don't walk through it row by row. You ask a whole column at once, and you get a whole column of answers:

| You want | You write |
|---|---|
| A first look | `things.shape`, `things.head()`, `things.info()` |
| One column | `things["colour"]` |
| Only some rows | `things[things["what"] == "scarf"]` |
| Two conditions | `(…) & (…)`, each one in its own brackets |
| Empty fields | `things["colour"].isna()` |
| Some rows and some columns | `things.loc[rows, columns]` |

One thing needs care: the empty fields. pandas shows them all in the same way, but they don't all mean the same.

## Words you need

| Word | Simple meaning |
|---|---|
| pandas | A box of tools for tables. It doesn't come with Python, you install it |
| DataFrame | A table with named columns |
| Series | One single column of it |
| Index | The row labels at the left edge. If you say nothing, they count from 0 |
| Dtype | The kind of values in a column: text, whole number, number with a point, true or false |
| Mask | A column of True and False, one for each row. It says which rows you want |
| NaN | "Not a number". The sign that pandas shows for an empty field |

## Nine pages and a van

It's Monday, 20 July 2026. Nisha is late, because half of the streets are under water. It's ten past seven when she comes in. On the wall hangs a new photo: Geeta on stage, last Saturday, with a hundred bells on her feet.

Suresh doesn't look up. He's sitting over nine sheets of paper, with a ruler under the line that he's reading. He's on page four.

> **Nisha:** "What's that?"
>
> **Suresh:** "Ajmer. Three rooms have sent their lists today. Jodhpur has 38 rows, Udaipur has 27. And Ajmer has four hundred."

Four hundred! Kiran looks after the room in Ajmer. She's written down everything that she's found there since January. And there was a message with it. Nisha reads it aloud:

> **Kiran:** "My room closes tonight. Tomorrow, it'll be a ticket office. At a quarter to nine, a van comes and takes everything to the school shop. The shop opens at seven, and by eight, each thing has a new owner. My last bus to Jaipur goes at nine. The driver takes one small box for me. Four or five things fit into it, not more. Which numbers do you want?"

> **Nisha:** "Four or five things! And how far are you?"
>
> **Suresh:** "Row 180. I began at four o'clock."

He's tired, but he's also a little proud. One thing is settled already. At five, Usha was here, because of her red scarf.

> **Suresh:** "I called Ajmer at once, while she was standing here. No red scarf. So I told her no. Not *not yet*. A real no."
>
> **Nisha:** "And why does she need it so badly? It's July."
>
> **Suresh:** "She didn't say. She only said: 'Then it's the towel again.'"

It's quarter past seven. They have ninety minutes. Nisha moves the nine sheets of paper to one side.

## Four hundred rows in one line

Last week, there was a promise: a tool that reads the Excel file itself. Here it is.

```python
import pandas as pd

things = pd.read_excel("ajmer.xlsx", engine="calamine")

print(things.shape)
print(things.head())
```

```text
(400, 6)
   number     what  colour   bus  given_back remark
0       1    phone  silver  14.0  2026-01-11    NaN
1       2  slipper     NaN  33.0         NaN    NaN
2       3      bag    grey   NaN         NaN    NaN
3       4  glasses     NaN  42.0  2026-01-11    NaN
4       5      bag     NaN  15.0         NaN    NaN
```

- `import pandas as pd` opens the box and gives it a short name. Everybody uses this one, so you should, too.
- `read_excel` reads the first sheet of the file. For another one, write `sheet_name="July"`.
- `shape` says how large the table is: first the rows, then the columns.
- `head()` shows the first five rows.

This is a **DataFrame**: a table with names for its columns. The numbers at the left edge aren't from Ajmer. They're the **index**, and pandas has added them. They begin at 0, as always in Python. So Kiran's number 1 stands in row 0. When you talk to Kiran, use her number, never the index.

> [!NOTE]
> pandas doesn't come with Python. On this page it's already there. On your own computer, you install it with `pip install pandas python-calamine`. `calamine` is the tool that opens the Excel file. If you name no engine, pandas takes `openpyxl` for this kind of file, and you have to install that one. A later version of pandas will take `calamine` by itself.

> **Suresh:** "And where are the other 395?"
>
> **Nisha:** "In there. You don't need to see them. You need to ask them."

## Look before you ask

But first comes a check-up. One line gives you nearly everything that you need to know about a new table:

```python
things.info()
```

```text
<class 'pandas.DataFrame'>
RangeIndex: 400 entries, 0 to 399
Data columns (total 6 columns):
 #   Column      Non-Null Count  Dtype
---  ------      --------------  -----
 0   number      400 non-null    int64
 1   what        400 non-null    str
 2   colour      277 non-null    str
 3   bus         362 non-null    float64
 4   given_back  304 non-null    str
 5   remark      8 non-null      str
dtypes: float64(1), int64(1), str(4)
memory usage: 12.6 KB
```

Read it slowly, from left to right. *Non-Null* means: not empty. There are 400 rows, and `number` and `what` are complete. `colour` isn't. `given_back` has 304 dates, so 96 fields are empty there. And `remark` is empty nearly everywhere.

The last column is the **dtype**, the kind of values:

| Dtype | What it holds | Example |
|---|---|---|
| `int64` | Whole numbers | 372 |
| `float64` | Numbers with a point | 14.0 |
| `str` | Text. Since pandas 3 it has this name, before that it was `object` | scarf |
| `bool` | True or False | True |
| `datetime64` | A date with a time | 2026-07-20 |

`given_back` looks like a date, but here it's `str`, so it's only text. Today, that's good enough. Real dates come in chapter 5.

> **Rule:** After each `read_`, look at `shape`, `head()` and `info()`, in this order. It costs half a minute. Most wrong numbers begin with a column that wasn't what somebody thought.

## Bus 14 has become 14.0

Suresh has found something in the first rows, and he doesn't like it.

> **Suresh:** "Bus 14.0? There's no such bus. The 14 goes from here to Ajmer. I've been taking it home for eleven years, up to the third stop."

He's right, and it isn't only ugly. Ask for his bus, and you get nothing. `things["bus"]` is the column with the buses. The question `== "14"` is asked in each row, and `sum()` counts how often the answer is yes. More about that in a moment.

```python
print((things["bus"] == "14").sum(), "things from bus 14")
```

```text
0 things from bus 14
```

Two things have happened here. First: in the Excel file, the buses are numbers and not text. So `"14"` in quotes never fits. Second: some fields in this column are empty. The normal kind of whole number has no place for *empty*. So pandas has changed the whole column to numbers with a point, because there's a special value there, `NaN`.

In chapter 1, you met the question that decides: would I ever add it up? Nobody adds up bus 14 and bus 33. So it's text, and you say that while you read the file:

```python
things = pd.read_excel("ajmer.xlsx", engine="calamine", dtype={"bus": str})

print((things["bus"] == "14").sum(), "things from bus 14")
print(things["bus"].head(3).tolist())
```

```text
77 things from bus 14
['14', '33', nan]
```

`dtype` takes a dictionary: the column, and what it should be. `tolist()` makes a normal Python list from the column. The third field is empty, and it stays empty. In a list, it's written `nan`, with small letters. You need `dtype` for everything that only looks like a number: bus lines, phone numbers, postcodes, customer numbers. In a CSV file it's even more important, because there pandas has to guess each type. From the stop `0417`, it makes 417, and the zero is gone.

> **What decides it?** If it's a real count with empty fields in it, take `"Int64"` with a capital I. This kind can hold whole numbers and empty fields. There, pandas writes the empty field as `<NA>`, and `isna()` finds it in the same way.

## Ask a whole column

What does Kiran have in her room? Last time, that needed a dictionary and a loop. Now the column does the work itself:

```python
print(things["what"].value_counts().head(6))
```

```text
what
umbrella     124
bag           77
lunch box     42
phone         41
keys          30
glasses       27
Name: count, dtype: int64
```

`things["what"]` is one single column. That's called a **Series**. `value_counts()` counts how often each value is there, and puts the most frequent one at the top. Kiran writes each kind in only one way. If she also wrote *Scarf* with a big S, that would be one more line here, and `== "scarf"` wouldn't find it. The next chapter is about that.

> **Suresh:** "Umbrellas. Of course."
>
> **Nisha:** "But not all of them are still there. Look at the dates."

When something has been given back, Kiran writes the date. When nobody has fetched it, the field stays empty. So on this list, the empty fields are the ones that count tonight. `isna()` finds them:

```python
still_there = things["given_back"].isna()

print(still_there.head(4))
print(still_there.sum(), "still there")
```

```text
0    False
1     True
2     True
3    False
Name: given_back, dtype: bool
96 still there
```

There's one answer for each row: True or False. This is called a **mask**. When you add it up, True counts as 1 and False as 0. So `sum()` gives you the number of times it's True.

Now lay the mask over the table. Only the rows with True come through:

```python
here = things[still_there]

print(len(things), "on the list,", len(here), "still there")
print(here[["number", "what", "colour"]].head(3))
```

```text
400 on the list, 96 still there
   number     what colour
1       2  slipper    NaN
2       3      bag   grey
4       5      bag    NaN
```

Suresh puts down the ruler.

> **Suresh:** "Ninety-six? And I've been reading for three hours about things that went home long ago?"

Look at the left edge. The index has holes now, because each row has kept its old label. That's useful: you can always see where a row came from. If you want one single row, there are two ways. `here.iloc[0]` is the first row that's left. `here.loc[1]` is the row with the label 1. Here, both are the slipper, Kiran's number 2.

And notice the double brackets in `here[["number", "what", "colour"]]`. The inner ones are a list of column names. One name gives you a column, and a list of names gives you a smaller table.

## Two questions at the same time

Now Usha's scarf. Two conditions have to be true: it's a scarf, and it's red. In chapter 1, `and` stood between them.

```python
print(here[here["what"] == "scarf" and here["colour"] == "red"])
```

```text
Traceback (most recent call last):
  File "block 8", line 1, in <module>
    print(here[here["what"] == "scarf" and here["colour"] == "red"])
               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
ValueError: The truth value of a Series is ambiguous. Use a.empty, a.bool(), a.item(), a.any() or a.all().
```

Read it from the bottom, as you've learned. *The truth value of a Series is ambiguous.* `and` wants exactly one yes or no. But at its left there isn't one answer. There are 96 of them. Which one should count? pandas doesn't guess, so it stops.

For whole columns, there are other signs. They compare row by row:

| For one value | For a whole column | Meaning |
|---|---|---|
| `and` | `&` | Both are true |
| `or` | `\|` | At least one is true |
| `not` | `~` | The opposite |

```python
scarf = here["what"] == "scarf"
red = here["colour"] == "red"

print(scarf.sum(), "scarves,", (scarf & red).sum(), "red ones")
```

```text
6 scarves, 0 red ones
```

If you write it in one line, each condition needs its own brackets: `(here["what"] == "scarf") & (here["colour"] == "red")`. Without them, Python takes the `&` first, and the result is an error or nonsense. With a name for each mask, you don't have this problem, and you can read it aloud.

> **Suresh:** "Six scarves, and not one of them is red. You see? I told Usha the truth."

## The quick answer

It's five to eight. Five people are still waiting. Nisha writes them down, and asks for each one:

```python
calls = [
    {"name": "Raju",  "what": "keys",     "colour": "silver"},
    {"name": "Lata",  "what": "umbrella", "colour": "green"},
    {"name": "Asha",  "what": "bottle",   "colour": "green"},
    {"name": "Shyam", "what": "book",     "colour": "blue"},
    {"name": "Usha",  "what": "scarf",    "colour": "red"},
]

for call in calls:
    found = here[(here["what"] == call["what"]) & (here["colour"] == call["colour"])]
    print(call["name"], call["colour"], call["what"], found["number"].tolist())
```

```text
Raju silver keys [351, 366]
Lata green umbrella []
Asha green bottle []
Shyam blue book []
Usha red scarf []
```

This loop doesn't go through the 96 things. It goes through the five people, and pandas looks at the things. For each person, there are two masks, joined with `&`. `found` holds the rows that fit, and `found["number"]` gives their numbers.

By the way, a list of dictionaries like `calls` is nearly a table already. `pd.DataFrame(calls)` makes one from it. Each dictionary becomes a row, and the labels become the columns.

So there are two bunches of silver keys. Both can go into the box, and Raju can try them at his own door. For the other four, there's nothing. The program has run without an error, and it has looked at each of the 96 rows. It's a clear answer, and it's five past eight. So Nisha writes to Ajmer: *Please keep 351 and 366.*

Kiran answers at once:

> **Kiran:** "Only two? Good. The van is early, it's standing in the yard already. I'll begin to carry."

> **Nisha:** "Done. And we even have forty minutes left."

But Suresh has taken page four again. He isn't reading. He's holding it far away from his eyes, as if it were a picture.

> **Suresh:** "Something's wrong with this list. The whole afternoon, something was wrong with it. Ask it which colours there are."

## An old film

```python
print(here["colour"].value_counts(dropna=False))
```

```text
colour
black     41
NaN       30
silver    14
grey       6
white      5
Name: count, dtype: int64
```

Normally, `value_counts` leaves the empty fields out, and it doesn't tell you. With `dropna=False`, it counts them, too.

Suresh reads it aloud, and then once more. Black, silver, white, grey.

> **Suresh:** "That isn't a room at a bus station. That's an old film, in black and white."
>
> **Nisha:** "It's ninety-six things. Perhaps by chance..."
>
> **Suresh:** "By chance? Look behind you!"

Behind her is his own shelf: red, green, yellow, blue, orange with small white elephants. In a real room, a lot is black. But there's always something red or blue, too. Kiran's list has no red scarf. It also has no red bag, no blue slipper and no green toy. 66 things have a colour, and it's never a bright one. 30 fields are empty.

> **Nisha:** "It was on my screen at half past seven. 277 of 400. I read it, and I went on."

So where are the coloured things? There's only one place left: the empty fields. And Nisha's filter hasn't found a single one of them. Why not?

```python
nothing = float("nan")
print(nothing == "red", nothing == nothing)

print((here["colour"] == "red").sum(), "red")
print((here["colour"] != "red").sum(), "not red")
```

```text
False False
0 red
96 not red
```

An empty field is `NaN`, and **NaN never equals anything, not even another NaN**. So the question *Is it red?* gets False for an empty field. Now look at the last line. The question *Is it not red?* gets True for all 96. But for 30 of them, nobody knows that. pandas has put *I don't know* on the same pile as *no*.

There's no error, no warning, no sign. Only a zero that looks like an answer.

> [!NOTE]
> A database does this differently. In SQL, `colour <> 'red'` leaves out the empty fields as well, so they're on no pile at all. You've perhaps read about [the dress that was on no list](#sql-select). The two tools lose the row in different ways. The cure is the same in both: ask for the empty fields yourself.

> **Suresh:** "She said it to me. At five o'clock. I asked: do you have a red scarf? And she said: *I can't say.*"
>
> **Nisha:** "And what did you hear?"

He doesn't answer. He's already dialling.

## Three kinds of empty

It rings for a long time. Then Kiran is there, and in the background you can hear an engine.

> **Suresh:** "Stop! Don't carry anything! Why are your colours empty?"
>
> **Kiran:** "Because I don't write what I don't know. Have you ever seen my room? It has no window. It has one lamp, and that one's orange. Black, white, grey and silver, I'm sure about. But red, green, blue, brown? Under this lamp, they all look like old tea. In the daytime, I could carry each thing to the door. But then the next bus comes, and ten people stand in front of me."
>
> **Suresh:** "And how much is in the van already?"
>
> **Kiran:** "The hats, and the lunch boxes. The rest is standing in the corridor."

Last Monday, Suresh put a pencil answer beside each question mark. Kiran does the opposite. When she doesn't know something, she leaves it empty. It's an honest field. Only nobody has asked what it means.

In her table alone, *empty* means three different things:

| Column | Why the field is empty | What it means tonight |
|---|---|---|
| `given_back` | Nobody has fetched the thing | It's still there. That's exactly what we're looking for |
| `bus` | It was found in the waiting hall, not on a bus | There's no bus. Nothing is missing |
| `colour` | It couldn't be seen under this lamp | There is a colour. Somebody has to look |

pandas shows the same `NaN` in all three. It can't know the difference. Only a person who knows the room can tell you.

That's why two quick tools are dangerous. `dropna()` throws out every row that has an empty field somewhere. Here, no row at all would be left, because in `here` every `given_back` is empty. And `fillna("black")` writes the same guess into all the empty fields, and afterwards nobody can see that it was a guess.

And some fields only look empty. A space or a `-` is a text for pandas, and `isna()` doesn't find it. `value_counts()` shows you such values.

> **Rule:** If you don't know why a field is empty, count the empty fields, and say the number together with your result.

> **What decides it?** Is there a value that somebody could still find out? Then ask for it. Does the empty field mean *it hasn't happened* or *there is none*? Then leave it empty, and use `isna()` as a question. Fill it only if the owner of the data tells you with which value.

## Ask for nine, not for thirty

> **Kiran:** "Thirty things without a colour? The driver of the van is looking at his watch. How many can I look at? Ten, perhaps."

So it can't be all thirty. Which ones matter? The kind has to be one of the five that somebody is waiting for, and the colour has to be empty. All the others can go with the van.

```python
kinds = [call["what"] for call in calls]
ask = here["what"].isin(kinds) & here["colour"].isna()

print(ask.sum(), "to look at")
print(here.loc[ask, ["number", "what", "remark"]].sort_values("what"))
```

```text
9 to look at
     number      what       remark
170     171      book   a cookbook
290     291    bottle          NaN
378     379    bottle    half full
63       64     scarf    very long
348     349     scarf  for a child
371     372     scarf  chalk on it
36       37  umbrella          NaN
141     142  umbrella          NaN
259     260  umbrella       broken
```

- `isin` asks: is the value one of these? It takes the place of a long chain with `|`.
- `loc` chooses two things at once. Before the comma are the rows, after it the columns. Read it as: *here, at these rows, in these columns.*
- `sort_values` sorts by a column. For the largest first, add `ascending=False`.

```mermaid
flowchart LR
  A["400 on the list"] --> B["96 still there"]
  B --> C["30 without a colour"]
  C --> D["9 that somebody may want"]
```

Suresh reads nine numbers into the telephone.

> **Suresh:** "Or can't you just send all nine?"
>
> **Kiran:** "In this box? The three umbrellas alone are too much. I'd like to look at them for you. But my lamp is still orange, and outside it's dark."
>
> **Nisha:** "Doesn't your phone have a light?"
>
> **Kiran:** "This phone is older than your laptop. It has no light and no camera."

For a moment, there's only the rain.

> **Kiran:** "But I have a van."

They hear a door. Kiran calls something to the driver. The engine gets loud, and the van turns round. Now its two headlights shine right through the door, into a room that hasn't seen white light for years.

> **Kiran:** "Oh! So many colours!"

## Write into one field

Kiran holds one thing after the other into the light and calls out what she sees. Suresh repeats it, and Nisha types:

```python
seen = {37: "blue", 142: "red", 260: "red", 379: "green", 291: "blue",
        171: "brown", 64: "blue", 372: "red", 349: "green"}

for number, colour in seen.items():
    here.loc[here["number"] == number, "colour"] = colour

print(here.loc[here["what"] == "scarf", ["number", "colour", "remark"]])
```

```text
     number colour       remark
62       63  white          NaN
63       64   blue    very long
348     349  green  for a child
351     352  white          NaN
371     372    red  chalk on it
384     385  black          NaN
```

With `loc`, you can also write. Again there are the rows before the comma and the column after it. *Where the number is 372, put red into the colour.*

There it is, number 372. A red scarf, with chalk on it.

> [!WARNING]
> Never write with two pairs of brackets, one after the other: `here[here["number"] == 372]["colour"] = "red"`. The first pair makes a new, small table. The second one writes into that, and then it's thrown away. In old versions of pandas, some forms of this worked, and others didn't. Since pandas 3, none of them does. You get a `ChainedAssignmentError` as a warning, and your table stays as it was. Always use one `loc` with a comma.

What about `things`, the large table? There, the nine colours are still empty. In pandas 3, a filter gives you a table of its own, and a change in it never touches the first one. So this isn't the trap from chapter 1, with two names for one shelf.

## One box

It's half past eight. Now the same question as before, but with nine more colours. This time without a loop. Nisha makes a new column from two old ones:

```python
here["both"] = here["colour"] + " " + here["what"]
wanted = [call["colour"] + " " + call["what"] for call in calls]

in_box = here["both"].isin(wanted)
box = here[in_box]
van = here[~in_box]

print(box[["number", "both", "bus", "remark"]])
print(len(here), "=", len(box), "in the box +", len(van), "in the van")
print(van["colour"].isna().sum(), "of them go without a colour")
```

```text
     number          both bus                remark
350     351   silver keys  14  three keys, one bent
365     366   silver keys  19             five keys
371     372     red scarf  14           chalk on it
378     379  green bottle  14             half full
96 = 4 in the box + 92 in the van
21 of them go without a colour
```

- You write a new column with a new name in the brackets. The plus works on all 96 rows at once.
- If the colour is empty, *both* is empty, too. In a row, an empty field stays empty when you calculate with it. But be careful with a whole column: `sum()` and `mean()` leave the empty fields out, and they don't tell you.
- `~in_box` is the opposite mask. So each thing is on exactly one of the two piles.
- `isin` says False for an empty field, too. So all the things without a colour are now in the van pile. That's why the last line counts them.

The last line is new, and it's the most important one. Nisha doesn't only say what's in the box. She also says what she doesn't know: 21 things leave without anybody having seen their colour. They're bags, slippers, toys and hats, and nobody on the list is waiting for one of those. So they can go. But it should be said.

> **Rule:** Count three piles, not two: *yes*, *no* and *we don't know*. If the third one isn't zero, it belongs in your answer.

Lata's green umbrella isn't there, and Shyam's blue book isn't, either. The only book without a colour was brown.

> **Suresh:** "Then I'll tell the two of them *not yet*."

One more line, and the list for the box is a file. `index=False` leaves out the numbers at the left edge. Otherwise they'd become a column without a name:

```python
box[["number", "both", "bus"]].to_csv("box.csv", index=False, encoding="utf-8-sig")

print(pd.read_csv("box.csv", dtype={"bus": str}))
```

```text
   number          both bus
0     351   silver keys  14
1     366   silver keys  19
2     372     red scarf  14
3     379  green bottle  14
```

At 20:41, four numbers go to Ajmer. At a quarter to nine, the van drives off. At nine, a bus leaves the station, and beside the driver stands a small box that was once full of bananas.

Suresh hasn't put the telephone down. He's looking at it.

> **Suresh:** "And I've told Usha a real no."

## A list, a DataFrame, Excel or SQL

In chapter 1, a list of dictionaries was enough. Why not tonight?

| Tool | Good at | Weak at | Take it when |
|---|---|---|---|
| List of dictionaries | Nothing to install, and each row can look different | You write each question as a loop | There are few rows, or each one needs its own steps |
| DataFrame (pandas) | Questions to whole columns, and it reads nearly every kind of file | Everything has to fit into memory, and it treats an empty field as "not equal" | A file arrives, and you have many questions about it |
| Filter in Excel | You see it at once, and *(Blanks)* is there in the list to tick | The steps aren't written down, so next week you click them all again | It's one question, asked once |
| SQL | The data stays in its place, and many people can ask | The data has to be in a database first | The table is already in a database |

The fact that decides: **do you ask the whole column, or do you do something with each single row?** *Which ones are red?* goes to the column, so it's a DataFrame. *Call each owner and write down the answer* goes from row to row, so a loop is right.

Honestly: for one evening, the filter in Excel would've been enough, too. You'd even have seen the word *(Blanks)*. But next Monday, two more lists have to be read, and then the work begins again. A program does it once more in a second.

And do you have to be afraid of loops? For nine colours, no. For nine million rows, yes. [Ch 10 · Forty minutes for one question](#py-big) shows how large the difference is.

## Production checklist: before you trust a filter

- [ ] I've looked at `shape`, `head()` and `info()` before the first question.
- [ ] Bus lines, postcodes and customer numbers are text. I named them in `dtype`.
- [ ] I know which columns have empty fields, how many, and why.
- [ ] I've looked at `value_counts(dropna=False)` for each column in my filter.
- [ ] Each condition stands in brackets, or has a name of its own.
- [ ] A zero makes me suspicious. I've checked if the value is there at all.
- [ ] The rows of all piles together are as many as at the beginning.
- [ ] I write with one `loc`, never with two pairs of brackets.
- [ ] My answer also says how many rows I couldn't judge.

## Interview corner

**1. How do you get a first idea of a table that you've never seen?**

<details><summary>Show answer</summary>

`shape` for the size, `head()` for real rows, and `info()` for types and empty fields. Then `value_counts(dropna=False)` for the columns that I want to filter by. I compare the number of rows with the source. If a column with whole numbers shows a point, it probably has empty fields.

A weak answer begins with `describe()` and the average. That gives numbers, but it doesn't say if they were read correctly.

</details>

**2. What's the difference between `loc` and `iloc`?**

<details><summary>Show answer</summary>

`loc` goes by names: the labels of the index and the names of the columns. It also takes a mask. `iloc` goes by position, so `iloc[0]` is always the first row. After a filter, the two are different, because each row has kept its old label. One more trap: with `loc[0:3]`, row 3 is included. With `iloc[0:3]`, it isn't.

</details>

**3. A filter `df[df["status"] != "closed"]` shows too many rows. What could it be?**

<details><summary>Show answer</summary>

Perhaps empty fields. NaN isn't equal to `"closed"`, so `!=` gives True, and these rows are included. I count them with `df["status"].isna().sum()`, and find out what empty means here. Then I say it openly in the code, for example with `& df["status"].notna()`. In SQL, the same filter would leave them out, so two reports can show two numbers.

</details>

**4. When would you fill missing values, and when not?**

<details><summary>Show answer</summary>

I first ask why they're missing. If empty means *none*, for example no discount, then 0 is right, and the owner of the data should confirm it. If the value exists and wasn't written down, a filled value is a guess. Then I'd rather keep it empty, or add a column that marks it. I also look at which rows are empty. If one group is missing much more often, the rest of the data gives a wrong picture. In Ajmer, exactly the coloured things were missing.

</details>

## Check your understanding

**1. `df["price"].info()` says float64, but all prices are whole numbers. What do you look at first?**

<details><summary>Show answer</summary>

At the number of values that aren't empty. One empty field is enough, and pandas turns a column of whole numbers into numbers with a point. If you want to keep whole numbers, read the column with `dtype={"price": "Int64"}`.

</details>

**2. You have 96 rows. `(x == "red").sum()` gives 0, and `(x != "red").sum()` gives 96. Are you sure that nothing is red?**

<details><summary>Show answer</summary>

No. Empty fields count as "not equal". Ask `x.isna().sum()`. Only if that's 0, too, is the answer really no.

</details>

**3. What does `here[here["what"] == "keys"]["colour"] = "gold"` change?**

<details><summary>Show answer</summary>

Nothing in `here`. The first brackets make a new table, and the change goes only there. Write `here.loc[here["what"] == "keys", "colour"] = "gold"`.

</details>

**4. You call `dropna()`, and your table is empty. Why?**

<details><summary>Show answer</summary>

`dropna()` throws out each row with at least one empty field. If one column is empty everywhere, no row is left. With `subset=["colour"]`, you say which columns should count.

</details>

## Key takeaways

At seven on Tuesday morning, Suresh calls Usha. He only says: "Please come. I've made a mistake."

Then the driver of the first bus puts a box on his table. It smells of bananas. Suresh opens the list. Two bunches of keys, one bottle, one scarf. That's four, and it's right. But at the bottom, there's something else, wrapped in newspaper. It's a light bulb. It's orange, and a note is tied to it.

> **Kiran:** "Not lost. I just don't need it any more."

Suresh looks at his list and at the fifth thing. Then he takes his pencil. *Light bulb*, he writes. And under *owner*, he leaves the field empty.

At nine, Usha comes. She smells the bananas, she sees the scarf, and she sits down.

> **Suresh:** "I told you no. It should've been *I don't know*. What do you need it for?"
>
> **Usha:** "I stop the trucks at the school, so that the children can cross. For two weeks, I've done it with a yellow towel."
>
> **Suresh:** "And?"
>
> **Usha:** "They wave back."

- A DataFrame is a table with named columns. You ask whole columns, not single rows.
- Look first: `shape`, `head()`, `info()`. A point behind a whole number is a sign of empty fields.
- What you'd never add up is text. Say it in `dtype`.
- A mask is a column of True and False. Combine masks with `&`, `|` and `~`, and use brackets.
- NaN equals nothing. A filter with `==` leaves it out, a filter with `!=` lets it in, and neither of them says a word. Ask for it with `isna()`.
- An empty field isn't a no. It's *we don't know*.
- Read and write with one `loc`: rows, comma, columns.
- Before you fill an empty field, ask why it's empty.

## Next steps

- Do it yourself, here in the browser: [The shoe box from the choir](#labs/lab-py-table). It takes 25 minutes.
- The same trap in a database: [Ch 1 · Ask one table a question](#sql-select).
- Before this page: [Ch 2 · Eight questions from Kota](#py-files).
- Next in this track: [Ch 4 · The same book twice](#py-clean). The lists from Jodhpur and Udaipur are still waiting. One of them writes *umbrella* in seven ways, and some things seem to be on both.

Do you want to go on with this page on your own computer? Then you need its file. These lines make it:

<details><summary>How the file on this page is made</summary>

The page has run these lines for you before each block. An Excel file is a zip file with a few small text files in it, so you need no extra tool to write it. The two in the third line are only for reading it.

```python
# files
import random, zipfile
import pandas, python_calamine  # the tools that read it
here = {  # kind: the colours of the things that are still there. None means empty
    "umbrella": ["black"] * 21 + ["grey"] * 4, "bag": ["black"] * 9 + ["grey"] * 2 + [None] * 6,
    "lunch box": ["silver"] * 11, "slipper": ["black"] * 5 + [None] * 7, "toy": [None] * 6,
    "hat": ["white"] * 3 + [None] * 2, "scarf": ["white"] * 2 + ["black"], "bottle": ["silver"],
    "book": ["black"] * 2, "glasses": ["black"] * 3}
fixed = {  # these have a fixed number
    37: ("umbrella", None, "42"), 142: ("umbrella", None, "28"), 260: ("umbrella", None, None),
    379: ("bottle", None, "14"), 291: ("bottle", None, "33"), 171: ("book", None, "14"),
    64: ("scarf", None, "23"), 372: ("scarf", None, "14"), 349: ("scarf", None, None),
    351: ("keys", "silver", "14"), 366: ("keys", "silver", "19")}
notes = {372: "chalk on it", 379: "half full", 64: "very long", 351: "three keys, one bent",
         366: "five keys", 171: "a cookbook", 260: "broken", 349: "for a child"}
rnd = random.Random(101)
mix = lambda items: sorted(items, key=lambda _: rnd.random())
gone = [(what, colour) for what, n, colours in [
    ("umbrella", 96, ["black", "black", None, "grey"]), ("bag", 60, ["black", None]),
    ("phone", 41, ["black", "black", "silver", "white"]), ("lunch box", 31, ["silver", None]),
    ("keys", 28, ["silver"]), ("glasses", 24, ["black", None]), ("bottle", 14, ["silver", None]),
    ("scarf", 10, [None, "white"])] for colour in (colours * n)[:n]]
rows = [(w, c, False) for w, cs in here.items() for c in cs] + [(w, c, True) for w, c in gone]
rows, table = iter(mix(rows)), []
for number in range(1, 401):
    if number in fixed:
        what, colour, bus = fixed[number]; back = None
    else:
        what, colour, away = next(rows)
        bus = [14, 14, 23, 28, 33, 45, 19, 42, 15, 27, 40, None][int(rnd.random() * 12)]
        month = 1 + number * 7 // 401
        back = f"2026-{month:02}-{1 + int(rnd.random() * 17):02}" if away else None
    table.append((number, what, colour, bus and int(bus), back, notes.get(number)))

def cell(v):
    if v is None: return "<c/>"
    return f"<c><v>{v}</v></c>" if isinstance(v, int) else f'<c t="inlineStr"><is><t>{v}</t></is></c>'
head = ("number", "what", "colour", "bus", "given_back", "remark")
sheet = "".join("<row>" + "".join(map(cell, r)) + "</row>" for r in [head] + table)
X, P = '<?xml version="1.0" encoding="UTF-8"?>', "http://schemas.openxmlformats.org/"
S, R, T = P + "spreadsheetml/2006/main", P + "officeDocument/2006/relationships", "application/vnd.openxmlformats-"
link = lambda kind, to: f'{X}<Relationships xmlns="{P}package/2006/relationships"><Relationship Id="rId1" Type="{R}/{kind}" Target="{to}"/></Relationships>'
with zipfile.ZipFile("ajmer.xlsx", "w") as z:
    z.writestr("[Content_Types].xml", f'{X}<Types xmlns="{P}package/2006/content-types"><Default Extension="rels" ContentType="{T}package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="{T}officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="{T}officedocument.spreadsheetml.worksheet+xml"/></Types>')
    z.writestr("_rels/.rels", link("officeDocument", "xl/workbook.xml"))
    z.writestr("xl/_rels/workbook.xml.rels", link("worksheet", "worksheets/sheet1.xml"))
    z.writestr("xl/workbook.xml", f'{X}<workbook xmlns="{S}" xmlns:r="{R}"><sheets><sheet name="Ajmer" sheetId="1" r:id="rId1"/></sheets></workbook>')
    z.writestr("xl/worksheets/sheet1.xml", f'{X}<worksheet xmlns="{S}"><sheetData>{sheet}</sheetData></worksheet>')
```

</details>

## Sources

- pandas documentation: [read_excel](https://pandas.pydata.org/docs/reference/api/pandas.read_excel.html)
- pandas documentation: [10 minutes to pandas](https://pandas.pydata.org/docs/user_guide/10min.html)
- pandas documentation: [Indexing and selecting data](https://pandas.pydata.org/docs/user_guide/indexing.html)
- pandas documentation: [Working with missing data](https://pandas.pydata.org/docs/user_guide/missing_data.html)
- pandas documentation: [Nullable integer data type](https://pandas.pydata.org/docs/user_guide/integer_na.html)
- pandas documentation: [Migration to pandas 3](https://pandas.pydata.org/docs/user_guide/migration.html)
