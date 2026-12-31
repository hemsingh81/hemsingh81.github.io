---
title: Ch 4 · The same book twice
track: Python for Data, from Zero
date: 2026-12-31
summary: Clean text with pandas, bring many spellings to one word, and remove double rows without losing a real thing. Jodhpur writes umbrella in seven ways, some things are on two lists, and Shyam needs his blue book before his train leaves. He only ever says that it's blue.
---

Two lists are waiting, and some things are on both of them. One room writes each word in its own way, and Shyam's train leaves in twelve hours. After this page, you can clean a column of text and bring many spellings to one word. You can find double rows, and remove them safely. And you know what makes two rows the same thing, and what only makes them look like it.

## Learning objectives

After reading this page, you'll be able to:

- Put two tables under each other with `concat`, and keep where each row came from.
- Clean text with `strip`, `lower`, `replace` and `split`, for a whole column at once.
- Bring different spellings to one word with a dictionary, and see each word that's missing in it.
- Take a number out of a text with `extract`.
- Say how many rows should go, before you remove double rows.
- Choose the right place for cleaning: pandas, Power Query, or the place where people type.

## In short

People write the same word in many ways. For a program, these are different words. So you clean first, and compare after that. For text, each column has a set of tools behind `.str`:

| You want | You write |
|---|---|
| No spaces at the ends | `column.str.strip()` |
| Small letters | `column.str.lower()` |
| One piece of text instead of another | `column.str.replace("gray", "grey")` |
| Which rows have this in their text? | `column.str.contains("umb")` |
| A part of the text | `column.str.extract(r"Udaipur, no\. (\d+)", expand=False)` |
| Another word for each word | `column.map(words)` |
| Each row only once | `table.drop_duplicates(subset=columns)` |

The first six are easy to check. For the last one, you need to know something that isn't in the table.

This page is easier after [Ch 3 · Not one red thing in four hundred](#py-table). You should know masks, `loc`, `isna()` and `value_counts()`. The files are there already. At the end of the page, you'll see how they're made.

## Words you need

| Word | Simple meaning |
|---|---|
| Duplicate | A row that's there a second time, although there's only one real thing |
| Key | The columns that you compare to say: these two rows are the same thing |
| Raw data | The data as it came, before anybody has changed it |
| `.str` | The door to the text tools of a column |
| `concat` | Puts tables under each other |
| `map` | Looks up each value in a dictionary |
| Pattern, regex | A description of a text, for example "one or more digits" |
| Tag | The small label on a thing, with its room and its number |

## A blue book, and a train at six

It's Monday, 27 July 2026, six in the evening. On Friday, this room becomes smaller. So from today, Nisha comes every evening. When she opens the door, Suresh is already speaking.

> **Suresh:** "Shyam has called. His train leaves tomorrow at six in the morning, and he'll be away for three weeks. He needs his blue book. By Wednesday, he says."
>
> **Nisha:** "What does he need it for?"
>
> **Suresh:** "'For Wednesday.' That's all he said."

Since 6 July, Shyam has been asking for this book. And in three weeks, he's told them exactly one thing about it.

> **Suresh:** "I asked him again. How large is it? What's in it? He said: 'It's blue.' And then he had to pack. But today, he's told me the bus. He lost it on the third of July, on the 45."

Bus 45 goes from Udaipur to Jodhpur and back. So nobody could find the book here, or in Kota, or in Ajmer. And the lists from Udaipur and Jodhpur have been waiting for a week.

> **Nisha:** "You haven't looked through them?"
>
> **Suresh:** "They're on your laptop. And I've only known about the bus for half an hour. Since then, the line to Jodhpur has been busy."

On Friday, everything without an owner will be given away. Suresh could keep this one for him, but Wednesday is Wednesday. At least Shyam has some luck. On its way, his train stops in Jodhpur, at 11:40, for five minutes. If the book is there, somebody can hand it to him through the window.

Nisha sits down and takes the wet hair out of her face.

> **Nisha:** "Then let's ask the two lists."

## Two lists become one table

These are CSV files, and pandas reads them with `read_csv`. Nobody will ever add up anything in them, so everything may stay text: `dtype=str`.

```python
import pandas as pd

jodhpur = pd.read_csv("jodhpur.csv", dtype=str)
udaipur = pd.read_csv("udaipur.csv", dtype=str)

print(jodhpur.head(5))
print(udaipur.head(3))
```

```text
  number              what  colour     bus     found               remark
0      1               Bag   black      18  19-06-26                  NaN
1      2         umbrella    Black      18  20-06-26        wooden handle
2      3              Keys  yellow  bus 66  21-06-26               3 keys
3      4  umbrella (small)   black      45  22-06-26                  NaN
4      5            tiffin  Silver      45  24-06-26  from Udaipur, no. 3
  number       what  colour bus              found remark
0      1        hat   white  72  2026-06-20T06:10Z    NaN
1      2        bag   black  45  2026-06-22T11:45Z    NaN
2      3  lunch box  silver  45  2026-06-23T08:20Z    NaN
```

You can see at once that these are two different rooms. In Udaipur, there's a new program, and you choose the kind and the colour from a list. In Jodhpur, there's an empty field. Five people take turns there, and each one types in their own way: *Black* and *black*, *66* and *bus 66*. And in number 2, *umbrella* stands a little too far to the left.

To ask both lists at once, Nisha puts them under each other. But first, each row gets a note that says where it came from:

```python
jodhpur["room"] = "Jodhpur"
udaipur["room"] = "Udaipur"

both = pd.concat([jodhpur, udaipur], ignore_index=True)

print(len(jodhpur), "+", len(udaipur), "=", len(both))
print(both.loc[both["number"] == "3", ["room", "number", "what", "colour", "bus"]])
```

```text
38 + 27 = 65
       room number       what  colour     bus
2   Jodhpur      3       Keys  yellow  bus 66
40  Udaipur      3  lunch box  silver      45
```

- If you write one single value into a new column, each row gets this value.
- `concat` takes a list of tables. It goes by the **names** of the columns. If one room wrote *color*, you'd get two half empty columns.
- `ignore_index=True` gives the rows new labels from 0 to 64. Without it, the labels 0 to 26 would be there twice, and `loc[0]` would give you two rows.

The last lines show why the column `room` is needed. There are two things with the number 3, because each room begins to count at 1.

Suresh can't wait any longer.

> **Suresh:** "And the book?"

```python
is_book = both["what"] == "book"
is_blue = both["colour"] == "blue"

print(both.loc[is_book & is_blue, ["room", "number", "what", "colour", "bus"]])
```

```text
       room number  what colour bus
49  Udaipur     12  book   blue  45
```

There's one! It's in Udaipur, and it comes from bus 45. Suresh dials before Nisha has read the line to the end. You know Kiran from Ajmer: the room without a window, the orange lamp, the phone without a camera. Since last Wednesday, she's been in Udaipur.

> **Kiran:** "Suresh! I have a window now! I can see every bus. But not at the moment. I'm at the railway station, because somebody has found a bag. What do you need?"
>
> **Suresh:** "Your number 12. A blue book."
>
> **Kiran:** "I'm back at half past eight, then I'll look for it. The 45 leaves at half past nine and is in Jodhpur in the night. That's enough time. Oh, and some things are on both lists, did you know? When somebody in Jodhpur asks for a thing from here, it goes there on the bus. If it's the wrong one, it stays there, and they write it down once more. Nobody has crossed it out here. There are five strokes on the door, one for each thing that stayed there. But nobody knows which things they are."
>
> **Suresh:** "Strokes on a door! I like this room."

"And Lata's umbrella?" asks Nisha. "On Wednesday, we do all the calls," says Suresh. "Lata has no train."

So they have more than two hours, and Nisha wants to use them for the double rows. Nobody should promise the same umbrella to two people. The simplest way would be Kiran's shelf: what isn't there any more has been sent on. But she's only back at half past eight, and next week, there's a new list. So Nisha looks for a way that works without the shelf.

## Not one umbrella in Jodhpur

pandas has a tool for double rows. It keeps the first row, and throws out each later row that's the same. Nisha tries it, and then she also counts the umbrellas in Jodhpur:

```python
print(len(both), "->", len(both.drop_duplicates()))

in_jodhpur = both["room"] == "Jodhpur"

print((both.loc[in_jodhpur, "what"] == "umbrella").sum(), "umbrellas in Jodhpur")
```

```text
65 -> 65
0 umbrellas in Jodhpur
```

From 65 rows, 65 are left. If you say nothing else, `drop_duplicates` compares **all** columns. The room is different in each pair, and so is the number. But Suresh only sees the second line.

> **Suresh:** "Zero? In July? In the rain?"

Last week, a zero looked like an answer. This time, nobody believes it. Nisha asks for less than the whole word. `contains` says True when a piece of text is somewhere in the field, and with `case=False` it doesn't care about capital letters:

```python
umb = both["what"].str.contains("umb", case=False)
written = both.loc[in_jodhpur & umb, "what"]

print(len(written), "umbrellas,", written.nunique(), "ways to write them")
print(written.unique().tolist())
```

```text
11 umbrellas, 6 ways to write them
['umbrella ', 'umbrella (small)', 'Umbrella', 'UMBRELLA', 'umbrellas', 'umbrela']
```

- `.str` stands between the column and the tool. It says: do this with the text in each row.
- `unique()` gives each value only once, and `nunique()` counts them.
- `tolist()` makes a list, and a list shows the quotes.

> **Suresh:** "Six ways? Last Monday, I counted five. The first one is right!"
>
> **Nisha:** "Look at its quotes."

`'umbrella '`. There's a space before the second quote. In a table, you can't see it, only that the word stands a little too far to the left. For `==`, it's a different word. And not one of the six is simply *umbrella*.

> **Rule:** Before you compare a column of text, look at its values in quotes, with `unique().tolist()`. Some differences can't be seen in a table.

## Spaces, capitals and brackets

Some of these differences mean nothing. A space at the end isn't information, and a capital B isn't, either. These can go, for the whole column at once:

```python
clean = both.copy()

clean["what"] = both["what"].str.strip().str.lower()
clean["colour"] = both["colour"].str.strip().str.lower().str.replace("gray", "grey")
clean["bus"] = both["bus"].str.replace("bus ", "")

for column in ["what", "colour", "bus"]:
    print(column, both[column].nunique(), "->", clean[column].nunique())
```

```text
what 36 -> 23
colour 14 -> 9
bus 8 -> 5
```

- `strip()` takes away the spaces at both ends, and `lower()` makes small letters. You know both from chapter 1. With `.str`, they work on a whole column.
- `replace` puts one piece of text in the place of another. Here, *bus 45* becomes *45*.
- In `what`, there were 36 different texts. Now there are 23, and nobody had to read them.
- An empty field stays empty, and there's no error.

`both.copy()` makes a second table, and only that one is changed. `both` stays as it came. When something looks strange later, you can always look up what Jodhpur has really written.

Now the brackets. *umbrella (small)* is an umbrella, too. But *small* isn't dirt. Somebody has told us something with it. So Nisha doesn't delete it, she gives it a column of its own:

```python
parts = clean["what"].str.split("(", expand=True)

clean["what"] = parts[0].str.strip()
clean["detail"] = parts[1].str.strip(")")

has_detail = clean["detail"].notna()
print(clean.loc[has_detail, ["room", "number", "what", "detail"]])
```

```text
       room number      what  detail
3   Jodhpur      4  umbrella   small
21  Jodhpur     22       toy     car
33  Jodhpur     34  umbrella   small
35  Jodhpur     36       bag  school
```

`split("(")` cuts each text at the bracket. With `expand=True`, you get a small table with a column `0` for the first piece and a column `1` for the second one. Where there's no bracket, the second piece is empty. And `strip(")")` takes away brackets at the ends instead of spaces.

> **What decides it?** Ask about each difference: could it help somebody to know their own thing again? A space can't. *Small* can.

## Eight words that Udaipur doesn't know

What's left are real differences in the words. Which ones? Udaipur chooses from a list, so its words are the right ones. Everything else is unknown:

```python
from difflib import get_close_matches

kinds = udaipur["what"].unique().tolist()
unknown = clean.loc[~clean["what"].isin(kinds), "what"].unique()

for word in unknown:
    print(word, "->", get_close_matches(word, kinds, n=1))
```

```text
tiffin -> []
mobile -> []
chhata -> ['hat']
umbrellas -> ['umbrella']
jhola -> []
umbrela -> ['umbrella']
slippers -> ['slipper']
bat -> ['hat']
```

On the left are the eight words that aren't in Udaipur's list. On the right is what a tool from Python thinks about them. `get_close_matches` looks for the word that's written most like this one, and `n=1` means: only the best one.

For *umbrela*, *umbrellas* and *slippers*, it's right. For three words, it finds nothing. But look at *chhata*. That's the Hindi word for umbrella, only in English letters. It's the seventh way, and `contains("umb")` could never find it. The computer thinks that it's a hat.

> **Suresh:** "A hat! Well, you do hold it over your head. And the bat isn't a hat, either. It's a bat, for cricket. What else?"

The tool compares letters. It doesn't know what rain is. If Nisha had let it decide, there'd be two hats in the list that nobody has ever seen, and one umbrella less. And no error would tell her.

> **Rule:** A program may suggest a word. Somebody who knows the things decides.

## A dictionary that says when it doesn't know

So Suresh answers, and Nisha types. It's a dictionary: on the left is the word from Jodhpur, on the right the word that we use. With `map`, pandas looks up each value of the column in it:

```python
answers = {
    "umbrela": "umbrella", "umbrellas": "umbrella", "chhata": "umbrella",
    "tiffin": "lunch box", "jhola": "bag", "mobile": "phone",
    "slippers": "slipper", "bat": "bat",
}
tried = clean["what"].map(answers)

print(tried.isna().sum(), "of", len(tried), "are empty now")
```

```text
54 of 65 are empty now
```

> **Suresh:** "Where have all my scarves gone?"

That's how `map` works: a value that isn't in the dictionary becomes `NaN`. And *scarf* isn't in there, because nothing was wrong with it. It's a good thing that Nisha has written the result into a new name, and not into `clean`.

There are two ways out. `clean["what"].replace(answers)` changes only the words that it finds, and leaves the others as they are. But when somebody writes *umbrelle* tomorrow, it stays in the list, and nobody hears about it. Nisha takes the other way. She puts the right words into the dictionary, too:

```python
words = {kind: kind for kind in kinds}
words.update(answers)

clean["what"] = clean["what"].map(words)

print(clean["what"].isna().sum(), "words without an answer")
print(clean["what"].value_counts().head(4))
```

```text
0 words without an answer
what
umbrella    18
bag         10
bottle       6
phone        5
Name: count, dtype: int64
```

The first line builds a dictionary in the way that you've built lists: for each kind, the word itself is the answer. `update` adds Suresh's eight words. In `what`, no field was empty before. So an empty field now means only one thing: *nobody has told me this word yet*. If there's one tomorrow, Nisha will see it and ask.

Here's the whole way that a word takes:

```mermaid
flowchart LR
  A["Spaces and capitals"] --> B["Brackets"]
  B --> C["Dictionary"]
  C -->|"not there"| D["Ask Suresh"]
```

## From 65 to 51

It's five to eight. Now the double rows can be found. The numbers differ in the two rooms, and the dates are written differently. So Nisha compares the three columns that describe the thing. With `subset`, you say which ones:

```python
key = ["what", "colour", "bus"]
short = clean.drop_duplicates(subset=key)

print(len(clean), "->", len(short))

blue_book = (short["what"] == "book") & (short["colour"] == "blue")
print(short.loc[blue_book, ["room", "number", "what", "colour", "bus", "remark"]])
```

```text
65 -> 51
       room number  what colour bus     remark
15  Jodhpur     16  book   blue  45  with maps
```

From 65 rows, 51 are left. If a thing is there twice, the first row stays. Here, that's luck. Jodhpur stands first in our table, and a thing that's been sent on lies in Jodhpur now. If Udaipur stood first, Nisha would write `keep="last"`.

> **Suresh:** "But at six, the book was in Udaipur!"
>
> **Nisha:** "At six, I hadn't cleaned anything. Look."

```python
rows = [15, 49]
print(both.loc[rows, ["room", "number", "what", "colour", "bus", "found", "remark"]])
```

```text
       room number   what colour bus              found     remark
15  Jodhpur     16  Book    Blue  45           04-07-26  with maps
49  Udaipur     12   book   blue  45  2026-07-03T09:15Z        NaN
```

A capital B, and a space after *Book*. That's why the first question missed this row. And everything fits. On the third of July, somebody found the book on bus 45. It spent one night on the bus, and on the fourth, Jodhpur wrote it down once more.

> **Nisha:** "The same book twice. It's one of the things that have been sent on."

Suresh wants to be sure, so he calls Jodhpur. A friendly voice puts the phone down, walks away and comes back. "Yes, I have it here. Blue, bus 45. There are maps in it."

> **Suresh:** "Maps! And he's going on a journey for three weeks! Now I understand it."

He calls Shyam at once: "We have your blue book! Tomorrow at 11:40, open your window." Shyam says thank you three times, and "coach four". Then he has to go on packing.

Now Kiran can cross out the lines that aren't needed any more. `duplicated` gives you the mask for exactly the rows that `drop_duplicates` throws out:

```python
removed = clean[clean.duplicated(subset=key)]
in_udaipur = removed["room"] == "Udaipur"

print(len(removed), "removed,", in_udaipur.sum(), "of them in Udaipur")
print(removed.loc[in_udaipur, "number"].tolist())
```

```text
14 removed, 11 of them in Udaipur
['2', '3', '7', '9', '11', '12', '13', '16', '19', '20', '22']
```

At ten past eight, eleven numbers go to Udaipur, with a message: *These lines can go. You don't need to look for number 12 any more.* Suresh takes off his wet shoes and puts them under the lamp. Nobody has to hurry.

## Number 12 is in her hand

At ten to nine, Nisha's phone rings. She puts it on the table, so that they can both listen.

> **Kiran:** "I'm crossing out your eleven. I've gone along the shelf with a pencil. Number 3, a lunch box, isn't here any more, that's right. 7, 11, 16 and 22 aren't here, either. But 2 is here. 9 is here. And number 12, I'm holding it in my hand."
>
> **Suresh:** "The blue book? No, that's in Jodhpur."
>
> **Kiran:** "Then there are two blue books. This one is thin, and there are no maps in it. Somebody has written it by hand."

You can hear the rain, on both ends of the line.

> **Kiran:** "And why eleven? I told you. There are five strokes on the door."

Nisha looks at her screen. *65 -> 51.* That's fourteen. She heard the number five at a quarter past six, and she was already thinking about capital letters.

The program has made no mistake. It was asked for rows that are equal in three columns, and it's found them. But two things can look the same in a list, and still be two things. The voice in Jodhpur made no mistake, either. It said that a blue book is there. Nobody asked if it's the one from Udaipur.

> **Rule:** Before you remove double rows, find out how many there should be. Ask somebody, or count them in another way. If the program removes more, don't look at what's left. Look at what's gone.

> **Suresh:** "Which one is Shyam's?"
>
> **Nisha:** "I don't know. Did you tell him about the maps?"
>
> **Suresh:** "No. I thought he knew."
>
> **Nisha:** "The 45 leaves in forty minutes. Kiran, can't you simply put yours on the bus?"
>
> **Kiran:** "And if it isn't his? Then it lies in Jodhpur, and its owner asks for it here. On Friday, it's given away in the wrong town. It's somebody's handwriting, only short lines, page after page. I'll send it when he says that it's his."

Suresh nods, although she can't see it. That's his own rule. A thing leaves only when somebody has asked for it.

> **Suresh:** "Short lines, page after page. Shopping lists, perhaps."

He takes the telephone on his table and dials Shyam's number. The line is busy. Nisha writes him a message, too: *Maps, or written by hand?* There's no answer. Perhaps he's still packing.

## Two black umbrellas are two umbrellas

While Suresh tries again and again, Nisha looks at what's gone. This time, she wants to see all the rows of each group, also the one that stayed. That's what `keep=False` does:

```python
groups = clean[clean.duplicated(subset=key, keep=False)]
print(groups[key].value_counts().head(2))

umbrella = groups["what"] == "umbrella"
black_45 = (groups["colour"] == "black") & (groups["bus"] == "45")
print(groups.loc[umbrella & black_45, ["room", "number", "found", "detail", "remark"]])
```

```text
what      colour  bus
umbrella  black   45     5
bag       black   45     3
Name: count, dtype: int64
       room number              found detail               remark
3   Jodhpur      4           22-06-26  small                  NaN
10  Jodhpur     11           30-06-26    NaN  from Udaipur, no. 7
13  Jodhpur     14           03-07-26    NaN          long handle
44  Udaipur      7  2026-06-29T12:15Z    NaN                  NaN
50  Udaipur     13  2026-07-04T14:30Z    NaN                  NaN
```

The largest group has five rows: the black umbrellas from bus 45. For the program, they were one single umbrella. Suresh reads them with the telephone at his ear.

> **Suresh:** "That's a small one. That's one with a long handle. And you made *one* out of them? It's been raining for three weeks! Everybody has a black umbrella. I told you on the first evening: four umbrellas aren't four times the same umbrella."

He's right. When two rows are equal, the list often just doesn't know the difference. (And here's a surprise after chapter 3: for `drop_duplicates`, two empty fields are equal, too.)

So what makes a thing the same thing? Not how it looks. A person has a name, but there are a thousand people called Raju. That's why a ticket has a number. A thing in this room has a tag, with its room and its number. The tag was tied to it, and nobody has taken it off.

> **Nisha:** "But in Jodhpur, it got a new number. How can I know the old one?"
>
> **Suresh:** "Number 11. There. Doesn't anybody read the remarks?"

*from Udaipur, no. 7.* One of the five people in Jodhpur has written it down. A remark like this was even in the first five lines, beside the lunch box.

```mermaid
flowchart LR
  A["Two rows look the same"] --> B["Do they have the same tag?"]
  B -->|"yes"| C["One thing: remove one row"]
  B -->|"no"| D["Two things: keep both"]
```

## The number in the remark

Kiran's shelf has told them which five. Does the list say the same? If two ways give the same answer, you can trust it. So the program has to read the remarks. Which ones have a number in them?

```python
digit = clean["remark"].str.contains(r"\d")

print(clean.loc[digit, ["room", "number", "what", "remark"]])
```

```text
       room number       what                remark
2   Jodhpur      3       keys                3 keys
4   Jodhpur      5  lunch box   from Udaipur, no. 3
7   Jodhpur      8     bottle      no. 5 on the lid
8   Jodhpur      9       book               class 9
10  Jodhpur     11   umbrella   from Udaipur, no. 7
16  Jodhpur     17        bag  from Udaipur, no. 11
22  Jodhpur     23    slipper               size 42
23  Jodhpur     24      scarf  from Udaipur, no. 16
32  Jodhpur     33     bottle  from Udaipur, no. 22
```

`\d` means: any digit, from 0 to 9. A description like this is called a **pattern**, or **regex**, short for *regular expression*. The `r` before the quotes tells Python to leave the backslash alone. Always write it in front of a pattern. Since pandas 3, an empty remark gives False here. In older versions, you had to say so yourself, with `na=False`.

These are nine remarks, but not every number is a tag. A slipper has the size 42, and on the lid of a bottle, there's *no. 5*. So the pattern has to be more exact. `extract` looks for it, and takes out the part in the round brackets:

```python
pattern = r"Udaipur, no\. (\d+)"
old_number = clean["remark"].str.extract(pattern, expand=False)

print(old_number.notna().sum(), "things came from Udaipur")
print(old_number.dropna().tolist())
```

```text
5 things came from Udaipur
['3', '7', '11', '16', '22']
```

Read the pattern from left to right:

| Piece | Meaning |
|---|---|
| `Udaipur, no` | Exactly these letters |
| `\.` | A real dot. A dot alone would mean "any sign" |
| `\d+` | One or more digits |
| `( )` | This part is what I want to have |

Where the pattern doesn't fit, the field is empty. `expand=False` gives you a simple column, not a table.

3, 7, 11, 16, 22. Nisha reads the numbers aloud. On the table, the phone is quiet for a moment, and then Kiran laughs. They're exactly the five numbers that she didn't find on her shelf.

> [!NOTE]
> `contains` reads your text as a pattern, too. If you look for a real bracket or a real dot, write `regex=False`. `replace` takes plain text, unless you write `regex=True`. You need that for double spaces in the middle of a text, because `strip` leaves them there: `str.replace(r"\s+", " ", regex=True)`.

## Sixty things, and one question

Now each row can have the tag of its thing. For most rows, that's the room and the number. For the five, it's the old tag from Udaipur. After that, only rows with the same tag may go. And this time, Nisha says the number first: "It has to be five."

```python
clean["tag"] = clean["room"] + " " + clean["number"]

sent_on = old_number.notna()
clean.loc[sent_on, "tag"] = "Udaipur " + old_number[sent_on]

print(clean.loc[sent_on, ["room", "number", "what", "tag"]])

things = clean.drop_duplicates(subset="tag")

print(len(clean), "=", len(things), "things +", len(clean) - len(things), "removed")

blue_book = (things["what"] == "book") & (things["colour"] == "blue")
print(things.loc[blue_book, ["tag", "room", "what", "bus", "remark"]])
```

```text
       room number       what         tag
4   Jodhpur      5  lunch box   Udaipur 3
10  Jodhpur     11   umbrella   Udaipur 7
16  Jodhpur     17        bag  Udaipur 11
23  Jodhpur     24      scarf  Udaipur 16
32  Jodhpur     33     bottle  Udaipur 22
65 = 60 things + 5 removed
           tag     room  what bus     remark
15  Jodhpur 16  Jodhpur  book  45  with maps
49  Udaipur 12  Udaipur  book  45        NaN
```

Sixty things and five double rows, one for each stroke on the door. And two blue books. In Udaipur, the remark is empty, so the list could never tell them about the handwriting. The dates don't decide it, either: what somebody loses late on the third is written down on the fourth.

What if somebody in Jodhpur had forgotten a remark? Then only four rows would've gone, and Nisha would know that there's still one to look for.

It's ten past nine. At last, the line is free, and Shyam answers.

> **Suresh:** "Shyam, there are two blue books. One has maps in it, and one is written by hand. Which one is yours?"

There's a long silence. A suitcase is being closed.

> **Shyam:** "The one with the maps."

Suresh puts the telephone down. "You see? It's in Jodhpur, and all is well." He tells Kiran that she can put the thin one back on the shelf. Nisha says nothing. She's looking at the telephone.

Two minutes later, it rings.

> **Shyam:** "The other one."

And he's gone again. It's thirteen minutes past nine, and Kiran runs. At 21:29, a message comes from Udaipur: *It's sitting beside the driver.* So Suresh makes one last call, to Jodhpur: "Two blue books, please. Yours, and the one that comes with the night bus. The train at 11:40, coach four, a man at an open window."

Nisha saves the sixty things. Then she stops at a column that nobody has looked at today:

```python
columns = ["tag", "room", "what", "detail", "colour", "bus", "found", "remark"]
things[columns].to_csv("two_rooms.csv", index=False, encoding="utf-8-sig")

print(things.loc[[13, 49], ["tag", "found"]])
```

```text
           tag              found
13  Jodhpur 14           03-07-26
49  Udaipur 12  2026-07-03T09:15Z
```

> **Nisha:** "Two rooms, and two ways to write the third of July. How do the other two do it?"
>
> **Suresh:** "I write it by hand, like everybody. And Kavya's new list from Kota comes tomorrow."
>
> **Nisha:** "Then that's for tomorrow."

## Clean in pandas, in Power Query, or where people type

The words were typed in Jodhpur, and cleaned in Jaipur. Is that the right place?

| Place | Good at | Weak at | Take it when |
|---|---|---|---|
| pandas | Each step is written down, and it runs again on the next list. Patterns and dictionaries are easy | Somebody has to write and understand Python | The list comes again and again, or the cleaning needs more than a few steps |
| [Power Query](#pbi-power-query), in Excel and Power BI | The same steps with clicks, and it writes them down, too | Patterns like *no. 7* are harder. It doesn't promise to keep the first one of two equal rows | The result goes into Excel or Power BI, and colleagues who don't program look after it |
| The place where people type | A list to choose from means that *umbrela* can't happen | You have to be allowed to change it. And old rows stay as they are | The same mistakes come back each week |
| A pencil | You think about each row | It's slow, and next week you begin again | It's one short list, one time |

Two facts decide: **how often does the list come back, and who can change the place where it's typed?** If it comes each week, and you can change the form, change the form. Udaipur has done that, and there was nothing to clean in its 27 rows. If you can't, write the cleaning as a program. For one evening and 65 rows, a pencil would be enough. In the end, it was a pencil that found the mistake.

In SQL, `SELECT DISTINCT` compares the columns that you name, and it can make the same mistake.

There's one thing that no cleaning can do. It can't bring back a number that nobody has written down. So ask for that first: each thing keeps **one** number for its whole life, in every room.

## Production checklist: before you remove double rows

- [ ] I've kept the raw data, and each row says where it came from.
- [ ] I've looked at the values in quotes, with `unique().tolist()`.
- [ ] Only differences without a meaning are cleaned away. The others have their own column.
- [ ] A person has decided each new spelling, and it stands in the dictionary.
- [ ] I've counted the empty fields before `map`, and after it.
- [ ] I can say in one sentence what makes two rows the same thing.
- [ ] I knew how many rows should go, before I removed them.
- [ ] I've looked at a few groups with all their rows, also the largest one.
- [ ] Rows at the start = rows that stay + rows that were removed.

## Interview corner

**1. You get a list of customers without a customer number. How do you find the duplicates?**

<details><summary>Show answer</summary>

First, I clean what has no meaning: spaces, capital letters, ways to write a phone number. Then I look for something that belongs to one person, for example an email address or a phone number. The name alone isn't enough, because two people can have the same one. Rows with the same email address I can bring together. Rows with the same name and the same town go on a list, and a person looks at them. And I keep the raw rows, so that I can undo a mistake.

A weak answer is "`drop_duplicates` on the name". It runs, and it deletes real customers.

</details>

**2. What do `subset` and `keep` do in `drop_duplicates`?**

<details><summary>Show answer</summary>

`subset` names the columns that are compared. Without it, all columns count. `keep` says which row of a group stays: `"first"`, `"last"`, or with `False` none of them. So before I use it, I sort the table, so that the best row stands first. `duplicated(subset=..., keep=False)` is the mask for all rows of all groups.

</details>

**3. What's the difference between `map` and `replace` with a dictionary?**

<details><summary>Show answer</summary>

`map` gives an empty field for each value that isn't in the dictionary. `replace` leaves such a value as it is. For cleaning, I like `map` with a complete dictionary, because I can count the empty fields and see each new word. With `replace`, a new wrong spelling goes through, and nobody notices.

</details>

**4. A colleague wants to use fuzzy matching, so words that are written alike become one word. What do you say?**

<details><summary>Show answer</summary>

It's good for suggestions. It isn't good as a judge, because it compares letters and not meaning. I'd let it make a list: the word, the suggestion, how often it comes. A person checks the list once, and the answers go into a dictionary. From then on, the program uses the dictionary, and only new words go back to the person. If nobody has time for that, I'd at least ask how bad a wrong pair would be. A wrong hat on a list can be repaired tomorrow. Two customers in one account are much harder to take apart.

</details>

## Check your understanding

**1. `df["city"].value_counts()` shows *Kota* two times, once with 40 and once with 3. How can that be?**

<details><summary>Show answer</summary>

They're two different texts, and you can't see the difference. Probably one has a space at the end. `df["city"].unique().tolist()` shows the values in quotes. Then `str.strip()` helps.

</details>

**2. You use `map` with a dictionary, and suddenly half of the column is empty. What has happened?**

<details><summary>Show answer</summary>

These values aren't in the dictionary, so `map` gives `NaN`. Put the right words into it as well, each one with itself as the answer. Then only words that are truly unknown stay empty.

</details>

**3. Two rows have the same product, the same price and the same day. Is it a duplicate?**

<details><summary>Show answer</summary>

You can't know it from these columns. Perhaps somebody has bought the same thing twice. Look for the number of the order or the receipt. If there's none, ask how many double rows there should be, and look at a few of them.

</details>

**4. What does `str.extract(r"size (\d+)", expand=False)` give for the texts *size 42* and *3 keys*?**

<details><summary>Show answer</summary>

The text `42` for the first one, and an empty field for the second one. There is a digit in *3 keys*, but the word *size* isn't in front of it. And `42` is a text, not a number.

</details>

## Key takeaways

It's Tuesday, eight minutes to twelve. In Jaipur, the phone rings, and behind the voice, you can hear a train.

> **Shyam:** "I have it. They held both books up to the window. In case I'd changed my mind again."
>
> **Suresh:** "And what's in it?"

It takes a while.

> **Shyam:** "Poems. They're mine. Tomorrow evening, I'm reading them to forty people, and I've never read one to anybody. May I read you one? Then tomorrow isn't the first time."

Suresh sits down. Shyam reads slowly, against the noise of the wheels. It's a short one.

> *Two goats at the depot, in the rain.*
> *One ate the timetable, the other ate my bread.*
> *A man ran round the buses, and round again.*
> *I missed my bus, and wrote this down instead.*

For a moment, Suresh says nothing. On the wall beside the door, there's a nail. Nothing has hung on it for years.

> **Suresh:** "So that's where the timetable went."

- Clean first, then compare. For a program, a space and a capital letter are real differences.
- The tools for text stand behind `.str`, and they work on the whole column.
- Keep the raw table. Clean a copy.
- `map` with a complete dictionary gives an empty field for each unknown word. Count them, and ask.
- A program may suggest a spelling, but it doesn't decide.
- Two rows that look the same can be two things. Only a tag, a number or another real key says that it's one.
- Say how many rows should go. Then remove them, and compare.

## Next steps

- Do it yourself, here in the browser: [Eleven players, eight lunches](#labs/lab-py-clean). It takes 25 minutes.
- The same work with clicks: [Ch 2 · The book that three people typed](#pbi-power-query).
- Before this page: [Ch 3 · Not one red thing in four hundred](#py-table).
- Next in this track: [Ch 5 · A suit from the seventh of March](#py-dates). Four rooms write the same day in four ways, and on Friday, everything that's older than 30 days has to go.

Do you want to go on with this page on your own computer? Then you need its two files. These lines make them:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block. They write the two lists exactly as they came, with all the spaces and capital letters.

```python
# files
import pandas  # the page needs it
head = "number,what,colour,bus,found,remark\n"
jodhpur = """1,Bag,black,18,19-06-26,
2,umbrella ,Black,18,20-06-26,wooden handle
3,Keys,yellow,bus 66,21-06-26,3 keys
4,umbrella (small),black,45,22-06-26,
5,tiffin,Silver,45,24-06-26,"from Udaipur, no. 3"
6,mobile,black,bus 45,25-06-26,battery empty
7,chhata,black,36,26-06-26,
8,Bottle,silver,45,27-06-26,no. 5 on the lid
9,book,Red,18,28-06-26,class 9
10,Umbrella,blue,45,29-06-26,
11,UMBRELLA,black,bus 45,30-06-26,"from Udaipur, no. 7"
12,scarf,white,45,01-07-26,
13,umbrellas,Black,18,02-07-26,broken
14,Umbrella,Black,45,03-07-26,long handle
15,hat,gray,45,03-07-26,
16,Book ,Blue,45,04-07-26,with maps
17,jhola,brown,45,04-07-26,"from Udaipur, no. 11"
18,Bag,black,bus 45,05-07-26,
19,umbrella ,gray,18,06-07-26,
20,Phone,white,66,06-07-26,
21,umbrela,red,45,07-07-26,
22,toy (car),red,45,08-07-26,
23,Slippers,black,45,yesterday,size 42
24,Scarf ,yellow,45,09-07-26,"from Udaipur, no. 16"
25,bat,brown,45,09-07-26,
26,UMBRELLA,Black,66,10-07-26,
27,bag ,blue,45,10-07-26,
28,keys,black,bus 18,11-07-26,
29,jhola,Red,66,12-07-26,
30,umbrellas,brown,18,12-07-26,
31,bottle ,red,45,13-07-26,
32,SCARF,blue,66,14-07-26,
33,bottle,Blue,45,15-07-26,"from Udaipur, no. 22"
34,umbrella (small),yellow,66,16-07-26,
35,Book,green,66,16-07-26,
36,bag (school),green,18,17-07-26,
37,mobile,silver,18,18-07-26,
38,bottle,white,66,19-07-26,
"""
udaipur = """1,hat,white,72,2026-06-20T06:10Z,
2,bag,black,45,2026-06-22T11:45Z,
3,lunch box,silver,45,2026-06-23T08:20Z,
4,umbrella,blue,36,2026-06-24T13:05Z,
5,glasses,black,72,2026-06-25T04:40Z,one arm broken
6,book,red,36,2026-06-27T09:30Z,
7,umbrella,black,45,2026-06-29T12:15Z,
8,toy,grey,45,2026-06-30T19:40Z,an elephant
9,slipper,black,45,2026-07-01T07:25Z,
10,phone,black,72,2026-07-02T10:00Z,
11,bag,brown,45,2026-07-03T05:50Z,
12,book,blue,45,2026-07-03T09:15Z,
13,umbrella,black,45,2026-07-04T14:30Z,
14,umbrella,green,,2026-07-05T12:20Z,
15,bottle,white,36,2026-07-06T06:35Z,
16,scarf,yellow,45,2026-07-08T08:10Z,
17,hat,blue,45,2026-07-09T11:00Z,for a child
18,phone,silver,36,2026-07-10T13:50Z,
19,bag,black,45,2026-07-11T07:05Z,
20,umbrella,red,45,2026-07-12T09:45Z,
21,umbrella,grey,72,2026-07-13T12:30Z,
22,bottle,blue,45,2026-07-14T05:15Z,
23,scarf,white,36,2026-07-15T10:40Z,
24,bag,green,72,2026-07-16T08:55Z,
25,lunch box,blue,45,2026-07-17T07:20Z,
26,keys,black,36,2026-07-18T11:35Z,
27,toy,red,72,2026-07-19T06:50Z,
"""
for name, rows in [("jodhpur.csv", jodhpur), ("udaipur.csv", udaipur)]:
    with open(name, "w", encoding="utf-8") as file:
        file.write(head + rows)
```

</details>

## Sources

- pandas documentation: [Working with text data](https://pandas.pydata.org/docs/user_guide/text.html)
- pandas documentation: [drop_duplicates](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.drop_duplicates.html)
- pandas documentation: [Series.map](https://pandas.pydata.org/docs/reference/api/pandas.Series.map.html)
- pandas documentation: [Series.str.extract](https://pandas.pydata.org/docs/reference/api/pandas.Series.str.extract.html)
- pandas documentation: [concat](https://pandas.pydata.org/docs/reference/api/pandas.concat.html)
- Python documentation: [difflib, get_close_matches](https://docs.python.org/3/library/difflib.html#difflib.get_close_matches)
- Microsoft Learn: [Working with duplicate values in Power Query](https://learn.microsoft.com/en-us/power-query/working-with-duplicates)
