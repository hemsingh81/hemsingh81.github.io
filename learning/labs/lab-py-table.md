---
title: The shoe box from the choir
kind: python
topic: Data
level: Easy
minutes: 25
read: py-table
summary: Ask a table with empty fields. A small choir gives its first concert, the program says that nobody has to be called, and Babu comes with his whole cricket team.
---

## Story

Radha sings in a small choir. On Sunday, they give their first concert, in a garage. Everybody who wants to come has put a piece of paper into a shoe box, and Radha has typed all of them into a table. Her program says: *18 chairs, nobody to call.* Eighteen chairs fit exactly into the garage. Radha is happy. Then she meets Babu at the bus stop. "We're looking forward to it," he says. "The whole cricket team!" Babu is in the table. But the program has never said a word about him.

## Your task

The file is called `seats.csv`. Open "How the files are made" to see it. Two people haven't written how many seats they need. Three haven't written where they want to sit.

1. `read_seats(name)` gives back a table. `phone` is text, and no zero is missing at the front. `seats` holds whole numbers, also when some fields are empty.
2. `to_call(t)` gives back everybody without a number of seats, and only the columns `name` and `phone`.
3. `piles(t)` counts the wishes in three piles: a dictionary with `front`, `other` and `unknown`.
4. `set_seats(t, name, seats)` gives back a table in which this person has the new number. The table that came in stays as it was.

## Setup

```python
seats = '''name,phone,seats,wish
Asha,0141555,2,front
Raju,0145210,4,
Usha,0141333,,back
Sonu,0141077,1,
Geeta,0294008,3,front
Babu,0291444,,back
Shyam,0141900,2,back
Lata,0145666,6,
'''
with open("seats.csv", "w", encoding="utf-8") as f:
    f.write(seats)
```

## Starter

```python
import pandas as pd

def read_seats(name):
    return pd.read_csv(name)

def to_call(t):
    return t[t["seats"] == ""]

def piles(t):
    front = (t["wish"] == "front").sum()
    other = (t["wish"] != "front").sum()
    return {"front": front, "other": other, "unknown": 0}

def set_seats(t, name, seats):
    t[t["name"] == name]["seats"] = seats
    return t

table = read_seats("seats.csv")
print(table)
print(table["seats"].sum(), "chairs,", len(to_call(table)), "to call")
print(piles(table))
```

## Check

```python
@test("The phone numbers have kept their zero")
def _():
    t = read_seats("seats.csv")
    equal(len(t), 8, "The number of rows is wrong.")
    equal(t["phone"].tolist()[0], "0141555", "The phone number is wrong.")

@test("The seats are whole numbers, and two are empty")
def _():
    s = read_seats("seats.csv")["seats"]
    equal(str(s.dtype), "Int64", "The type of the column seats is wrong.")
    equal(int(s.isna().sum()), 2, "The number of empty fields is wrong.")
    equal(int(s.sum()), 18, "The sum of the seats is wrong.")

@test("Usha and Babu have to be called")
def _():
    c = to_call(read_seats("seats.csv"))
    equal(c["name"].tolist(), ["Usha", "Babu"])

@test("The list of calls has only the name and the phone")
def _():
    equal(list(to_call(read_seats("seats.csv")).columns), ["name", "phone"])

@test("There are three piles, and together they are eight")
def _():
    p = {k: int(v) for k, v in piles(read_seats("seats.csv")).items()}
    equal(p, {"front": 2, "other": 3, "unknown": 3})

@test("Babu gets eleven seats")
def _():
    n = set_seats(read_seats("seats.csv"), "Babu", 11)
    equal(n.loc[n["name"] == "Babu", "seats"].tolist(), [11], "Babu's seats are wrong.")
    equal(int(n["seats"].sum()), 29, "The sum of the seats is wrong.")

@test("The first table stays as it was")
def _():
    t = read_seats("seats.csv")
    n = set_seats(t, "Babu", 11)
    ok(n is not t, "You've given back the same table. Make a copy first.")
    equal(int(t["seats"].isna().sum()), 2, "The table that came in has been changed.")
```

## Hint 1

`read_csv` takes the same dictionary as `read_excel`: `dtype={"phone": str, "seats": "Int64"}`. Write `Int64` with a capital I and in quotes. This kind can hold empty fields.

## Hint 2

An empty field isn't `""`. It never equals anything, so you have to ask with `isna()`. And with `loc`, you choose rows and columns at once: `t.loc[rows, ["name", "phone"]]`.

## Hint 3

For the piles, `other` has two conditions: not front, and not empty. Between them stands `&`, and each one has its own brackets. For `set_seats`, begin with `new = t.copy()`, and write into `new` with one `loc`.

## Solution

```python
import pandas as pd

def read_seats(name):
    return pd.read_csv(name, dtype={"phone": str, "seats": "Int64"})

def to_call(t):
    return t.loc[t["seats"].isna(), ["name", "phone"]]

def piles(t):
    unknown = t["wish"].isna()
    front = t["wish"] == "front"
    other = ~front & ~unknown
    return {"front": front.sum(), "other": other.sum(), "unknown": unknown.sum()}

def set_seats(t, name, seats):
    new = t.copy()
    new.loc[new["name"] == name, "seats"] = seats
    return new

table = read_seats("seats.csv")
print(table["seats"].sum(), "chairs,", len(to_call(table)), "to call")
print(to_call(table))
print({pile: int(n) for pile, n in piles(table).items()})
print(set_seats(table, "Babu", 11)["seats"].sum(), "chairs with the cricket team")
```

## Why it works

- Without `dtype`, pandas reads the phone numbers as numbers, and the zero at the front is gone. Nobody can call `141333`.
- `sum()` leaves out the empty fields without a word. That's why 18 looked like the whole answer. It was only the answer of six people.
- `t["seats"] == ""` is never true here. pandas has already read the empty field as `NaN`, and that equals nothing.
- `!= "front"` counts the empty wishes, too. So `other` needs a second condition.
- `new.loc[rows, "seats"]` writes into the copy. Two pairs of brackets would write into a table that's thrown away at once.

Now it's 29 chairs with Babu's team, and Usha still has to be called. They won't fit into the garage. So the choir sings in the yard, and the garage is for the bicycles.

## Try next

1. How many chairs do you need if Usha says five? Use `set_seats` twice.
2. Write a line that Radha can read aloud: *29 chairs for 7 people who have answered, 1 hasn't.* Take all the numbers from the table.
3. Sort the table by `seats`, with the largest number first. Where do the empty fields go?
