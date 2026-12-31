---
title: The dance school and the last costume
kind: python
topic: Data
level: Medium
minutes: 25
read: py-program
summary: Turn a few notebook cells into a small program that somebody else can start. Geeta's costume list was right on Monday and wrong on Tuesday. Tonight, one file is missing, and the tailor closes in an hour.
---

## Story

Geeta teaches dancing. Three classes send her a small file each evening: which costumes they need the next day. Her nephew has written the program in a notebook. Each evening, he wrote the new day into the code by hand. On Tuesday, he pressed the button twice, and the tailor brought 30 skirts for 15 children. Today is Wednesday. The drummers have forgotten their file, and the program stops with an error. The nephew is back at school. The tailor closes in one hour, and Geeta has to start it herself.

## Your task

The files are in folders, one for each day, for example `2026-08-04/singers.csv`. Open "How the files are made" to see them. On Wednesday, 5 August, the file of the drummers is missing.

1. `read_day(day)` gives back two things: one table with all the rows of this day, with a column `class`, and a list of the classes without a file. It gives the same answer each time you call it.
2. `clean(costumes)` gives back a table with small letters and no spaces at the edges in `costume`. The table that it gets stays as it was.
3. `totals(costumes)` gives back a dictionary: how many of each costume.
4. `main(day)` prints the totals. If a class is missing, it prints a line with `WARNING` and the name of the class. Use `print` for this line. It gives back 0 if all is well, and 1 if something is missing.
5. When somebody only imports the file, nothing is printed.

## Setup

```python
import os
files = {
    "2026-08-03/dancers.csv": "costume,count\nskirt,12\nbells,24\n",
    "2026-08-03/singers.csv": "costume,count\nshawl,8\n",
    "2026-08-03/drummers.csv": "costume,count\nshirt,5\nturban,5\n",
    "2026-08-04/dancers.csv": "costume,count\nSkirt ,12\nbells,24\n",
    "2026-08-04/singers.csv": "costume,count\nshawl,8\nskirt,3\n",
    "2026-08-04/drummers.csv": "costume,count\nTurban,6\n",
    "2026-08-05/dancers.csv": "costume,count\nskirt,10\n",
    "2026-08-05/singers.csv": "costume,count\n shawl,9\n",
}
for name, text in files.items():
    os.makedirs(os.path.dirname(name), exist_ok=True)
    with open(name, "w", encoding="utf-8") as f:
        f.write(text)
```

## Starter

```python
import pandas as pd

CLASSES = ["dancers", "singers", "drummers"]
tables = []

def read_day(day):
    for name in CLASSES:
        table = pd.read_csv(f"2026-08-03/{name}.csv")
        table["class"] = name
        tables.append(table)
    return pd.concat(tables, ignore_index=True), []

def clean(costumes):
    costumes["costume"] = costumes["costume"].str.strip().str.lower()
    return costumes

def totals(costumes):
    # Work here
    return {}

def main(day):
    costumes, missing = read_day(day)
    print(totals(clean(costumes)))

main("2026-08-04")
```

## Check

```python
import contextlib, io, runpy

@test("The day comes from outside")
def _():
    t, missing = read_day("2026-08-04")
    equal(int(t.loc[t["class"] == "singers", "count"].sum()), 11, "On 4 August, the singers need 8 shawls and 3 skirts.")
    ok("class" in t.columns and missing == [], "On 4 August, no class is missing.")

@test("The second call gives the same as the first one")
def _():
    a, b = read_day("2026-08-04")[0], read_day("2026-08-04")[0]
    equal(len(a), 5, "The first call has the wrong number of rows.")
    equal(len(b), 5, "The second call has the wrong number of rows.")

@test("A class without a file is named, and the others are there")
def _():
    t, missing = read_day("2026-08-05")
    equal(list(missing), ["drummers"])
    equal(sorted(t["class"].tolist()), ["dancers", "singers"])

@test("clean doesn't change the table that it gets")
def _():
    before = pd.DataFrame({"costume": ["Skirt "], "count": [1]})
    after = clean(before)
    equal(after["costume"].tolist(), ["skirt"])
    equal(before["costume"].tolist(), ["Skirt "], "The table outside has changed.")

@test("The totals are right")
def _():
    t = totals(clean(read_day("2026-08-04")[0]))
    equal({k: int(v) for k, v in t.items()}, {"skirt": 15, "bells": 24, "shawl": 8, "turban": 6})

@test("main says what's missing, and gives back 1")
def _():
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        bad, good = main("2026-08-05"), main("2026-08-04")
    equal([bad, good], [1, 0], "main gives back the wrong numbers.")
    lines = [l for l in out.getvalue().splitlines() if "WARNING" in l]
    ok(len(lines) == 1 and "drummers" in lines[0], "There should be exactly one line with WARNING, and it names the drummers.")

@test("An import prints nothing")
def _():
    with open("costumes.py", "w", encoding="utf-8") as f:
        f.write(source)
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        runpy.run_path("costumes.py", run_name="costumes")
    equal(out.getvalue(), "", "The file prints something when it's only imported.")
```

## Hint 1

Where is `tables = []`? Outside, it's made only once, and each call adds more to it. Move it into the function. And look at the name of the folder in `read_csv`.

## Hint 2

Put `read_csv` into a `try`. With `except FileNotFoundError:`, add the name to a list `missing`, and write `continue`. In `clean`, use `costumes.assign(costume=...)`. It gives back a new table.

## Hint 3

For the totals: `costumes.groupby("costume")["count"].sum().to_dict()`. At the end of the file, put the call under `if __name__ == "__main__":`.

## Solution

```python
import pandas as pd

CLASSES = ["dancers", "singers", "drummers"]

def read_day(day):
    tables, missing = [], []
    for name in CLASSES:
        try:
            table = pd.read_csv(f"{day}/{name}.csv")
        except FileNotFoundError:
            missing.append(name)
            continue
        tables.append(table.assign(**{"class": name}))
    return pd.concat(tables, ignore_index=True), missing

def clean(costumes):
    return costumes.assign(costume=costumes["costume"].str.strip().str.lower())

def totals(costumes):
    return costumes.groupby("costume")["count"].sum().to_dict()

def main(day):
    costumes, missing = read_day(day)
    for name in missing:
        print("WARNING no file from the", name)
    print(day, totals(clean(costumes)))
    return 1 if missing else 0

if __name__ == "__main__":
    main("2026-08-05")
```

## Why it works

- `tables` is made inside the function, so each call begins from nothing. That's why the second call gives the same.
- `assign` gives back a new table. Nobody who calls `clean` gets a surprise in the table that they still need.
- `class` is a word of Python itself, so `assign(class=name)` isn't allowed. The two stars put a dictionary in its place. `table["class"] = name` is fine, too, because this table was made a moment before.
- `except FileNotFoundError` catches only this one problem. A broken file still stops the program.
- The last two lines run only when somebody starts the file. The check imports it, and it stays silent.

Geeta starts the program. It says: *WARNING no file from the drummers.* She calls them. "We don't need any costumes," says the oldest one. "We stand in the dark." She lets the tailor sew six turbans anyway. They're orange, and you can see them in the dark.

## Try next

1. Let the program read the day with `argparse`, and use today if there's none.
2. What happens if all three files are missing? Is that good?
3. Write the warnings with `logging` in place of `print`. Which check do you have to change, and why?
