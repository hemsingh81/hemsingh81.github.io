---
title: The toy library and the late train
kind: python
topic: Data
level: Medium
minutes: 25
read: py-dates
summary: Read dates from three sources, and don't guess. A program says that Babu has had the wooden train since January, but on that day, the train was still a piece of wood.
---

## Story

Asha has a cupboard full of toys, and the whole street may borrow them. After fourteen days, a toy should come back. She writes the loans down in three ways: on paper when she's at home, on her phone when she isn't, and at night people fill in a form. Today is 15 August 2026, and her program says: *Babu has had the wooden train since 8 January.* So she calls him, and she's not very friendly. Babu is quiet for a moment. "Asha," he says, "I helped you to paint this train. In July."

## Your task

The file is called `loans.csv`. Open "How the files are made" to see it. `paper` has the day first. `phone` has the month first. `form` writes the time in UTC. One field isn't a date at all.

1. `to_day(t)` gives back a copy of the table with a new column `day`: a real date without a clock time, on the Indian calendar. What doesn't fit its source stays empty.
2. `late(t, today)` gives back a list of names: everybody who's had a toy for more than 14 days.
3. `piles(t, today)` counts three piles: a dictionary with `late`, `fine` and `ask`.
4. `reminder(t, name)` gives back a sentence like this one: *Dear Geeta, the kite has been with you since 13 July 2026.*

## Setup

```python
import tzdata

loans = '''name,toy,source,lent
Babu,wooden train,paper,01/08/2026
Geeta,kite,paper,13/07/2026
Raju,drum,phone,08/03/2026
Lata,puzzle,phone,07/20/2026
Usha,yellow boat,form,2026-07-31T20:15Z
Radha,doll,form,2026-07-30T10:00Z
Sonu,spinning top,paper,last week
Shyam,chess,phone,08/12/2026
'''
with open("loans.csv", "w", encoding="utf-8") as f:
    f.write(loans)
```

## Starter

```python
import pandas as pd

def to_day(t):
    new = t.copy()
    new["day"] = pd.to_datetime(t["lent"], format="mixed", errors="coerce", utc=True).dt.tz_localize(None)
    return new

def days_out(t, today):
    return (pd.Timestamp(today) - to_day(t)["day"]).dt.days

def late(t, today):
    return t.loc[days_out(t, today) > 14, "name"].tolist()

def piles(t, today):
    n = len(late(t, today))
    return {"late": n, "fine": len(t) - n, "ask": 0}

def reminder(t, name):
    row = to_day(t)[t["name"] == name].iloc[0]
    return f"Dear {name}, the {row['toy']} has been with you since {row['day']}."

loans = pd.read_csv("loans.csv")
print(to_day(loans))
print("late:", late(loans, "2026-08-15"))
print(piles(loans, "2026-08-15"))
print(reminder(loans, "Babu"))
```

## Check

```python
import pandas as pd

def day_of(name):
    t = to_day(pd.read_csv("loans.csv"))
    return str(t.loc[t["name"] == name, "day"].iloc[0])

@test("On paper, the day stands first")
def _():
    equal(day_of("Babu"), "2026-08-01 00:00:00", "Babu's day is wrong.")
    equal(day_of("Geeta"), "2026-07-13 00:00:00", "Geeta's day is wrong.")

@test("On the phone, the month stands first")
def _():
    equal(day_of("Raju"), "2026-08-03 00:00:00", "Raju's day is wrong.")
    equal(day_of("Shyam"), "2026-08-12 00:00:00", "Shyam's day is wrong.")

@test("The form becomes an Indian day, without a clock time")
def _():
    equal(day_of("Usha"), "2026-08-01 00:00:00", "Usha filled in the form at a quarter to two at night in India.")
    equal(day_of("Radha"), "2026-07-30 00:00:00", "Radha's day is wrong.")

@test("A date that doesn't fit isn't turned round")
def _():
    t = pd.DataFrame([{"name": "Asha", "toy": "bus", "source": "paper", "lent": "08/13/2026"},
                      {"name": "Asha", "toy": "ball", "source": "phone", "lent": "13/08/2026"},
                      {"name": "Asha", "toy": "kite", "source": "form", "lent": "2026-08-13T10:00Z"},
                      {"name": "Asha", "toy": "boat", "source": "form", "lent": "last night"}])
    equal(int(to_day(t)["day"].isna().sum()), 3, "Three texts don't fit their source, so all three have to stay empty. The number of empty days is wrong.")

@test("Three people are late, on two different days")
def _():
    t = pd.read_csv("loans.csv")
    equal(late(t, "2026-08-15"), ["Geeta", "Lata", "Radha"], "The list for 15 August is wrong.")
    equal(late(t, "2026-08-16"), ["Babu", "Geeta", "Lata", "Usha", "Radha"], "The list for 16 August is wrong.")

@test("Nobody disappears: there are three piles")
def _():
    p = {k: int(v) for k, v in piles(pd.read_csv("loans.csv"), "2026-08-15").items()}
    equal(p, {"late": 3, "fine": 4, "ask": 1})

@test("The reminder has the month as a word")
def _():
    equal(reminder(pd.read_csv("loans.csv"), "Geeta"), "Dear Geeta, the kite has been with you since 13 July 2026.")
```

## Hint 1

Each source has its own format, so each one is read alone. Put them into a dictionary: `{"paper": "%d/%m/%Y", "phone": "%m/%d/%Y"}`. Go through it with `for`, and make a mask with `new["source"] == source`.

## Hint 2

Write into the new column with `loc`: `new.loc[rows, "day"] = pd.to_datetime(new.loc[rows, "lent"], format=pattern, errors="coerce")`. The rows from `form` need the format `"ISO8601"`. After that come three steps: to Indian time, then the label off, then the clock to midnight.

## Hint 3

The three steps are `.dt.tz_convert("Asia/Kolkata").dt.tz_localize(None).dt.normalize()`. In `piles`, an empty day is neither late nor fine, so count it with `isna()`. In `reminder`, `row["day"].strftime("%d %B %Y")` writes the month as a word. `%d` always gives two digits, so it's 01 August.

## Solution

```python
import pandas as pd

FORMATS = {"paper": "%d/%m/%Y", "phone": "%m/%d/%Y"}

def to_day(t):
    new = t.copy()
    for source, pattern in FORMATS.items():
        rows = new["source"] == source
        new.loc[rows, "day"] = pd.to_datetime(new.loc[rows, "lent"], format=pattern, errors="coerce")
    rows = new["source"] == "form"
    utc = pd.to_datetime(new.loc[rows, "lent"], format="ISO8601", errors="coerce")
    new.loc[rows, "day"] = utc.dt.tz_convert("Asia/Kolkata").dt.tz_localize(None).dt.normalize()
    return new

def days_out(t, today):
    return (pd.Timestamp(today) - to_day(t)["day"]).dt.days

def late(t, today):
    return t.loc[days_out(t, today) > 14, "name"].tolist()

def piles(t, today):
    days = days_out(t, today)
    return {"late": (days > 14).sum(), "fine": (days <= 14).sum(), "ask": days.isna().sum()}

def reminder(t, name):
    row = to_day(t)[t["name"] == name].iloc[0]
    return f"Dear {name}, the {row['toy']} has been with you since {row['day'].strftime('%d %B %Y')}."

loans = pd.read_csv("loans.csv")
print(to_day(loans)[["name", "source", "lent", "day"]])
print("late:", late(loans, "2026-08-15"))
print({pile: int(n) for pile, n in piles(loans, "2026-08-15").items()})
print(reminder(loans, "Babu"))
```

## Why it works

- `01/08/2026` fits both ways of writing. Only the source tells you which one is right, so the format belongs to the source and not to the single field.
- One strict format says no when a date doesn't fit. `mixed` turns it round, and you never hear about it.
- Usha filled in the form on 31 July at 20:15 in UTC. In India it was already 1 August. So her toy isn't late today, it's late tomorrow.
- *Last week* stays empty, and it's counted. Asha asks Sonu herself.

Asha calls Babu again and says sorry. The train may stay for one more night. "Good," says Babu. "It's on its way to the kitchen at the moment."

## Try next

1. Change the limit from 14 to 7 days. How many people are late now?
2. Read the paper with the format of the phone. Which rows become empty, and which one becomes wrong without a word?
3. Add a row for the form with `2026-08-10T18:29Z`, and one with `2026-08-10T18:30Z`. Which day does each of them get?
