---
title: Ch 8 · Forty-seven cells
track: Python for Data, from Zero
date: 2026-12-31
summary: Turn a notebook into a program that somebody else can start. Hidden memory and the order of cells, functions, modules, arguments, uv and a log. Four rooms need one list every morning at eight. Tonight, the only person who knows the right order gets on a train.
---

A notebook helps you think. But it needs you beside it. After this page, you can turn a notebook into a program that somebody else starts with one line. It works on another computer, it knows which day it is, and it says so when something is missing.

## Learning objectives

After reading this page, you'll be able to:

- Say why a notebook can work today and stop tomorrow, although nobody has changed it.
- Test a notebook from the top, and find the cell that loses rows.
- Turn cells into functions that get everything they need.
- Save code as a module, import it, and start it as a program.
- Give a program its day from outside.
- Set up another computer with `uv`, with the same versions.
- Write a log, and tell the outside world with a number if something was missing.

## In short

| In the notebook | In the program |
|---|---|
| Cells, in an order that you remember | Functions, called in an order that's written down |
| A name that some cell has made | A value that a function gets and gives back |
| `day = "2026-08-04"` in a cell | `python khoya.py 2026-08-04` |
| It works on your laptop | `pyproject.toml` and `uv.lock` |
| You look at each step | The program writes a log |
| You see that something is wrong | The exit code isn't 0 |

This page is easier after [Ch 3 · Not one red thing in four hundred](#py-table). You should also know functions from [Ch 1 · Nine times no](#py-first-lines).

## Words you need

| Word | Simple meaning |
|---|---|
| Notebook | A document with small pieces of code, and each result stands under its piece. Jupyter is the best-known one |
| Cell | One such piece |
| Kernel | The Python behind the notebook. It remembers every name until you restart it |
| Terminal | A window where you type commands to the computer, line by line |
| Module | A file with Python code that other code can import |
| Argument | A value that you give to a function or a program when you start it |
| Package | Code from other people that you install, like pandas |
| Lock file | A list of the exact versions of all the packages |
| Log | Lines in which a program says what it's doing |
| Exit code | A number that a program leaves behind at the end. 0 means that everything went well |

## Every morning at eight

It's Monday, 3 August 2026, half past six in the evening. Nisha has a suitcase with her.

> **Suresh:** "Are you moving in?"
>
> **Nisha:** "I'm going on holiday. My train leaves tomorrow at twenty to ten in the evening. Twelve days with my grandmother."
>
> **Suresh:** "And if something happens here?"
>
> **Nisha:** "There's one hill with a network. I can go up there in the evening."

Something new has begun today. All four rooms have the same phone number now, and each day, another room answers. Today it was Jaipur. Tomorrow it's Kota, and then comes Udaipur. So Kavya will tell people about things that she's never seen. She'll have only one thing to look at: the new list.

It holds everything that has come in since Friday, and four rooms need it every morning at eight. Each room puts its own file into a shared folder by half past seven. Since last week, all four write the day in the same way, with the year first. Only Jodhpur's words are still as free as before. Nisha's laptop makes one list from the four files. Today, she did it herself.

> **Suresh:** "Then show me where to press."
>
> **Nisha:** "It isn't one place. It's 47."

## The numbers beside the cells

Nisha has worked in a notebook, and a notebook has cells. You run one, look at the result, and write the next one. That's a good way to find something out. In Jupyter, a number stands beside each cell. It says when the cell was run.

The file of a Jupyter notebook ends in `.ipynb`, and inside, it's JSON, as in chapter 2. So a few lines can show all the numbers:

```python
import json

with open("monday.ipynb", encoding="utf-8") as file:
    notebook = json.load(file)

cells = ["".join(cell["source"]) for cell in notebook["cells"]]
runs = [cell["execution_count"] for cell in notebook["cells"]]

print(len(cells), "cells, highest number", max(runs))
for start in range(0, 47, 12):
    print("cells from", start + 1, "on:", runs[start:start + 12])
```

```text
47 cells, highest number 112
cells from 1 on: [1, 90, 91, 5, 6, 9, 93, 94, 95, 96, 17, 19]
cells from 13 on: [98, 99, 24, 26, 27, 30, 33, 35, 38, 41, 44, 52]
cells from 25 on: [57, 60, 88, 89, 63, 64, 97, 67, 69, 70, 72, 73]
cells from 37 on: [75, 78, 80, 104, 105, 106, 107, 111, 83, 110, 112]
```

- `source` is a list of lines, and `"".join(...)` makes one text from them.
- `range(0, 47, 12)` counts in steps of twelve: 0, 12, 24, 36.

Read the numbers from left to right. Cell 1 came first, but cell 2 has the number 90. She's run it again, much later. The highest number is 112, and there are only 47 cells. The file keeps one number for each cell, the last one. So 65 runs have left no trace.

And there's something that you can't see here at all. The Python behind the notebook is called the **kernel**, and it has a memory. Each name that a cell has ever made stays in it, until you restart it. It stays even when you delete the cell.

> **Suresh:** "So what you see and what it remembers can be different."
>
> **Nisha:** "Yes. And I only ever look at what I see."

## A card for Suresh

Nisha writes on a card. Most of the cells were only for looking. Twelve of them make the list, and this is their order: 1, 2, 3, 4, 7, 8, 9, 31, 13, 40, 41, 44.

She tests the card before she gives it to him. `exec` runs a text as Python, and here, all names go into a dictionary, `box`. That's the memory of a new kernel. (Use `exec` only for code that's your own.)

```python
def run(numbers):
    box = {}
    for n in numbers:
        try:
            exec(cells[n - 1], box)
        except NameError as error:
            print("cell", n, "stops:", error)
            break
    return box

card = [1, 2, 3, 4, 7, 8, 9, 31, 13, 40, 41, 44]
box = run(card)

print(len(box["morning"]), "things")
print(box["morning"][["room", "what", "colour", "found", "remark"]].head(3).to_string())
```

```text
33 things
     room      what colour       found                                    remark
0  Jaipur  umbrella  black  2026-07-31  stand number 5, taken on Friday by Anita
1  Jaipur  umbrella    red  2026-07-31           stand number 5, taken on Friday
2  Jaipur  umbrella  black  2026-07-31           stand number 5, taken on Friday
```

Nisha counts the cells from 1, and Python counts from 0. That's why there's a minus 1: cell 7 is `cells[6]`.

It works. In the first line stands Anita's umbrella. She took it on Friday, in the rain, and hasn't brought it back yet.

Suresh sits down with the card. One, two, three, four, seven, eight. Then the phone rings. It's about a pair of glasses. When he comes back, he isn't sure. Was he at eight, or was eight the next one? He runs it, to be safe.

```python
twice = [1, 2, 3, 4, 7, 8, 8, 9, 31, 13, 40, 41, 44]
box = run(twice)
print(len(box["morning"]), "things")

print(cells[6])
print(cells[7])
```

```text
66 things
tables = []
for room in rooms:
    table = pd.read_csv(f"{folder}/{room}.csv")
    table["room"] = room.title()
    tables.append(table)
```

The `f` in front of the quotes lets you put a value into a text. Python looks at the name in the curly brackets and writes its value there. So `f"{folder}/{room}.csv"` becomes `lists/2026-08-03/kota.csv`.

Now each thing is there twice. Cell 7 makes an empty list, and cell 8 puts four tables into it. Run cell 8 again, and it puts four more into the same list. The cell doesn't begin from nothing. It goes on from what the memory holds.

> **Suresh:** "In my room, I can open a drawer twice, and there aren't two drawers."
>
> **Nisha:** "That's how it should be. But a cell can change the thing that it begins with."

A card is no good, then. At five to eight in the morning, the phone will ring again.

## Restart and run all

Every notebook has a command that forgets everything and then runs all the cells from the top. In Jupyter, it's **Restart Kernel and Run All Cells**. If Nisha's notebook passes this, Suresh needs only one button.

```python
box = run(range(1, 48))
```

```text
cell 13 stops: name 'spelling' is not defined
```

Cell 13 needs the dictionary with the spellings. Nisha wrote that dictionary much later, further down, in cell 31. For her, it always worked. She'd run cell 31 long ago, and the name was in the memory. In a new kernel, there's nothing yet.

She moves cell 31 up, in front of cell 13. `pop` takes it out, and `insert` puts it in at the new place:

```python
cells.insert(12, cells.pop(30))

box = run(range(1, 48))
print(len(box["morning"]), "things")
print(box["morning"][["room", "what", "colour", "found", "remark"]].head(3).to_string())
```

```text
29 things
       room       what  colour       found remark
11     Kota   umbrella   black  2026-07-31    NaN
12     Kota  lunch box  silver  2026-07-31    NaN
18  Jodhpur   umbrella   black  2026-07-31    NaN
```

No error. 47 cells, from the top to the bottom, in two seconds. The words are clean, the days are in order, and all four rooms are there.

> **Nisha:** "One button. Tomorrow morning, I'll do it once more from home. And in the evening, we'll put it on your computer."

She closes the laptop. For the first time this evening, she looks at her suitcase and smiles.

## The trucks stop for Suresh

On Tuesday at five to eight, Nisha is standing in her kitchen with a toothbrush in her mouth. She writes the new day into cell 2, presses the button, and sends the list to four rooms: 36 things.

Suresh prints it and hangs it on the wall. He looks for the first line, the one with Anita's name. It isn't there. He smiles. Nisha has been kind, he thinks, and he tells nobody.

At five past eight, the phone rings in Kota. It's Usha. It's her work to stop the trucks at the school in Jaipur, so that the children can cross. For two weeks, she did it with a yellow towel, and then with her red scarf. Now the school has given her a real sign. It's round and red, it has a long stick, and since last night, it's gone.

Kavya reads the list from the top to the bottom. Then she reads it again.

> **Kavya:** "No, I'm sorry."

At twenty-five past eight, Gopal brings the tea.

> **Gopal:** "Usha is out there with the towel again. Somebody has taken her sign."
>
> **Suresh:** "Which sign?"
>
> **Gopal:** "A red one, on a stick. It says STOP."

He puts the tea down very slowly.

> **Gopal:** "Suresh. What did I bring you last night?"

Suresh turns round. Behind him, in the corner, a red sign is leaning on the wall. When Gopal closed his stall last night, it was standing beside the teapots. Nobody knew whose it was, and Suresh thought that it belonged to the road. He's even written it down himself, as number 12. He looks at the list on the wall. There's no number 12. Where has it gone? You've already seen the place.

It's 700 metres to the school, and between them are two big roads. Suresh has never crossed them in less than ten minutes. Today, he runs, and he holds the sign up high, so that nobody breaks it. The first truck stops. Then the bus stops. Then everybody stops.

He's there in four minutes. Forty children wave at him. He waves back.

## The cell that was only for looking

At twenty past six in the evening, Nisha opens the notebook. She has three hours. Jaipur's file has the sign in it, so it got lost on the way through the cells. But where? She counts the rows after each cell:

```python
cells[1] = 'day = "2026-08-04"'
box, before = {}, None

for n, cell in enumerate(cells, 1):
    exec(cell, box)
    if "things" in box and len(box["things"]) != before:
        before = len(box["things"])
        print("after cell", n, "there are", before, "things")

print(cells[27])
```

```text
after cell 9 there are 41 things
after cell 28 there are 36 things
# which bus loses the most?
things = things.dropna(subset=["bus"])
```

- `enumerate(cells, 1)` gives each cell together with its number, and it begins at 1.
- `"things" in box` asks if the table is there yet.
- `before` keeps the last number of rows. A line is printed only when the number changes.

Cell 28 throws away every thing without a bus. A sign from a tea stall has no bus. The umbrellas from stand number 5 have none, either.

> **Suresh:** "That was my question! On Saturday, on the phone, I asked you which bus loses the most."
>
> **Nisha:** "And for that, I needed only the things with a bus. Then the new day came, and I loaded everything again, further up. So for me, all the rows were back."

In her order, the cell did no harm. From the top to the bottom, nothing is loaded again after it. So the list lost five things, without a word. It had already happened on Monday: 33 with the card, and 29 with the button. Both numbers were on the screen.

> **Suresh:** "I noticed something. Anita's line was gone. I thought you'd done it for her."
>
> **Nisha:** "If something looks strange, please tell me. Also when you like it."

The cell has one real mistake. It writes a smaller table over the name `things`. For looking, take a new name, like `with_bus = things.dropna(subset=["bus"])`. Then `things` stays as it was.

> **Suresh:** "So take the cell out, and we're done. You still have time for dinner."
>
> **Nisha:** "And tomorrow? Somebody has to write the new day into cell 2."
>
> **Suresh:** "Leave the laptop here. I can write a day."
>
> **Nisha:** "And on Thursday, you'll have a new question, and you'll write a cell for it. Then we're here again."

A list that four rooms trust shouldn't live in the place where people try things out.

## Three pieces with a name

What does the list need? Read four files, clean the words, put it into order. That's one sentence, and not 47 cells. Each part of the sentence becomes a function:

```python
import pandas as pd

ROOMS = ["jaipur", "kota", "jodhpur", "udaipur"]
SPELLING = {"umbrela": "umbrella", "umbrellas": "umbrella", "chhata": "umbrella",
            "mobile": "phone", "purse": "bag"}
COLUMNS = ["room", "number", "what", "colour", "bus", "found", "remark"]

def read_room(day, room):
    table = pd.read_csv(f"lists/{day}/{room}.csv", dtype={"bus": str})
    return table.assign(room=room.title())

def clean(things):
    words = things["what"].str.strip().str.lower()
    return things.assign(what=words.replace(SPELLING))

def morning_list(things):
    return things.sort_values("found", kind="stable")[COLUMNS]
```

- `title()` writes a word with a large first letter, so `kota` becomes `Kota`.
- `dtype={"bus": str}` reads the bus as text. You know why from chapter 3: nobody adds up bus lines.
- `assign` gives back a new table with a new column. The old table stays as it was.
- `kind="stable"` keeps the order of the rooms when two things have the same day.
- `ROOMS`, `SPELLING` and `COLUMNS` never change while the program runs. Large letters say so to people. Python doesn't check it.

Now they work together:

```python
def all_rooms(day):
    tables = [read_room(day, room) for room in ROOMS]
    return pd.concat(tables, ignore_index=True)

for attempt in range(3):
    morning = morning_list(clean(all_rooms("2026-08-04")))
    print(len(morning), "things")

print(morning[morning["bus"].isna()][["room", "number", "what", "remark"]].to_string())
```

```text
41 things
41 things
41 things
       room  number      what                                    remark
0    Jaipur       1  umbrella  stand number 5, taken on Friday by Anita
1    Jaipur       2  umbrella           stand number 5, taken on Friday
2    Jaipur       3  umbrella           stand number 5, taken on Friday
34  Udaipur       1    basket                     from the waiting room
11   Jaipur      12      sign                    from Gopal's tea stall
```

41, and the sign is there. Three times the same, and that isn't luck. `tables` is made inside the function, each time from nothing, and when the function ends, it's gone. Nobody can run half of it, and nobody can run it in another order.

That's only true for a function that gets everything through its brackets. A function may also read a name from outside. In a notebook, that works by accident, because the memory is full of names. So look at each function and ask: where does this name come from? It should be an argument, or it should stand in large letters at the top.

Changing the thing that a function gets is the other way to break it. With `things["what"] = ...`, `clean` would also change the table of the person who calls it. That's why it uses `assign`.

> **Suresh:** "So a function is a drawer. I can open it twice."

## A file that does it alone

The functions still live in the notebook. They have to move into files. In Jupyter, a cell that begins with `%%writefile` isn't run. It's saved under this name. (On your own computer, you'd simply write the file in an editor.)

The first file holds the tools. It's a **module**, a file that other code can import:

```python
%%writefile rooms.py
"""Tools for the lists of the four rooms."""
from pathlib import Path

import pandas as pd

HERE = Path(__file__).parent
ROOMS = ["jaipur", "kota", "jodhpur", "udaipur"]
SPELLING = {"umbrela": "umbrella", "umbrellas": "umbrella", "chhata": "umbrella",
            "mobile": "phone", "purse": "bag"}
COLUMNS = ["room", "number", "what", "colour", "bus", "found", "remark"]

def read_room(day, room):
    file = HERE / "lists" / str(day) / f"{room}.csv"
    return pd.read_csv(file, dtype={"bus": str}).assign(room=room.title())

def clean(things):
    words = things["what"].str.strip().str.lower()
    return things.assign(what=words.replace(SPELLING))

def morning_list(things):
    return things.sort_values("found", kind="stable")[COLUMNS]
```

```text
Writing rooms.py
```

Three things are new. The text in three quotes says what the file is for. `__file__` is the place of this file, and `parent` is the folder around it. And with a `Path`, the sign `/` puts a folder and a file together. So the program finds the lists beside itself, no matter from where somebody starts it. `str(day)` makes a text from the day, because soon it'll be a real date.

The second file does the work:

```python
%%writefile khoya.py
"""Write the morning list."""
import pandas as pd

from rooms import HERE, ROOMS, clean, morning_list, read_room

def main():
    day = "2026-08-04"
    tables = [read_room(day, room) for room in ROOMS]
    morning = morning_list(clean(pd.concat(tables, ignore_index=True)))
    morning.to_csv(HERE / f"morning-{day}.csv", index=False)
    print("day", day, "with", len(morning), "things")

if __name__ == "__main__":
    main()
```

```text
Writing khoya.py
```

In a notebook, `!` sends a line to the computer itself, as if you'd typed it into the terminal. So this starts a new Python, with an empty memory:

```python
!python khoya.py
```

```text
day 2026-08-04 with 41 things
```

> **Suresh:** "One line. And no numbers beside it."

And what's the strange `if` at the end for? A file can be used in two ways. You can **start** it, or another file can **import** it. Python writes the difference into `__name__`:

```python
import khoya

print("in this notebook:", __name__)
print("in the file:", khoya.__name__)
```

```text
in this notebook: __main__
in the file: khoya
```

When you start a file, its `__name__` is `"__main__"`. When you import it, it's the name of the file. So `import khoya` only fetches the tools, and it writes no list. You'll need that in the next chapter, because a test must be able to import the program without starting it.

One trap belongs to notebooks again. Python imports a module only once in each kernel. If you change `rooms.py` and run `import rooms` again, you still get the old one. Restart the kernel. A new `!python` always reads the new file.

## Which day is today?

> **Suresh:** "And tomorrow? It still says the fourth of August."

The day stands in the program, and so the program is right for one day. A value that changes each time must come from outside. `argparse` belongs to Python. It reads the words that come after the name of the file. Only a few lines are new here, and all of them are about the day:

```python
%%writefile khoya.py
"""Write the morning list."""
import argparse
from datetime import date

import pandas as pd

from rooms import HERE, ROOMS, clean, morning_list, read_room

def main():
    parser = argparse.ArgumentParser(description="Write the morning list.")
    parser.add_argument("day", nargs="?", type=date.fromisoformat, default=date.today())
    day = parser.parse_args().day

    tables = [read_room(day, room) for room in ROOMS]
    morning = morning_list(clean(pd.concat(tables, ignore_index=True)))
    morning.to_csv(HERE / f"morning-{day}.csv", index=False)
    print("day", day, "with", len(morning), "things")

if __name__ == "__main__":
    main()
```

```text
Overwriting khoya.py
```

- The parser knows which words may come. `add_argument("day")` tells it about the day, and `parse_args().day` gives you what somebody has typed.
- `nargs="?"` means that the day may be missing. Then the `default` is taken, and that's today.
- `type=date.fromisoformat` turns the text into a real date, as in [Ch 5 · A suit from the seventh of March](#py-dates).

```python
!python khoya.py 2026-08-03
!python khoya.py 2026-08-04
!python khoya.py 04.08.2026
```

```text
day 2026-08-03 with 33 things
day 2026-08-04 with 41 things
usage: khoya.py [-h] [day]
khoya.py: error: argument day: invalid fromisoformat value: '04.08.2026'
```

Monday's 33, Tuesday's 41, and a clear no to a day in another form. It didn't guess. And in the morning, Suresh doesn't have to type any day at all.

Why the day as an argument, and not only `date.today()`? Because some day, somebody will need Monday's list on a Thursday.

## It works on Nisha's laptop

At ten to eight, they sit down at Suresh's computer. Nisha copies her two files there. Beside them lies `lists`, the shared folder that all four rooms write into. She starts the program. The answer is short: `ModuleNotFoundError: No module named 'pandas'`.

Of course. The program needs pandas, and pandas has only ever been on her laptop. She could install it with one line. But which version? In chapter 3, you saw that pandas 3 does some things differently. The program should get the version that it was written with.

`uv` is a tool that looks after this. Nisha does this once, on her laptop:

```bash
uv init --bare khoya
cd khoya
uv add pandas
```

- `uv init` makes a project. With `--bare`, it's only one new file in the folder `khoya`: `pyproject.toml`. It says which Python and which packages the program needs.
- `uv add pandas` writes pandas into this file. It installs it into a folder of its own, `.venv`, which belongs only to this project. And it writes a second file, `uv.lock`.

> **What's the difference between the two files?** In `pyproject.toml`, it says what you want, for example *pandas, 3.1 or newer*. In `uv.lock`, it says what you got: each package, also the ones that pandas itself needs, with its exact version. People write the first one. Only `uv` writes the second one.

`rooms.py` and `khoya.py` go into the same folder, and she tries the program here once more. Still 41 things. So the lock file holds versions that she's really tried. On Suresh's computer, they first install `uv`. After that, one line is enough:

```bash
uv run khoya.py
```

`uv` reads the two files, looks for a Python that fits, fetches exactly the same packages, and starts the program. The first time takes a minute and needs the internet. After that, everything is there. (These lines need a real computer, so the page can't run them for you.)

`.venv` stays where it was made. Copy the code and the two files, never `.venv`. The other computer makes its own one.

Suresh wants to do it himself. He types with two fingers. 41 things. He gets up, sits down again, and types it once more.

## What does it say when a file is missing?

It's ten past eight. The suitcase is standing at the door.

> **Suresh:** "And if a room forgets its file?"

Good question. They take Jodhpur's file away from Monday's folder, and try it:

```python
from pathlib import Path

Path("lists/2026-08-03/jodhpur.csv").rename("lists/2026-08-03/away.csv")
morning = morning_list(clean(all_rooms("2026-08-03")))
```

```text
Traceback (most recent call last):
  File "block 15", line 4, in <module>
    morning = morning_list(clean(all_rooms("2026-08-03")))
                                 ~~~~~~~~~^^^^^^^^^^^^^^
  File "block 8", line 2, in all_rooms
    tables = [read_room(day, room) for room in ROOMS]
              ~~~~~~~~~^^^^^^^^^^^
  File "block 7", line 9, in read_room
    table = pd.read_csv(f"lists/{day}/{room}.csv", dtype={"bus": str})
FileNotFoundError: [Errno 44] No such file or directory: 'lists/2026-08-03/jodhpur.csv'
```

(They put the file back at once. And on your own computer, the number in the square brackets is 2, as in chapter 2.)

One file is missing, and there's no list at all. At eight in the morning, that means that four rooms have nothing to look at. Nisha could also jump over the missing room without a word. But they've already had a list like that today, and somebody in Kota said no.

So the program should do three things. It goes on with what's there. It says what's missing, also in the name of the list. And it tells the outside world. The first and the last part, you know already. New are the log, the `try` inside the loop, and the number at the end:

```python
%%writefile khoya.py
"""Write the morning list."""
import argparse
import logging
import sys
from datetime import date

import pandas as pd

from rooms import HERE, ROOMS, clean, morning_list, read_room

def main():
    parser = argparse.ArgumentParser(description="Write the morning list.")
    parser.add_argument("day", nargs="?", type=date.fromisoformat, default=date.today())
    day = parser.parse_args().day
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    name, tables, exit_code = f"morning-{day}", [], 0
    for room in ROOMS:
        try:
            table = read_room(day, room)
        except FileNotFoundError:
            logging.warning(f"{room}: no file")
            name = f"{name}-without-{room}"
            exit_code = 1
        else:
            logging.info(f"{room}: {len(table)} things")
            tables.append(table)

    morning = morning_list(clean(pd.concat(tables, ignore_index=True)))
    morning.to_csv(HERE / f"{name}.csv", index=False)
    logging.info(f"{name}.csv: {len(morning)} things")
    return exit_code

if __name__ == "__main__":
    sys.exit(main())
```

```text
Overwriting khoya.py
```

- `logging` belongs to Python. A line can be `info`, `warning` or `error`. `basicConfig` says from which level on you want to see them. For real work, add `%(asctime)s` to the format, and each line begins with the time.
- `try`, `except` and `else` are from chapter 2. If the file is there, its table goes into the list. If not, the room goes into the name. Any other mistake still stops the program, and that's right.
- `main` gives back 1 if a file is missing, and else 0. `sys.exit` hands this number to the outside. It's the **exit code**. Everything that isn't 0 means that something went wrong. People don't see this number, but the tool that starts the program does.
- If all four files are missing, `concat` has nothing to do and stops with an error. Then there really is no list.

At twenty to ten, the train leaves. Nisha has one bar of network until the first tunnel. She doesn't call. She writes: *Only one line. You can do it.*

On Wednesday at eight, Suresh sits alone at the computer. Gopal stands behind him with two cups. In this block, the day is written out. Suresh didn't need it:

```python
!python khoya.py 2026-08-05
print("exit code", _exit_code)
```

```text
INFO jaipur: 15 things
INFO kota: 11 things
WARNING jodhpur: no file
INFO udaipur: 9 things
INFO morning-2026-08-05-without-jodhpur.csv: 35 things
exit code 1
```

In a notebook, `_exit_code` holds the number of the last command.

> **Gopal:** "What's a warning?"
>
> **Suresh:** "It means that I have to call Jodhpur."

In Jodhpur, there's been no electricity since five, so nobody could make the file. But they also have a book, and it's made of paper. Somebody carries it to the window and reads. Nothing has been fetched since yesterday, and two things are new. Suresh takes Jodhpur's file from yesterday, writes the two lines under it, and saves it in today's folder:

```python
old = Path("lists/2026-08-04/jodhpur.csv").read_text(encoding="utf-8")
new = """12,bag,yellow,45,2026-08-04,smells of mangoes
13,cap,red,36,2026-08-04,
"""
Path("lists/2026-08-05/jodhpur.csv").write_text(old + new, encoding="utf-8")
```

```text
457
```

(`write_text` gives back how many characters it has written.)

```python
!python khoya.py 2026-08-05
print("exit code", _exit_code)
```

```text
INFO jaipur: 15 things
INFO kota: 11 things
INFO jodhpur: 13 things
INFO udaipur: 9 things
INFO morning-2026-08-05.csv: 48 things
exit code 0
```

35 and 13 are 48. He starts it a second time, and a third time. It's always 48. He deletes the list without Jodhpur, and sends the full one to the other rooms, as Nisha did yesterday. At twenty past eight, somebody calls about a yellow bag. Kiran finds it nearly at the bottom, in line 45. "Does it smell of mangoes?" she asks.

## A notebook, a program, or a notebook that starts by itself

| Way | Good at | Weak at | Take it when |
|---|---|---|---|
| A notebook, by hand | Looking, trying, drawing. Each result stands beside its code | What you see and what it remembers can be different | You don't know the answer yet |
| A program in `.py` files | One line starts it. It can be tested and compared | You see less while you're building it | The same work comes back, and somebody else starts it |
| A notebook that starts by itself, for example in Fabric or as a Databricks job | It runs from the top, at a fixed time, and you can look at each run for some weeks | A cell that was only for looking runs, too, each night | The work is in such a platform already, and the notebook is short and clean |
| A notebook that keeps its own order, like marimo | When you change a cell, all the cells that need it run again | It's another tool, and the team has to know it | You like notebooks, and the order has hurt you before |

The fact that decides: **is somebody looking while it runs?** If yes, a notebook is a good place. If not, each step has to be in the right order, and the code has to speak for itself. That's work for a program.

It isn't one or the other. Nisha still asks her questions in a notebook. But now it begins with `from rooms import read_room, clean`, and it has nine cells.

Many teams do let notebooks run at night. Then the notebook has to pass the same test: restart, run all, compare the numbers. Tuesday's mistake would have happened there, too, each night at the same time.

A program can also start by itself at eight. That comes in chapter 12. Then the exit code becomes important, because nobody is sitting there and reading the log.

## Production checklist: before somebody else starts your code

- [ ] It runs from an empty memory, from the top to the bottom.
- [ ] I've run it twice, and the second result is the same.
- [ ] No code that was only for looking is left in it.
- [ ] Each function gets what it needs through its brackets, and doesn't change it.
- [ ] No day, no name of a person's folder and no password stands in the code.
- [ ] `pyproject.toml` and `uv.lock` are saved together with the code.
- [ ] The log says how many rows came in and how many went out.
- [ ] If something is missing, the log and the result say so, and the exit code isn't 0.
- [ ] Somebody else has started it, on their computer, without my help.

## Interview corner

**1. What is hidden state in a notebook, and how do you find it?**

<details><summary>Show answer</summary>

The kernel remembers all names, also from cells that I've changed, deleted or run in another order. So the result on the screen may not fit the code on the screen. I restart the kernel, run all the cells from the top, and compare the result with the one before: the number of rows, and a few totals. No error isn't enough.

</details>

**2. What does `if __name__ == "__main__":` do?**

<details><summary>Show answer</summary>

The code under it runs only when the file is started, not when it's imported. So the same file can be a program and a module. A test can import its functions, and nothing is started by accident.

</details>

**3. Why do you need a lock file when `pyproject.toml` already names the packages?**

<details><summary>Show answer</summary>

`pyproject.toml` says what I accept, for example pandas 3.1 or newer. What's installed then depends on the day. The lock file holds the exact version of each package, also of the ones that my packages need. So my laptop, my colleague and the server all get the same. I update it on purpose, and then I run the tests.

A strong answer adds: the lock file belongs in version control, and the environment folder doesn't.

</details>

**4. A job runs each night. One of ten files is missing. Should it stop?**

<details><summary>Show answer</summary>

It depends on what the reader does with the result. For a sum that goes to a customer, I'd stop, because a wrong total is worse than none. For a list where each row is useful alone, I'd go on, and I'd say in the result and in the log what's missing. In both cases, the exit code isn't 0, so that the tool that runs the job can call somebody. The only wrong answer is to go on without a word.

</details>

## Check your understanding

**1. Why does `rooms.py` look for the lists with `HERE`, and not simply in `lists/`?**

<details><summary>Show answer</summary>

`lists/` alone means: in the folder where I am when I start the program. If somebody starts it from another folder, nothing is found. `HERE` is the folder of the file itself, and that's always right.

</details>

**2. Why does it hurt to run `tables.append(...)` twice in a notebook, but not in a function that begins with `tables = []`?**

<details><summary>Show answer</summary>

In the notebook, the list stays in the memory, and the second run adds the same tables again. In the function, a new, empty list is made on each call.

</details>

**3. You import your module, change a function in the file, and import it again. The result is still the old one. Why?**

<details><summary>Show answer</summary>

Python loads each module only once in a running kernel. Restart the kernel, or start the program as a new process.

</details>

**4. Why wasn't it enough to delete cell 28?**

<details><summary>Show answer</summary>

That would've repaired Tuesday's list. But the day would still stand in cell 2, a missing file would stop everything, and the next cell for looking would come with the next question.

</details>

## Key takeaways

On Wednesday at four in the afternoon, Suresh comes back from his tea. At stand number 5, a black umbrella is hanging that wasn't there in the morning. A note is tied to the handle: *I've read the first line. So have three other rooms. Please take me off it. Anita.*

> **Suresh:** "Thirty-two of thirty-four."

He takes her off. Not on the list, but in his own file, because that's where the list comes from.

In the evening, Nisha climbs the hill. It's steep, and halfway up, two goats overtake her. At the top, her phone gets one bar, and then five messages at once. All of them are from Suresh. She's afraid to open the first one. It's a photo of his screen:

```text
INFO Good morning, Kiran!
INFO jaipur: 14 things
INFO kota: 11 things
```

She reads it twice. Then she calls.

> **Nisha:** "It runs!"
>
> **Suresh:** "Of course it runs. It's one line."
>
> **Nisha:** "Suresh. I didn't write *Good morning, Kiran*."
>
> **Suresh:** "No. The other lines are so serious."
>
> **Nisha:** "But Kiran can't see your screen."
>
> **Suresh:** "She can. I've sent her a photo, too."
>
> **Nisha:** "You've changed the program?"
>
> **Suresh:** "Only a little."

It's quiet on the hill. One of the goats looks at her.

> **Nisha:** "What else have you changed?"
>
> **Suresh:** "Nearly nothing."

- A notebook has a memory. What's on the screen and what's in the memory can be different.
- Restart, run all, and compare the numbers. No error doesn't mean that it's right.
- For looking, use a new name. Never write the smaller table over the big one.
- A good function gets everything through its brackets, changes nothing outside, and gives the same result each time.
- What changes each day comes in as an argument.
- `pyproject.toml` says what you want, and `uv.lock` says exactly what you got.
- A program that runs alone has to speak: a log for people, and an exit code for tools.

## Next steps

- Do it yourself, here in the browser: [The dance school and the last costume](#labs/lab-py-program). It takes 25 minutes.
- Before this page: [Ch 7 · The worst room of the four](#py-groups).
- How such a run is planned with many steps: [Chapter 3 · Azure Data Factory deep dive and choosing an orchestrator](#de-adf-orchestration).
- Next in this track: [Ch 9 · Nearly nothing](#py-tests), about tests. Suresh has changed the program, and it still runs. But how does anybody know that it's still right?

Do you want to go on with this page on your own computer? Then you need its files. These lines make them:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block. They write Nisha's notebook and the files of three mornings.

```python
# files
import json
from pathlib import Path
import pandas  # the tool that reads the files
# room: the lines of its file. The number in front says from which morning on a thing is there: 0 Monday, 1 Tuesday, 2 Wednesday
rooms = {
"jaipur": '''0 1,umbrella,black,,2026-07-31,"stand number 5, taken on Friday by Anita"
0 2,umbrella,red,,2026-07-31,"stand number 5, taken on Friday"
0 3,umbrella,black,,2026-07-31,"stand number 5, taken on Friday"
0 4,cap,blue,14,2026-08-01,
0 5,keys,silver,61,2026-08-01,three keys and a bell
0 6,bottle,green,14,2026-08-01,
0 7,bag,red,14,2026-08-01,two school books
0 8,umbrella,blue,61,2026-08-01,
0 9,shawl,white,14,2026-08-01,
0 10,phone,black,61,2026-08-01,
0 11,slipper,brown,14,2026-08-01,only the right one
1 12,sign,red,,2026-08-03,from Gopal's tea stall
1 13,umbrella,black,14,2026-08-03,
1 14,book,green,61,2026-08-03,
2 15,keys,yellow,14,2026-08-04,
2 16,cap,white,61,2026-08-04,
2 17,umbrella,red,14,2026-08-04,''',
"kota": '''0 1,umbrella,black,61,2026-07-31,
0 2,lunch box,silver,52,2026-07-31,
0 3,book,red,8,2026-08-01,
0 4,phone,blue,61,2026-08-01,
0 5,umbrella,grey,52,2026-08-01,
0 6,jacket,brown,8,2026-08-01,
0 7,keys,silver,61,2026-08-01,
1 8,bag,black,52,2026-08-03,
1 9,umbrella,green,61,2026-08-03,
2 10,slipper,blue,8,2026-08-04,
2 11,bottle,grey,61,2026-08-04,''',
"jodhpur": '''0 1,Umbrella ,black,45,2026-07-31,
0 2,umbrela,blue,36,2026-07-31,
0 3,Mobile,black,45,2026-08-01,
0 4,purse,brown,66,2026-08-01,
0 5,chhata,black,45,2026-08-01,
0 6,Cap,yellow,72,2026-08-01,
0 7,UMBRELLA,red,36,2026-08-01,
0 8,keys,silver,45,2026-08-01,
0 9,book,blue,66,2026-08-01,songs for a wedding
1 10,umbrellas,black,45,2026-08-03,
1 11,bottle,blue,72,2026-08-03,''',
"udaipur": '''0 1,basket,brown,,2026-08-01,from the waiting room
0 2,umbrella,grey,45,2026-08-01,
0 3,scarf,green,18,2026-08-01,
0 4,phone,silver,45,2026-08-01,
0 5,cap,black,18,2026-08-01,
0 6,umbrella,black,45,2026-08-01,
1 7,book,yellow,18,2026-08-03,
2 8,shawl,blue,45,2026-08-04,
2 9,bag,green,18,2026-08-04,'''}
gone = {("jaipur", "12"), ("jaipur", "6")}  # fetched on Tuesday
for morning, day in enumerate(["2026-08-03", "2026-08-04", "2026-08-05"]):
    folder = Path("lists") / day; folder.mkdir(parents=True)
    for room, text in rooms.items():
        if room == "jodhpur" and morning == 2: continue  # no electricity
        lines = [l[2:] for l in text.split("\n") if int(l[0]) <= morning and not (morning == 2 and (room, l[2:].split(",")[0]) in gone)]
        (folder / f"{room}.csv").write_text("\n".join(["number,what,colour,bus,found,remark", *lines]) + "\n", encoding="utf-8")
# Nisha's notebook: (last run number, code) of each cell
cells = [(1, 'import pandas as pd'), (90, 'day = "2026-08-03"'), (91, 'folder = f"lists/{day}"'), (5, 'rooms = ["jaipur", "kota", "jodhpur", "udaipur"]'),
(6, 'pd.read_csv(f"{folder}/kota.csv").head()'), (9, 'pd.read_csv(f"{folder}/jodhpur.csv")["what"].tolist()'), (93, 'tables = []'),
(94, 'for room in rooms:\n    table = pd.read_csv(f"{folder}/{room}.csv")\n    table["room"] = room.title()\n    tables.append(table)'),
(95, 'things = pd.concat(tables, ignore_index=True)'), (96, 'things.shape'), (17, 'things.head(10)'), (19, 'things["room"].value_counts()'),
(98, 'things["what"] = things["what"].str.strip().str.lower().replace(spelling)'), (99, 'sorted(things["what"].unique())'), (24, 'things["colour"].value_counts()'),
(26, 'things.isna().sum()'), (27, 'things[things["what"] == "umbrella"]'), (30, 'things[things["remark"].notna()]'), (33, 'things["found"].min(), things["found"].max()'),
(35, 'things.groupby("room").size()'), (38, 'things[things["what"] == "phone"]'), (41, 'things["bus"].dtype'), (44, 'things[things["bus"] == 14]'),
(52, 'things["found"].value_counts().sort_index()'), (57, 'things[things["colour"] == "black"]'), (60, 'things["what"].value_counts().head()'),
(88, '# which bus loses the most?\nthings = things.dropna(subset=["bus"])'), (89, 'things["bus"].astype(int).value_counts().head(3)'),
(63, 'len(things)'), (64, 'things.duplicated().sum()'),
(97, 'spelling = {"umbrela": "umbrella", "umbrellas": "umbrella", "chhata": "umbrella",\n            "mobile": "phone", "purse": "bag"}'),
(67, 'things["what"].isin(["umbrella"]).mean()'), (69, 'things[things["room"] == "Udaipur"]'), (70, 'things["remark"].dropna().tolist()'),
(72, 'things.pivot_table(index="what", columns="room", values="number", aggfunc="size")'), (73, 'things.sample(3, random_state=1)'),
(75, 'things.info(buf=open("info.txt", "w"))'), (78, 'things.columns.tolist()'), (80, 'things.sort_values("what").head()'),
(104, 'things = things.sort_values("found", kind="stable")'), (105, 'morning = things[["room", "number", "what", "colour", "bus", "found", "remark"]]'),
(106, 'morning.head()'), (107, 'morning.shape'), (111, 'morning.to_csv("morning.csv", index=False)'), (83, 'things[things["colour"].isna()]'),
(110, 'morning["room"].unique()'), (112, 'morning.tail(3)')]
Path("monday.ipynb").write_text(json.dumps({"nbformat": 4, "nbformat_minor": 5, "metadata": {}, "cells": [
    {"cell_type": "code", "id": f"c{i}", "execution_count": n, "metadata": {}, "outputs": [], "source": code.splitlines(True)} for i, (n, code) in enumerate(cells, 1)]}), encoding="utf-8")
```

</details>

## Sources

- Python documentation: [Modules](https://docs.python.org/3/tutorial/modules.html)
- Python documentation: [`__main__`, the top level of a program](https://docs.python.org/3/library/__main__.html)
- Python documentation: [argparse](https://docs.python.org/3/library/argparse.html)
- Python documentation: [Logging, step by step](https://docs.python.org/3/howto/logging.html)
- Python documentation: [sys.exit](https://docs.python.org/3/library/sys.html#sys.exit)
- uv documentation: [Working on projects](https://docs.astral.sh/uv/guides/projects/)
- uv documentation: [Locking and syncing](https://docs.astral.sh/uv/concepts/projects/sync/)
- IPython documentation: [Built-in magic commands](https://ipython.readthedocs.io/en/stable/interactive/magics.html)
- Microsoft Learn: [Use Fabric notebooks](https://learn.microsoft.com/en-us/fabric/data-engineering/how-to-use-notebook)
- Microsoft Learn: [Notebook task for jobs in Azure Databricks](https://learn.microsoft.com/en-us/azure/databricks/jobs/notebook)
- marimo documentation: [Running cells](https://docs.marimo.io/guides/reactivity/)
