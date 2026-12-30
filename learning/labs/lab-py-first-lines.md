---
title: The bicycle with the wrong bell
kind: python
topic: Data
level: Easy
minutes: 25
read: py-first-lines
summary: Write your first Python functions. A workshop gives children the wrong bicycles, because one small word in the program is wrong. Repair it, and let the function give its answer back.
---

## Story

Shyam repairs bicycles beside a school. In the morning, the children leave their bicycles and get a ticket with two words: the colour, and the bell. Some bells look like a duck, others like a star. In the afternoon, a small program should say who can fetch a bicycle. Today it calls all four children, and two of them twice. Babu has a green bicycle with a star. He gets a green one with a duck, and he doesn't want it. Lata's blue bicycle has been ready since eleven, but she gets one that isn't finished. And Shyam also wants to know which bicycles were there in the morning. The program says five. He's sure that there were four.

## Your task

The lists are right. Repair the functions and one line at the end.

1. `clean(text)` gives the text back in small letters and without spaces at both ends. `" Star "` becomes `"star"`.
2. `fits(ticket, bike)` is `True` only when the colour **and** the bell are the same. Use `clean` for both sides.
3. `can_collect(tickets, bikes)` **returns** a list of names. A child is in it when a bicycle fits and this bicycle is ready.
4. `morning` keeps the four bicycles of the morning, also after the yellow one has come.

## Starter

```python
bikes = [
    {"colour": "Blue",  "bell": "duck",  "ready": True},
    {"colour": "red",   "bell": "star ", "ready": True},
    {"colour": "blue",  "bell": "star",  "ready": False},
    {"colour": "green", "bell": "duck",  "ready": True},
]
tickets = [
    {"name": "Lata", "colour": "blue",  "bell": "Duck"},
    {"name": "Raju", "colour": "red",   "bell": "star"},
    {"name": "Asha", "colour": "blue",  "bell": "star"},
    {"name": "Babu", "colour": "green", "bell": "star"},
]

def clean(text):
    return text

def fits(ticket, bike):
    return ticket["colour"] == bike["colour"] or ticket["bell"] == bike["bell"]

def can_collect(tickets, bikes):
    for ticket in tickets:
        for bike in bikes:
            if fits(ticket, bike):
                print(ticket["name"])

morning = bikes

# At noon, one more bicycle comes
bikes.append({"colour": "yellow", "bell": "duck", "ready": True})

print(can_collect(tickets, bikes))
print("This morning:", len(morning))
```

## Check

```python
@test("clean makes the letters small")
def _():
    equal(clean("Blue"), "blue")

@test("clean takes away spaces at both ends")
def _():
    equal(clean("  star "), "star")

@test("fits finds the same bicycle, also when it's written differently")
def _():
    equal(fits({"name": "Lata", "colour": "blue", "bell": "Duck"}, {"colour": "Blue ", "bell": "duck", "ready": True}), True)

@test("fits says no when only the colour is the same")
def _():
    equal(fits({"name": "Babu", "colour": "green", "bell": "star"}, {"colour": "green", "bell": "duck", "ready": True}), False)

@test("can_collect gives back a list with Lata and Raju")
def _():
    answer = can_collect(tickets, bikes)
    ok(answer is not None, "The function gives nothing back. Does it print the names instead of returning them?")
    equal(answer, ["Lata", "Raju"])

@test("A bicycle that isn't ready stays in the workshop")
def _():
    t = [{"name": "Usha", "colour": "white", "bell": "star"}]
    equal(can_collect(t, [{"colour": "white", "bell": "star", "ready": False}]), [])
    equal(can_collect(t, [{"colour": "white", "bell": "star", "ready": True}]), ["Usha"])

@test("There were four bicycles in the morning, and there are five now")
def _():
    equal(len(morning), 4, "morning is wrong.")
    equal(len(bikes), 5, "bikes is wrong.")
```

## Hint 1

Begin with `clean`. Two methods of a text help you: `.lower()` and `.strip()`. You can write them one after the other: `text.strip().lower()`. Don't forget `return`.

## Hint 2

Babu gets a wrong bicycle because of one small word in `fits`. With `or`, one equal word is enough. Which word asks for both?

## Hint 3

In `can_collect`, begin with an empty list, `names = []`. Instead of `print`, use `names.append(...)`. The line `return names` stands at the very end, with four spaces: after both loops, not inside them. And for the morning: `bikes.copy()` makes a list of its own.

## Solution

```python
bikes = [
    {"colour": "Blue",  "bell": "duck",  "ready": True},
    {"colour": "red",   "bell": "star ", "ready": True},
    {"colour": "blue",  "bell": "star",  "ready": False},
    {"colour": "green", "bell": "duck",  "ready": True},
]
tickets = [
    {"name": "Lata", "colour": "blue",  "bell": "Duck"},
    {"name": "Raju", "colour": "red",   "bell": "star"},
    {"name": "Asha", "colour": "blue",  "bell": "star"},
    {"name": "Babu", "colour": "green", "bell": "star"},
]

def clean(text):
    return text.strip().lower()

def fits(ticket, bike):
    same_colour = clean(ticket["colour"]) == clean(bike["colour"])
    same_bell = clean(ticket["bell"]) == clean(bike["bell"])
    return same_colour and same_bell

def can_collect(tickets, bikes):
    names = []
    for ticket in tickets:
        for bike in bikes:
            if fits(ticket, bike) and bike["ready"]:
                names.append(ticket["name"])
    return names

morning = bikes.copy()

# At noon, one more bicycle comes
bikes.append({"colour": "yellow", "bell": "duck", "ready": True})

print(can_collect(tickets, bikes))
print("This morning:", len(morning))
```

## Why it works

- `clean` brings both sides into the same form. Then `==` can compare them letter by letter.
- `and` needs two times true. `or` was happy with one, and so a green duck fitted a green star.
- The function returns its list. So another function can use it, and a test can check it. What is only printed is gone.
- `copy` makes a second list. With `morning = bikes`, both names stand for the same list, and the yellow bicycle was in both.

Babu's bicycle isn't in the workshop at all. The program can't know that he left it at home this morning. But now it doesn't give him a wrong one.

## Try next

1. Two children have a red bicycle with a star. What does your function do? What should it do?
2. Write `not_found(tickets, bikes)`: a list of the children for whom no bicycle fits. Shyam wants to talk to them first.
3. Write `can_collect` with a list comprehension. Is it easier to read, or harder?
