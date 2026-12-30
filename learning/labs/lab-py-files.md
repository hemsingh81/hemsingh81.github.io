---
title: The mango tree for the third floor
kind: python
topic: Data
level: Easy
minutes: 25
read: py-files
summary: Read a file that somebody else has made. A nursery gets six orders and loses all of them without any error message. Repair the reading, and let nothing disappear.
---

## Story

Lata has a small nursery behind the bus stop. Once a week, the people from the tall house next door send their orders in one file. This week, there are six. Her niece has written a program that reads them. It starts, it shows no error, and it says: *7 in, 0 good, 0 to ask about*. Seven orders? And none of them is good? Outside, the driver has already started the engine. He wants to know what he should load.

## Your task

The file is called `orders.csv`. Between the columns stands a semicolon, and at the beginning there's the small mark that some programs write for UTF-8. Open "How the files are made" to see it.

1. `read_orders(name)` gives back a list of dictionaries, one for each order, with the labels `name`, `plant`, `pots` and `floor`.
2. `split_orders(rows)` gives back two lists. In `good`, `pots` is a real number. In `problems` are the orders where `pots` isn't a number. No order may be missing.
3. Only this one error is caught. Any other error still stops the program.
4. `save(name, rows)` writes JSON that a person can read, also when a plant has a Hindi name.

## Setup

```python
orders = '''name;plant;pots;floor
Asha;money plant;2;1
Raju;गेंदा;4;0
Usha;tulsi;two;2
Shyam;"rose; the red one";1;3
Babu;mango tree;1;3
Sonu;गुलाब;;1
'''
with open("orders.csv", "w", encoding="utf-8-sig") as f:
    f.write(orders)
```

## Starter

```python
import csv
import json

def read_orders(name):
    rows = []
    with open(name, encoding="utf-8") as file:
        for line in file:
            rows.append(line.split(";"))
    return rows

def split_orders(rows):
    good, problems = [], []
    for row in rows:
        try:
            row["pots"] = int(row["pots"])
            good.append(row)
        except:
            pass
    return good, problems

def save(name, rows):
    with open(name, "w", encoding="utf-8") as file:
        json.dump(rows, file)

rows = read_orders("orders.csv")
good, problems = split_orders(rows)
save("good.json", good)
print(len(rows), "in,", len(good), "good,", len(problems), "to ask about")
```

## Check

```python
@test("There are six orders, and each one has a name")
def _():
    r = read_orders("orders.csv")
    equal(len(r), 6, "The number of orders is wrong.")
    ok(isinstance(r[0], dict), "An order should be a dictionary with labels, not a list.")
    ok("name" in r[0], f"There's no label 'name'. The labels are {list(r[0])}. Look at the encoding.")
    equal([x["name"] for x in r], ["Asha", "Raju", "Usha", "Shyam", "Babu", "Sonu"])

@test("Shyam's semicolon stays inside his text")
def _():
    equal(read_orders("orders.csv")[3]["plant"], "rose; the red one")

@test("In the good orders, pots is a number")
def _():
    g, p = split_orders(read_orders("orders.csv"))
    equal([x["pots"] for x in g], [2, 4, 1, 1])

@test("The orders of Usha and Sonu are on the list of problems")
def _():
    g, p = split_orders(read_orders("orders.csv"))
    equal([x["name"] for x in p], ["Usha", "Sonu"])

@test("No order disappears")
def _():
    r = read_orders("orders.csv")
    g, p = split_orders(r)
    equal(len(g) + len(p), 6)

@test("A different mistake still stops the program")
def _():
    try:
        split_orders([{"name": "Geeta", "plant": "fern"}])
    except KeyError:
        return
    ok(False, "Here, the column pots is missing. That's a KeyError, and your function has hidden it. Catch only ValueError.")

@test("A person can read the saved file")
def _():
    save("test.json", [{"plant": "गेंदा"}])
    with open("test.json", encoding="utf-8") as f:
        text = f.read()
    equal(json.loads(text), [{"plant": "गेंदा"}])
    ok("गेंदा" in text, "The Hindi word is there only as a code. Look for ensure_ascii.")
```

## Hint 1

Let the module do the reading: `csv.DictReader(file, delimiter=";")` gives you one dictionary for each order. With `list(...)` around it, you have the whole list. The small mark at the beginning needs the encoding `utf-8-sig`.

## Hint 2

`int("two")` gives a `ValueError`, and so does `int("")`. Write `except ValueError:`, and don't write `pass` below it. Which list should get the row?

## Hint 3

For JSON, one more value is enough: `json.dump(rows, file, ensure_ascii=False, indent=2)`. With `indent=2`, each value gets its own line.

## Solution

```python
import csv
import json

def read_orders(name):
    with open(name, encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file, delimiter=";"))

def split_orders(rows):
    good, problems = [], []
    for row in rows:
        try:
            row["pots"] = int(row["pots"])
        except ValueError:
            problems.append(row)
        else:
            good.append(row)
    return good, problems

def save(name, rows):
    with open(name, "w", encoding="utf-8") as file:
        json.dump(rows, file, ensure_ascii=False, indent=2)

rows = read_orders("orders.csv")
good, problems = split_orders(rows)
save("good.json", good)
print(len(rows), "in,", len(good), "good,", len(problems), "to ask about")
for row in problems:
    print("Ask", row["name"], "how many:", repr(row["pots"]))
```

## Why it works

- The first program counted the headline as an order, so there were seven. And each row was a list. A list has no label `"pots"`, so there was an error in every row. `except: pass` has hidden all seven.
- `DictReader` knows the rule with the quotes. So Shyam's semicolon stays in his text.
- `utf-8-sig` removes the small mark. With `utf-8`, the first label would be `'\ufeffname'`, and `row["name"]` wouldn't find it.
- `except ValueError` catches exactly one kind of mistake. If a whole column is missing, that's something else, and you want to know it at once.

Now the driver can load four orders, and Lata calls two people. By the way, Babu really wants a mango tree on the third floor. For the program, that's a perfect order: one tree, floor three. Some questions only Lata can ask.

## Try next

1. Usha has written `two`. Make a small dictionary for the words from one to five, and use it before you give up. Which orders are still left?
2. Write the problems into a file `ask.csv` that opens well in Excel.
3. Sort the good orders by floor, so that the driver begins at the bottom: `sorted(good, key=lambda row: row["floor"])`. Is `floor` a number or a text here? When would that be a problem?
