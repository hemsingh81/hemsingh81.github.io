---
title: Python cheat sheet · Look up, it's in the umbrella
track: Python for Data, from Zero
date: 2026-12-31
summary: All twelve chapters of "Python for Data, from Zero" on one page. Look for the sentence that somebody says, and find the line of code beside it. With small tables that you can try, numbers, a short tree for wrong results, and twelve mistakes that make no error message.
---

The telephone is between Suresh's ear and his shoulder. In his left hand is a slipper. In his right hand is another slipper. They aren't a pair.

> **Kiran, on the telephone:** "How do I write a date with the day first?"
>
> **Suresh:** "One moment. I'll look it up."

And he does. He looks **up**, at the ceiling.

## Learning objectives

After this page, you can:

- find the right line of Python in less than a minute
- read what people say, and know which tool helps
- find the reason when a number is wrong
- notice mistakes that make no error message

## In short

This page is for three situations:

1. **You know what you want, but not how it's written.** Go to the eight fields, and try the lines there.
2. **Somebody says a sentence, and you need the idea.** Begin with [What have you just heard?](#py-cheatsheet/h-what-have-you-just-heard).
3. **A result is wrong, and there's no error.** Go to [the tree](#py-cheatsheet/h-the-number-is-wrong-where-do-i-look-first).

The chapters explain. This page only reminds you, and each field has links to the reasons.

If Python is new for you, don't begin here. Begin with [the cake that can't wait](#py-story).

> [!NOTE]
> The people, the rooms and the lists are invented. The code is real: the Python on this page has been run with pandas 3.0.2. Lines for Azure can't run here, and that's written beside them.

## An umbrella with eight fields

Suresh looks after the lost property room at the bus station in Jaipur. In July, he began to learn Python. Now it's Thursday, 24 September 2026, and he knows a lot. But he still forgets how a line is written.

Everything is in the notes that Nisha has made for him: ninety pages, evening by evening. For one line, Suresh turns pages for ten minutes. And for that, you need a free hand. When Suresh is on the telephone, he has none.

So he took the largest black umbrella that nobody had fetched. He wrote on the inside, with white chalk. Then he hung it over his desk, open, on a long hook.

An umbrella has eight fields between its ribs. So there was a field for files, one for empty places, one for dates, and so on. Neha, who has worked here for two weeks, laughed about it for one day. On the second day, she looked up, too.

## At four, it rains

It's the last rain of the monsoon, and it's a big one. In five minutes, all the umbrellas at stand number 5 are on their way through the town.

A woman with two children runs across the yard. She reads the sign at the stand: *Take one. Bring it back.* But the hooks are empty. Then she sees an open door, and behind it, a very large umbrella on a hook.

Suresh is standing at the back, with the telephone, and with his face to the shelf. Neha is fetching a bag from bus 61.

> **Kiran, on the telephone:** "And how did I count the empty ones again?"

Suresh goes back to his desk and looks up. There's only the ceiling.

He runs to the gate. Outside, about forty umbrellas are walking through the rain. From above, they're all black.

> **Gopal, from the tea stall:** "She read the sign out loud. Then she took one. She did everything right!"

That's true. Nobody can be angry with her. When Neha comes back, she answers Kiran herself: `isna().sum()`. But Neha isn't always here, and Nisha only comes on Mondays. And nobody has a photo. Who takes a photo of an umbrella?

The notes are still there, all ninety pages. But in the umbrella was something else: only the things that Suresh forgets. That list was nowhere else.

So three people put it together again from memory. Suresh knows what he needed. Neha knows how it's written, and she runs each line before it counts. And Gopal has seen the umbrella every day for weeks. He can't read Python. But he knows exactly what was where.

> **Gopal:** "On the left, there was a snake between two words. And one field had five little stars."
>
> **Neha:** "Three stars. And two numbers in front of them."
>
> **Gopal:** "I thought it was a hotel."

## What have you just heard?

Look for the sentence. Beside it stands what helps, and where it's explained:

| Somebody says | You need | Chapter |
|---|---|---|
| "I only wrote `b = a`, and now `a` has changed!" | One list with two labels: `.copy()` | [1](#py-first-lines/h-one-thing-with-three-labels) |
| "The function shows it, but then it's gone." | `return`, not `print` | [1](#py-first-lines/h-showing-isn-t-giving-back) |
| "The names are full of question marks." | A new file from the sender | [2](#py-files/h-a-question-mark-can-t-be-repaired) |
| "The error is forty lines long!" | Read the last line first | [2](#py-files/h-read-an-error-from-the-bottom) |
| "Since when is there a bus 14.0?" | An empty field, and `dtype` | [3](#py-table/h-bus-14-has-become-14-0) |
| "Yes and no together aren't all of them." | The third pile: we don't know | [3](#py-table/h-three-kinds-of-empty) |
| "I've cleaned up, and now something's missing." | First say how many rows should go | [4](#py-clean/h-from-65-to-51) |
| "In March? It only came yesterday." | A `format` for each file | [5](#py-dates/h-the-date-that-turns-itself-round) |
| "The table was short. After the join, it's long." | `validate`, and a look at the key | [6](#py-merge/h-one-call-three-phones) |
| "Which ones have no partner?" | An anti join: only the rows that find nobody | [6](#py-merge/h-the-one-that-doesn-t-fit-on-any-shelf) |
| "The average is high, but most are low." | The median, and the number of rows | [7](#py-groups/h-the-family-with-the-six-bags) |
| "It works, but only on my computer." | A program with its own list of packages | [8](#py-program/h-it-works-on-nisha-s-laptop) |
| "It runs. So it's right, isn't it?" | A test with a known answer | [9](#py-tests/h-a-small-question-with-a-known-answer) |
| "I've made tea twice, and it's still running." | A small piece first, then all rows at once | [10](#py-big/h-a-small-piece-first) |
| "199 parts are ready, and one isn't." | One key with too many rows | [11](#py-spark/h-stuck-at-199-of-200) |
| "The job is green, but it's the wrong day." | India's day, not the computer's | [12](#py-night/h-two-clocks-one-moment) |

## Seven things and four calls

The fields need something to work with. So Neha writes seven things into a file, and four calls into a second table. Run this block first:

```python
import pandas as pd
import tzdata          # the time zones, for field 8

rows = """no,room,what,colour,bus,found,fetched
1,Jaipur,Umbrella,black,14,18/09/2026,False
2,Jaipur, umbrella ,gray,,19/09/2026,True
3,Kota,kettle,blue,8,19/09/2026,False
4,Jaipur,umbrella,black,14,21/09/2026,True
5,Kota,slipper,,,22/09/2026,False
6,Ajmer,Kettle (small),red,8,31/09/2026,False
7,Kota,umbrella,green,21,23/09/2026,True
"""
with open("things.csv", "w", encoding="utf-8") as file:
    file.write(rows)

calls = pd.DataFrame({"caller": ["Radha", "Sonu", "Usha", "Babu"],
                      "no": [3, 6, 12, None]})
```

The mistakes in it are there on purpose. Usha asks for number 12, and there's no number 12. Babu doesn't know his number.

## Field 1 · Read a file

| You want | Write |
|---|---|
| Open a text file | `open(f, encoding="utf-8")` |
| A CSV, bus as text | `pd.read_csv(f, dtype={"bus": str})` |
| A sheet from Excel | `pd.read_excel(f, engine="calamine")` |
| JSON into Python | `json.load(file)` |
| Write for Excel | `df.to_csv(f, index=False, encoding="utf-8-sig")` |
| A CSV with semicolons | `pd.read_csv(f, sep=";", decimal=",")` |
| All files in a folder | `pd.concat([pd.read_csv(f) for f in files])` |

For all the files, you need two lines before it: `from pathlib import Path` and `files = sorted(Path("lists").glob("*.csv"))`.

```python
things = pd.read_csv("things.csv", dtype={"bus": str})
print(things)
```

```text
   no    room            what colour  bus       found  fetched
0   1  Jaipur        Umbrella  black   14  18/09/2026    False
1   2  Jaipur       umbrella    gray  NaN  19/09/2026     True
2   3    Kota          kettle   blue    8  19/09/2026    False
3   4  Jaipur        umbrella  black   14  21/09/2026     True
4   5    Kota         slipper    NaN  NaN  22/09/2026    False
5   6   Ajmer  Kettle (small)    red    8  31/09/2026    False
6   7    Kota        umbrella  green   21  23/09/2026     True
```

- **What isn't for calculating is text:** a bus number, a telephone number, a postcode. Say it when you read the file.
- **`????` in a name:** the letters are lost. Ask for the file again. **Strange signs like `à¤›`:** nearly always, the letters are still there. Read the file again with `encoding="utf-8"`. **The sign `�`:** some program has already lost a letter. Go back to the first file.
- **Never use `split(",")` for a CSV.** A comma can stand inside quotes. Take `csv` or pandas.
- **An error message:** read the last line first. It says what's wrong. Then look for the lowest line that's from your own file.
- **Catch only the error that you know:** `except KeyError:`. Never write `except: pass`, because then nobody hears about the lost row.

More: [A file has no letters in it](#py-files/h-a-file-has-no-letters-in-it) · [A comma that doesn't separate anything](#py-files/h-a-comma-that-doesn-t-separate-anything) · [Catch an error, but don't lose the word](#py-files/h-catch-an-error-but-don-t-lose-the-word) · [A bus number isn't a number](#py-first-lines/h-a-bus-number-isn-t-a-number)

## Field 2 · Look first, then ask

Before any work, write `df.shape`, `df.head()` and `df.info()`. Then count the words in a column, and the empty fields. Only then ask your question. Here it is: what's still waiting in Jaipur?

```python
print(things["colour"].value_counts(dropna=False))
print(things["bus"].isna().sum(), "without a bus")

waiting = things.loc[(things["room"] == "Jaipur") & ~things["fetched"], ["no", "bus"]]
print(waiting)
```

```text
colour
black    2
gray     1
blue     1
NaN      1
red      1
green    1
Name: count, dtype: int64
2 without a bus
   no bus
0   1  14
```

| You want | Write |
|---|---|
| Both must be true | `df[(a) & (b)]` |
| One is enough | `df[(a) \| (b)]` |
| Not | `df[~a]` |
| One of several words | `df["room"].isin(["Kota", "Ajmer"])` |
| Only empty, only filled | `.isna()`, `.notna()` |
| Rows and columns | `df.loc[rows, ["no", "bus"]]` |
| Change one field | `df.loc[df["no"] == 5, "colour"] = "red"` |
| Largest first | `df.sort_values("no", ascending=False)` |
| The newest for each room | `df.sort_values("found").groupby("room").tail(1)` |
| Another name for a column | `df.rename(columns={"no": "number"})` |
| Leave a column out | `df.drop(columns="bus")` |
| Whole numbers with gaps | `df["bus"].astype("Int64")` |

> **Gopal:** "There's the snake!"

The snake is `~`, and it means *not*. Each condition needs its own brackets.

- **An empty field isn't a no.** It means *we don't know*. So count three piles: yes, no, and don't know.
- **A yes-or-no column with gaps:** read it with `dtype={"fetched": "boolean"}`. Then `df[df["fetched"]]` is yes, `df[~df["fetched"]]` is no, and `df[df["fetched"].isna()]` is *don't know*. Without that, `~` stops with an error.
- **Nothing is equal to an empty field.** `== "red"` leaves it out, and `!= "red"` takes it in. Ask with `isna()`.
- **To change a field, use one pair of brackets:** `df.loc[rows, "colour"] = ...`. With two pairs, you change a copy. The table stays as it was, and pandas only gives a warning.
- **Fill empty fields only if the owner of the data says with what.** A made-up zero looks like a real zero.

More: [Look before you ask](#py-table/h-look-before-you-ask) · [Two questions at the same time](#py-table/h-two-questions-at-the-same-time) · [Write into one field](#py-table/h-write-into-one-field)

## Field 3 · Clean text

```python
what = things["what"].str.strip().str.lower()
parts = what.str.split(" (", expand=True, regex=False)
things["what"] = parts[0]
things["colour"] = things["colour"].replace({"gray": "grey"})

print(things["what"].unique().tolist())
print(things["what"].value_counts())
```

```text
['umbrella', 'kettle', 'slipper']
what
umbrella    4
kettle      2
slipper     1
Name: count, dtype: int64
```

| You want | Write |
|---|---|
| Spaces away, small letters | `.str.strip().str.lower()` |
| Is a word inside? | `.str.contains("umb", case=False)` |
| Take a number out | `.str.extract(r"no\. (\d+)", expand=False)` |
| Many words into one | `.replace({"gray": "grey", "brolly": "umbrella"})` |
| Put two lists together | `pd.concat([a, b], ignore_index=True)` |
| Show all copies | `df[df.duplicated("no", keep=False)]` |
| Keep one of each | `df.drop_duplicates("no", keep="first")` |

- **`unique().tolist()` shows the quotes.** Only there can you see a space at the end of a word.
- **`contains` with brackets or a point in the word:** add `regex=False`.
- **`map` or `replace`?** For a word that isn't in the dictionary, `map` gives an empty field. `replace` leaves the word as it is. Take `map` when you want to find new words.
- **Rows without a number aren't copies of each other.** But `drop_duplicates("no")` keeps only one of them. So let them stay: `df[df["no"].isna() | ~df.duplicated("no")]`.
- **Before you delete, say how many rows should go.** Then delete, and compare.
- **Two things can look the same and still be two things.** Without a number, a tag or a label, ask first.

More: [Spaces, capitals and brackets](#py-clean/h-spaces-capitals-and-brackets) · [A dictionary that says when it doesn't know](#py-clean/h-a-dictionary-that-says-when-it-doesn-t-know) · [Two black umbrellas are two umbrellas](#py-clean/h-two-black-umbrellas-are-two-umbrellas)

## Field 4 · Dates

Kiran's first question today was how to write a date. But first, Python has to read it. In her file, the day stands first, so `%d` stands first:

```python
found = pd.to_datetime(things["found"], format="%d/%m/%Y", errors="coerce")
print(things.loc[found.isna(), ["no", "found"]])

things["found"] = found
friday = pd.Timestamp("2026-09-25")
things["days"] = (friday - things["found"]).dt.days
print(things[["no", "found", "days"]].head(3))
```

```text
   no       found
5   6  31/09/2026
   no      found  days
0   1 2026-09-18   7.0
1   2 2026-09-19   6.0
2   3 2026-09-19   6.0
```

Number 6 was found on the 31st of September. That day doesn't exist. `errors="coerce"` makes an empty field of it, and there's no message. So **always look at what has become empty**.

And why is it 7.0 days, and not 7? It's bus 14.0 again: one empty field, and the whole column gets a point.

| In the file | Format |
|---|---|
| 24/09/2026 | `"%d/%m/%Y"` |
| 09/24/2026 | `"%m/%d/%Y"` |
| 24-09-26 | `"%d-%m-%y"` |
| 24 September 2026 | `"%d %B %Y"` |
| 2026-09-24T10:30Z (the `Z` means UTC) | `"ISO8601"` |

**And back to text**, with the day first: `things["found"].dt.strftime("%d/%m/%Y")`. For one single day, it's `friday.strftime("%d/%m/%Y")`. That's Kiran's answer.

- **Say the format, and don't let pandas guess.** One format for each file. If you aren't sure, look for a number above 12: that's the day.
- **The file has UTC, and nobody wrote it there?** Two steps: `.dt.tz_localize("UTC")` says which clock it was, and `.dt.tz_convert("Asia/Kolkata")` moves it to India. If there's a `Z` or `+00:00` behind the time, it says UTC already, and you only need the second step.
- **`2026-09-24` is for programs,** because it sorts correctly even as text. `24 September 2026` is for people.

More: [One format for each room](#py-dates/h-one-format-for-each-room) · [Ten past one at night](#py-dates/h-ten-past-one-at-night) · [How many days until Friday?](#py-dates/h-how-many-days-until-friday)

## Field 5 · Join two tables

> **Gopal:** "Here, there was a word as long as my arm."
>
> **Neha:** "`validate`?"
>
> **Gopal:** "Longer. With little lines on the floor."

He means `many_to_one`. It's the most useful word in this field:

```python
answer = calls.merge(things[["no", "what", "room"]], on="no", how="left",
                     validate="many_to_one", indicator=True)
print(answer)
print(len(calls), "before,", len(answer), "after")

print(calls.merge(things, on="no", how="left_anti")[["caller", "no"]])
```

```text
  caller    no    what   room     _merge
0  Radha   3.0  kettle   Kota       both
1   Sonu   6.0  kettle  Ajmer       both
2   Usha  12.0     NaN    NaN  left_only
3   Babu   NaN     NaN    NaN  left_only
4 before, 4 after
  caller    no
2   Usha  12.0
3   Babu   NaN
```

| You want | Write |
|---|---|
| All from the left, plus what fits | `how="left"` |
| Only what fits on both sides | `how="inner"` |
| Everything from both sides | `how="outer"` |
| Left rows without a partner | `how="left_anti"` |
| Stop if a key is there twice | `validate="many_to_one"` |
| See where a row comes from | `indicator=True` |
| Two names for one key | `left_on="no", right_on="number"` |
| Only one more column | `calls["no"].map(things.set_index("no")["what"])` |

- **Count before and after.** With `how="left"` and `many_to_one`, both numbers must be the same.
- **The sides are simple:** the table before `.merge` is left, and the one in the brackets is right.
- **pandas joins an empty key with an empty key.** SQL and Spark don't. Take the empty keys out of the right table: `things[things["no"].notna()]`. The left one stays complete, so nobody gets lost.
- **Why is it 3.0 in the result?** Babu's number is empty, so it's bus 14.0 once more.
- **Both keys need the same type and the same spelling.** Text against numbers: nearly always, pandas stops with an error. But `"0417"` and `"417"` are both text. Then there's no error, and there are no pairs. Look at real values from both sides: `df["no"].head(3).tolist()`.
- **`left_anti` is new in pandas 3.0.** In an older version, take `how="left"` with `indicator=True`, and keep `left_only`.

More: [The side that nobody has checked](#py-merge/h-the-side-that-nobody-has-checked) · [Two empty fields that fit together](#py-merge/h-two-empty-fields-that-fit-together) · [All joins in SQL](#sql-joins)

## Field 6 · Count in groups

```python
rooms = things.groupby("room", dropna=False).agg(
    things=("no", "size"), share=("fetched", "mean"))
print(rooms)
print(rooms["things"].sum() == len(things))

print(things.pivot_table(index="what", columns="room", values="no",
                         aggfunc="count", fill_value=0, margins=True))
```

```text
        things     share
room
Ajmer        1  0.000000
Jaipur       3  0.666667
Kota         3  0.333333
True
room      Ajmer  Jaipur  Kota  All
what
kettle        1       0     1    2
slipper       0       0     1    1
umbrella      0       3     1    4
All           1       3     3    7
```

| You want | Write |
|---|---|
| Rows in each group | `.groupby("room").size()` |
| The total for each group | `.groupby("room")["days"].sum()` |
| Several numbers at once | `.agg(total=("days", "sum"), mean=("days", "mean"))` |
| Numbers by month | `.groupby(df["found"].dt.strftime("%Y-%m"), dropna=False).size()` |
| Filled fields in each group | `.groupby("room")["bus"].count()` |
| The share of yes | `["fetched"].mean()` |
| The one in the middle | `["days"].median()` |
| Group value beside each row | `.transform("mean")` |
| The group as a normal column | `.reset_index()` |
| Bars from left to right | `.plot.barh()` |

- **The groups together must be all rows.** Without `dropna=False`, rows with an empty group disappear, and nobody tells you.
- **The total of nothing but empty fields is 0.** It looks like a real zero. With `.sum(min_count=1)`, it stays empty.
- **Show the number of rows beside each average.** Ajmer has 0 percent, but it's only one thing.
- **Average or median?** Four families lose one bag each, and one family loses six. The average is two, but nobody has lost two. The median is one.
- **A total can say the opposite of its parts.** Room A can be better for each kind of thing, and still be worse in total. Then the two rooms have different kinds of things. Show both tables.
- **A chart with bars begins at zero.** Its title is the answer, and not the name of the column.

More: [The family with the six bags](#py-groups/h-the-family-with-the-six-bags) · [Both tables are true](#py-groups/h-both-tables-are-true) · [One chart for nine o'clock](#py-groups/h-one-chart-for-nine-o-clock)

## Field 7 · A program and its test

At six, the rain is getting quieter. Suresh can't remember this field at all.

> **Suresh:** "It was the longest one. I never read it. I always copied it."

> **Gopal:** "That was the grey field. I thought it was dirt."

So here it is, for copying. It counts the things in each room. The shape is always the same: one function calculates, `main` does everything around it, and the last two lines start it. The line with `%%writefile` is only for a notebook: it saves the cell as a file. In your own editor, leave it out. The lines with `!` go into the terminal, without the `!`.

```python
%%writefile rooms.py
"""Counts the things in each room. Start it with: python rooms.py things.csv"""
import argparse, logging, sys
from pathlib import Path
import pandas as pd

def count(things):
    return things.groupby("room", dropna=False).size().rename("things")

def main():
    words = argparse.ArgumentParser()
    words.add_argument("file", type=Path)
    file = words.parse_args().file
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    if not file.exists():
        logging.error("there is no file %s", file)
        return 1
    result = count(pd.read_csv(file, dtype={"bus": str}))
    result.to_csv("rooms.part")                 # the old list stays
    Path("rooms.part").replace("rooms.csv")     # until the new one is complete
    logging.info("%s things in %s rooms", result.sum(), len(result))
    return 0

if __name__ == "__main__":
    sys.exit(main())
```

```text
Writing rooms.py
```

And the test. Three rows are enough, because you know the answer without a computer:

```python
%%writefile test_rooms.py
import pandas as pd
from rooms import count

def test_a_thing_without_a_room_is_counted_too():
    things = pd.DataFrame({"room": ["Kota", "Kota", None]})
    result = count(things)
    assert result["Kota"] == 2
    assert result.sum() == 3
```

```text
Writing test_rooms.py
```

Now start the program, then again with a wrong name, and then the test:

```python
!python rooms.py things.csv
print("exit code", _exit_code)
!python rooms.py thinks.csv
print("exit code", _exit_code)
!pytest -q test_rooms.py
```

```text
INFO 7 things in 3 rooms
exit code 0
ERROR there is no file thinks.csv
exit code 1
.                                                                        [100%]
1 passed in 0.02s
```

| You want | Write |
|---|---|
| Find files beside the program | `Path(__file__).parent` |
| A day from outside | `words.add_argument("--day", type=date.fromisoformat)` |
| Several cases, one test | `@pytest.mark.parametrize("room", ["Kota", "Ajmer"])` |
| Compare two tables | `pd.testing.assert_frame_equal(a, b)` |
| An empty folder for a test | the word `tmp_path` in the brackets |
| It must stop with an error | `with pytest.raises(ValueError):` |
| A new project | `uv init`, then `uv add pandas` |
| Start it anywhere | `uv run rooms.py` |

- **Several cases, one test:** the test needs the same word in its brackets, `def test_room(room):`.
- **In a notebook:** restart and run all, before you show it to anybody. A cell that you've deleted can still have left its value.
- **A function gets everything through its brackets.** It doesn't take anything from outside.
- **Exit code 0 means good.** Everything else means bad. Azure looks at this number, and not at your text.
- **Let the test fail once, on purpose.** In a test, red means: failed. A test that can't be red checks nothing.
- **Tests check the program. Data checks check today's file.** You need both.

More: [Restart and run all](#py-program/h-restart-and-run-all) · [A file that does it alone](#py-program/h-a-file-that-does-it-alone) · [Make it red](#py-tests/h-make-it-red) · [Who can make the mistake?](#py-tests/h-who-can-make-the-mistake)

## Field 8 · Big tables and nights

### When it's slow

1. Measure it, on a small piece: `df.head(1000)`.
2. Is there a loop over rows, or `apply(axis=1)`? Ask whole columns instead.
3. Is it a CSV? Take Parquet, and read only the columns that you need.
4. Is it still too big? Let DuckDB or Polars read the files. They only load what the question needs.
5. Only then think about a cluster with Spark.

```python
import duckdb
import polars as pl

things.to_parquet("things.parquet", index=False)
print(pd.read_parquet("things.parquet", columns=["no", "what"]).shape)

print(duckdb.sql("""select what, count(*) as n
                    from 'things.parquet'
                    group by what order by n desc, what""").df())

print(pl.from_pandas(things[["no", "what"]]).lazy()
        .filter(pl.col("what") == "kettle").collect())
```

```text
(7, 2)
       what  n
0  umbrella  4
1    kettle  2
2   slipper  1
shape: (2, 2)
┌─────┬────────┐
│ no  ┆ what   │
│ --- ┆ ---    │
│ i64 ┆ str    │
╞═════╪════════╡
│ 3   ┆ kettle │
│ 6   ┆ kettle │
└─────┴────────┘
```

### The same question in Spark

On a real cluster, the short name `F` comes from this line: `from pyspark.sql import functions as F`.

| pandas | Spark |
|---|---|
| `df[df["bus"] == "8"]` | `df.filter(F.col("bus") == "8")` |
| `df["x"] = ...` | `df.withColumn("x", ...)` |
| `df["bus"].isna()` | `F.col("bus").isNull()` |
| `df.groupby("room", dropna=False).size()` | `df.groupBy("room").count()` |
| `a.merge(b, on="no")` | `a.join(b, on="no")` |
| `pd.concat([a, b])` | `a.unionByName(b)` |
| `df.head(5)` | `df.limit(5).show()` |

- **Empty keys behave differently.** In a group, Spark keeps them, and pandas only does it with `dropna=False`. In a join, pandas puts them together, and Spark doesn't.
- **Spark only makes a plan at first.** The work begins with an action, for example `show`, `count` or `write`.
- **A join and a group make rows travel** between the computers. That's the expensive part. If one table is small, send it to everybody: `F.broadcast(small)`.
- **One part doesn't get ready?** Count the rows for each key. Often it's a 0 or an empty text that stands for "don't know".
- **`toPandas()` only for small results.** It brings everything to one computer.

### Every night

A cron line has five fields: minute, hour, day, month, weekday. In a Container Apps job, it's always in UTC. India is five and a half hours ahead:

| In India | Cron line in UTC |
|---|---|
| Every night at 03:00 | `30 21 * * *` |
| Every day at 09:00 | `30 3 * * *` |
| Monday to Friday, 09:00 | `30 3 * * 1-5` |
| Monday to Friday, 03:00 | `30 21 * * 0-4` |

The last line looks wrong, but it's right. At three on Monday morning in India, it's still Sunday in UTC. And Sunday is 0. Let the computer check it:

```python
start = pd.Timestamp("2026-09-28 03:00", tz="Asia/Kolkata")
print(start.strftime("%A %H:%M"), "in India")
print(start.tz_convert("UTC").strftime("%A %H:%M"), "in UTC")
```

```text
Monday 03:00 in India
Sunday 21:30 in UTC
```

> **Gopal:** "My hotel!"

- **Today in India, also in the cloud:** `datetime.now(ZoneInfo("Asia/Kolkata")).date()`. Before it, you need `from datetime import datetime` and `from zoneinfo import ZoneInfo`. `date.today()` takes the day of the computer, and in Azure that's UTC.
- **Give the program its day,** for example `python night.py --day 2026-09-24`. Then you can repeat an old night.
- **It may run twice, and the result must be the same.** So write a new file beside the old one, and then replace it.
- **No message isn't a good message.** A second program must look from outside: is yesterday's list there, and is it complete?

These lines are for your own computer with the Azure CLI. They can't run on this page:

```bash
az containerapp job start --name <job> --resource-group <group>
az containerapp job execution list --name <job> --resource-group <group> --output table
```

The first line starts a job by hand. The second line shows its last runs.

More: [All the questions at once](#py-big/h-all-the-questions-at-once) · [When is pandas enough?](#py-big/h-when-is-pandas-enough) · [When is Spark worth it?](#py-spark/h-when-is-spark-worth-it) · [Three o'clock isn't three o'clock](#py-night/h-three-o-clock-isn-t-three-o-clock) · [Somebody who notices the silence](#py-night/h-somebody-who-notices-the-silence)

## The number is wrong: where do I look first?

At seven, Suresh asks for something that was never in the umbrella: what do you do when a number is wrong, and there's no error message? Neha draws it for him.

```mermaid
flowchart TB
  A{"More rows now?"} -->|yes| B["A key is there twice"]
  A -->|no| C{"Fewer rows now?"}
  C -->|yes| D["No partner, empty key,<br/>or a filter"]
  C -->|no| E{"New empty fields?"}
  E -->|yes| F["Type, format or spelling"]
```

And if it's three times no? Be careful with an inner join: one row can be there twice, and another one is gone. Then the number is the same, and the rows are wrong. So join with `how="left"` and `validate` first. If the rows are right, look at the question. What is one row here? Is it a thing, a call or a day?

Do it in this order:

1. **Write `len(df)` after each step.** Look for the first step where the number surprises you.
2. **More rows:** `df[df.duplicated("no", keep=False)]`, on both sides of the join.
3. **Fewer rows:** an inner join, a `groupby` without `dropna=False`, or a filter with `==`. It leaves out the empty fields.
4. **New empty fields:** `isna().sum()` before and after. Then look at three of these rows, and not at the program.
5. **Take one row that you know,** and follow it from the file to the result.

## Twelve mistakes without an error message

Python doesn't complain about any of these. You only notice them if you look.

| You see | Probably | Do this |
|---|---|---|
| Bus 14.0 | An empty field makes numbers with a point | `dtype={"bus": str}` |
| `!= "red"` finds too much | Empty fields are in it, too | Add `& df["colour"].notna()` |
| Two groups with the same name | A space or a capital letter | `.str.strip().str.lower()` |
| Rows without a number are gone | `drop_duplicates` takes them for copies | Keep them with `isna()` |
| Some words are empty after `map` | They aren't in the dictionary | Count `isna()`, add them |
| March instead of July | Day and month are the wrong way round | Write the `format` |
| 8 is larger than 21 | The column is text, not numbers | `pd.to_numeric(df["bus"], errors="coerce")` |
| A total that's too high | The join has made rows double | `validate="many_to_one"` |
| Groups that aren't everything | An empty group key | `dropna=False` |
| Right in the notebook, wrong in the file | An old cell has left a value | Restart and run all |
| The same number of rows, but wrong ones | An inner join: one double, one gone | `how="left"`, and look for empty fields |
| Yesterday's list has today's name | The program was late, or the clock is UTC | Give it the day |

## Numbers that you look up again and again

Checked on the official pages in December 2026. Versions change quickly, so look again before you build on them.

| What | Number |
|---|---|
| Python | 3.15 is the newest. 3.10 gets no updates any more, since October 2026 |
| pandas | 3.1 is the newest, and it needs Python 3.11 or newer |
| Spark | 4.3 is the newest, and it needs Python 3.11 and Java 17 or newer |
| pandas together with Spark 4.3 | 2.2 or newer, but not 3 |
| Fabric Runtime 2.0 | Spark 4.1, Python 3.13, Delta Lake 4.2 |
| Fabric Python notebook | 2 cores and 16 GB, if you change nothing |
| Databricks 18 LTS | Spark 4.1, Python 3.12.3 |
| One Excel sheet | 1,048,576 rows |
| Spark: parts, after the rows have travelled between the computers (a shuffle) | 200, if you change nothing |
| Spark: sends a small table by itself | Up to 10 MB |
| Container Apps job, Consumption plan | Up to 4 cores and 8 GB (in an old *Consumption only* environment 2 and 4), cron in UTC |
| Fabric schedule | Off after about 10 failed runs, and after 90 days without a sign-in |

This page runs Python 3.14.2 and pandas 3.0.2. To see your own version, write `pd.__version__`.

> [!TIP]
> Weekdays are a trap. In a normal cron line, Sunday is 0. In Databricks, Sunday is 1, and the line has one more field at the beginning, for the seconds. You choose the time zone there yourself: with Asia/Kolkata, three o'clock at night is `0 0 3 * * ?`. And `weekday()` in Python begins with Monday as 0.

More: [What's different on a real cluster](#py-spark/h-what-s-different-on-a-real-cluster) · [Which place starts your program?](#py-night/h-which-place-starts-your-program)

## Friday morning, stand number 5

It's Friday, twenty past six. The sky is blue, and the yard is clean. Gopal is putting water on for tea. Then he stops.

At stand number 5 hangs one very large umbrella. It's dry. And it's open, although an open umbrella needs three hooks. Somebody didn't want to close it.

They hang it over the desk again. The chalk is still there, all eight fields. Only at the edge, where a child's hand reaches, it's a little smeared. Neha holds yesterday's page beside it, and they compare. Field 7 is right. Field 8 has three stars.

> **Gopal:** "But that wasn't there."

In field 5, a bus ticket hangs on the rib, with a child's red hair clip. On the back of the ticket stands one line, with a ballpoint pen, in small, neat writing:

> *`how="right_anti"`: also new since pandas 3.*

Suresh had only `left_anti` there. That finds the calls without a thing. Neha doesn't believe a line because it's neat. She runs it:

```python
alone = calls.merge(things, on="no", how="right_anti")
print(alone.loc[~alone["fetched"], ["no", "what", "colour", "room"]])
```

```text
   no      what colour    room
0   1  umbrella  black  Jaipur
4   5   slipper    NaN    Kota
```

It's true. Now it's the other way round: these are the things that no call asks for, and that nobody has fetched. You don't even have to swap the two tables.

A black umbrella in Jaipur, and one slipper in Kota. Suresh looks at his two slippers that aren't a pair. Then he writes down the number of the room in Kota.

> **Suresh:** "Those two stay where they are. A thing leaves only when somebody has asked for it."

He turns the ticket over. Bus 14, on Thursday, three seats. A trip and a date are on it, but no name.

> **Neha:** "She stood in the rain with two children, and she read *the umbrella*?"
>
> **Gopal:** "When it rains, where else do you look?"

## Check your understanding

**1. A table has 500 rows. After `merge` with `how="left"`, it has 512. What has happened, and which word would have stopped it?**

<details>
<summary>Show answer</summary>

On the right side, at least one key is there more than once. Each copy makes one more row. `validate="many_to_one"` would have stopped with an error. Show the copies with `duplicated(..., keep=False)`, and then ask which row is the right one.

</details>

**2. The file has the date 05/06/2026. How do you find out if it's in May or in June?**

<details>
<summary>Show answer</summary>

Not from this row. Look at the other rows of the same file, and find a number above 12. That one is the day. If there isn't any, ask the person who writes the file. Then say it with `format`.

</details>

**3. Your job must run at 06:00 in India, from Monday to Friday. What's the cron line in UTC?**

<details>
<summary>Show answer</summary>

06:00 in India is 00:30 in UTC, and it's still the same day. So it's minute 30, hour 0, every day of the month, every month, Monday to Friday: `30 0 * * 1-5`. The weekdays only move for times before 05:30 in India.

</details>

**4. You have the calls and the things. Which join gives you the calls without a thing, and which one gives you the things without a call?**

<details>
<summary>Show answer</summary>

With `calls.merge(things, on="no", ...)`, it's `left_anti` for the calls and `right_anti` for the things. Both are new in pandas 3.0.

</details>

## Key takeaways

- **Look at the data before you ask it something.** Most wrong answers begin with an empty field, a space or a date.
- **Count the rows after each step.** It takes one line, and it finds most of the mistakes that make no message.
- **Say what you expect:** `dtype`, `format`, `validate`. Then pandas stops when it isn't true.
- **A line counts when it has run.** It doesn't matter who wrote it, or how neatly.
- **Write down what you forget, in the place where you look.** For Suresh, that's above his head.

At nine, the telephone rings. It's Kiran again. Suresh takes a slipper in each hand and looks up. The umbrella is hanging there, and the ticket is still in field 5.

Under it hangs a new sign: *Take one. But not this one.*

## Next steps

- [The cake that can't wait](#py-story): the map of the whole track, if you want to begin at the beginning
- [Interview questions, tier 1](#py-interview-tier1) and [tier 2](#py-interview-tier2): say the answers aloud
- Practise: [clean a list](#labs/lab-py-clean), [join two tables](#labs/lab-py-merge) or [write a test](#labs/lab-py-tests)

## Sources

- [pandas · What's new in 3.0.0](https://pandas.pydata.org/docs/whatsnew/v3.0.0.html)
- [pandas · DataFrame.merge](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.merge.html)
- [pandas · Installation](https://pandas.pydata.org/docs/getting_started/install.html)
- [Python · Downloads](https://www.python.org/downloads/) and [Python 3.10 release schedule](https://peps.python.org/pep-0619/)
- [Python · Format codes for dates](https://docs.python.org/3/library/datetime.html#format-codes)
- [Apache Spark · Overview](https://spark.apache.org/docs/latest/) and [PySpark installation](https://spark.apache.org/docs/latest/api/python/getting_started/install.html)
- [Apache Spark · Performance tuning](https://spark.apache.org/docs/latest/sql-performance-tuning.html)
- [Microsoft Learn · Jobs in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/jobs) and [Containers](https://learn.microsoft.com/azure/container-apps/containers)
- [Microsoft Learn · Python notebooks in Fabric](https://learn.microsoft.com/fabric/data-engineering/using-python-experience-on-notebook) and [Fabric Runtime 2.0](https://learn.microsoft.com/fabric/data-engineering/runtime-2-0)
- [Microsoft Learn · Job scheduler in Fabric](https://learn.microsoft.com/fabric/fundamentals/job-scheduler)
- [Microsoft Learn · Databricks Runtime 18 LTS](https://learn.microsoft.com/azure/databricks/release-notes/runtime/18)
- [Microsoft Support · Excel limits](https://support.microsoft.com/office/excel-specifications-and-limits-1672b34d-7043-467e-8e27-269d656771c3)
- [DuckDB documentation](https://duckdb.org/docs/) and [Polars user guide](https://docs.pola.rs/)
