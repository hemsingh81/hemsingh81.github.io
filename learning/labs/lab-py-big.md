---
title: A red light for the school
kind: python
topic: Data
level: Medium
minutes: 25
read: py-big
summary: A camera beside the road has written down every vehicle in front of the school. The program that reads it is right, but far too slow. Make it fast, and don't change a single answer.
---

## Story

Usha stands in the road every morning and stops the trucks, so that the children can cross. She'd like to have a red light there. The town says: "Show us that you need one." So they've put a camera beside the road, and it has written down every vehicle for weeks. Babu has written a program for her. It's right, but on his old computer, the question about the owners takes many minutes. The meeting begins in half an hour, and Usha has five more questions.

## Your task

There are two tables. `passes` has one row for each vehicle: `plate`, `minute` (minutes since midnight, so 470 is ten to eight) and `speed`. `owners` says for some of the plates whose vehicle it is: `plate`, `owner`.

Babu's three functions are right, but slow. Write a fast version of each one. The result must stay the same:

1. `too_fast(passes)`: how many vehicles were faster than 30?
2. `per_hour(passes)`: a dictionary with the number of vehicles for each hour, for example `{7: 812, 8: 640}`.
3. `per_owner(passes, owners)`: a dictionary with the number of passes for each owner. Plates that nobody knows are left out.

Use no loop and no `apply` in these functions, only whole columns and `merge`. The check compares your functions with Babu's on a small piece. Then it runs yours with 300,000 vehicles.

## Setup

```python
import numpy as np
import pandas as pd

rng = np.random.default_rng(750)
n = 300_000
plates = np.array([f"RJ-{i:04}" for i in range(4_000)])
owner = np.array(["parents", "school bus", "brick works", "milk van", "town"])
who = np.where(np.arange(4_000) < 2_600, 0, rng.integers(1, 5, 4_000))
minute = np.where(rng.random(n) < 0.45, rng.normal(472, 9, n), rng.integers(300, 1_320, n)).astype(int)
morning = (minute > 455) & (minute < 485)
plate = np.where(morning & (rng.random(n) < 0.7), rng.integers(0, 2_600, n), rng.integers(0, 4_000, n))
pd.DataFrame({"plate": plates[plate], "minute": minute, "speed": rng.normal(27, 6, n).round().astype(int)}).to_csv("passes.csv", index=False)
known = np.sort(rng.choice(4_000, 3_500, replace=False))
pd.DataFrame({"plate": plates[known], "owner": owner[who[known]]}).to_csv("owners.csv", index=False)
```

## Starter

```python
import pandas as pd

passes = pd.read_csv("passes.csv")
owners = pd.read_csv("owners.csv")

def too_fast(passes):
    count = 0
    for _, row in passes.iterrows():
        if row["speed"] > 30:
            count = count + 1
    return count

def per_hour(passes):
    result = {}
    for _, row in passes.iterrows():
        hour = row["minute"] // 60
        result[hour] = result.get(hour, 0) + 1
    return result

def per_owner(passes, owners):
    result = {}
    for _, row in passes.iterrows():
        hits = owners[owners["plate"] == row["plate"]]
        if len(hits) > 0:
            owner = hits["owner"].iloc[0]
            result[owner] = result.get(owner, 0) + 1
    return result

small = passes.head(500)
print(too_fast(small))
print(per_hour(small))
print(per_owner(small, owners))
```

## Check

```python
import ast as _ast
from time import perf_counter as _clock

_small, _all = passes.iloc[1000:1400], passes
_known = dict(zip(owners["plate"], owners["owner"]))

def _count(values):
    result = {}
    for v in values:
        result[v] = result.get(v, 0) + 1
    return result

def _plain(d):
    return {k: int(v) for k, v in dict(d).items()}

def _loops(name):
    """What the task doesn't allow: loops, and methods that are loops inside."""
    for f in _ast.walk(_ast.parse(source)):
        if isinstance(f, _ast.FunctionDef) and f.name == name:
            for x in _ast.walk(f):
                if isinstance(x, (_ast.For, _ast.While, _ast.comprehension)):
                    return "a loop"
                if isinstance(x, _ast.Attribute) and x.attr in ("apply", "iterrows", "itertuples"):
                    return x.attr
    return ""

def _fast(name, call, right, limit=1.5):
    ok(not _loops(name), f"There's still {_loops(name)} in {name}. Can you calculate with the whole column?")
    start = _clock()
    call(_all.head(3_000))
    guess = (_clock() - start) * 100
    ok(guess < 30, f"{name} still takes about {guess:.0f} seconds for all the vehicles. Is there a loop over the rows?")
    start = _clock()
    result = call(_all)
    seconds = _clock() - start
    ok(seconds < limit, f"{name} needs {seconds:.1f} seconds for all the vehicles. Does it go through the rows one by one?")
    equal(right(result), True, f"{name} is fast, but the answer for all the vehicles is wrong.")

@test("too_fast gives the same answer as before")
def _():
    equal(int(too_fast(_small)), sum(s > 30 for s in _small["speed"]))

@test("per_hour gives the same answer as before")
def _():
    result = per_hour(_small)
    ok(isinstance(result, dict), "It should give back a dictionary. Series have to_dict() for that.")
    equal(_plain(result), _count(m // 60 for m in _small["minute"]))

@test("per_owner gives the same answer as before")
def _():
    result = per_owner(_small, owners)
    ok(isinstance(result, dict), "It should give back a dictionary. Series have to_dict() for that.")
    equal(_plain(result), _count(_known[p] for p in _small["plate"] if p in _known))

@test("too_fast is fast with 300,000 vehicles")
def _():
    _fast("too_fast", too_fast, lambda r: int(r) == sum(s > 30 for s in _all["speed"]))

@test("per_hour is fast with 300,000 vehicles")
def _():
    _fast("per_hour", per_hour, lambda r: _plain(r) == _count(m // 60 for m in _all["minute"]))

@test("per_owner is fast with 300,000 vehicles")
def _():
    _fast("per_owner", lambda t: per_owner(t, owners), lambda r: _plain(r) == _count(_known[p] for p in _all["plate"] if p in _known))

@test("The tables stay as they were")
def _():
    equal(list(passes.columns), ["plate", "minute", "speed"], "Don't add a column to passes.")
    equal(list(owners.columns), ["plate", "owner"], "Don't add a column to owners.")
```

## Hint 1

`passes["speed"] > 30` gives you `True` or `False` for each vehicle. `True` counts as 1, so you can add them up with `sum()`.

## Hint 2

`//` also works with a whole column. After that, you want to know how often each value is there. For this, chapter 3 had `value_counts()`. And `to_dict()` makes a dictionary out of the result.

## Hint 3

For the owners, search the table only once, with a `merge` on `plate`. Which `how` leaves out the plates that nobody knows? Then count the column `owner`, as before.

## Solution

```python
import pandas as pd

passes = pd.read_csv("passes.csv")
owners = pd.read_csv("owners.csv")

def too_fast(passes):
    return int((passes["speed"] > 30).sum())

def per_hour(passes):
    return (passes["minute"] // 60).value_counts().to_dict()

def per_owner(passes, owners):
    known = passes.merge(owners, on="plate", how="inner", validate="many_to_one")
    return known["owner"].value_counts().to_dict()

print(too_fast(passes))
print(per_hour(passes))
print(per_owner(passes, owners))

morning = passes[passes["minute"].between(460, 480)]
print(per_owner(morning, owners))
```

## Why it works

- `too_fast` and `per_hour` calculate with whole columns. pandas looks at the type once, and not 300,000 times.
- `per_owner` was the slowest one, because it searched the table of the owners again for each vehicle. The `merge` puts the owners into drawers once, and then each plate opens only one drawer.
- `how="inner"` keeps only the plates that are in both tables. `validate="many_to_one"` stops the program if a plate has two owners. Without it, some vehicles would be counted twice.
- The check compares your functions with a slow and simple count. That's a good use for an old, slow program.

In the meeting, Usha has an answer to every question before it's finished. How many are too fast? Which hour is the worst? Then somebody from the town asks who drives past a school at ten to eight. It must be the trucks. Usha has the last line of the solution on her screen. It isn't the trucks. Nine out of ten are the parents, who are bringing their children to school. Three people in the room look at their shoes. The red light is there three weeks later. Usha still stands beside it, with her sign. "The light doesn't wave back," she says.

## Try next

1. Use `perf_counter` to measure Babu's `per_owner` with 500 and with 1,000 vehicles. How long would it take for all of them?
2. Save `passes` as a Parquet file. How much smaller is it, and which column needs the most space?
3. Answer the question about the parents with DuckDB, directly from the two CSV files.
