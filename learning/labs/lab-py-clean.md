---
title: Eleven players, eight lunches
kind: python
topic: Data
level: Easy
minutes: 25
read: py-clean
summary: Clean two lists of orders, and remove only the rows that are truly double. Babu's cricket team has ordered lunch, the program says that eight are enough, and three players look at the others' plates.
---

## Story

On Sunday, Babu's cricket team has a match, and he orders the lunch. Some players have written their wish on a sheet on the wall. Others have sent it to his phone. And two of them have done both, to be sure. Babu knows about these two, because he's put a note beside them on the sheet: *phone, no. 3*. His program cleans the words, removes the double orders and says: *8 lunches*. It runs without an error. At one o'clock, eleven players sit down. Three of them have no plate. "But I've ordered a samosa!" says one. "So have I," says another. That's just the problem.

## Your task

The files are called `wall.csv` and `phone.csv`. Open "How the files are made" to see them. `WORDS` is right, but one dish isn't in it.

1. `clean(t)` gives back a new table. In `dish`, there are no spaces at the ends and only small letters, and each word comes from `WORDS`. A dish that isn't in `WORDS` becomes empty. The table that came in stays as it was.
2. `to_ask(t)` gives back a list with the dishes that aren't in `WORDS`, in small letters, without spaces at the ends, each one only once.
3. `add_tag(t)` gives back a new table with a column `tag`, for example `"wall 1"` or `"phone 4"`. If a note says `phone, no. 3`, the tag is `"phone 3"`.
4. `lunches(wall, phone)` gives back one table with one row for each order.

## Setup

```python
wall = '''place,number,dish,extra,note
wall,1,samosa ,,
wall,2,Paratha,no onions,"phone, no. 3"
wall,3,dosa,,shirt no. 4
wall,4,parantha,,
wall,5,samosas,,"phone, no. 5"
wall,6,poha,,
wall,7,Idli,with chutney,
'''
phone = '''place,number,dish,extra,note
phone,1,Dosa ,,
phone,2,samosa,,shirt no. 5
phone,3,paratha,no onions,
phone,4,idli,,
phone,5,SAMOSA,,
phone,6, Kichdi,,
'''
for name, rows in [("wall.csv", wall), ("phone.csv", phone)]:
    with open(name, "w", encoding="utf-8") as f:
        f.write(rows)
```

## Starter

```python
import pandas as pd

WORDS = {"samosa": "samosa", "samosas": "samosa", "paratha": "paratha",
         "parantha": "paratha", "dosa": "dosa", "idli": "idli", "poha": "poha"}

# Work here
def clean(t):
    t["dish"] = t["dish"].str.strip().str.lower().replace(WORDS)
    return t

def to_ask(t):
    return []

def add_tag(t):
    new = t.copy()
    new["tag"] = new["place"] + " " + new["number"]
    return new

def lunches(wall, phone):
    both = clean(pd.concat([wall, phone]))
    return both.drop_duplicates(subset=["dish", "extra"])

wall = pd.read_csv("wall.csv", dtype=str)
phone = pd.read_csv("phone.csv", dtype=str)

print(lunches(wall, phone))
print(len(lunches(wall, phone)), "lunches")
print("Ask about:", to_ask(phone))
```

## Check

```python
def orders():
    return pd.read_csv("wall.csv", dtype=str), pd.read_csv("phone.csv", dtype=str)

@test("The dishes on the wall are clean")
def _():
    equal(clean(orders()[0])["dish"].tolist(),
          ["samosa", "paratha", "dosa", "paratha", "samosa", "poha", "idli"])

@test("A dish that nobody knows is empty")
def _():
    d = clean(orders()[1])["dish"]
    equal(int(d.isna().sum()), 1, "The number of empty dishes on the phone is wrong. map leaves an unknown word empty, replace doesn't.")

@test("The table that came in stays as it was")
def _():
    w = orders()[0]
    n = clean(w)
    ok(n is not w, "You've given back the same table. Make a copy first.")
    equal(w["dish"].tolist()[1], "Paratha", "clean has changed the table that came in.")

@test("Only the unknown dish is on the list of questions")
def _():
    w, p = orders()
    equal(list(to_ask(p)), ["kichdi"], "The questions about the phone are wrong.")
    equal(list(to_ask(w)), [], "Every dish on the wall is known.")
    t = pd.DataFrame({"dish": ["Pulao ", "pulao", "dosa"]})
    equal(list(to_ask(t)), ["pulao"], "Each unknown dish should be there only once.")

@test("Two orders on the wall have the tag of the phone")
def _():
    w, p = orders()
    equal(add_tag(w)["tag"].tolist(),
          ["wall 1", "phone 3", "wall 3", "wall 4", "phone 5", "wall 6", "wall 7"],
          "The tags of the wall are wrong. The number of a shirt isn't the number of an order.")
    equal(add_tag(p)["tag"].tolist(), ["phone " + str(n) for n in range(1, 7)], "The tags of the phone are wrong.")

@test("Eleven players get eleven lunches")
def _():
    l = lunches(*orders())
    equal(len(l), 11, "The number of lunches is wrong.")
    equal(int((l["dish"] == "samosa").sum()), 3, "The number of samosas is wrong.")

@test("Two players may want the same dish")
def _():
    w = pd.DataFrame({"place": ["wall"] * 3, "number": ["1", "2", "3"], "dish": ["dosa", "Dosa", "dosa"],
                      "extra": [None] * 3, "note": [None, None, "phone, no. 12"]})
    p = pd.DataFrame({"place": ["phone"], "number": ["12"], "dish": ["dosa"], "extra": [None], "note": [None]})
    equal(len(lunches(w, p)), 3, "Three different players have ordered a dosa here.")
```

## Hint 1

Begin with `new = t.copy()`, and change only `new`. Then look at the difference between `replace(WORDS)` and `map(WORDS)`. One of them leaves an unknown word as it is. The other one makes it empty.

## Hint 2

For `to_ask`, clean the text first, but without `map`: `words = t["dish"].str.strip().str.lower()`. The unknown ones are `words[~words.isin(list(WORDS))]`. With `unique().tolist()`, each one comes only once.

## Hint 3

For the tag, take the number out of the note: `t["note"].str.extract(r"phone, no\. (\d+)", expand=False)`. Where it isn't empty, write a new tag with `loc`. In `lunches`, put the two tables together. With `ignore_index=True`, each row gets its own label. Then add the tag, and remove the double rows only by `tag`.

## Solution

```python
import pandas as pd

WORDS = {"samosa": "samosa", "samosas": "samosa", "paratha": "paratha",
         "parantha": "paratha", "dosa": "dosa", "idli": "idli", "poha": "poha"}

def small(column):
    return column.str.strip().str.lower()

def clean(t):
    new = t.copy()
    new["dish"] = small(t["dish"]).map(WORDS)
    return new

def to_ask(t):
    words = small(t["dish"])
    return words[~words.isin(list(WORDS))].unique().tolist()

def add_tag(t):
    new = t.copy()
    new["tag"] = new["place"] + " " + new["number"]
    order = new["note"].str.extract(r"phone, no\. (\d+)", expand=False)
    new.loc[order.notna(), "tag"] = "phone " + order[order.notna()]
    return new

def lunches(wall, phone):
    both = pd.concat([wall, phone], ignore_index=True)
    return add_tag(clean(both)).drop_duplicates(subset="tag")

wall = pd.read_csv("wall.csv", dtype=str)
phone = pd.read_csv("phone.csv", dtype=str)

table = lunches(wall, phone)
print(table[["tag", "dish", "extra"]])
print(len(wall) + len(phone), "orders,", len(table), "lunches")
print("Ask about:", to_ask(phone))
```

## Why it works

- Two players who want a samosa are two hungry players. `dish` and `extra` say what's on the plate, but not who it's for. Only the tag says that two rows are the same order.
- 13 rows and two notes: so it has to be 11. If you know this number before, you see at once that 8 is wrong.
- `replace` lets an unknown word through without telling you. `map` makes it empty, so you can count it and ask.
- The pattern begins with `phone, no.`. With only `no\. (\d+)`, the numbers of the shirts would also become tags.
- Without `ignore_index=True`, the labels 0 to 5 are there twice. With a mask, that goes well here. But `loc[0]` would give you two rows.

And *kichdi*? Babu calls the player. "Khichdi, with two h," he says. "And please a large one."

## Try next

1. Put `"kichdi": "khichdi"` into `WORDS`. What does `to_ask` say now?
2. Write a line that Babu can read to the kitchen: how many of each dish? `value_counts(dropna=False)` helps.
3. Remove one of the two notes on the wall. How many lunches are there now, and how would Babu notice it?
