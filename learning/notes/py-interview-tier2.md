---
title: Interview bank · Tier 2, groups, programs, tests, big tables and nights
track: Python for Data, from Zero
date: 2026-12-31
summary: Eighteen questions for people whose code runs without them. Two workshops that both get faster and together get slower, a test that can't be red, a fast program with eight rows too many, and a job at 199 of 200 that somebody has repaired too well. You can run the Python on the page. At the end, there's a question that isn't on the sheet.
---

Eight mornings, and all of them green. Rahul is proud of it. At eleven o'clock, he'll ask Neha one question that isn't on his sheet.

After this page, you know 18 questions for people whose programs run without them. And you know what to say when you don't know the answer yet.

## Learning objectives

After reading this page, you'll be able to:

- Answer 18 questions about groups, programs, tests, big tables, Spark and jobs in the night.
- Say "I don't know yet" in a way that shows what you can do.
- Say what a green check has really looked at, and what it can't see.
- Ask your interviewer a question that you really want to know the answer to.

## In short

This is part 2 of the interview bank: **Q19 to Q36**. It covers chapters 7 to 12: groups, programs, tests, big tables, Spark, and the nights in Azure. Part 1 is [values, files, tables, dates and joins](#py-interview-tier1).

In part 1, you sit in front of the table and look at it. Here, nobody looks any more. So most of the good answers are about one thing: how would I notice it?

If you're new to this, read chapters 7 to 12 first.

The Python on this page runs in your browser. In question 33, DuckDB does the work behind the commands of Spark, as in [Ch 11 · The last of two hundred](#py-spark). Nothing on this page was run on a real cluster or in Azure. What it says about them comes from the documentation, December 2026.

## Monday, ten o'clock: 204 things

It's Monday, 7 September 2026. On Friday, Neha answered eighteen questions in Suresh's lost property room at the bus depot. On Friday, she also read the labels on Suresh's shelf: a cricket bat, a grey laptop with a camel on it, three left shoes and a birdcage. Today, there's no shelf. She's at the head office for the other eighteen. She's carrying a green folder, and it's tied to her wrist with a string.

The door opens before she can knock.

> **Rahul:** "Good-morning-come-in-sit-down-coffee?"

It sounds like one word. Rahul looks after the data of all 38 lost property rooms. On his desk, there are four cups, and three of them are empty. He's friendly, he speaks fast, and he likes numbers.

> **Rahul:** "We need somebody who looks after the program. Nisha built it, but she has only one evening a week, and next, we get the routes of 500 buses. I've got seventeen questions here. At half past eleven, I have to be next door."

On the wall behind him, there's a screen. It's green, and it has only one line on it: *2026-09-06: 38 rooms, 204 things.*

Is that a lot? Neha would like to ask. But he's already begun.

## You may say "I don't know yet"

At this level, you often can't answer at once. Something is missing in the question, and that's on purpose. If you guess, nobody can see how you think. There's a better way, and it has three sentences:

1. **"I don't know yet."** Say it first, and say it calmly.
2. **"I'd look at this number."** Name one thing that you can measure or count.
3. **"If it's this, then … If it's that, then …"** Now they see that the number would change what you do.

| Question | Too quick | Better |
|---|---|---|
| "The job is slow. What do you do?" | "I'd take a bigger computer." | "I'd run a small piece and see where the time goes. If it's a loop, …" |
| "Is this number right?" | "Yes, the program runs." | "I'd count some of it by hand. If it's different, …" |

```mermaid
flowchart LR
  A["I don't know yet"] --> B["I'd look at one number"]
  B --> C["If it's small, I do this"]
  B --> D["If it's large, I do that"]
```

This doesn't replace knowledge. If they ask what `groupby` does, say what it does. And the four steps from [part 1](#py-interview-tier1) still help you with every table.

## Group 7: Groups and totals

These questions belong to chapter 7, [The worst room of the four](#py-groups).

### Q19. Two workshops have both become faster. But together, they need longer than before. Who has made a mistake?

> **The idea:** A total moves when its parts change. It also moves when only the mixture changes.

> **Scenario:** A company repairs bicycles in two places. The table shows the number of repairs, and how many days one repair takes on average.

| | June | July |
|---|---|---|
| Town | 80 repairs, 2.0 days | 40 repairs, 1.5 days |
| Village | 20 repairs, 6.0 days | 60 repairs, 5.0 days |
| Together | 100 repairs, 2.8 days | 100 repairs, 3.6 days |

**A good answer:** "Perhaps nobody. Both are faster, but the work has moved. In June, only 20 of 100 repairs were in the village, where everything takes longer. In July, it was 60. So the slow place counts much more. I can check that. I take the times of July, but the mixture of June: 80 times one and a half, and 20 times 5. That's 220 days for 100 repairs, so 2.2. With the same mixture, it would've gone down from 2.8 to 2.2. I'd show both tables, and ask why so much work goes to the village now."

**Weak answer:** "The average must be wrong. If all parts get better, the total gets better." (That's only true if the parts stay as large as they were.)

**Interviewer follow-up:** *The boss only wants one number. Which one do you give him?*

**Answer:** "The one that fits his question. If he wants to know how long a customer waits, it's 3.6 days, and that's bad news. If he wants to know if the workshops work better, it's 2.2 against 2.8."

### Q20. You count the cakes for each day, and then you take the mean. The result is too high. What's missing?

> **The idea:** A group with nothing in it isn't a group with a zero. It isn't there at all.

> **Scenario:** A bakery is open on six days. The table has one row for each order.

**A good answer:** "The days on which nobody ordered anything. `groupby` makes a pile for each day that it finds in the table. If there's no order on Wednesday, there's no row, no pile, and no zero. So the mean divides by too few days. I make the list of all the days myself, and use it with `reindex`. Then the empty days get a zero. But before I write a zero, I ask what it means. Did nobody order anything? Or is a file missing? Then it isn't a zero. Then I don't know it."

```python
import pandas as pd

orders = pd.DataFrame({
    "day": pd.to_datetime(["2026-08-03", "2026-08-03", "2026-08-04", "2026-08-06", "2026-08-06"]),
    "cakes": [2, 1, 3, 5, 1]})

per_day = orders.groupby("day")["cakes"].sum()
print("mean of the groups:   ", per_day.mean())

week = pd.date_range("2026-08-03", "2026-08-08")
full = per_day.reindex(week, fill_value=0)
print("mean of all six days: ", full.mean())
print(full.to_string())
```

```text
mean of the groups:    4.0
mean of all six days:  2.0
2026-08-03    3
2026-08-04    3
2026-08-05    0
2026-08-06    6
2026-08-07    0
2026-08-08    0
Freq: D
```

Twelve cakes in six days are two a day, and not four. `groupby` only knew three of the days.

**Weak answer:** "I'd use `fillna(0)`." (There's no empty field to fill. The whole row is missing.)

**Interviewer follow-up:** *Where else does this happen?*

**Answer:** "Wherever *nothing* can be the answer: customers without an order, machines without an error, rooms without a new thing. The list of who should be there never comes from the table with the events. For that, I need a second table."

### Q21. You need the newest order of each customer. A colleague takes the maximum of every column. What comes out?

> **The idea:** The largest value of each column doesn't have to come from the same row.

**A good answer:** "One line for each customer, and it looks fine. But perhaps it's an order that never existed. The maximum is taken for each column alone. So the newest day comes from one order, the highest price from another one, and for the town, it's simply the last one in the alphabet. I want a whole row. So I sort by the day, and keep the last row of each customer. Then the values belong together."

```python
orders = pd.DataFrame({
    "customer": ["Lata", "Raju", "Lata", "Raju"],
    "day": ["2026-08-03", "2026-08-05", "2026-08-20", "2026-08-21"],
    "town": ["Tonk", "Sikar", "Alwar", "Churu"],
    "price": [900, 150, 200, 400]})

print(orders.groupby("customer").max())
print()
newest = orders.sort_values("day").drop_duplicates("customer", keep="last")
print(newest.to_string(index=False))
```

```text
                 day   town  price
customer
Lata      2026-08-20   Tonk    900
Raju      2026-08-21  Sikar    400

customer        day  town  price
    Lata 2026-08-20 Alwar    200
    Raju 2026-08-21 Churu    400
```

Look at Lata. The first table says that she paid 900 in Tonk on 20 August. She never did. On that day, she paid 200 in Alwar.

**Weak answer:** "The newest order. The maximum of the day is the newest day." (That's right for the day, but only for the day.)

**Interviewer follow-up:** *And if a customer has two orders on the same day?*

**Answer:** "Then *newest* isn't clear, and the program would just take one of them. I need a second rule, for example the higher order number. I sort by both columns, and I write the rule down."

## Group 8: Programs

Rahul has crossed out three lines on his sheet. He drinks the fourth cup, and gets a fifth one. Now he speaks even faster.

These questions belong to chapter 8, [Forty-seven cells](#py-program).

### Q22. A colleague is on holiday. You get her notebook with sixty cells, and the report has to be out at four. What do you do?

> **The idea:** Before you make today's report, make an old one. You know what must come out.

**A good answer:** "First I make a copy, and I only work in the copy. And I don't begin with today. I take last week, because there I've got the finished report. I read what the cells write or send. In my copy, they write into my own folder, and they send nothing. Then I set the old day, restart the kernel, so that its memory is empty, and run everything from the top. If the same numbers come out, I do today's. If not, I look at the small numbers beside the cells. They show in which order she ran them the last time. If it still doesn't fit at three o'clock, I say so at three, and not at four."

**Weak answer:** "I press *Run all* and send the report." (It may run without an error and still be wrong. You'd have nothing to compare it with.)

**Interviewer follow-up:** *And on the next day, when the report is out?*

**Answer:** "Then last week's file and last week's result become my first test. After that, I make functions from the cells that the report needs, and the day comes in as an argument. When she's back, one line starts it."

### Q23. A function gives the right answer on the first call and a wrong one on the second. The question was the same. What do you look for?

> **The idea:** The function remembers something. A good function begins from nothing each time.

**A good answer:** "I look for its memory. Perhaps it reads a name from outside, and somebody has changed that name. Or it changes the table that I give it. Or it has a list as a default value. That's a trap in Python: the default is made only once, when Python reads the function, and not on each call. So all the calls use the same list. I take `None` as the default, and make a new list inside. And I write a test that calls it twice."

```python
def add_room(room, rooms=[]):
    rooms.append(room)
    return rooms

print(add_room("Jaipur"))
print(add_room("Jaipur"))

def add_room_safely(room, rooms=None):
    if rooms is None:
        rooms = []
    return rooms + [room]

print(add_room_safely("Jaipur"))
print(add_room_safely("Jaipur"))
```

```text
['Jaipur']
['Jaipur', 'Jaipur']
['Jaipur']
['Jaipur']
```

The second call has the same question and another answer, because the first Jaipur is still in the list. The second function has no memory.

**Weak answer:** "It must be the data." (The question was the same. Look at what's left over from the first call.)

**Interviewer follow-up:** *How do you find it in a function with 200 lines?*

**Answer:** "I look at each name and ask where it comes from. If it doesn't come through the brackets, and it isn't made inside, I look closer. And I compare my table before and after the call."

### Q24. On your laptop, the program finds 1,204 rows. On the server, it finds 1,190. It's the same code. Where do you look?

> **The idea:** Don't guess the reason. Look at the rows that are different. They'll tell you.

**A good answer:** "I don't know yet. If the code is the same, then something around it is different: the data, the versions of the packages, or the computer itself: its clock, its folders, its settings. First I read both logs. Which day did each of them work for, and how many rows came in? If the input is different, I'm nearly finished. If not, I save both results, and I look for the rows that are only on the left, and then for the ones that are only on the right. Perhaps it's fourteen. Perhaps it's twenty, and six others are new. Then I read them, and ask what they have in common. And I compare the versions. If both use the same lock file, the list with the exact versions, it isn't the packages."

**Weak answer:** "I'd install everything again on the server." (Perhaps the 14 rows come back. But then you don't know if they'll stay.)

**Interviewer follow-up:** *You've found them. There are fourteen, only on the laptop, and all of them are from the time between midnight and half past five in the morning.*

**Answer:** "Then it's the clock. The server lives in UTC, and India is five and a half hours ahead of it. So for the server, these rows still belong to the day before. I'd give the program the time zone of the people, as in [Ch 12](#py-night/h-two-clocks-one-moment)."

## Group 9: Tests and checks

These questions belong to chapter 9, [Nearly nothing](#py-tests).

> **Rahul:** "I had a test once that was green for a year. I loved it," he says.

### Q25. A colleague shows you a test that has been green for a whole year. What do you do before you trust it?

> **The idea:** Break the program for a moment. A good test wakes up.

> **Scenario:** Orders over 100 get ten percent off. The function gives back only these orders, with the new price. The test goes through the result and looks at each price.

**A good answer:** "I break the code, and look if the test gets red. Here, I take out the discount. If the test is still green, it never looked at the discount. And I see why. The test has two orders, for 40 and for 100, and neither of them is *over* 100. So the result is empty, the loop runs zero times, and nothing is compared. An empty loop finds no mistake. I'd write it in another way: one order for 200, and the answer is 180. And one for exactly 100, and it mustn't be in the result. I know these answers from my head, and not from the program."

```python
def big_orders_with_discount(orders):
    big = orders[orders["price"] > 100]
    return big.assign(price=big["price"] * 0.9)

def test_every_big_order_gets_cheaper():
    orders = pd.DataFrame({"price": [40, 100]})
    for price in big_orders_with_discount(orders)["price"]:
        assert price < 100

test_every_big_order_gets_cheaper()
print("green")

def big_orders_with_discount(orders):          # somebody takes out the discount
    return orders[orders["price"] > 100]

test_every_big_order_gets_cheaper()
print("still green")

result = big_orders_with_discount(pd.DataFrame({"price": [200]}))
print("200 becomes", result["price"].tolist(), "and it should be [180.0]")
```

```text
green
still green
200 becomes [200] and it should be [180.0]
```

(In a real project, `pytest` starts the test. Here, we call it ourselves.)

**Weak answer:** "If it's been green for a year, it's a very good test." (Or it's been asleep for a year. From the outside, you can't see the difference.)

**Interviewer follow-up:** *Do you do that with every old test?*

**Answer:** "No. I do it with the ones that protect something important, and with the tests for a place that I'm just changing. And with my own ones, on the day when I write them."

### Q26. There are 2,000 lines of code, and not one test. You have one day. Where do you begin?

> **The idea:** First hold the program still. Then ask the people what must never go wrong.

**A good answer:** "With one large test, and not with fifty small ones. I take the input of one real day, let the program run, and save the result. I give it a fixed day, because with today's date, the test would be red tomorrow. The test does the same again, and compares. That doesn't tell me if the program is right. It only tells me when something changes. But then I can touch the code without being afraid. In the afternoon, I ask the people who use the result: what has gone wrong before, and what would hurt somebody? From that, I make three or four small tests with tiny tables, and *they* tell me the right answers. In the evening, I say what's tested, and what isn't."

**Weak answer:** "I'd write a test for each function, from the top to the bottom." (In the evening, you've got as far as line 200, and nothing important is tested.)

**Interviewer follow-up:** *Next week, you change something, and the large test gets red. So is your change wrong?*

**Answer:** "I don't know yet. It says *different*, and not *wrong*. I look at the rows that are different. Perhaps the old result was wrong for years, and the test has protected a mistake. For that, I need somebody who knows the right answer."

### Q27. At night, 90,000 rows come in, and three of them have a price below zero. Should the program stop?

> **The idea:** Stop, warn, or put aside. A person decides that during the day, and then the program knows it at night.

**A good answer:** "First I'd ask what a price below zero means here. Perhaps that's how the shop writes it when somebody brings something back. Then my check is wrong, and not the row. If it's really a mistake, I don't stop the whole night because of three rows. I put them aside into their own file, with the reason, and go on. The log says *three rows put aside*, and one person gets this file in the morning. Then I add up: the rows in the result, and the rows in the other file. Together, that must be 90,000. But there has to be a limit, for example one in a hundred. Above that, the whole file is probably wrong, and I'd stop. I don't choose this limit alone."

**Weak answer:** "I'd filter them out." (Without a word? Then somebody will look for three rows in half a year.)

**Interviewer follow-up:** *When would you stop because of one single row?*

**Answer:** "When one row can spoil the whole result, or when it can't be taken back, for example when the program pays money after that."

## Group 10: Big tables

It's twenty to eleven. Rahul has stopped writing. He's listening now, and his coffee is getting cold.

These questions belong to chapter 10, [Forty minutes for one question](#py-big).

### Q28. A loop looks up the price for each order, and it takes forty minutes. You make it fast. How do you show that the answer is still right?

> **The idea:** The slow program is your best test. And sometimes, the fast one finds a mistake in it.

**A good answer:** "The loop goes through the whole price list again for each order. I'd replace it with one `merge`. Then I compare: the same number of rows, the same sum, and the same answer for some single orders. The number of rows comes first. If a product is in the price list twice, the `merge` gives me its orders twice. That's why I write `validate`, with `m:1`. It stops if the right side isn't unique. In this example, it does. And it shows me something else: the loop always took the first of the two prices, and it never said a word. So nobody knows if the slow program was right, either. Now somebody must tell me which price is the right one."

```python
from time import perf_counter

prices = pd.DataFrame({"product": [f"P{n}" for n in range(500)] + ["P7"],
                       "price": [10 + n % 90 for n in range(500)] + [99]})
orders = pd.DataFrame({"product": [f"P{n * 7 % 500}" for n in range(4_000)]})

start = perf_counter()
slow = [prices.loc[prices["product"] == p, "price"].iloc[0] for p in orders["product"]]
print(f"loop:  {len(slow):,} rows, sum {sum(slow):,}, {perf_counter() - start:.3f} seconds")

start = perf_counter()
fast = orders.merge(prices, on="product", how="left")
print(f"merge: {len(fast):,} rows, sum {fast['price'].sum():,}, {perf_counter() - start:.3f} seconds")

try:
    orders.merge(prices, on="product", how="left", validate="m:1")
except pd.errors.MergeError as error:
    print("stopped:", str(error).splitlines()[0])
print(prices[prices["product"] == "P7"].to_string(index=False))
```

```text
loop:  4,000 rows, sum 210,000, 0.817 seconds
merge: 4,008 rows, sum 210,792, 0.004 seconds
stopped: Merge keys are not unique in right dataset; not a many-to-one merge
product  price
     P7     17
     P7     99
```

Eight orders were for product P7, and each of them came out twice. The loop went through the whole price list 4,000 times.

**Weak answer:** "I'd use DuckDB, that's faster." (The question was how you *show* it.)

**Interviewer follow-up:** *Why didn't you simply delete the double price?*

**Answer:** "Because I don't know which one is wrong. Perhaps the 99 is new since yesterday. If I throw away one of the two, I decide what people pay."

### Q29. A CSV file has 3 GB, and the computer has 8 GB of memory. Does it fit?

> **The idea:** The size on the disk isn't the size in the memory. Weigh a small piece.

**A good answer:** "I don't know yet, but I can find out in two minutes. I read only 100,000 rows, with `nrows`, and ask how much memory they need, with `memory_usage(deep=True)`. An example: if 100,000 rows have 10 MB in the file, then 3 GB are about 30 million rows. If one row weighs 200 bytes in the memory, that's 6 GB. Of the 8 GB, perhaps 5 are free. So it doesn't even fit once, and pandas often makes copies. A table should fit two or three times. Then my answer is no. But perhaps we only need three of forty columns. Then I read only those. If not, I ask the file directly with DuckDB."

**Weak answer:** "Yes, 3 is less than 8." (A date or a word can be much heavier in the memory than in the file, or lighter. It depends on the types.)

**Interviewer follow-up:** *And if it just fits?*

**Answer:** "Then it works today. I'd look at how large the file was three months ago. If it grows, I'd rather change the way now than on the night when it stops."

### Q30. You move a report from pandas to DuckDB, and now it has one line more. Which of the two is right?

> **The idea:** pandas leaves out the rows with an empty key. SQL gives them a line of their own.

**A good answer:** "Both have done what they always do. In one row, the shop is empty. `groupby` in pandas leaves out such rows without a message. `GROUP BY` in SQL puts them together into one group. I check that: the groups of the old report add up to 70 less than the table. So the new one shows more of the truth. But I wouldn't just send it. I'd tell the people who read it: *there's a new line, it was hidden before, and now the total is complete.*"

```python
import duckdb

sales = pd.DataFrame({"shop": ["Kota", "Kota", None, "Sikar"], "price": [100, 50, 70, 30]})

old = sales.groupby("shop")["price"].sum()
print(old.to_string())
print("total:", old.sum(), "of", sales["price"].sum())

print(duckdb.sql("""
    select shop, sum(price) as price
    from sales
    group by shop
    order by shop
"""))
```

```text
shop
Kota     150
Sikar     30
total: 180 of 250
┌─────────┬────────┐
│  shop   │ price  │
│ varchar │ int128 │
├─────────┼────────┤
│ Kota    │    150 │
│ Sikar   │     30 │
│ NULL    │     70 │
└─────────┴────────┘
```

**Weak answer:** "The new one has a mistake. Yesterday, it was only two lines." (Yesterday was wrong, too. It was only quieter.)

**Interviewer follow-up:** *How would you have seen it earlier?*

**Answer:** "After each `groupby`, I compare the sum of the groups with the whole table. Or I write `dropna=False` from the beginning, and then pandas shows the empty group as well."

## Group 11: Spark

> **Rahul:** "Now it's getting good," he says. This is his favourite part.

These questions belong to chapter 11, [The last of two hundred](#py-spark).

### Q31. A Spark job hung at 199 of 200. A colleague has added one filter, and now it takes four minutes. Do you accept the change?

> **The idea:** A job can also get fast because it has stopped doing its work.

> **Scenario:** An online shop joins its orders with its customers. The new line leaves out all the orders with customer number 0.

**A good answer:** "Not yet. First I'd like to see how many orders go in, and how many come out. Let's say, a million go in, and 610,000 come out. Then he's thrown 390,000 orders away, and that's why it's fast. So I ask what the 0 means. Often, it's the guests, the people who buy without an account. Those are real orders, and they don't need this join, because there's no customer to look for. So I'd let only the others go through the join. That's a left join, and each customer may be in the customer table only once. The guests get the word *guest*, and then I put both parts together again. A million must come out, and I count them. If the 0 is really rubbish, it can go, but the number stands beside the result."

**Weak answer:** "Yes. The tests are green, and it's ten times faster." (Has a test counted the rows?)

**Interviewer follow-up:** *He says: "It's been like this in another report for a year, and nobody has complained."*

Rahul looks out of the window while he asks this.

**Answer:** "Nobody complains about rows that they can't see. I'd calculate the other report once more, with the zeros. Perhaps the difference doesn't matter there. But then we know it."

### Q32. After a Spark job, there are 4,000 tiny files in the folder. Where do they come from, and is it bad?

> **The idea:** Each task writes its own file. Many small tasks make many small files.

**A good answer:** "In Spark, the workers write the result themselves, each task its own piece. That's why the result is a folder, and not a file. For example: a job has 200 pieces at the end, and it writes one folder for each of 20 days. If each piece has rows for each day, that makes 4,000 files. No row is missing, so it isn't wrong. But the next program has to find and open 4,000 files, and with tiny files, that takes longer than reading them. So before I write, I bring the rows of one day together, with `repartition("day")`. That's a shuffle, but then each day has one file. If one day is very large, I leave it more pieces. `coalesce(8)` is cheaper, because nothing travels. But then the steps before it may also run in only eight pieces. Or I let the platform do it: tables in the Delta format, as in Databricks and Fabric, have the command `OPTIMIZE` for that."

(You can't run this here, because the browser has no workers.) More about it: [Azure Databricks and Apache Spark internals](#de-spark-internals).

**Weak answer:** "That's normal in Spark." (Yes, it is. And each program that reads this folder pays for it, every day.)

**Interviewer follow-up:** *Then why not `coalesce(1)`, always one beautiful file?*

**Answer:** "Because then one single worker has to do all of it, and the others watch. For a small result, that's fine. For a large one, I'm back at the last of two hundred."

### Q33. In pandas, your program keeps the newest of two double rows. In Spark, it sometimes keeps the old one. Why?

> **The idea:** In Spark, no row is the *last* one, until you name the order.

**A good answer:** "In pandas, I sort the table and keep the last row. That works, because a pandas table has an order. In Spark, the rows lie on many computers. When it looks for double rows, it brings the rows of each customer together, and nobody promises which one comes first. So sorting *before* it doesn't help. I have to write the rule into the question itself: for each customer, I number the rows, the newest one first, and keep number one. If two have the same day, a second column decides. Then the same row comes out each time."

```python
from duckdb.experimental.spark.sql import SparkSession

spark = SparkSession.builder.getOrCreate()
cards = pd.DataFrame({
    "customer": ["Lata", "Lata", "Raju", "Raju"],
    "town": ["Alwar", "Tonk", "Sikar", "Churu"],
    "changed": ["2026-08-20", "2026-08-03", "2026-08-21", "2026-08-21"],
    "number": [31, 12, 33, 34]})
spark.createDataFrame(cards).createOrReplaceTempView("cards")

spark.sql("""
    select customer, town, changed
    from (select *, row_number() over (partition by customer
                                       order by changed desc, number desc) as place
          from cards) as numbered
    where place = 1
    order by customer
""").show()
```

```text
┌──────────┬─────────┬────────────┐
│ customer │  town   │  changed   │
│ varchar  │ varchar │  varchar   │
├──────────┼─────────┼────────────┤
│ Lata     │ Alwar   │ 2026-08-20 │
│ Raju     │ Churu   │ 2026-08-21 │
└──────────┴─────────┴────────────┘
```

`partition by customer` begins to count again for each customer. Raju has two cards from the same day, so the higher number decides. More about such windows: [the chapter in the SQL track](#sql-windows).

**Weak answer:** "I'd sort before I remove the double ones." (That's a wish, and not a rule. Spark doesn't have to follow it.)

**Interviewer follow-up:** *How do you find out that a result isn't the same each time?*

**Answer:** "I run it twice on the same data and compare the two results, row by row. If they're different, I know it. If they're the same, it can be luck. So I also ask the data: is there a customer with two rows that my rule can't tell apart? If yes, the rule needs one more column."

## Group 12: The night

These questions belong to chapter 12, [The wrong button at three](#py-night).

### Q34. Your job starts at three. The supplier's file usually comes at half past two. Last night, it came at four. What did your job do?

> **The idea:** *It's three o'clock* isn't the same as *the file is there*.

**A good answer:** "I look into the log, because it depends on how I've written it. If I was careful, it stopped and said: *there's no file for today*. If I wasn't, it took yesterday's file, which was still lying there, and everything was green. So the day has to be in the name of the file, and I ask for exactly this day. And the job shouldn't trust the clock. If there's nothing at three, it looks again every quarter of an hour. Or the file itself starts the work. Azure Data Factory, for example, can begin when a file arrives. And at half past five at the latest, one person gets a message. All of this only works because I can run the job twice without doing any harm."

**Weak answer:** "I'd start it at five." (And one day, the file comes at six.)

**Interviewer follow-up:** *At four, the file is there. But it's only half finished, because it's still being copied.*

**Answer:** "Then I need a sign that it's complete. The supplier sends the large file first, and at the end a tiny second one, for example `ready.txt`, with the number of rows in it. My job waits for the tiny one, and then it compares. If the job starts by the clock, they can also write under another name first, and rename it at the end."

More about starting with a clock or with a file: [Azure Data Factory](#de-adf-orchestration/h-triggers-schedule-tumbling-window-and-storage-event).

## The last two questions

It's five past eleven. There's one line left on Rahul's sheet. But he turns his chair to the wall.

### Q35. "It's green, and every check has passed. Is everything all right?"

> **The idea:** A check compares the result with what came in. It can't see what never came in.

> **Rahul:** "Look at that! Eight mornings, and all green. As many things out as in. The list is there, it's complete, the day is right, 38 rooms. At half past eleven, I'm going to show it to everybody next door." He's smiling all over his face. "This isn't on my sheet. I only wanted to hear it from you, too. Is everything all right?"

He's so proud of it, and he's been so nice for a whole hour. She knows these checks from [Ch 12](#py-night/h-somebody-who-notices-the-silence), and all of them have passed.

Stop here for a moment. What would you say?

> **Neha:** "I don't know yet," she says. "What's normal?"

Rahul opens his mouth. For the first time today, nothing comes out.

> **Rahul:** "About 240 things a day," he says then. "On Sundays, it's fewer."
>
> **Neha:** "And for each room?"

He pushes the keyboard over to her. She reads the lists of the last twelve days, and makes one line for each room. A room without a thing has no row in a list. So she takes the names from the table of the rooms, and writes the zeros in, as in question 20:

```python
from pathlib import Path

files = sorted(Path("lists").glob("*.csv"))
lists = pd.concat([pd.read_csv(file).assign(day=file.stem) for file in files], ignore_index=True)
rooms = pd.read_csv("rooms.csv")["room"]

daily = lists.pivot_table(index="room", columns="day", values="number", aggfunc="count")
daily = daily.reindex(rooms).fillna(0).astype(int)

print(daily.sum().tail(5).to_string())
print("zeros in twelve days:", (daily == 0).sum().sum())
print("nothing on Sunday:", daily.index[daily["2026-09-06"] == 0].tolist())
```

```text
day
2026-09-02    239
2026-09-03    236
2026-09-04    268
2026-09-05    257
2026-09-06    204
zeros in twelve days: 14
nothing on Sunday: ['Anupgarh', 'Bikaner', 'Nathdwara']
```

All the rooms together look healthy. But yesterday, three of them had nothing at all.

> **Rahul:** "That happens. A week ago, it was Jaipur. Nobody had lost anything there. An empty list is an answer!"
>
> **Neha:** "Once, yes. But is it normal for *these* rooms?"

In a large room, eight things are normal, and in a small one, it's one. So she compares each room with itself. *Usual* is the median of the first eight days, the value in the middle. The last four days aren't in it, because they're the ones that she wants to test. And she takes four days together, so that one quiet Sunday can't decide it. In these four days, four times the usual number should've come in:

```python
before, last = daily.columns[:-4], daily.columns[-4:]
look = pd.DataFrame({"usual": daily[before].median(axis="columns"),
                     "four_days": daily[last].sum(axis="columns")})
look["missing"] = look["usual"] * 4 - look["four_days"]

print(look.sort_values("missing", ascending=False, kind="stable").head(4))
print(daily.loc[["Anupgarh", "Bikaner"]].T.tail(6))
```

```text
           usual  four_days  missing
room
Bikaner      6.5          0     26.0
Tonk         8.0         28      4.0
Anupgarh     1.0          1      3.0
Bharatpur    6.0         21      3.0
room        Anupgarh  Bikaner
day
2026-09-01         2        8
2026-09-02         1        6
2026-09-03         1        0
2026-09-04         0        0
2026-09-05         0        0
2026-09-06         0        0
```

Anupgarh has had nothing for three days. But it's a small room, and one thing a day is usual there. In Bikaner, it's six or seven things a day. And since Thursday, it's none.

> **Neha:** "One zero is an answer," she says. "Four of them are a question."

About 26 things are missing, out of nearly a thousand. Between a Friday and a Sunday, the difference is much larger than that. Nobody could've seen it on this screen.

> **Rahul:** "But the program has written a zero!"
>
> **Neha:** "The program has. Not Bikaner."

**A good answer:** "I don't know yet. Our checks compare the list with what the rooms have typed in. If a room types in nothing, nothing goes in and nothing comes out, and that fits perfectly. So I need another question: is it as usual? I'd compare each room with its own numbers, and not with the average of all. Then I find one room that usually has six things a day, and it's had none for four days. That isn't a proof. Perhaps the buses didn't run there. But it's worth a telephone call."

**Weak answer:** "Yes. All the checks are green." (That's the right answer to the question *have all the checks passed?* It wasn't the question.)

**Interviewer follow-up:** *Should the program send a message for each zero from now on?*

**Answer:** "No. In these twelve days, there were 14 zeros, and we know only four that mean something. Soon, nobody would read the messages. I'd say: a room that usually has three or more, and two empty days in a row. And the message comes only on the day when that begins. Here, it would've been one, on Saturday morning. For the small rooms, this rule doesn't help. So the room should say it itself, with one click: *nothing today*. Then a zero is an answer, and an empty field is a question."

Rahul has already picked up the telephone. In Bikaner, somebody answers after the first ring.

> **Rahul:** "Pankaj! It's the head office. Is everything all right?"

It's quiet for a long time.

> **Pankaj:** "I've written everything down," says the voice. "Really everything. In the exercise book."
>
> **Rahul:** "In which exercise book? Why not in the laptop?"
>
> **Pankaj:** "I wanted to say it today," he says. "It's gone."

It comes out piece by piece. The laptop of his room only worked with the cable in it. So in the night to Thursday, he took it to Jaipur with bus 40, to have it repaired. He took it out of his bag, because the bag was his pillow, and he pushed it under the seat. He slept for eight hours, and at ten past five, he got out, half asleep. In the shop, he opened his bag, and there was only the cable in it.

> **Rahul:** "And why didn't you go to Suresh? You were in the same town!"
>
> **Pankaj:** "Because of Gopal's kettle. That stayed on bus 40, too, and in the evening, it was back in Bikaner. So I went home and waited for the laptop. Since then, I've looked under the seats of every bus 40. The drivers asked me what I was looking for. I said: a button." He's silent for a moment. "I look after a lost property room, Rahul. Whom should I tell that I've lost it?"
>
> **Rahul:** "Me," he says. For once, he says it slowly. "In August, I lost an alarm clock on a bus. I didn't tell anybody, either."

Neha is holding her green folder with both hands.

> **Neha:** "Is it grey?" she asks. "With a camel on it?"

She saw it on Friday, on Suresh's shelf. She types one more line, and there it is:

```python
found = lists[lists["what"] == "laptop"]
print(found[["day", "room", "what", "colour", "line", "got_out"]].to_string(index=False))
```

```text
       day   room   what colour  line got_out
2026-09-03 Jaipur laptop   grey    40  Jaipur
```

Since the story with the kettle, the drivers walk through the bus at the last stop. So this time, nothing went home by itself. The driver gave the laptop to Suresh, and on Friday morning, it stood on the list. 37 rooms could read it.

> **Rahul:** "But why didn't you look at the list?"
>
> **Pankaj:** "I need the laptop for that."

And why has nobody noticed it for four days? Go through them, one after the other:

- **The program** gets one table from all the rooms. It would notice a missing table, but not a missing row.
- **The check at six in the morning** runs on the computer in each room. In Bikaner, there was no computer, so there was no check. The other 37 were green. Nobody had counted the green lines. That's the silence from [Ch 12](#py-night/h-somebody-who-notices-the-silence) again: no red line can also mean that nobody looked.
- **The first line**, *Bikaner: 0 new things*, only stands on the list for Bikaner. Nobody there could open it.
- **Suresh** did think of Bikaner. Since the kettle, he always calls the town where the bus began. He called on Thursday at seven, and nobody answered, because Pankaj was in Jaipur. The laptop didn't start without its cable, so it couldn't tell him anything, either. And by the ticket, which he'd looked up himself, the owner had got out in Jaipur. So the note hung at the bus stand there.
- **Pankaj** knew it, and he was ashamed.

Each of them had one piece of the story. Rahul dials Jaipur on the other telephone.

> **Rahul:** "Suresh! You've had the laptop from Bikaner since Thursday!"
>
> **Suresh:** "I know. It's on the list. Nobody's asked for it."
>
> **Pankaj:** "I'm asking for it!" he shouts from the first telephone.
>
> **Suresh:** "Then it can go."

### Q36. "Do you have a question for us?"

> **The idea:** Ask something that you really want to know, and that you'll need on the first bad day.

It's twenty past eleven. Anita is standing in the door. She's the head of the department, and the new job was her idea. She wants to take Rahul to the meeting, and she's heard the last part.

> **Anita:** "I only have one question," she says. "Do you have one for us?"

Neha looks at the green screen. It's still green.

> **Neha:** "Yes. Who looks at it when I'm ill?"

Rahul takes a breath, and lets it out again.

> **Anita:** "On paper, there's another name each week," she says. "But there are only two names on that paper. One has one evening a week, and the other one has a good heart and too many meetings. So the honest answer is: nobody. I've got money for one person. If this person is ill, we're back where we were this morning. I don't like that." She sits down. "What would you do?"
>
> **Neha:** "I'd write one page: what to do when it's red, and what to do when it's green and strange. Then I'd give it to somebody else, and stay at home for a day, to see if it works."
>
> **Anita:** "To whom?"
>
> **Neha:** "To Suresh. He's learned Python since July. On Friday, he asked me eighteen questions."

**A good answer:** "Yes, two. *Who looks at it when I'm not there?* And: *When was it last green and wrong, and what did you change after that?* If there's a second person and a written page, I can be ill. If not, I know what my first month looks like. And the second question tells me how you talk about mistakes. If the answer is *that never happens*, I'd be a little worried."

**Weak answer:** "No, you've explained everything." (Nobody has explained what happens at three at night, and it'll be your night.)

**Interviewer follow-up:** *And if we say that there'll never be a second person?*

**Answer:** "Then the program has to need me less: a repair that anybody can start with one line, and a message that says what to do. And we agree on what may wait, before I begin, and not when I have a fever."

## Four kinds of green

*Green* is only a colour. It gets a meaning from the question behind it. There are four of them:

| The question | Who answers it | What it can't see |
|---|---|---|
| Did the program end well? | The exit code and the log | A program that never started |
| Is the result there, complete, and for the right day? | A second program that looks from outside | Rows that never came in |
| Is it as usual? | A comparison of each part with its own past | A mistake that has always been there |
| Is it true? | A person who knows the place | What this person doesn't know, or doesn't like to say. And you can't ask them each night |

```mermaid
flowchart LR
  A["Did it end well?"] --> B["Is the result there?"]
  B --> C["Is it as usual?"]
  C --> D["Ask a person"]
```

The first two belong in every job. The third one needs some history, and twelve days are only a beginning. Later, compare a Sunday with other Sundays. And a new room has no *usual* yet, so somebody has to look at it by hand.

The fourth one is a telephone call. It's slow, it doesn't fit into any program, and today, only this one found the exercise book.

> **Limit:** *as usual* doesn't mean *right*. If a room has always forgotten a third of its things, the comparison finds nothing. It only sees a change.

## Rapid-fire round

Cover the right column with your hand, and answer each one in one short sentence. Be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| What's the mean of a column with True and False? | The share of True |
| Which rows does `groupby` leave out? | The ones with an empty key, unless you write `dropna=False` |
| `agg` or `transform`? | One line for each group, or the number of the group beside each row |
| Where does the axis of a bar chart begin? | At zero |
| What's the first test for a notebook? | Restart, run all, and compare the numbers |
| Which file has the exact versions? | `uv.lock` |
| What does exit code 0 mean? | The program says that all went well |
| When should a new test be red? | Once, before the repair |
| Test or data check? | A test after a change of the code, a check at each run |
| Why is Parquet smaller than CSV? | Equal things stand together, column by column |
| When is pandas enough? | When the table fits into the free memory two or three times |
| What starts the work in Spark? | An action, such as `show` or `count` |
| What's the most expensive thing in Spark? | The shuffle, when rows travel |
| Does 0 find 0 in a join? | Yes, every other 0. An empty field in Spark finds nothing |
| Cron `30 21 * * *` in UTC, what's that in India? | Three at night |
| How do you make a job safe for a second run? | One file for each day, written new, and renamed at the end |

## Key takeaways

At half past eleven, Rahul goes next door. Before that, he changes one word on his first slide. Now it says *37 rooms*.

Neha stays in his office. The laptop goes home with the next bus 40, tied to the seat behind the driver with a belt. But it won't be in Bikaner before the evening. And in the exercise book, there are 26 things. Neha had calculated 26. It's nearly never so exact, and she knows that. For four days, nobody has looked for their owners.

> **Neha:** "Read them to me," she says into the telephone. "I'll type."

She writes each thing under the day on which it was found. With today's date, Bikaner would have more than thirty things on tomorrow's list, and *usual* would be wrong for a while. After that, the program makes the four lists again. It takes the day as an argument, and it may run twice.

Pankaj reads slowly. He has something to say about each thing.

> **Pankaj:** "Number nineteen. One shoe. Brown. The left one. That's from Saturday."
>
> **Neha:** "Yes."
>
> **Pankaj:** "Number twenty-four. One shoe. Brown. That's from yesterday."
>
> **Neha:** "The right one?"

The telephone is put down on something. She hears steps, and then a cupboard.

> **Pankaj:** "They're a pair!"

The door opens. It's only ten to twelve, and Rahul is back. Behind him comes Anita.

> **Rahul:** "They asked if everything is all right. I said: I don't know yet." He says it slowly, one word after the other. "It was the shortest meeting of the year. Now they want to know what's normal."

Anita looks at Neha. She's sitting at Rahul's desk, with the telephone between her ear and her shoulder. The green folder is lying on the floor. The string is still tied to her wrist.

> **Anita:** "Why is she working?" she asks. "I haven't even told her that she gets the job."

Neha's fingers stop.

> **Anita:** "You can begin on Thursday. If you'd like to."
>
> **Neha:** "Yes!"
>
> **Pankaj:** "What do you mean, yes?" says the voice in the telephone. "I haven't read it yet. Number twenty-five. Umbrella, black."

- "I don't know yet" is a good beginning, if a number comes after it.
- A group with nothing in it isn't there. Take the list of who should be there from another table.
- A test that has never been red may be asleep. An empty loop is always green.
- The slow program is the test for the fast one. Compare the rows first.
- When a job suddenly gets fast, count what goes in and what comes out.
- The clock says that it's three. It doesn't say that the file is there.
- One zero is an answer. Four zeros, where there are usually six things, are a question.

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. Then take the next three.
- Take one report that you know, and write down what's usual for it. Would you notice if a part of it were missing?
- Do it with your hands: [the man who dropped the most balls](#labs/lab-py-groups), [nobody stays on the shore](#labs/lab-py-tests) and [bread for the wrong morning](#labs/lab-py-night).
- Go back to [part 1](#py-interview-tier1) if you want to repeat files, tables, dates and joins.

Do you want to go on with this page on your own computer? Then you need its files. These lines make them:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block. They write the lists of twelve days for 38 rooms. The things are invented, and so are the numbers. Only a few rooms have fixed numbers, so that the story is true.

```python
# files
import random
from pathlib import Path
import pandas, duckdb, typing_extensions  # the tools that read the files
rnd = random.Random(609)
ROOMS = """Ajmer,Alwar,Anupgarh,Banswara,Baran,Barmer,Beawar,Bharatpur,Bhilwara,Bikaner,Bundi,Chittorgarh,Churu,Dausa,Dholpur,Dungarpur,Hanumangarh,Jaipur,Jaisalmer,
Jalore,Jhalawar,Jhunjhunu,Jodhpur,Karauli,Kota,Merta,Mount Abu,Nagaur,Nathdwara,Pali,Pushkar,Rajsamand,Sawai Madhopur,Sikar,Sirohi,Sri Ganganagar,Tonk,Udaipur""".replace("\n", "").split(",")
# how many things there were in all the rooms together
total = {"2026-08-26": 231, "2026-08-27": 246, "2026-08-28": 284, "2026-08-29": 262, "2026-08-30": 198, "2026-08-31": 243,
         "2026-09-01": 251, "2026-09-02": 239, "2026-09-03": 236, "2026-09-04": 268, "2026-09-05": 257, "2026-09-06": 204}
# rooms whose numbers are written out, one for each day
fixed = {"Bikaner": [6, 7, 8, 6, 5, 7, 8, 6, 0, 0, 0, 0], "Jaipur": [2, 6, 9, 7, 0, 5, 6, 8, 7, 6, 8, 4],
         "Anupgarh": [1, 0, 2, 1, 0, 1, 2, 1, 1, 0, 0, 0], "Nathdwara": [0, 1, 1, 2, 1, 0, 1, 1, 0, 2, 1, 0], "Kota": [6, 5, 7, 6, 2, 5, 6, 4, 5, 7, 6, 3]}
others = [room for room in ROOMS if room not in fixed]
size = {room: rnd.choice([5, 6, 7, 8, 9]) for room in others}
Path("lists").mkdir()
Path("rooms.csv").write_text("room\n" + "\n".join(ROOMS) + "\n")
for i, (day, many) in enumerate(total.items()):
    count = {room: numbers[i] for room, numbers in fixed.items()}
    count.update({room: max(1, size[room] + rnd.choice([-1, 0, 0, 1])) for room in others})
    while sum(count.values()) != many:  # a little more or less, until the day is right
        room, step = rnd.choice(others), 1 if sum(count.values()) < many else -1
        if count[room] + step >= max(2, size[room] - 4):
            count[room] += step
    lines = ["room,number,what,colour,line,got_out,how"]
    for room in ROOMS:
        for n in range(count[room]):
            what, colour = rnd.choice(["umbrella", "bag", "bottle", "cap", "book", "keys", "scarf"]), rnd.choice(["black", "blue", "green", "red", "brown"])
            lines.append(f"{room},{21_600 + i * 40 + n},{what},{colour},{rnd.randint(1, 90)},{rnd.choice(ROOMS)},ticket")
    if day == "2026-09-03":
        first = next(n for n, line in enumerate(lines) if line.startswith("Jaipur,"))
        lines[first] = f"Jaipur,{lines[first].split(',')[1]},laptop,grey,40,Jaipur,ticket"
    (Path("lists") / f"{day}.csv").write_text("\n".join(lines) + "\n")
```

</details>

## Sources

- pandas documentation: [Group by: split-apply-combine](https://pandas.pydata.org/docs/user_guide/groupby.html)
- pandas documentation: [DataFrame.reindex](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.reindex.html)
- pandas documentation: [DataFrame.merge](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.merge.html)
- pandas documentation: [read_csv](https://pandas.pydata.org/docs/reference/api/pandas.read_csv.html)
- Python documentation: [Default argument values](https://docs.python.org/3/tutorial/controlflow.html#default-argument-values)
- pytest documentation: [Get started](https://docs.pytest.org/en/stable/getting-started.html)
- PySpark documentation: [DataFrame.coalesce](https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.DataFrame.coalesce.html)
- PySpark documentation: [functions.first, and why it isn't the same each time](https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.functions.first.html)
- Microsoft Learn: [Jobs in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/jobs)
- Microsoft Learn: [Create a trigger that runs a pipeline in response to a storage event](https://learn.microsoft.com/en-us/azure/data-factory/how-to-create-event-trigger)
