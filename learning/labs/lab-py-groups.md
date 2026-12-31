---
title: The man who dropped the most balls
kind: python
topic: Data
level: Medium
minutes: 25
read: py-groups
summary: Compare people who don't get the same work. Babu's cricket team has one player too many, the table says that it's Sonu, and Sonu always stands where the fast balls come.
---

## Story

In September, Babu's cricket team has its last match of the year. Nine places are taken. For the last two, there are three players: Sonu, Raju and Shyam. So one of them has to sit on the bench. Babu wants to be fair. The whole month, he's written down each ball that came to one of the three, and if it was caught. His program says: *Sonu catches the smallest share.* Sonu looks at the ground and says nothing. But his small daughter has watched every training. "Papa always has to stand where the fast ones come," she says.

## Your task

The file is called `catches.csv`. Each row is one ball: `player`, `ball` (easy, high or fast) and `caught` (True or False). Five times, nobody wrote down what kind of ball it was.

1. `by_player(t)` gives one line for each player, with two columns: `balls` (all his balls) and `share` (the part that he caught, from 0 to 1). The smallest share comes first.
2. `by_ball(t)` counts the balls of each kind. Together, they have to be as many as the rows of the table.
3. `side_by_side(t)` gives a pivot table with the share: the kinds of ball down the side, the players along the top.
4. `fair(t)` says for each player how many balls he's caught more or less than usual. *Usual* means: how often this **kind** of ball is caught by all three together. Leave out the balls without a kind, round to one digit, and put the largest number first.

## Setup

```python
numbers = {
    "Sonu":  {"fast": (30, 9), "high": (6, 4), "easy": (4, 4), "": (2, 1)},
    "Raju":  {"fast": (5, 1), "high": (10, 6), "easy": (25, 23), "": (1, 1)},
    "Shyam": {"fast": (8, 2), "high": (14, 7), "easy": (18, 16), "": (2, 0)}}
rows = [(i / balls, player, ball, i < caught)
        for player, kinds in numbers.items()
        for ball, (balls, caught) in kinds.items() for i in range(balls)]
with open("catches.csv", "w", encoding="utf-8") as f:
    f.write("player,ball,caught\n")
    for _, player, ball, caught in sorted(rows):
        f.write(f"{player},{ball},{caught}\n")
```

## Starter

```python
import pandas as pd

def by_player(t):
    return t.groupby("player").agg(balls=("ball", "count"), share=("caught", "mean"))

def by_ball(t):
    return t.groupby("ball").size()

def side_by_side(t):
    return t.groupby(["ball", "player"])["caught"].mean()

def fair(t):
    t["usual"] = t["caught"].mean()
    sums = t.groupby("player").agg(caught=("caught", "sum"), usual=("usual", "sum"))
    return (sums["caught"] - sums["usual"]).round(1)

catches = pd.read_csv("catches.csv")
print(by_player(catches).round(2))
print(by_ball(catches))
print(fair(catches))
```

## Check

```python
@test("Every ball counts, also the ones without a kind")
def _():
    p = by_player(pd.read_csv("catches.csv"))
    equal({k: int(v) for k, v in p["balls"].items()}, {"Sonu": 42, "Raju": 41, "Shyam": 42}, "The number of balls is wrong.")

@test("The smallest share comes first")
def _():
    p = by_player(pd.read_csv("catches.csv"))
    equal([round(float(x), 2) for x in p["share"]], [0.43, 0.6, 0.76], "The shares are wrong, or their order is.")

@test("The kinds of ball add up to all 125 rows")
def _():
    n = by_ball(pd.read_csv("catches.csv"))
    equal(int(n.sum()), 125, "Some balls are on no pile.")
    equal(len(n), 4, "The number of piles is wrong.")

@test("The kinds stand at the side, the players along the top")
def _():
    s = side_by_side(pd.read_csv("catches.csv"))
    ok(isinstance(s, pd.DataFrame), "This is one long column. Use pivot_table, then the players stand side by side.")
    equal(sorted(s.columns), ["Raju", "Shyam", "Sonu"], "The columns are wrong.")
    equal(sorted(s.index), ["easy", "fast", "high"], "The lines are wrong.")
    equal(round(float(s.loc["fast", "Sonu"]), 2), 0.3, "Sonu's share of the fast balls is wrong.")

@test("Each ball is compared with its own kind")
def _():
    f = fair(pd.read_csv("catches.csv"))
    equal({k: float(v) for k, v in f.items()}, {"Sonu": 1.6, "Raju": 0.1, "Shyam": -1.6}, "The fair numbers are wrong.")

@test("The largest fair number comes first")
def _():
    equal(list(fair(pd.read_csv("catches.csv")).index), ["Sonu", "Raju", "Shyam"], "The order is wrong.")

@test("The table that came in stays as it was")
def _():
    t = pd.read_csv("catches.csv")
    fair(t)
    equal(list(t.columns), ["player", "ball", "caught"], "Your function has changed the table. Work with a copy.")
```

## Hint 1

`count` counts only the rows with a value in this column. For five balls, the kind is empty. `size` counts all the rows. In `by_ball`, the five are on no pile at all, unless you write `dropna=False` into the `groupby`.

## Hint 2

`t.pivot_table(index="ball", columns="player", values="caught", aggfunc="mean")` puts one question at the side and the other one along the top. For the order in the other functions, use `sort_values`.

## Hint 3

`t["caught"].mean()` is one single number for all the balls. You need the mean of each kind, written beside each row: `known.groupby("ball")["caught"].transform("mean")`. Before that, make your own table without the empty kinds: `known = t.dropna(subset=["ball"]).copy()`.

## Solution

```python
import pandas as pd

def by_player(t):
    p = t.groupby("player").agg(balls=("caught", "size"), share=("caught", "mean"))
    return p.sort_values("share")

def by_ball(t):
    return t.groupby("ball", dropna=False).size()

def side_by_side(t):
    return t.pivot_table(index="ball", columns="player", values="caught", aggfunc="mean")

def fair(t):
    known = t.dropna(subset=["ball"]).copy()
    known["usual"] = known.groupby("ball")["caught"].transform("mean")
    sums = known.groupby("player").agg(caught=("caught", "sum"), usual=("usual", "sum"))
    return (sums["caught"] - sums["usual"]).round(1).sort_values(ascending=False)

catches = pd.read_csv("catches.csv")
print(by_player(catches).round(2))
print(by_ball(catches))
print(side_by_side(catches).round(2))
print(fair(catches))
```

## Why it works

- Sonu has the smallest share in all, but the largest one in each kind of ball. 30 of his 42 balls were fast, and the three together catch only 28 of 100 fast balls.
- In the starter, `usual` was the same number for every ball. So an easy ball and a fast one counted the same, and Sonu was nearly seven balls below. With `transform`, each ball is compared with its own kind.
- `size` counts rows, and `count` counts values. Here the difference is five balls.
- `dropna(...)` gives you a new table. With `copy()`, everybody can see that you want one of your own. So the new column never gets into the table that came in.

The fair numbers are 1.6, 0.1 and minus 1.6. That's less than two balls in a whole month. Nobody should have to sit on a bench for that. So Babu asks them: "Who'd like to stay out this time?" Shyam puts up his hand at once. He's brought a book.

## Try next

1. How many balls of each kind has each player got? Make a second pivot table with `aggfunc="count"` and `margins=True`.
2. Draw it: `side_by_side(catches).plot.barh()`. Import `matplotlib.pyplot as plt` first, and end with `plt.show()`. Where does the axis begin?
3. Next month, all three get ten balls of each kind. Why is the simple share fair then?
