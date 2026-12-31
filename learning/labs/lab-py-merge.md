---
title: A cement mixer for Sonu
kind: python
topic: Data
level: Medium
minutes: 25
read: py-merge
summary: Join two small tables without losing a row or inventing one. Usha lends out tools from her garage, and her program calls a man who has never borrowed anything.
---

## Story

Usha lends out tools from her garage to the whole street. Everybody has a card with a number. On Sunday, she wants to repair all the tools, so today she needs them back. Her program puts the loans and the members together, and she calls the people on the list. Sonu is on it, for the cement mixer. "A cement mixer?" says Sonu. "I've never borrowed anything from you. I don't even have a card yet!" His daughter is already looking under the bed. And the ladder isn't on the list at all.

## Your task

There are two files, `loans.csv` and `members.csv`. Open "How the files are made" to see them. One loan has no card number, because Usha was in a hurry. One member is still waiting for a card. And two people have a new telephone number, so they're in the list twice.

1. `load(name)` gives back a table in which `card` is text, with its zeros at the front.
2. `newest(members)` gives back one row for each card, the one with the latest `date`. Members without a card aren't in it.
3. `join(loans, members)` gives back **every** loan once, with `name` and `phone`. Where nobody is known, both are empty. If a card is in `members` twice, it has to stop with an error.
4. `nobody(joined)` gives back a list of the tools without a name.

## Setup

```python
loans = '''tool,card
drill,007
ladder,031
cement mixer,
saw,012
long rope,007
hammer,021
paint roller,018
wheelbarrow,012
'''
members = '''card,name,phone,date
007,Asha,0141555,2025-03-10
012,Babu,0291444,2024-11-02
021,Shyam,0141900,2026-06-01
,Sonu,0141077,2026-07-20
012,Babu,0291878,2026-05-19
018,Lata,0145666,2025-08-14
021,Shyam,0141322,2024-02-27
025,Geeta,0294008,2025-12-05
'''
for name, text in [("loans.csv", loans), ("members.csv", members)]:
    with open(name, "w", encoding="utf-8") as f:
        f.write(text)
```

## Starter

```python
import pandas as pd

def load(name):
    return pd.read_csv(name, dtype={"phone": str})

def newest(members):
    return members.drop_duplicates("card")

def join(loans, members):
    return loans.merge(members, on="card")

def nobody(joined):
    # Work here
    return []

loans = load("loans.csv")
joined = join(loans, newest(load("members.csv")))
print(joined[["tool", "card", "name", "phone"]])
print(len(loans), "loans,", len(joined), "calls")
print("Nobody is known for:", nobody(joined))
```

## Check

```python
def both():
    return load("loans.csv"), load("members.csv")

@test("The card numbers have kept their zeros")
def _():
    loans, members = both()
    equal(loans["card"].tolist()[0], "007", "The card of the drill is wrong.")
    equal(members["card"].tolist()[0], "007", "Asha's card is wrong.")

@test("Each card is there once, and nobody without a card")
def _():
    n = newest(both()[1])
    ok(not n["card"].isna().any(), "Somebody without a card is still in the list.")
    equal(sorted(n["card"].tolist()), ["007", "012", "018", "021", "025"])

@test("Babu and Shyam have their latest phone number")
def _():
    n = newest(both()[1])
    phones = {name: n.loc[n["name"] == name, "phone"].tolist() for name in ["Babu", "Shyam"]}
    equal(phones, {"Babu": ["0291878"], "Shyam": ["0141900"]}, "Which row is the latest one? Look at the dates.")

@test("Every loan is there exactly once")
def _():
    loans, members = both()
    j = join(loans, newest(members))
    equal(sorted(j["tool"].tolist()), sorted(loans["tool"].tolist()), "A tool is missing, or it's there twice.")

@test("Sonu isn't called about the cement mixer")
def _():
    loans, members = both()
    j = join(loans, newest(members))
    m = j[j["tool"] == "cement mixer"]
    equal(len(m), 1, "The cement mixer should have one row.")
    ok(m["name"].isna().all(), "The cement mixer has got a name. Nobody knows who has it.")

@test("The join stops if a card is there twice")
def _():
    loans, members = both()
    twice = members[members["card"].notna()]
    try:
        join(loans, twice)
    except ValueError:
        return
    ok(False, "Two rows for one card went through without an error.")

@test("Two tools have nobody")
def _():
    loans, members = both()
    equal(sorted(nobody(join(loans, newest(members)))), ["cement mixer", "ladder"])
```

## Hint 1

`dtype` takes both columns: `{"card": str, "phone": str}`. For `newest`, take out the empty cards first, with `notna()`. In a `merge`, an empty card fits another empty card.

## Hint 2

`drop_duplicates` keeps the first row. So sort before you use it: `sort_values("date", ascending=False)` puts the latest date at the top. The dates begin with the year, so they can be sorted as text.

## Hint 3

An inner join loses the ladder, because card 031 isn't in the list of members. You need `how="left"`. And one more word lets the join stop: `validate="many_to_one"`. Many loans, but only one member for each card. For `nobody`, ask `isna()` in the column `name`, choose `tool` with `loc`, and add `tolist()`.

## Solution

```python
import pandas as pd

def load(name):
    return pd.read_csv(name, dtype={"card": str, "phone": str})

def newest(members):
    with_card = members[members["card"].notna()]
    return with_card.sort_values("date", ascending=False).drop_duplicates("card")

def join(loans, members):
    return loans.merge(members, on="card", how="left", validate="many_to_one")

def nobody(joined):
    return joined.loc[joined["name"].isna(), "tool"].tolist()

loans = load("loans.csv")
joined = join(loans, newest(load("members.csv")))
print(joined[["tool", "card", "name", "phone"]])
print(len(loans), "loans in,", len(joined), "rows out")
print("Nobody is known for:", nobody(joined))
```

## Why it works

- The loan of the cement mixer has no card, and Sonu has no card. pandas puts empty keys together, so the program made a borrower out of him.
- One card may have many loans, but only one member. That's `many_to_one`. It checks only the right side, so Asha can have the drill and the long rope.
- `drop_duplicates` alone keeps the first row, not the latest one. For Shyam that was right, and for Babu it was wrong. Only the order of the lines decided it.
- With `how="left"`, eight loans go in and eight come out. The two without a name are there to be seen.

The ladder has card 031, and nobody has this card. Usha looks at her note again. There's coffee on it, and under the coffee it says 021. So Shyam has the ladder. And the cement mixer? It's standing behind the garage. Nobody has borrowed it. Usha only wanted to remember that it needs oil.

## Try next

1. Add `indicator=True` to the join, and count `_merge`.
2. Which members haven't borrowed anything? Use `how="left_anti"`, with the members on the left. Is Sonu in your answer? If not, why?
3. Leave out the line with `notna()`. Which check fails, and what does the list say about Sonu?
