---
title: Ch 1 · Ask one table a question
track: SQL and Data Modelling from Zero
date: 2026-12-27
summary: Learn to ask a database table a question with SELECT, WHERE, ORDER BY and LIMIT, and find the rows that an empty field hides. Told in a tailor's shop on the evening before a wedding. Every query on the page ran on a real PostgreSQL.
---

A bride calls the shop at ten past six. Her wedding is tomorrow. The computer says that she has already collected her dress, and she hasn't. After this page, you can ask a table for exactly the rows you need, and you know why a correct-looking answer can still miss somebody.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a table, a row, a column and a primary key are.
- Write a query that chooses columns, filters rows and sorts the answer.
- Use brackets so that `AND` and `OR` do what you mean.
- Find rows with an empty field, and explain why normal filters miss them.
- Read four common error messages and repair the query.

## In short

**SQL** is the language you use to ask a database a question. You say *what* you want. The database decides *how* to find it.

Almost every question to one table has four parts:

1. `SELECT`: which columns do you want to see?
2. `FROM`: which table do you ask?
3. `WHERE`: which rows do you want to keep?
4. `ORDER BY`: in which order do you want to read them?

These four are easy to learn. The hard part is a small one: a field can be **empty**. An empty field isn't zero and it isn't "no". It means "we don't know". Many wrong lists begin there.

You don't need to know anything about databases for this page. You only need to be able to read a table.

## Words you need

| Word | Simple meaning |
|---|---|
| Database | A program that keeps data safe and answers questions about it |
| Table | A list where every line has the same fields |
| Row | One line of the table, for example one order |
| Column | One field that every row has, for example the price |
| Data type | What a column may hold: text, a whole number, a date |
| Primary key | The column that names each row, so no two rows are mixed up |
| Query | A question to the database, written in SQL |
| Result | The answer: again rows and columns |
| Filter | A test that each row must pass to be in the answer |
| Alias | A new name for a column in the answer |
| NULL | An empty field: the value isn't known |
| PostgreSQL | A free, open-source database. The examples here use it |
| Azure SQL Database | Microsoft's database service. Its SQL is almost the same |

## Friday, 18:10: the dress that was "collected"

**Silai Ghar** is a small company with three tailor shops: Old Market, Station and Lake Road. The name means "sewing house". It's November, and every second customer has a wedding.

Kavya stands at the counter in Old Market. The phone rings. It's Geeta. Her wedding is tomorrow morning at nine, and she wants to know when she can fetch her lehenga (a long wedding skirt with a blouse).

Kavya types the name and chooses her shop. One line comes up.

> **Kavya:** "It says collected, on the 28th of October."
>
> **Geeta:** "That was a blouse. I'm talking about my wedding dress."
>
> **Kavya:** "There's no other order here."

Nobody speaks for a moment. Then Geeta asks, very quietly, if somebody else has taken it.

Kavya looks at the paper beside the till. It's **tonight's list**: everybody whose order is due today. The shop prints it each afternoon and calls each person on it. Geeta isn't on the list either.

The three shops close at eight. Kavya calls Neha, the junior developer. Neha has worked here for two weeks. She calls Nisha, who looks after the data of the company.

> **Neha:** "I can open the table with all the orders. There are thousands. I'll start at the top."
>
> **Nisha:** "Please don't scroll. Ask it a question."

This page is that phone call. For practice, we use a small table with 12 orders. All people and numbers are invented, but every answer below came from a real database.

## A table is a list with rules

Think of the order book in an old tailor's shop. Each line is one order. Each line has the same fields: name, garment, price, date. That's a **table**.

A database adds rules to the book:

- Every **column** has a name and a **data type**. A date column takes only dates. Nobody can write "next week" into it.
- Some columns must be filled. For others, an empty field is allowed.
- One column names the row. That's the **primary key**. Here it's `id`, and no two orders can have the same one.

This statement makes the table of Silai Ghar. You don't have to learn it now. Just read it.

```sql
CREATE TABLE orders (
  id          int  PRIMARY KEY,   -- the number on the receipt
  customer    text NOT NULL,
  shop        text NOT NULL,      -- the shop where the garment is now
  garment     text NOT NULL,
  status      text NOT NULL,      -- cutting, stitching, ready, collected
  price       int  NOT NULL,      -- in rupees
  promised_on date                -- the day we promised; may be empty
);
```

Look at two small things:

- `NOT NULL` means "this field must be filled". Five columns say so, and a primary key can't be empty either.
- `promised_on` doesn't have it. So the date may be empty. Remember this line. It will matter tonight.

These are the 12 orders that we ask today:

| id | customer | shop | garment | status | price | promised_on |
|---|---|---|---|---|---|---|
| 101 | Raju | Old Market | Suit | collected | 4200 | 2026-11-02 |
| 102 | Lata | Lake Road | Blouse | ready | 650 | 2026-11-12 |
| 103 | Usha | Station | Kurta | stitching | 900 | 2026-11-14 |
| 104 | Geeta | Lake Road | Lehenga | ready | 7800 | (empty) |
| 105 | Babu | Old Market | Suit | stitching | 4200 | 2026-11-13 |
| 106 | Asha | Station | Blouse | ready | 650 | 2026-11-13 |
| 107 | Raju | Old Market | Kurta | cutting | 900 | 2026-11-20 |
| 108 | Radha | Lake Road | Lehenga | stitching | 6900 | 2026-11-13 |
| 109 | Shyam | Station | Shirt | ready | 800 | 2026-11-11 |
| 110 | Geeta | Old Market | Blouse | collected | 650 | 2026-10-28 |
| 111 | Sonu | Old Market | Shirt | cutting | 800 | (empty) |
| 112 | Lata | Old Market | Kurta | ready | 900 | 2026-11-13 |

With 12 rows, your eyes find Geeta in two seconds. With thousands of rows, they don't. From now on, act as if you can't see the list.

## Spreadsheet or database: the fact that decides

Neha asks a fair question. Why isn't this just a spreadsheet? A spreadsheet can filter and sort too.

This table compares the two for a list like the orders:

| Question | Spreadsheet | Database table |
|---|---|---|
| How many rows fit? | At most 1,048,576 on one Excel sheet | Many millions, if the computer is big enough |
| Who can change it at the same time? | A few people, carefully | Many people and programs, with clear rules |
| Can a wrong value get in? | Yes, any cell takes any text | Much harder: types and rules refuse it |
| Can you repeat yesterday's question? | Only if you remember the clicks | Yes, the question is a text you can keep |
| Good for | A budget, a plan, a quick look | Data that a business lives on |

The fact that decides is not the size. It's this: **does more than one person or program write to the list, and does somebody get hurt when it's wrong?** Three shops write to the orders all day. So it's a database.

> **When would the spreadsheet win?** You plan the staff for next week. Only you change it, and next month nobody needs it. Then a database is too much work.

## SELECT: choose the columns

Now Neha asks the table. The shortest question gives you everything. The star means "all columns":

```sql
SELECT *
FROM orders;
```

That's fine for a first look. But Kavya doesn't need the price. So Neha names the columns:

```sql
SELECT customer, garment, status
FROM orders;
```

The answer has 12 rows and three columns. Here are the first four:

| customer | garment | status |
|---|---|---|
| Raju | Suit | collected |
| Lata | Blouse | ready |
| Usha | Kurta | stitching |
| Geeta | Lehenga | ready |

Three things to notice:

- `SELECT` chooses **columns**. It never removes a row.
- The answer is again a table. That's why one answer can later be the input of the next question.
- The semicolon ends the statement.

> **Nisha:** "In a program, always name the columns. If somebody adds a column next month, a star brings it along, even if it's large or private."

## A new column from an old one

The database can also calculate. At Silai Ghar, every customer pays 500 rupees when they order. How much is still open for the garments that are ready?

```sql
SELECT id, garment, price, price - 500 AS to_pay
FROM orders
WHERE status = 'ready';
```

| id | garment | price | to_pay |
|---|---|---|---|
| 102 | Blouse | 650 | 150 |
| 104 | Lehenga | 7800 | 7300 |
| 106 | Blouse | 650 | 150 |
| 109 | Shirt | 800 | 300 |
| 112 | Kurta | 900 | 400 |

- `price - 500` is calculated for each row.
- `AS to_pay` gives the new column a name. This name is called an **alias**.
- Nothing is saved. The table still has seven columns. You only see the new one in this answer.

## WHERE: keep only the rows you need

`WHERE` is a doorkeeper. It looks at each row, one by one, and asks one question. If the answer is **true**, the row comes in. If not, it stays outside.

Kavya's screen asked this question, and got one row, the blouse:

```sql
SELECT id, garment, status, shop
FROM orders
WHERE customer = 'Geeta'
  AND shop = 'Old Market';
```

Now Neha removes one line:

```sql
SELECT id, garment, status, shop
FROM orders
WHERE customer = 'Geeta';
```

| id | garment | status | shop |
|---|---|---|---|
| 104 | Lehenga | ready | Lake Road |
| 110 | Blouse | collected | Old Market |

There it is. Geeta gave her order at Old Market. But the best tailor for wedding dresses works at Lake Road, so the dress was made there. It's hanging there now, and it's ready.

> **Neha:** "The screen wasn't wrong. It answered a smaller question."
>
> **Nisha:** "That's the most common mistake with data. Not a wrong answer. The right answer to another question."

These tests work in `WHERE`:

| You write | It keeps rows where | Rows here |
|---|---|---|
| `status = 'ready'` | the status is exactly this | 5 |
| `status <> 'collected'` | the status is something else | 10 |
| `price BETWEEN 800 AND 4200` | the price is 800, 4200 or in between | 7 |
| `status IN ('ready', 'stitching')` | the status is one of the list | 8 |
| `garment LIKE 'S%'` | the garment starts with S | 4 |

Two rules save you a lot of time:

- Text and dates stand in **single quotes**: `'Geeta'`, `'2026-11-13'`. Numbers don't.
- PostgreSQL sees `'Geeta'` and `'geeta'` as two different texts. The second one finds nothing, and there's no error.

> [!TIP]
> `BETWEEN` includes both ends. For a column with date **and time**, that's a trap: "up to the 13th" ends at midnight, at the start of the 13th. Then write `>= '2026-11-01' AND < '2026-11-14'`.

## AND, OR and the brackets that save you

Sunita owns the shops. She's in Old Market, and she asks: "Which orders in **my** shop are ready or being stitched?" Neha writes it down as she heard it:

```sql
SELECT id, customer, shop, status
FROM orders
WHERE shop = 'Old Market'
  AND status = 'ready' OR status = 'stitching';
```

| id | customer | shop | status |
|---|---|---|---|
| 103 | Usha | Station | stitching |
| 105 | Babu | Old Market | stitching |
| 108 | Radha | Lake Road | stitching |
| 112 | Lata | Old Market | ready |

Two of the four rows aren't from Old Market. Why?

In school you learned that 2 + 3 × 4 is 14, because × goes before +. Here, **`AND` goes before `OR`**. So the database read the question like this: "(Old Market and ready), or stitching anywhere".

Brackets say what you mean:

```sql
SELECT id, customer, shop, status
FROM orders
WHERE shop = 'Old Market'
  AND (status = 'ready' OR status = 'stitching');
```

Now only orders 105 and 112 come back. `status IN ('ready', 'stitching')` says the same thing, and it's easier to read.

> **Rule:** If `AND` and `OR` stand in the same `WHERE`, write brackets. Always. Even if you know the rule, the next reader may not.

## ORDER BY: never trust the order you see

It's 18:25. The dress is found. Kavya calls Lake Road, and Geeta's brother is on his way. But Sunita has a new question: "Who else is waiting tonight?"

The oldest promise should stand at the top. `ORDER BY` sorts the answer:

```sql
SELECT id, customer, promised_on
FROM orders
WHERE status <> 'collected'
ORDER BY promised_on, id;
```

| id | customer | promised_on |
|---|---|---|
| 109 | Shyam | 2026-11-11 |
| 102 | Lata | 2026-11-12 |
| 105 | Babu | 2026-11-13 |
| 106 | Asha | 2026-11-13 |
| 108 | Radha | 2026-11-13 |
| 112 | Lata | 2026-11-13 |
| 103 | Usha | 2026-11-14 |
| 107 | Raju | 2026-11-20 |
| 104 | Geeta | (empty) |
| 111 | Sonu | (empty) |

- The database sorts by the date first. If two dates are equal, it uses the `id`.
- `ORDER BY price DESC` turns the order around: the highest price first.
- Without `ORDER BY`, the database may give you the rows in **any** order.

The last point surprises many people. On your computer, the rows come out in the same order every day, so you think it's a promise. It isn't. After an update, or with more data, the order can change. And nobody gets a warning.

> [!IMPORTANT]
> A table has no order. Only an answer with `ORDER BY` has one.

## The first three rows, and what about the fourth

Sunita has time for three phone calls. `LIMIT` cuts the answer after a number of rows:

```sql
SELECT id, customer, promised_on
FROM orders
WHERE status <> 'collected'
ORDER BY promised_on, id
LIMIT 3;
```

She gets Shyam, Lata and Babu. But look at the longer list again. Babu, Asha, Radha and Lata's kurta all have the **same** date. Babu came third only because his number is smaller.

If you want to be fair, ask for the ties too (rows with the same value as the last one):

```sql
SELECT id, customer, promised_on
FROM orders
WHERE status <> 'collected'
ORDER BY promised_on
FETCH FIRST 3 ROWS WITH TIES;
```

Now six rows come back: the first two, and all four with the date of the third.

- `LIMIT` without `ORDER BY` gives you some three rows, not the first three.
- If several rows can share a value, add a unique column at the end of `ORDER BY`. Then the answer is the same each time.

## DISTINCT: each value once

How many customers does Silai Ghar have on this list? Raju, Lata and Geeta have two orders each. `DISTINCT` removes rows that are completely equal:

```sql
SELECT DISTINCT customer
FROM orders
ORDER BY customer;
```

The answer has nine names. But add the shop, and it has eleven rows:

```sql
SELECT DISTINCT customer, shop
FROM orders
ORDER BY customer, shop;
```

`DISTINCT` looks at the **whole row**, not only at the first column. Geeta and Lata have orders in two shops, so they appear twice.

> **Watch out!** Some people add `DISTINCT` because a list shows double rows, and they don't know why. That hides the fault. First find out where the double rows come from. In [Ch 2 · Join two tables](#sql-joins), you'll see how a join makes them.

## Why the dress was on no list

One question is still open. Geeta's dress was ready. Why did nobody call her?

Nisha opens the query behind tonight's list:

```sql
SELECT id, customer, garment, status, promised_on
FROM orders
WHERE status <> 'collected'
  AND promised_on <= '2026-11-13';
```

It gives six rows: 102, 105, 106, 108, 109 and 112. Geeta's order 104 isn't one of them. Its date is empty.

An empty field is called **NULL**. It means "we don't know the value". Now play the doorkeeper. He asks: "Is this date on or before the 13th?" For Geeta's row, the honest answer is "I don't know". And the doorkeeper only lets rows in when the answer is **true**.

Neha tries the opposite question: "Which dates are **after** the 13th?" Then she counts:

| Question | Rows |
|---|---|
| All orders | 12 |
| `promised_on <= '2026-11-13'` | 8 |
| `promised_on > '2026-11-13'` | 2 |
| Not in either answer | 2 |

Eight and two are ten, not twelve. Two orders fell between the questions. "I don't know" isn't before the date, and it isn't after the date.

This picture shows the way of a row through the doorkeeper:

```mermaid
flowchart LR
  A["One order"] --> B{"Is the date on or before today?"}
  B -->|"true"| C["On tonight's list"]
  B -->|"false"| D["Not on the list"]
  B -->|"unknown: the date is empty"| D
```

- Two different answers lead to the same place: "false" and "unknown".
- On the list, you can't see which one it was. There's no error and no warning.

> **Geeta's row in one sentence:** her date was empty because she said "I'll call you about the day", and nobody filled it in later.

## How to ask for empty fields

Neha's first try gives no rows at all:

```sql
SELECT id, customer
FROM orders
WHERE promised_on = NULL;
```

It asks: "Is an unknown value equal to an unknown value?" The answer is again "unknown". Even `NULL = NULL` isn't true.

There are special words for this question, `IS NULL` and `IS NOT NULL`:

```sql
SELECT id, customer, shop, garment, status
FROM orders
WHERE promised_on IS NULL;
```

| id | customer | shop | garment | status |
|---|---|---|---|---|
| 104 | Geeta | Lake Road | Lehenga | ready |
| 111 | Sonu | Old Market | Shirt | cutting |

> **Kavya:** "Sonu? He was here on Monday. He asked if we'd forgotten him."

So the list has forgotten a second person. Now Nisha and Neha repair the question, not only the one order:

```sql
SELECT id, customer, status,
       COALESCE(to_char(promised_on, 'DD Mon'), 'ask the customer') AS promised
FROM orders
WHERE status <> 'collected'
  AND (promised_on <= '2026-11-13' OR promised_on IS NULL)
ORDER BY promised_on, id;
```

The answer has eight rows now. Geeta and Sonu stand at the end, with "ask the customer" beside their names.

- `COALESCE` takes the first value that isn't empty. If there's a date, you see the date. If not, you see the text.
- The brackets around the `OR` are needed. You know why.
- PostgreSQL puts empty values last. SQL Server and Azure SQL put them **first**.

> **Neha:** "Can't we just fill the empty dates with some day, far in the future?"
>
> **Nisha:** "Then the table says something that isn't true. An honest empty field is better than an invented date. But the list must know what to do with it."

## The written order and the real order

You write a query from top to bottom. The database doesn't read it that way. If you know its order, most error messages make sense.

The database first needs to know the table. Only then can it look at rows. This is the order in which it works:

```mermaid
flowchart LR
  A["FROM: take the table"] --> B["WHERE: keep the rows"]
  B --> C["SELECT: build the columns"]
  C --> D["ORDER BY: sort"]
  D --> E["LIMIT: cut"]
```

Think of a kitchen. You take the vegetables out of the basket, throw away the bad ones, cut the rest, and put it on the plate. You can't cut what you haven't taken out.

This explains a mistake that everybody makes once:

```sql
SELECT id, price - 500 AS to_pay
FROM orders
WHERE to_pay > 3000;
```

The database answers: `column "to_pay" does not exist`. The name `to_pay` is born in `SELECT`. When `WHERE` works, it isn't there yet. So repeat the calculation in `WHERE`:

```sql
SELECT id, price - 500 AS to_pay
FROM orders
WHERE price - 500 > 3000
ORDER BY to_pay DESC;
```

In `ORDER BY`, the new name works, because sorting comes after `SELECT`. The answer has four orders: 104, 108, 101 and 105.

> This is the order of **thinking**, not always the order of the work inside. The database may use a faster way if the answer stays the same. How it chooses that way is a topic for later: [Reading execution plans](#db-execution-plans).

## Four messages and what they mean

Error messages look unfriendly, but they usually name the exact word. These four cases are from Neha's first evening:

| What Neha wrote | What the database said | What it means |
|---|---|---|
| `SELECT custmer FROM orders` | column "custmer" does not exist. Hint: Perhaps you meant to reference the column "orders.customer". | A typing mistake. It even helps you |
| `WHERE customer = "Geeta"` | column "Geeta" does not exist | Double quotes are for names of columns. Use single quotes for text |
| `WHERE status = ready` | column "ready" does not exist | No quotes at all: it looks for a column called ready |
| `SELECT id, customer garment` | nothing at all | A comma is missing. So `garment` became an alias of `customer`, and the column has the wrong name |

The last one is the dangerous one. There's no error, only a column called "garment" with names of people in it.

> **Rule:** An error is good news. It stops you. A wrong answer without an error is the real enemy. So always look at three rows and ask: "Can this be true?"

## The same questions on Azure SQL

At work, you may meet **Azure SQL Database** or SQL Server instead of PostgreSQL. `SELECT`, `FROM`, `WHERE`, `ORDER BY`, `IN`, `BETWEEN`, `IS NULL` and `COALESCE` are the same. This table shows what's different in this chapter:

| What you want | PostgreSQL | Azure SQL and SQL Server |
|---|---|---|
| The first 3 rows | `LIMIT 3` at the end | `SELECT TOP (3) ...`, or `OFFSET 0 ROWS FETCH NEXT 3 ROWS ONLY` after `ORDER BY` |
| The first 3 rows with ties | `FETCH FIRST 3 ROWS WITH TIES` | `SELECT TOP (3) WITH TIES ...` |
| Where empty values are sorted | Last | First |
| Big and small letters in text | `'Geeta'` and `'geeta'` are different | It depends on the collation (the text rules of the database). With "_CI" in its name, they're equal |
| A date as text | `to_char(promised_on, 'DD Mon')` | `FORMAT(promised_on, 'dd MMM')` |

Which one should you learn first? The fact that decides is your project: learn the one your team uses. If you have no project yet, PostgreSQL is free and runs on every computer. Most of what you learn on this page works in both.

> 🔗 **Later:** [SQL or NoSQL, and how to grow a database](#why-sql) helps you choose a database service. You don't need it now.

## Production checklist: before you send a list

A list goes to people who trust it. So go through these points first:

- [ ] I can say the question in one simple sentence, and the query asks exactly that.
- [ ] I counted: rows inside the filter and rows outside it together give all rows.
- [ ] For each column in `WHERE`, I know if it can be empty, and what should happen then.
- [ ] `AND` and `OR` in one `WHERE` have brackets.
- [ ] If the order matters, there's an `ORDER BY`, and it ends with a unique column.
- [ ] I looked at three rows and compared them with the real world.
- [ ] In program code, I named the columns and used no star.

## Interview corner

These questions often come in the first ten minutes of a data or backend interview.

**1. What's the difference between `WHERE` and `SELECT`?**

<details><summary>Show answer</summary>

`WHERE` chooses rows, `SELECT` chooses columns. The database uses `WHERE` first. That's why an alias from `SELECT` can't be used in `WHERE`.

</details>

**2. A table has 100 rows. `WHERE city = 'Pune'` gives 30 rows, and `WHERE city <> 'Pune'` gives 60. Where are the other 10?**

<details><summary>Show answer</summary>

Their city is NULL. Both tests give "unknown" for them, and `WHERE` keeps only rows where the test is true. Add `OR city IS NULL` if you need them.

A weak answer says "the table is broken". A strong one also asks if an empty city should be possible at all.

</details>

**3. Your page shows the newest 20 orders. Sometimes one order appears on page 1 and again on page 2. Why?**

<details><summary>Show answer</summary>

Several orders have the same time, and `ORDER BY` uses only the time. So their order isn't fixed, and it can change between two calls. Add a unique column at the end: `ORDER BY created_at DESC, id DESC`.

</details>

**4. Why shouldn't you write `SELECT *` in an application?**

<details><summary>Show answer</summary>

You read more than you need, and the answer changes when somebody adds a column. That can make the page slower, or send private data to a place where it shouldn't be. For a quick look by hand, the star is fine.

</details>

## Check your understanding

**1. You want all orders that aren't ready, also the ones being cut. Which test do you write?**

<details><summary>Show answer</summary>

`status <> 'ready'`. The column has the rule `NOT NULL`, so you don't have to think about empty values here.

</details>

**2. How many rows does `WHERE promised_on = NULL` give in our table?**

<details><summary>Show answer</summary>

None. A comparison with NULL is never true. `IS NULL` gives two rows: Geeta and Sonu.

</details>

**3. What does `WHERE shop = 'Station' OR shop = 'Lake Road' AND status = 'ready'` ask?**

<details><summary>Show answer</summary>

It asks for everything at Station, and for the ready orders at Lake Road. `AND` goes first. If you want only ready orders from both shops, put brackets around the `OR`.

</details>

**4. Sunita sorts by price, highest first, and takes the first three rows. Two orders cost 4,200. What can happen?**

<details><summary>Show answer</summary>

Only one of the two is in the answer, and you can't be sure which one. Add `id` to `ORDER BY`, or use `WITH TIES` to see both.

</details>

## Key takeaways

At twenty to eight, Geeta holds her dress in her hands. On Monday, tonight's list has a new last line: "ask the customer". Nobody falls between two questions any more.

- `SELECT` chooses columns, `WHERE` chooses rows, `ORDER BY` sorts, `LIMIT` cuts.
- `WHERE` keeps a row only when the test is **true**. "Unknown" stays outside, without a warning.
- Ask for empty fields with `IS NULL`, never with `= NULL`.
- `AND` goes before `OR`. Brackets make your question clear.
- Without `ORDER BY`, there's no order. Without a unique last column, there's no fixed order.
- A query can be correct and still answer the wrong question. Say your question aloud first.

## Next steps

- Go on with the story: [Ch 2 · Join two tables](#sql-joins). It's Monday, it will rain at five, and the phone numbers stand in another table.
- Practise now, in the browser: [Tonight's list has forgotten two people](#labs/lab-sql-first-questions). It takes 20 minutes, and the page checks your query.
- A harder one after that: [The list that was suddenly empty](#labs/lab-sql-null-trap).
- See what happens when nobody can find a row quickly: [Indexing mastery](#db-indexing).
- See how a program asks these questions for you: [EF Core](#net-efcore).

## Sources

- PostgreSQL documentation: [Sorting rows](https://www.postgresql.org/docs/current/queries-order.html)
- PostgreSQL documentation: [LIMIT and OFFSET](https://www.postgresql.org/docs/current/queries-limit.html)
- PostgreSQL documentation: [Comparison functions and operators](https://www.postgresql.org/docs/current/functions-comparison.html)
- PostgreSQL documentation: [Pattern matching](https://www.postgresql.org/docs/current/functions-matching.html)
- PostgreSQL documentation: [SELECT](https://www.postgresql.org/docs/current/sql-select.html)
- Microsoft Learn: [SELECT, logical processing order](https://learn.microsoft.com/en-us/sql/t-sql/queries/select-transact-sql)
- Microsoft Learn: [TOP](https://learn.microsoft.com/en-us/sql/t-sql/queries/top-transact-sql)
- Microsoft Learn: [ORDER BY clause](https://learn.microsoft.com/en-us/sql/t-sql/queries/select-order-by-clause-transact-sql)
- Microsoft Learn: [Collation and Unicode support](https://learn.microsoft.com/en-us/sql/relational-databases/collations/collation-and-unicode-support)
- Microsoft Support: [Excel specifications and limits](https://support.microsoft.com/en-us/office/excel-specifications-and-limits-1672b34d-7043-467e-8e27-269d656771c3)
