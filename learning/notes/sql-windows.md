---
title: Ch 5 · Window functions
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Learn to put a sum, a rank or the row before beside each row, with OVER, PARTITION BY, ROW_NUMBER and LAG. See how a running total can show missing money that was never missing. Told in a tailor's shop with one cash box. Every query on the page ran on a real PostgreSQL.
---

In the evening, the money in the box is right. But a list says that 500 rupees were gone at half past twelve, and back forty minutes later. A man who has run this shop for eleven years puts his key on the counter. After this page, you can write such a list yourself, line by line. And you know why it can be wrong about a person.

## Learning objectives

After reading this page, you'll be able to:

- Put a sum or a count beside each row, without losing the rows.
- Find the newest row of each group with `ROW_NUMBER`.
- Choose between `ROW_NUMBER`, `RANK` and `DENSE_RANK`.
- Write a running total that is right for every single line.
- Compare a row with the row before it.
- Explain what a window frame is, and why the normal one can surprise you.

## In short

`GROUP BY` makes one line out of many. A **window function** also looks at many rows, but it keeps every row. The answer simply stands beside it.

You recognise it by the word `OVER`. In the brackets, you say which rows the function may look at:

1. `OVER ()`: all rows.
2. `OVER (PARTITION BY clerk)`: only the rows of the same clerk.
3. `OVER (ORDER BY id)`: from the first row up to this one. That's a running total.

The big trap is number 3. If two rows are equal in the `ORDER BY`, the database takes them **together**. Then both show the same running total, and one of them is wrong. So sort by something that is never equal, for example by the time **and** the `id`.

You can't use a window function in `WHERE`. Calculate it in a `WITH` step first, and filter after that.

You need [Ch 3 · Groups and sums](#sql-grouping) and [Ch 4 · Queries inside queries](#sql-subqueries) for this page: `SUM`, `GROUP BY` and `WITH`.

## Words you need

| Word | Simple meaning |
|---|---|
| Window function | A function that looks at several rows, but keeps each row |
| Window | The rows that the function may look at, for one row |
| `OVER` | The word that turns a normal function into a window function |
| `PARTITION BY` | Cuts the rows into groups, and each group has its own window |
| Running total | The sum of all rows up to this one, like the balance in a bank book |
| Frame | The part of the window that counts for the current row |
| Peers | Rows that are equal in the `ORDER BY` |
| `ROW_NUMBER` | 1, 2, 3 and so on, never the same number twice |
| `RANK` | Equal values get the same place, and then there's a gap |
| `LAG` | The value from the row before |

## Thursday, 18:30: the key on the counter

The street in Old Market is closed. So all customers came to Station today, to the smallest shop. Kavya stood beside Pankaj at the counter. For the first time, two people put money into the same box.

Pankaj has a habit. A few times a day, he counts the box and writes the number into the cash book.

At half past six, Sunita comes to fetch the money. On her phone, she has a new list from Neha. It shows how much should be in the box, and how much Pankaj counted:

| booked_at | in_the_book | counted | difference |
|---|---|---|---|
| 11:50 | 3250 | 3250 | 0 |
| 12:30 | 4250 | 3750 | -500 |
| 13:10 | 4650 | 4650 | 0 |

> **Sunita:** "At half past twelve, 500 rupees were missing. And forty minutes later, they're back."

She doesn't say more. She doesn't have to.

> **Pankaj:** "I've been here for eleven years."

He takes the key of the shop out of his pocket and puts it on the counter. At half past seven, he wants to lock up for the last time.

> **Kavya:** "Neha, how did you make this list?"

There's one hour left. This page is the way from the first query to that list, and to the mistake in it.

## A sum that keeps its rows

This is the cash book of the day, the table `cash`. The amounts are in rupees. A minus means that somebody took money out to buy something:

| id | booked_at | clerk | what | amount | counted |
|---|---|---|---|---|---|
| 1 | 09:00 | Pankaj | Start | 2000 | 2000 |
| 2 | 09:40 | Pankaj | Kurta, the rest | 400 | (empty) |
| 3 | 10:20 | Kavya | Shirt, first part | 500 | 2900 |
| 4 | 11:05 | Pankaj | Thread | -150 | (empty) |
| 5 | 11:50 | Kavya | Blouse, first part | 500 | 3250 |
| 6 | 12:30 | Pankaj | Kurta, first part | 500 | 3750 |
| 7 | 12:30 | Kavya | Suit, first part | 500 | (empty) |
| 8 | 13:10 | Kavya | Kurta, the rest | 400 | 4650 |
| 9 | 15:00 | Pankaj | Buttons | -100 | (empty) |
| 10 | 16:45 | Kavya | Blouse, the rest | 150 | 4700 |

The database also shows the seconds of a time. We leave them out on this page.

In chapter 3, `SELECT SUM(amount) FROM cash` gave one line: 4700. That fits the box. But the ten bookings are gone, and nobody can see where something happened. With two more words, they stay:

```sql
SELECT id, amount,
       SUM(amount) OVER () AS total
FROM cash
ORDER BY id;
```

Ten rows come back, and each one has 4700 beside it. This drawing shows the difference:

```mermaid
flowchart LR
  A["10 bookings"] --> B["GROUP BY"]
  A --> C["Window function"]
  B --> D["1 line: only the sum"]
  C --> E["10 lines: each with the sum"]
```

- `OVER` says: "Look at other rows, but don't fold them together."
- The empty brackets mean: look at all rows.
- `SUM`, `COUNT`, `AVG`, `MIN` and `MAX` can all do this.

Think of a class photo. `GROUP BY` writes "30 children" on a card and puts the photo away. A window function writes the number next to each face.

## PARTITION BY: one window for each clerk

Who booked how much? You want this number beside each booking, but only for the same person. For that, there's `PARTITION BY`:

```sql
SELECT id, clerk, amount,
       SUM(amount) OVER (PARTITION BY clerk) AS per_clerk
FROM cash
ORDER BY clerk, id;
```

| id | clerk | amount | per_clerk |
|---|---|---|---|
| 3 | Kavya | 500 | 2050 |
| 5 | Kavya | 500 | 2050 |
| 7 | Kavya | 500 | 2050 |
| 8 | Kavya | 400 | 2050 |
| 10 | Kavya | 150 | 2050 |
| 1 | Pankaj | 2000 | 2650 |
| 2 | Pankaj | 400 | 2650 |
| 4 | Pankaj | -150 | 2650 |
| 6 | Pankaj | 500 | 2650 |
| 9 | Pankaj | -100 | 2650 |

- `PARTITION BY clerk` puts a wall between Kavya's rows and Pankaj's rows. No window looks over the wall.
- 2,050 and 2,650 make 4,700. The parts add up to the whole, as always.
- You know this idea from chapter 4: "compared with its own shop". There, the inner query ran for each row. Here, it's one short line.

> **`PARTITION BY` or `GROUP BY`?** Both cut the rows into groups. `GROUP BY` gives one line for each group. `PARTITION BY` gives all lines and lets the function look only at its own group.

## ROW_NUMBER: number the rows of each group

Sunita asks a simple thing: "What did each of you book last?" `MAX(booked_at)` would give the time, but not the row that belongs to it. She wants the whole row.

First, give each row a number. Begin again with 1 for each clerk, and begin with the newest:

```sql
SELECT id, clerk, booked_at,
       ROW_NUMBER() OVER (PARTITION BY clerk
                          ORDER BY booked_at DESC, id DESC) AS rn
FROM cash
ORDER BY clerk, rn;
```

These are the first two rows of each clerk:

| id | clerk | booked_at | rn |
|---|---|---|---|
| 10 | Kavya | 16:45 | 1 |
| 8 | Kavya | 13:10 | 2 |
| 9 | Pankaj | 15:00 | 1 |
| 6 | Pankaj | 12:30 | 2 |

- `ROW_NUMBER()` has empty brackets. It doesn't need a column, because it only counts lines.
- The `ORDER BY` inside `OVER` decides who gets number 1. The one at the end only sorts your list. They're two different things.
- Number 1 is now the newest row of each clerk. So you only have to keep the rows with a 1.

How do you keep only these? That's the next step, and it has a small surprise.

## Why WHERE can't see a window

Neha writes the obvious thing, with the window function in the filter:

```sql
SELECT id
FROM cash
WHERE ROW_NUMBER() OVER (ORDER BY id) = 1;
```

The database refuses: `window functions are not allowed in WHERE`. You saw the reason with `HAVING`. The parts of a query work one after the other:

```mermaid
flowchart LR
  A["FROM and WHERE"] --> B["GROUP BY and HAVING"]
  B --> C["Window functions"]
  C --> D["ORDER BY and LIMIT"]
```

When `WHERE` works, the numbers don't exist yet. The way out is a step with a name, as in the last chapter. First number the rows, and then filter:

```sql
WITH numbered AS (
  SELECT id, clerk, booked_at, what,
         ROW_NUMBER() OVER (PARTITION BY clerk
                            ORDER BY booked_at DESC, id DESC) AS rn
  FROM cash
)
SELECT clerk, id, booked_at, what
FROM numbered
WHERE rn = 1
ORDER BY clerk;
```

| clerk | id | booked_at | what |
|---|---|---|---|
| Kavya | 10 | 16:45 | Blouse, the rest |
| Pankaj | 9 | 15:00 | Buttons |

This pattern is worth learning by heart: **number, then filter**. You'll need it for the newest order of each customer, the best three products of each shop, and for double rows that must go.

> **Rule:** For "the newest row of each group", number the rows of each group, newest first. Keep number 1.

## Equal values: ROW_NUMBER, RANK or DENSE_RANK

Nisha wants to look at the three largest bookings first. But what's "the third largest", if four bookings have the same amount? There are three ways to give places:

```sql
SELECT id, amount,
       ROW_NUMBER() OVER (ORDER BY amount DESC, id) AS row_number,
       RANK()       OVER (ORDER BY amount DESC)     AS rank,
       DENSE_RANK() OVER (ORDER BY amount DESC)     AS dense_rank
FROM cash
WHERE amount > 0
ORDER BY amount DESC, id;
```

| id | amount | row_number | rank | dense_rank |
|---|---|---|---|---|
| 1 | 2000 | 1 | 1 | 1 |
| 3 | 500 | 2 | 2 | 2 |
| 5 | 500 | 3 | 2 | 2 |
| 6 | 500 | 4 | 2 | 2 |
| 7 | 500 | 5 | 2 | 2 |
| 2 | 400 | 6 | 6 | 3 |
| 8 | 400 | 7 | 6 | 3 |
| 10 | 150 | 8 | 8 | 4 |

You know this from a race. Two runners cross the line together, and both get silver. Is the next one third or fourth?

- `ROW_NUMBER` always counts on. Among equal rows, the `id` decides here.
- `RANK` gives equal rows the same place. After four second places, the next one is sixth.
- `DENSE_RANK` does the same, but without a gap. The next one is third.

| Your question | Take |
|---|---|
| I need exactly one row for each group | `ROW_NUMBER` |
| The best three places, and nobody with an equal value may be left out | `RANK` |
| The three highest different amounts | `DENSE_RANK` |

**The fact that decides:** may two equal rows get the same number? If Nisha takes `ROW_NUMBER` up to 3, she sees the bookings 1, 3 and 5. The two bookings from half past twelve are missing. With `RANK` up to 3, all four equal bookings are there.

## A running total: the book line by line

It's five to seven. Now to the list itself. For each line, Sunita wants to know: how much should be in the box at this moment? That's everything from the first line up to this one. You only need an `ORDER BY` inside `OVER`:

```sql
SELECT id, booked_at, amount,
       SUM(amount) OVER (ORDER BY booked_at) AS in_the_book
FROM cash
ORDER BY id;
```

These are the first five lines:

| id | booked_at | amount | in_the_book |
|---|---|---|---|
| 1 | 09:00 | 2000 | 2000 |
| 2 | 09:40 | 400 | 2400 |
| 3 | 10:20 | 500 | 2900 |
| 4 | 11:05 | -150 | 2750 |
| 5 | 11:50 | 500 | 3250 |

- Without `ORDER BY`, the window has all rows. With `ORDER BY`, it only goes up to the current row.
- So the window grows from line to line. The sum grows with it, or it falls when the amount has a minus.
- It's like the balance in a bank book: old balance and new booking make the new balance.

Compare it with the numbers that Pankaj counted: 2,000, then 2,900, then 3,250. All of them fit. So the idea is right.

> **Neha:** "This is my query. I found it on the internet, and I checked the first five lines by hand."
>
> **Nisha:** "Only the first five?"

## Two payments in the same minute

Now the next three lines, from the same query, with Pankaj's numbers beside them:

| id | booked_at | clerk | amount | in_the_book | counted |
|---|---|---|---|---|---|
| 6 | 12:30 | Pankaj | 500 | 4250 | 3750 |
| 7 | 12:30 | Kavya | 500 | 4250 | (empty) |
| 8 | 13:10 | Kavya | 400 | 4650 | 4650 |

Look at the lines 6 and 7. Both show 4250. How can that be? Before them, there were 3,250 in the box. After Pankaj's 500, there must be 3,750.

The query sorts by `booked_at`, and both lines say 12:30. For the database, they stand at the same place. It can't say which one came first, so it takes **both together**. Such equal rows are called **peers**:

```mermaid
flowchart LR
  A["3250 at 11:50"] --> B["12:30: two equal rows"]
  B --> C["Line 6 shows 4250"]
  B --> D["Line 7 shows 4250"]
```

So line 6 already holds Kavya's 500. But Pankaj counted before Kavya put her money in. **Nothing was missing.** The list was half a minute ahead of him.

The repair is one more column in the `ORDER BY`. The `id` is never equal:

```sql
SELECT id, booked_at, amount,
       SUM(amount) OVER (ORDER BY booked_at, id) AS in_the_book,
       counted,
       counted - SUM(amount) OVER (ORDER BY booked_at, id) AS difference
FROM cash
ORDER BY id;
```

| id | booked_at | amount | in_the_book | counted | difference |
|---|---|---|---|---|---|
| 1 | 09:00 | 2000 | 2000 | 2000 | 0 |
| 2 | 09:40 | 400 | 2400 | (empty) | (empty) |
| 3 | 10:20 | 500 | 2900 | 2900 | 0 |
| 4 | 11:05 | -150 | 2750 | (empty) | (empty) |
| 5 | 11:50 | 500 | 3250 | 3250 | 0 |
| 6 | 12:30 | 500 | 3750 | 3750 | 0 |
| 7 | 12:30 | 500 | 4250 | (empty) | (empty) |
| 8 | 13:10 | 400 | 4650 | 4650 | 0 |
| 9 | 15:00 | -100 | 4550 | (empty) | (empty) |
| 10 | 16:45 | 150 | 4700 | 4700 | 0 |

Every difference is 0.

> **Kavya:** "Half past twelve! We stood side by side. He took the money for the kurta, and I took it for the suit."

> **Rule:** In a running total, the `ORDER BY` must never have two equal rows. Add the primary key at the end.

## Where does a window begin and end?

Why does the database do such a strange thing? Because of the **frame**. The frame says which part of the window counts for the current row. If you write only `ORDER BY`, you get this one:

`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`

In simple words: from the beginning up to the current row, **and all rows that are equal to it**. The word `RANGE` looks at values. The word `ROWS` counts lines. So you can write the frame yourself:

```sql
SELECT id, amount,
       SUM(amount) OVER (ORDER BY booked_at, id
                         ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS last_three
FROM cash
ORDER BY id;
```

This one adds up only the current line and the two before it. This table shows what different frames give:

| Frame | Which lines count for line 8 | Sum |
|---|---|---|
| `ROWS UNBOUNDED PRECEDING` | 1 to 8 | 4650 |
| `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` | 6, 7 and 8 | 1400 |
| `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING` | 1 to 10 | 4700 |

The frame also explains another surprise. `LAST_VALUE(what) OVER (ORDER BY booked_at, id)` sounds like "the last booking of the day". But the frame ends at the current row. So each row gets its own value back. For the real last one, write the third frame from the table.

> **Is `ROWS` alone enough as a repair?** Not quite. With `ROWS` and two equal times, each line gets its own sum. But which of the two comes first is left to the database, and it can change from one day to the next. Only a clear order makes the list the same each time.

## A filter that comes too early

> **Sunita:** "Show me only the time after noon, please."

Neha adds one line to the query, `WHERE booked_at >= '12:00'`. No error. But look at the first number:

| id | booked_at | amount | in_the_book |
|---|---|---|---|
| 6 | 12:30 | 500 | 500 |
| 7 | 12:30 | 500 | 1000 |
| 8 | 13:10 | 400 | 1400 |

500 rupees in the box at half past twelve? `WHERE` works before the window functions. It threw the whole morning away, and the sum began at zero.

So calculate first, with all rows. Then filter:

```sql
WITH book AS (
  SELECT id, booked_at, amount,
         SUM(amount) OVER (ORDER BY booked_at, id) AS in_the_book
  FROM cash
)
SELECT id, booked_at, amount, in_the_book
FROM book
WHERE booked_at >= '12:00'
ORDER BY id;
```

| id | booked_at | amount | in_the_book |
|---|---|---|---|
| 6 | 12:30 | 500 | 3750 |
| 7 | 12:30 | 500 | 4250 |
| 8 | 13:10 | 400 | 4650 |
| 9 | 15:00 | -100 | 4550 |
| 10 | 16:45 | 150 | 4700 |

The two queries look almost the same. **The fact that decides:** should the rows that you don't see still count? For a balance, yes. Then the filter belongs outside.

The same happens with a rank. If you filter first, the best of the rest becomes number 1.

## LAG: look at the row before

Sunita sees something else. After ten past one, there's a long time without any booking.

> **Sunita:** "How long was nobody at the counter?"

For that, each row must look at the row before it. `LAG` does this:

```sql
SELECT id, booked_at,
       booked_at - LAG(booked_at) OVER (ORDER BY booked_at, id) AS pause
FROM cash
ORDER BY id;
```

The answer has ten rows. These are the last four:

| id | booked_at | pause |
|---|---|---|
| 7 | 12:30 | 00:00 |
| 8 | 13:10 | 00:40 |
| 9 | 15:00 | 01:50 |
| 10 | 16:45 | 01:45 |

- `LAG(booked_at)` takes the time from the row before. The difference is the pause.
- `LEAD` looks the other way, at the row after.
- The first row has no row before it. So its pause is empty, not zero.

> **Pankaj:** "One hour and fifty minutes. There was no train. We ate, and Kavya sewed on buttons until we had none left."

`LAG` answers many everyday questions: how much more than last month? How many days since the last order? Did the status change?

> **Watch out!** "The row before" depends on the `ORDER BY` alone. And with several customers in one table, you need `PARTITION BY`, too. Without it, the first order of one customer is compared with the last order of another.

## Groups first, then a window

One thing still worries Sunita. "What part of our money does each shop bring in?" You need the sum of each shop **and** the sum of everything. A window function can also look at finished groups. This query uses the 12 orders from chapter 3:

```sql
SELECT shop,
       SUM(price) AS total,
       ROUND(100.0 * SUM(price) / SUM(SUM(price)) OVER ()) AS percent
FROM orders
GROUP BY shop
ORDER BY total DESC;
```

| shop | total | percent |
|---|---|---|
| Lake Road | 15350 | 52 |
| Old Market | 11650 | 40 |
| Station | 2350 | 8 |

`SUM(SUM(price)) OVER ()` looks strange, but you can read it from the inside out:

1. `SUM(price)` is the normal sum. `GROUP BY` makes one for each shop.
2. `SUM(...) OVER ()` adds up these three finished sums. That's 29,350.
3. The first number divided by the second one gives the part.

In chapter 4, a sum inside an average gave an error. Here it works, because the outer function has `OVER`. It comes later, when the groups are ready.

## One pass instead of ten

You could also write the running total with a subquery from the last chapter: for each row, add up all rows before it. The answer is the same. But look at what the database does. These are two real plans for our ten rows:

| Way | What the plan says | Table read |
|---|---|---|
| Subquery for each row | `SubPlan 1`, `loops=10` | Once for the list, and ten more times |
| Window function | `Sort`, then `WindowAgg`, `loops=1` | Once |

The window function sorts the rows once and then goes through them from top to bottom. It keeps the sum in its head, as you do with a bank book. With ten rows, nobody feels the difference. With a hundred thousand rows, the subquery would go through the table a hundred thousand times.

| You want | Take | Why not the others |
|---|---|---|
| One line for each group | `GROUP BY` | A window keeps all rows |
| Each row, with a number about its group | Window function | A subquery may run for each row |
| Only a yes or a no | `EXISTS` | The others calculate too much |

> 🔗 **For experts:** an index on the columns of `PARTITION BY` and then of `ORDER BY` can save the sorting. More about that in [Indexes](#db-indexing).

## How to check a running total

Neha checked five lines, and all five were right. The mistake was in line 6. A running total needs other tests:

1. **The last line** must be equal to the plain sum. Here, both are 4,700. But the wrong list passed this test, too!
2. **Each step** must be equal to the amount. From 3,250 to 4,250, that's 1,000. But the amount in line 6 is 500. Here's the mistake.
3. **Look for equal rows** in the column that you sort by. That's a small query:

```sql
SELECT booked_at, COUNT(*) AS bookings
FROM cash
GROUP BY booked_at
HAVING COUNT(*) > 1;
```

One row comes back: 12:30, with 2 bookings. Whenever such a list isn't empty, your `ORDER BY` needs one more column.

> **Nisha:** "Don't test the easy lines. Test the strange ones: two at the same time, an empty field, the first row and the last one."

And there's one more test, and it isn't about SQL. This list spoke about a person. Before you show such a list, ask the person what happened at that minute.

## Messages and silent mistakes

These are the mistakes from Neha's Thursday. The first three stop you. The last four don't:

| What Neha wrote | What the database did | What it means |
|---|---|---|
| `WHERE ROW_NUMBER() OVER (...) = 1` | window functions are not allowed in WHERE | Number first in a `WITH` step, then filter |
| `RANK()` without `OVER` | window function rank requires an OVER clause | Say which rows it may look at |
| `GROUP BY clerk` and `SUM(amount) OVER (...)` | column "cash.amount" must appear in the GROUP BY clause or be used in an aggregate function | After the groups, there are no single amounts any more |
| `SUM(amount) OVER (ORDER BY booked_at)` | Two lines show 4250 | Equal times are taken together. Add the `id` |
| `WHERE booked_at >= '12:00'` in the same query | The balance begins at zero | The filter works before the window |
| `LAST_VALUE` with only an `ORDER BY` | Each row gets its own value | The frame ends at the current row |
| `ROW_NUMBER` with equal values | One of the equal rows is left out | Take `RANK`, or say which one should win |

## The same windows on Azure SQL

`OVER`, `PARTITION BY`, `ROW_NUMBER`, `RANK`, `LAG` and the frames with `ROWS` work in PostgreSQL, in Azure SQL Database and in SQL Server. The trap with equal rows is the same in all of them, because the normal frame is the same. These things are different:

| What you want | PostgreSQL | Azure SQL and SQL Server |
|---|---|---|
| `ROW_NUMBER` without `ORDER BY` | Allowed, but the order is left to chance | Not allowed |
| A pause between two times | `booked_at - LAG(booked_at) ...` | `DATEDIFF(minute, LAG(booked_at) ..., booked_at)` |
| Give a window a name and use it twice | `WINDOW w AS (...)` | The same, from SQL Server 2022 on and in Azure SQL Database, with compatibility level 160 |
| `RANGE` with a distance, such as "the last 7 days" | Allowed | Not allowed. `RANGE` only knows the beginning, the end and the current row |

> 🔗 **Later:** a balance is asked for again and again. Should you save it in the table, or calculate it each time? That's a question of design, and it comes in the second part of this track.

## Production checklist: before you show a running total

- [ ] The `ORDER BY` inside `OVER` ends with a column that is never equal.
- [ ] The last line is equal to the plain sum.
- [ ] I looked for rows with the same time, and I checked one of them by hand.
- [ ] My filter stands outside, if the hidden rows should still count.
- [ ] I have `PARTITION BY`, if there are several customers, shops or accounts.
- [ ] For places, I know what happens with equal values.
- [ ] If the list speaks about a person, I asked them first.

## Interview corner

Window functions are in almost every SQL interview. The favourite question is the newest row of each group. The better question is the one about equal rows.

**1. What's the difference between `GROUP BY` and a window function?**

<details><summary>Show answer</summary>

`GROUP BY` folds the rows of a group into one line. A window function also calculates over several rows, but each row stays. So I can show a single order and the total of its customer side by side.

</details>

**2. How do you get the newest order of each customer?**

<details><summary>Show answer</summary>

In a `WITH` step, I number the orders with `ROW_NUMBER`, partitioned by customer and sorted by date, newest first. As a last sort column, I take the order's `id`, so that the choice is clear when two dates are equal. Outside, I keep the rows with number 1.

I can't filter in the same query, because `WHERE` works before the window functions.

</details>

**3. `RANK`, `DENSE_RANK` and `ROW_NUMBER`: what's the difference?**

<details><summary>Show answer</summary>

They differ only when values are equal. `ROW_NUMBER` gives different numbers anyway. `RANK` gives the same number and leaves a gap after it. `DENSE_RANK` gives the same number without a gap.

</details>

**4. A running balance shows the same number for two payments. Why?**

<details><summary>Show answer</summary>

The `ORDER BY` has equal values, for example the same date. The normal frame is `RANGE` up to the current row, and that includes all rows with an equal value. So both rows get the sum of both payments.

I add a unique column to the `ORDER BY`. I can also write `ROWS UNBOUNDED PRECEDING`, but without a unique order, the lines could still change places.

</details>

## Check your understanding

**1. What does `OVER ()` with empty brackets mean?**

<details><summary>Show answer</summary>

The function looks at all rows of the answer. Each row stays, and each one gets the same number beside it.

</details>

**2. Three people have the points 90, 90 and 80. Which place does the third one get with `RANK`, and which with `DENSE_RANK`?**

<details><summary>Show answer</summary>

Third place with `RANK`, because two people are before them. Second place with `DENSE_RANK`, because there's only one higher value.

</details>

**3. You want the balance of an account for March only. Where does the filter for March belong?**

<details><summary>Show answer</summary>

Outside. First calculate the balance over all payments in a `WITH` step, and then show only March. Otherwise the balance begins at zero on the first of March.

</details>

**4. Why does the first row have an empty field with `LAG`?**

<details><summary>Show answer</summary>

There's no row before it. The database doesn't know a value, so it gives an empty field. With a third value in the brackets, such as `LAG(amount, 1, 0)`, you can choose another one.

</details>

## Key takeaways

At twenty-five past seven, Sunita had read the new list, all ten lines. Then she had pushed the key back over the counter. "I looked at a list," she said, "and not at you." And before Pankaj locked up, he counted the box once more, out of habit.

- A window function looks at many rows and keeps each one. You recognise it by `OVER`.
- `PARTITION BY` gives each group its own window. `ORDER BY` lets the window grow from row to row.
- For the newest row of each group: number the rows, then keep number 1.
- Equal rows are taken together in a running total. Add a column that is never equal.
- `WHERE` works before the window. If hidden rows should count, filter outside.
- `ROW_NUMBER`, `RANK` and `DENSE_RANK` differ only when values are equal.
- A list isn't a proof. Before it speaks about a person, check the strange lines, and ask.

## Next steps

- Go on with the story: [Ch 6 · Change data safely](#sql-change). It's the same evening, and Neha changes two dates. The database says sixteen.
- Practise now, in the browser: [Lata turns her bag inside out](#labs/lab-sql-first-window). It takes 20 minutes, and the page checks your query.
- The same trap with bank accounts: [The balance after every payment](#labs/lab-sql-running-total).
- A fair prize for equal sales: [Three winners for each shop](#labs/lab-sql-top-n).
- Can you explain it to somebody else? Try [the first eighteen interview questions](#sql-interview-tier1). They cover chapters 1 to 5.
- Read again how to write a query in steps: [Ch 4 · Queries inside queries](#sql-subqueries).

## Sources

- PostgreSQL documentation: [Tutorial, window functions](https://www.postgresql.org/docs/current/tutorial-window.html)
- PostgreSQL documentation: [Window functions](https://www.postgresql.org/docs/current/functions-window.html)
- PostgreSQL documentation: [Window function calls and frames](https://www.postgresql.org/docs/current/sql-expressions.html)
- Microsoft Learn: [OVER clause](https://learn.microsoft.com/en-us/sql/t-sql/queries/select-over-clause-transact-sql)
- Microsoft Learn: [WINDOW clause](https://learn.microsoft.com/en-us/sql/t-sql/queries/select-window-transact-sql)
- Microsoft Learn: [ROW_NUMBER](https://learn.microsoft.com/en-us/sql/t-sql/functions/row-number-transact-sql)
- Microsoft Learn: [LAG](https://learn.microsoft.com/en-us/sql/t-sql/functions/lag-transact-sql)
