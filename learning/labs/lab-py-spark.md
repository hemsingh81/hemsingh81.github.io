---
title: Fourteen hundred photos for Shyam
kind: python
topic: Data
level: Medium
minutes: 25
read: py-spark
summary: After the city run, each runner gets the photos with their own number. Shyam gets fourteen hundred photos, and he's in none of them. Find the key that matches too much, and give him a real answer.
---

## Story

On Sunday, two thousand people ran through the city. At the road stood cameras, and a program read the numbers on the shirts. Now each runner should get the photos with their own number. Shyam came late and got no number any more, so there's a 0 behind his name. On Monday, his telephone is full. He's got fourteen hundred photos. There are elbows, a policeman, and many trees. But no Shyam.

## Your task

There are two tables. `runners` has `name`, `number` and `minute` (the minute in which they reached the finish). `photos` has `photo`, `number`, `minute` and `place`. When the camera couldn't read a number, it wrote 0.

Write four functions with the commands of Spark:

1. `pairs(runners, photos)`: how many rows does a join on `number` make? Calculate it **without** making all these rows, and give back a whole number. Hint 1 shows you how to add up the result.
2. `deliver(runners, photos)`: a table with `name` and `photo` for all the runners with a real number. Nobody gets photos because of a 0.
3. `perhaps(runners, photos)`: for the runners with number 0, a table with `name` and `photos`. It says how many photos without a number were taken at the place `"finish"` in the minute in which they arrived. If there's no photo, the field may stay empty.
4. `empty_hands(runners, delivered)`: a table with the `name` of each runner who gets no photo from `deliver`.

Don't use `toPandas()` in these functions. The rows stay where they are.

## Setup

```python
from importlib.util import find_spec
import numpy as np
import pandas as pd
import typing_extensions

rng = np.random.default_rng(1400)
late = ["Shyam", "Geeta", "Raju", "Asha", "Babu", "Usha", "Lata", "Radha", "Sonu"]
names = [f"Runner {i}" for i in range(1, 1_992)] + late
number = np.append(np.arange(1, 1_992), np.zeros(9, int))
minute = np.append(rng.integers(38, 95, 1_991), [97, 61, 58, 72, 80, 66, 91, 49, 55])
runners = pd.DataFrame({"name": names, "number": number, "minute": minute})
known = rng.choice(np.setdiff1d(np.arange(1, 1_992), [77, 404, 1500]), 10_600)
seen = pd.DataFrame({"number": known, "minute": rng.integers(5, 97, 10_600), "place": rng.choice(["bridge", "market", "finish"], 10_600)})
blind = pd.DataFrame({"number": 0, "minute": rng.integers(5, 97, 1_397), "place": rng.choice(["bridge", "market", "finish"], 1_397)})
last = pd.DataFrame({"number": 0, "minute": [97] * 3, "place": ["finish"] * 3})
photos = pd.concat([seen, blind, last]).sample(frac=1, random_state=3).reset_index(drop=True)
photos.insert(0, "photo", np.arange(1, len(photos) + 1))
if find_spec("pyarrow"):
    runners.to_parquet("runners.parquet", index=False)
    photos.to_parquet("photos.parquet", index=False)
```

## Starter

```python
from duckdb.experimental.spark.sql import SparkSession, functions as F

spark = SparkSession.builder.getOrCreate()
runners = spark.read.parquet("runners.parquet")
photos = spark.read.parquet("photos.parquet")

def pairs(runners, photos):
    # one row for each runner and each photo? That's too many
    return runners.count() * photos.count()

def deliver(runners, photos):
    # 0 finds every other 0
    return runners.join(photos.select("photo", "number"), on="number").select("name", "photo")

def perhaps(runners, photos):
    # nobody gets an answer yet
    return runners.filter(F.col("number") == 0).select("name", F.lit(0).alias("photos"))

def empty_hands(runners, delivered):
    # these are the runners who DO get photos
    return runners.join(delivered.select("name").distinct(), on="name").select("name")

delivered = deliver(runners, photos)
print(pairs(runners, photos))
delivered.groupBy("name").agg(F.count("photo").alias("photos")).orderBy(F.col("photos").desc(), "name").limit(3).show()
```

## Check

```python
import ast as _ast

_r, _p = runners.toPandas(), photos.toPandas()
_real = _p[_p["number"] > 0]

def _uses(name, word):
    for f in _ast.walk(_ast.parse(source)):
        if isinstance(f, _ast.FunctionDef) and f.name == name:
            return any(isinstance(x, _ast.Attribute) and x.attr == word for x in _ast.walk(f))
    return False

def _table(result, columns):
    ok(hasattr(result, "toPandas"), "It should give back a Spark table, not a number or a list.")
    equal(sorted(result.columns), sorted(columns), "The columns are different.")
    return result.toPandas()

@test("pairs says how many rows the join would make")
def _():
    n = pairs(runners, photos)
    ok(_uses("pairs", "groupBy"), "This only works when you make the whole join. Count each side first, with groupBy.")
    ok(isinstance(n, int), "It should give back a whole number. collect()[0][0] takes the one value out of a small table.")
    equal(n, len(_r.merge(_p, on="number")))

@test("deliver gives nobody a photo because of a 0")
def _():
    t = _table(deliver(runners, photos), ["name", "photo"])
    ok("Shyam" not in set(t["name"]), f"Shyam still gets {(t['name'] == 'Shyam').sum():,} photos.")

@test("deliver gives all the others their photos")
def _():
    t = _table(deliver(runners, photos), ["name", "photo"])
    right = _r.merge(_real[["photo", "number"]], on="number")
    equal(set(zip(t["name"], t["photo"])) == set(zip(right["name"], right["photo"])), True, "Some photos are missing, or they go to the wrong person.")
    equal(len(t), len(right), "The number of rows isn't right.")

@test("perhaps counts the photos at the finish in the right minute")
def _():
    t = _table(perhaps(runners, photos), ["name", "photos"])
    blind = _p[(_p["number"] == 0) & (_p["place"] == "finish")]
    late = _r[_r["number"] == 0]
    want = {n: int((blind["minute"] == m).sum()) for n, m in zip(late["name"], late["minute"])}
    got = {n: int(v) for n, v in zip(t["name"], t["photos"]) if v == v}
    equal({n: got.get(n) for n in want if want[n]}, {n: v for n, v in want.items() if v})
    ok(set(t["name"]) <= set(want), "There are runners in it who have a number.")

@test("empty_hands finds everybody who gets nothing")
def _():
    t = _table(empty_hands(runners, deliver(runners, photos)), ["name"])
    want = set(_r["name"]) - set(_r.merge(_real, on="number")["name"])
    got = set(t["name"])
    ok("Runner 1" not in got, "Runner 1 is in it, but there are photos of Runner 1. Do you keep the right side of the join?")
    ok(got == want, f"There should be {len(want)} names, but there are {len(got)}, or not the same ones.")
    equal(len(t), len(want), "Each name should be there only once.")

@test("What goes in comes out")
def _():
    d = deliver(runners, photos)
    out = set(d.toPandas()["name"]) | set(empty_hands(runners, d).toPandas()["name"])
    equal(len(out), len(_r), "The runners with photos and the ones without must be all the runners together.")
    equal(len(set(d.toPandas()["name"]) & set(empty_hands(runners, d).toPandas()["name"])), 0, "Somebody is in both tables.")

@test("The rows stay where they are")
def _():
    for name in ["pairs", "deliver", "perhaps", "empty_hands"]:
        ok(not _uses(name, "toPandas"), f"There's a toPandas() in {name}. On a cluster, that brings all the rows to one computer.")
```

## Hint 1

For `pairs`, make two small tables: `groupBy("number")` with a count for the runners, and the same for the photos. Join these two on `number`, and give the result a name with `createOrReplaceTempView`. Then `spark.sql("select sum(a * b) from ...")` multiplies the two counts and adds them up. `collect()[0][0]` takes the one number out of the result.

## Hint 2

In `deliver`, `filter` the runners before the join. Then no 0 is left on this side, and the zeros of the photos don't find anybody.

## Hint 3

For `perhaps`, count first: only the photos with number 0 and the place `"finish"`, in groups of the same `minute`. Then join this small table with the runners who have a 0. And for `empty_hands`, there's a join that keeps the rows without a partner: `how="left_anti"`.

## Solution

```python
from duckdb.experimental.spark.sql import SparkSession, functions as F

spark = SparkSession.builder.getOrCreate()
runners = spark.read.parquet("runners.parquet")
photos = spark.read.parquet("photos.parquet")

def pairs(runners, photos):
    left = runners.groupBy("number").agg(F.count("name").alias("a"))
    right = photos.groupBy("number").agg(F.count("photo").alias("b"))
    left.join(right, on="number").createOrReplaceTempView("counted")
    return int(spark.sql("select sum(a * b) from counted").collect()[0][0])

def deliver(runners, photos):
    known = runners.filter(F.col("number") > 0)
    return known.join(photos.select("photo", "number"), on="number").select("name", "photo")

def perhaps(runners, photos):
    blind = (photos
             .filter((F.col("number") == 0) & (F.col("place") == "finish"))
             .groupBy("minute")
             .agg(F.count("photo").alias("photos")))
    late = runners.filter(F.col("number") == 0)
    return late.join(F.broadcast(blind), on="minute", how="left").select("name", "photos")

def empty_hands(runners, delivered):
    return runners.join(delivered, on="name", how="left_anti").select("name")

delivered = deliver(runners, photos)
print(f"{pairs(runners, photos):,} rows with the zeros, {delivered.count():,} without")
perhaps(runners, photos).orderBy("name").show()
print([row[0] for row in empty_hands(runners, delivered).collect()])
```

## Why it works

- `pairs` counts each side first. Only then does it join, and there's only one row for each number. You know how large the result will be before you've made it.
- The 0 doesn't mean "number zero". It means "we don't know". So it mustn't be a key.
- `perhaps` counts the photos for each minute before it joins. That's a small table, and `broadcast` can send it to everybody. `how="left"` keeps the runners for whom there isn't a photo.
- `empty_hands` is the test for the whole program. Everybody who isn't in the first table must be in the second one. Eight runners with a real number are in it, too. No camera ever saw them.

For Shyam, there are three photos now. On the first one, you see the finish, and nobody's there. On the second one, there's a goat, and it's just crossing the line. On the third one comes Shyam, with one shoe in his hand. He's had it printed very large, and it hangs in his kitchen. Under it, he's written: *Second place in my group.*

## Try next

1. The goat has no number, either. What would `deliver` do if somebody had entered it as a runner?
2. Make `perhaps` more careful: also count the photos one minute before and after. What do you have to change in the key?
3. Write `deliver` in SQL with `createOrReplaceTempView` and `spark.sql`.
