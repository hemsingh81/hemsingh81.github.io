---
title: Bread for the wrong morning
kind: python
topic: Data
level: Medium
minutes: 25
read: py-night
summary: Geeta's bakery gets its list at half past two at night, from a program that nobody watches. On Friday, she baked the bread for Thursday. Repair the clock and the list, and build the program that notices silence.
---

## Story

Geeta has a bakery. In the evening, the shops and the schools send their orders for the next morning. At half past two at night, a program in Azure adds them up, and a list comes out of the printer: so many rolls, so many loaves. Then the oven is switched on. On Friday, Geeta baked 400 sweet rolls for a school that had ordered them for Thursday. On Saturday, everything stood on the list twice, and the van couldn't close its doors. And on Sunday, the printer said nothing at all. Had nobody ordered anything? Or had nobody started the program?

## Your task

The folder `orders` holds one file for each day, for example `orders/2026-08-28.csv`, with `shop`, `bread` and `pieces`. The lists go into the folder `lists`. All the days are given as real dates. Repair or write five functions:

1. `cron_for(hour, minute)`: the cron line that starts a job each day at this time **in India**. The schedule is read in UTC. Write the numbers without a zero in front.
2. `baking_day(now)`: the day for which the program bakes. It's the date in India at the moment `now`.
3. `write_list(day)`: adds up the pieces for each `bread` and writes `lists/<day>.csv` with the columns `bread` and `pieces`. You can run it as often as you like, and it always shows what's in the orders now. Also when nobody has ordered anything, there's a list. It just has no rows. No other file stays behind in `lists`.
4. `look(day)`: gives back `""` if the list is there and has as many pieces as the orders. If not, it gives back a sentence, and the day stands in it.
5. `catch_up(days)`: writes the lists that are missing, and gives back their days. It doesn't touch the lists that are there.

## Setup

```python
from pathlib import Path
import numpy as np
import pandas as pd
import tzdata

rng = np.random.default_rng(230)
Path("orders").mkdir()
Path("lists").mkdir()
SHOPS = ["School by the river", "Hotel", "Station", "Raju's shop", "Hospital", "Tea stall", "Hostel"]
BREAD = ["sweet roll", "white loaf", "brown loaf", "bun", "rusk"]
for day in ["2026-08-26", "2026-08-27", "2026-08-28", "2026-08-29", "2026-08-30"]:
    rows = [(s, b, int(rng.integers(1, 30)) * 5) for s in SHOPS for b in BREAD if rng.random() < 0.6]
    if day == "2026-08-27":
        rows = [r for r in rows if r[:2] != ("School by the river", "sweet roll")] + [("School by the river", "sweet roll", 400)]
    if day == "2026-08-30":
        rows = []
    pd.DataFrame(rows, columns=["shop", "bread", "pieces"]).to_csv(f"orders/{day}.csv", index=False)
```

## Starter

```python
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd

INDIA = ZoneInfo("Asia/Kolkata")

def cron_for(hour, minute):
    # this is the time in India, but the schedule is read in UTC
    return f"{minute} {hour} * * *"

def baking_day(now):
    # the date on the clock of the computer
    return now.date()

def write_list(day):
    orders = pd.read_csv(f"orders/{day}.csv")
    total = orders.groupby("bread", as_index=False)["pieces"].sum()
    target = Path(f"lists/{day}.csv")
    total.to_csv(target, mode="a", header=not target.exists(), index=False)

def look(day):
    # no message, so all is well?
    return ""

def catch_up(days):
    for day in days:
        write_list(day)
    return days

print(cron_for(2, 30))
print(baking_day(datetime(2026, 8, 27, 21, 0, tzinfo=timezone.utc)))
write_list(date(2026, 8, 28))
write_list(date(2026, 8, 28))
print(pd.read_csv("lists/2026-08-28.csv").to_string(index=False))
```

## Check

```python
from datetime import date as _date, datetime as _dt, timezone as _tz, timedelta as _td
from pathlib import Path as _P
import pandas as _pd

def _clean():
    for f in _P("lists").iterdir():
        f.unlink()

def _cron(line):
    return [int(x) if x.isdigit() else x for x in str(line).split()]

def _want(day):
    o = _pd.read_csv(f"orders/{day}.csv")
    return {k: int(v) for k, v in o.groupby("bread")["pieces"].sum().items()}

def _got(day):
    f = _P(f"lists/{day}.csv")
    ok(f.exists(), f"There's no list for {day}.")
    t = _pd.read_csv(f)
    equal(sorted(t.columns), ["bread", "pieces"], "The columns are different.")
    equal(int(t["bread"].duplicated().sum()), 0, "A kind of bread stands on the list more than once.")
    return {k: int(v) for k, v in zip(t["bread"], t["pieces"])}

@test("cron_for starts the job at the right time in India")
def _():
    equal(_cron(cron_for(2, 30)), [0, 21, "*", "*", "*"], "02:30 in India is 21:00 UTC.")
    equal(_cron(cron_for(6, 0)), [30, 0, "*", "*", "*"], "06:00 in India is 00:30 UTC.")
    equal(_cron(cron_for(23, 15)), [45, 17, "*", "*", "*"], "23:15 in India is 17:45 UTC.")

@test("baking_day is the date in India")
def _():
    equal(baking_day(_dt(2026, 8, 27, 21, 0, tzinfo=_tz.utc)), _date(2026, 8, 28), "At half past two at night in India, it's already Friday there.")
    equal(baking_day(_dt(2026, 8, 27, 12, 0, tzinfo=_tz.utc)), _date(2026, 8, 27), "In the afternoon, both clocks have the same date.")
    equal(baking_day(_dt(2026, 8, 27, 18, 29, tzinfo=_tz.utc)), _date(2026, 8, 27), "One minute before midnight in India.")
    body = source.split("def baking_day")[1].split("\ndef ")[0]
    ok("INDIA" in body or "Kolkata" in body, "Whose clock is it? On a computer in another country, this gives another day. Say it in the code.")

@test("write_list gives the same result when it runs twice")
def _():
    _clean(); d = _date(2026, 8, 28)
    write_list(d); equal(_got(d), _want(d))
    write_list(d); equal(_got(d), _want(d), "After the second run, the list is different.")
    equal([f.name for f in _P("lists").iterdir()], ["2026-08-28.csv"], "There's another file in the folder.")

@test("An order that comes late is on the list after the next run")
def _():
    _clean(); d = _date(2026, 8, 29); f = _P(f"orders/{d}.csv"); old = f.read_text()
    try:
        write_list(d)
        f.write_text(old + "Hotel,birthday cake,1\n")
        write_list(d)
        equal(_got(d).get("birthday cake"), 1, "The hotel has ordered a birthday cake, but it isn't on the list.")
    finally:
        f.write_text(old)

@test("look says something when the list is missing or wrong")
def _():
    _clean(); d = _date(2026, 8, 28)
    said = look(d)
    ok(isinstance(said, str) and "2026-08-28" in said, "The list is missing, but look doesn't say so with the day.")
    write_list(d); equal(look(d), "", "The list is there and right, so look should give back an empty text.")
    t = _pd.read_csv(f"lists/{d}.csv"); t.iloc[:-1].to_csv(f"lists/{d}.csv", index=False)
    ok("2026-08-28" in str(look(d)), "One kind of bread is missing on the list, and look hasn't noticed it.")
    t.loc[0, "pieces"] += 5; t.to_csv(f"lists/{d}.csv", index=False)
    ok("2026-08-28" in str(look(d)), "All kinds of bread are there, but one number is wrong, and look hasn't noticed it.")

@test("An empty day isn't a missing day")
def _():
    _clean(); d = _date(2026, 8, 30)
    ok(look(d) != "", "The list for the empty day isn't there yet, so look should say so.")
    write_list(d)
    ok(_P(f"lists/{d}.csv").exists(), "Nobody has ordered anything, but the list should be there.")
    equal(look(d), "", "Nobody has ordered anything, and the list says so. That's all right.")

@test("catch_up fetches only what's missing")
def _():
    _clean(); days = [_date(2026, 8, 26) + _td(days=n) for n in range(4)]
    write_list(days[1]); f = _P(f"lists/{days[1]}.csv"); before = f.stat().st_mtime_ns
    equal(list(catch_up(days)), [days[0], days[2], days[3]], "It should give back the days that were missing.")
    equal(f.stat().st_mtime_ns, before, "The list that was there already has been written again.")
    for d in days: equal(_got(d), _want(d), f"The list for {d} isn't right.")
    equal(list(catch_up(days)), [], "Now nothing is missing any more.")
```

## Hint 1

For `cron_for`, make a moment in India and let Python do the maths: `datetime(2026, 8, 28, hour, minute, tzinfo=INDIA).astimezone(timezone.utc)`. Then take `minute` and `hour` from it. The minute comes first in a cron line. `astimezone` also helps in `baking_day`.

## Hint 2

In `write_list`, leave out `mode="a"` and the `header`. Write into `Path(f"lists/{day}.part")` first, and then use `.replace(target)`. After that, the `.part` file is gone.

## Hint 3

`look` needs two questions: does the file exist, and is the sum of `pieces` the same as in the orders? With no rows at all, both sums are 0, and that's fine. `catch_up` first makes the list of the days whose file doesn't exist, then it writes them, then it gives them back.

## Solution

```python
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd

INDIA = ZoneInfo("Asia/Kolkata")

def cron_for(hour, minute):
    moment = datetime(2026, 8, 28, hour, minute, tzinfo=INDIA).astimezone(timezone.utc)
    return f"{moment.minute} {moment.hour} * * *"

def baking_day(now):
    return now.astimezone(INDIA).date()

def write_list(day):
    orders = pd.read_csv(f"orders/{day}.csv")
    total = orders.groupby("bread", as_index=False)["pieces"].sum()
    beside = Path(f"lists/{day}.part")
    total.to_csv(beside, index=False)
    beside.replace(f"lists/{day}.csv")

def look(day):
    target = Path(f"lists/{day}.csv")
    if not target.exists():
        return f"There's no list for {day}."
    listed = pd.read_csv(target)["pieces"].sum()
    ordered = pd.read_csv(f"orders/{day}.csv")["pieces"].sum()
    if listed != ordered:
        return f"The list for {day} has {listed} pieces, but {ordered} are ordered."
    return ""

def catch_up(days):
    missing = [day for day in days if not Path(f"lists/{day}.csv").exists()]
    for day in missing:
        write_list(day)
    return missing

print(cron_for(2, 30))
print(baking_day(datetime(2026, 8, 27, 21, 0, tzinfo=timezone.utc)))
week = [date(2026, 8, 26) + timedelta(days=n) for n in range(5)]
print([str(day) for day in catch_up(week)])
print([look(day) for day in week])
```

## Why it works

- The schedule and the program have the same clock now, the one on the wall of the bakery. `astimezone` shows the same moment there.
- India has the same distance to UTC all year. In a country that changes its clocks in summer, a fixed line in UTC would be one hour wrong for half of the year.
- `write_list` never adds anything. It always writes the whole day, so a second run also brings in the orders that came late.
- `look` compares the list with the orders, and not with the feeling that everything's fine. An empty day has a list with no rows, and that's an answer, too.

And the 400 sweet rolls on Friday? Geeta put them into a basket in front of the school, with a sign: *Ordered for yesterday*. At ten, the basket was empty. On Monday, the school ordered 400 sweet rolls. "But one day too late again, please."

## Try next

1. The oven needs an hour. Let `look` run at two different times: when is a missing list still normal, and when isn't it?
2. Add a line `made_at` to the list. Which test breaks, and is the test wrong, or the idea?
3. Write `cron_for` for a bakery in Paris. Which question do you have to ask Geeta first?
