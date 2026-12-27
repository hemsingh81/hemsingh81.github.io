---
title: Ch 2 · Join two tables
track: SQL and Data Modelling from Zero
date: 2026-12-27
summary: Learn to put rows from two or three tables side by side with JOIN and LEFT JOIN. See how a join can lose rows and double rows, and still show the right number. Told in a tailor's shop, a few hours before the rain. Every query on the page ran on a real PostgreSQL.
---

It's going to rain at five. One roll of red silk loses its colour in water, and at six a bride walks outside in a dress made from it. The orders are in one table. The phone numbers are in another. After this page, you can put them side by side. And you know how a join can give a wrong list without any error.

## Learning objectives

After reading this page, you'll be able to:

- Explain why data is kept in more than one table, and what a foreign key is.
- Join two and three tables, and use short names for them.
- Choose between `JOIN` and `LEFT JOIN`.
- Find the rows that have no partner in the other table.
- Notice when a join loses rows or doubles them, even if the number of rows looks right.

## In short

A **join** puts rows from two tables side by side. You tell the database which rows belong together:

1. `FROM orders o`: begin with this table, and call it `o`.
2. `JOIN customers c`: take this table too, and call it `c`.
3. `ON c.id = o.customer_id`: these two numbers must be equal.

There are two joins that you need every day:

- `JOIN` keeps only the pairs. A row without a partner is gone.
- `LEFT JOIN` keeps every row of the first table. If there's no partner, the other side is empty.

A join doesn't give one row for each order. It gives one row for each **pair**. Most surprises with joins come from this one sentence.

You need [Ch 1 · Ask one table a question](#sql-select) for this page: `SELECT`, `WHERE`, and the empty field.

## Words you need

| Word | Simple meaning |
|---|---|
| Join | Put rows from two tables side by side |
| Primary key | The column that names each row of a table |
| Foreign key | A column that points to the primary key of another table |
| Join condition | The test after `ON`: which rows belong together? |
| Inner join | The normal `JOIN`: only rows with a partner |
| Left join | All rows of the first table, with or without a partner |
| Partner | The row in the other table that fits the condition |
| Table alias | A short name for a table inside one query, such as `o` for `orders` |
| Self join | A table that is joined with itself |
| Cross join | Every row with every row, without a condition |
| One-to-many | One customer has many orders; each order has one customer |

## Monday, 11:20: Sunita's red hands

The wedding season goes on. Geeta was married on Saturday, and she danced in her dress. Today it's Radha's turn. She fetched her lehenga at Lake Road this morning, at ten.

At twenty past eleven, Sunita comes to the counter in Old Market. Her hands are red.

> **Sunita:** "I washed a piece of the new red silk. Look at the water. Look at me!"
>
> **Kavya:** "Which roll is it?"
>
> **Sunita:** "Roll 7. Who has a garment from roll 7?"

Kavya opens the list of orders. She finds five orders with a 7 beside them. One is Radha's lehenga. The wedding is this evening, and the procession begins at six, outside. The weather report says rain at five.

> **Kavya:** "I must call them. But there are no names here any more. And no phone numbers! Only numbers of customers."

Nisha has changed the tables at the weekend. She calls back from the office, and Neha listens.

> **Nisha:** "The names are there. They only moved to their own table. You need a join."

The rain comes in less than six hours. This page is the way to the right five phone calls.

## Two tables, and one number between them

On Friday, the name of the customer stood in each order. Now each customer has a row of their own, in the table `customers`:

| id | name | phone |
|---|---|---|
| 1 | Raju | 4410 |
| 2 | Lata | 4421 |
| 3 | Usha | 4432 |
| 4 | Geeta | 4443 |
| 5 | Babu | 4454 |
| 6 | Asha | 4465 |
| 7 | Raju | 4476 |
| 8 | Radha | 4487 |
| 9 | Shyam | 4498 |
| 10 | Sonu | 4509 |

The phone numbers are invented and cut to four digits. The table `orders` has the same 12 orders as on Friday. We leave out the dates today, because no question on this page needs them:

| id | customer_id | shop | garment | status | price | roll_id |
|---|---|---|---|---|---|---|
| 101 | 1 | Old Market | Suit | collected | 4200 | 3 |
| 102 | 2 | Lake Road | Blouse | ready | 650 | 7 |
| 103 | 3 | Station | Kurta | ready | 900 | 5 |
| 104 | 4 | Lake Road | Lehenga | collected | 7800 | (empty) |
| 105 | 5 | Old Market | Suit | ready | 4200 | 3 |
| 106 | 6 | Station | Blouse | collected | 650 | 7 |
| 107 | 7 | Old Market | Kurta | cutting | 900 | 7 |
| 108 | 8 | Lake Road | Lehenga | collected | 6900 | 7 |
| 109 | 9 | Station | Shirt | collected | 800 | 5 |
| 110 | 4 | Old Market | Blouse | collected | 650 | 2 |
| 111 | 10 | Old Market | Shirt | stitching | 800 | (empty) |
| 112 | 2 | Old Market | Kurta | ready | 900 | 7 |

Look at order 108. Its `customer_id` is 8. In the table `customers`, the row with `id` 8 is Radha. That's the whole trick. The number 8 is the thread between the two tables.

Such a column has a name: it's a **foreign key**. It holds the primary key of a row in another table. The database can watch over it. Neha tries to write an order for customer 99, and there's no customer 99:

```sql
INSERT INTO orders
VALUES (113, 99, 'Station', 'Shirt', 'cutting', 800, 5);
```

The database refuses: `insert or update on table "orders" violates foreign key constraint`. So an order can't point to nobody.

This drawing shows all four tables of today. Each arrow goes from the foreign key to the row it points to:

```mermaid
flowchart LR
  P["payments"] -->|"order_id"| O["orders"]
  O -->|"customer_id"| C["customers"]
  O -->|"roll_id"| R["rolls"]
```

- One customer can have many orders. Each order has one customer.
- One roll of cloth is used for many orders.
- One order can have many payments.

## Why the phone number isn't in the orders

Kavya isn't happy.

> **Kavya:** "On Friday, everything was in one place. Why did you cut it into pieces?"

It's a fair question. Both ways can work, so compare them:

| Question | Name and phone in every order | A customer table of its own |
|---|---|---|
| Reading one list | Easy, no join | You need a join |
| Lata has a new phone number | Change it in two orders, and forget none | Change one row |
| Two people with the same name | You can't tell them apart | Each has their own `id` |
| A customer without an order | No place for them | They have a row |

**The fact that decides:** can this value change, and does it stand in more than one place? Lata has two orders. If her number stands in both, one day the two will be different. Then nobody knows which one is right.

So each fact gets one home. The join brings the facts together again when you ask. How to find the right home for each fact is the topic of a later chapter.

> **When is one table fine?** For a list that nobody changes, such as the printed list for this evening. It's thrown away tonight, so it can't get old.

## JOIN: put two rows side by side

Now Neha writes the question. She wants the order from one table, and the name and the phone from the other:

```sql
SELECT orders.id, customers.name, customers.phone, orders.garment
FROM orders
JOIN customers ON orders.customer_id = customers.id
WHERE orders.roll_id = 7
ORDER BY orders.id;
```

| id | name | phone | garment |
|---|---|---|---|
| 102 | Lata | 4421 | Blouse |
| 106 | Asha | 4465 | Blouse |
| 107 | Raju | 4476 | Kurta |
| 108 | Radha | 4487 | Lehenga |
| 112 | Lata | 4421 | Kurta |

Five orders, and each one has a phone number. This is what happens, step by step:

1. `FROM orders` takes the first table.
2. `JOIN customers` takes the second one.
3. `ON` says which rows are partners: the customer number in the order equals the `id` of the customer.
4. `WHERE` then filters the pairs, as in chapter 1.

Think of a coat check at a theatre. You give your ticket, and they look for the coat with the same number. The ticket and the coat were in two places. The number brings them together.

> **Kavya:** "Lata is on it twice."
>
> **Neha:** "She has two orders from this roll. So there are two pairs."

Kavya calls her once and speaks about both. But remember the two lines. Later today, the same thing makes a real problem.

## Whose id is it?

Both tables have a column `id`. If you write only `id`, the database can't know which one you mean:

```sql
SELECT id, name
FROM orders
JOIN customers ON orders.customer_id = customers.id;
```

It says: `column reference "id" is ambiguous`. Ambiguous means that it can be understood in two ways.

So write the table in front of the column. Long names make a long query, so give each table a short name, a **table alias**:

```sql
SELECT o.id, c.name, c.phone, o.garment
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.roll_id = 7
ORDER BY o.id;
```

- `orders o` means: in this query, `orders` is called `o`.
- From now on, you must use the short name. `orders.id` gives an error.
- `name` stands in only one table, so `name` alone would work. Write `c.name` anyway. One day, somebody adds a column `name` to the other table, and then your old query breaks.

> **Rule:** When a query has two tables, every column gets its table in front.

## Two customers called Raju

While Neha types, Kavya doesn't want to wait. She remembers a name from Friday: Raju. She looks for him in the list of customers, and calls the first number.

> **Raju:** "My suit? It's grey. I've worn it for two weeks. Why should I bring it back?"

It's the wrong Raju. A short query shows the reason:

```sql
SELECT id, name, phone
FROM customers
WHERE name = 'Raju';
```

| id | name | phone |
|---|---|---|
| 1 | Raju | 4410 |
| 7 | Raju | 4476 |

There are two of them. On Friday, everybody believed that Raju had two orders. That was wrong. Two people had one order each, and one name.

> **Nisha:** "I believed it too. That's why I made the numbers. A name is a word. It isn't a person."

So never join on a name. Join on the key.

Are there more pairs like this? For that, you can join a table **with itself**. It's called a **self join**. You use the same table two times, with two short names:

```sql
SELECT a.name, a.id, a.phone, b.id AS other_id, b.phone AS other_phone
FROM customers a
JOIN customers b ON a.name = b.name AND a.id < b.id;
```

It gives one row: Raju, 1 and 7. The part `a.id < b.id` is important. Without it, each customer also finds themselves, and the pair of the two Rajus comes twice. Then the answer has 12 rows.

## Three tables in one question

"Roll 7" was easy, because Sunita had the roll in her hands. At the other shops, people don't know the number. They only know the cloth: red silk. The cloth stands in a third table, `rolls`:

| id | cloth | colour |
|---|---|---|
| 2 | silk | green |
| 3 | wool | grey |
| 5 | cotton | white |
| 6 | cotton | blue |
| 7 | silk | red |

A second `JOIN` brings it in:

```sql
SELECT o.id, c.name, c.phone, o.garment, o.status
FROM orders o
JOIN customers c ON c.id = o.customer_id
JOIN rolls r     ON r.id = o.roll_id
WHERE r.colour = 'red'
ORDER BY o.id;
```

| id | name | phone | garment | status |
|---|---|---|---|---|
| 102 | Lata | 4421 | Blouse | ready |
| 106 | Asha | 4465 | Blouse | collected |
| 107 | Raju | 4476 | Kurta | cutting |
| 108 | Radha | 4487 | Lehenga | collected |
| 112 | Lata | 4421 | Kurta | ready |

- Each `JOIN` has its own `ON`. Read it like a path: from the order to the customer, and from the order to the roll.
- `WHERE` can use a table that you don't show. The colour isn't in the answer, but it decides who is.
- `collected` means that the garment is already at home. These people must be called first.

It's ten to twelve. Kavya calls Radha.

> **Radha:** "In the rain? The whole street will be red!"
>
> **Kavya:** "Not if we're quicker than the rain. Is there a roof?"

## The orders that disappeared

The calls are done. But people talk. By one o'clock, other customers are calling: "Is my dress safe?" Sunita wants a second list, with **all** orders and their cloth. Neha takes away the filter:

```sql
SELECT o.id, o.garment, r.cloth, r.colour
FROM orders o
JOIN rolls r ON r.id = o.roll_id
ORDER BY o.id;
```

The answer has 10 rows. The table has 12 orders. There's no error and no warning.

Orders 104 and 111 are missing. Look at their `roll_id`: it's empty. Geeta brought silk from her mother, and Sonu brought his own cotton. So there's no roll, and no partner.

You know the reason from chapter 1. "Is an unknown number equal to 7?" The answer is "unknown". A join keeps a pair only when the condition is **true**.

> **Rule:** After every new `JOIN`, count the rows. Do you still have as many as before? If not, do you know why?

## LEFT JOIN: keep every row from the left

A `LEFT JOIN` makes a promise: every row of the first table stays in the answer. If it has no partner, the columns of the other table are empty:

```sql
SELECT o.id, o.garment, r.cloth, r.colour
FROM orders o
LEFT JOIN rolls r ON r.id = o.roll_id
ORDER BY o.id;
```

These are three of the 12 rows:

| id | garment | cloth | colour |
|---|---|---|---|
| 103 | Kurta | cotton | white |
| 104 | Lehenga | (empty) | (empty) |
| 105 | Suit | wool | grey |

"Left" means the table that you write first, in front of `LEFT JOIN`. This drawing shows the way of one order:

```mermaid
flowchart LR
  A["One order"] --> B{"Is there a roll with this number?"}
  B -->|"yes"| C["Order and roll in one row"]
  B -->|"no, with JOIN"| D["The order is gone"]
  B -->|"no, with LEFT JOIN"| E["The order stays, the roll is empty"]
```

- With a partner, both joins do the same.
- Without a partner, `JOIN` throws the order away, and `LEFT JOIN` keeps it.

**The fact that decides:** may a row disappear when the other side is missing? For the red list, yes: no roll, no danger. For a list of all orders, no.

Think of a class photo. The teacher reads the list of all children. A child who's ill has no face in the photo, but the name still stands below it. That's a left join. An inner join would take away the name too.

## The filter that undoes your LEFT JOIN

Now Kavya wants to calm people. She needs everybody whose garment is **not** red. Neha uses her new `LEFT JOIN`:

```sql
SELECT o.id, c.name
FROM orders o
JOIN customers c  ON c.id = o.customer_id
LEFT JOIN rolls r ON r.id = o.roll_id
WHERE r.colour <> 'red'
ORDER BY o.id;
```

Five orders are red, so seven should come back. She gets five: 101, 103, 105, 109 and 110. Geeta and Sonu are gone again.

The `LEFT JOIN` did its work and kept them, with an empty colour. Then `WHERE` asked: "Is an unknown colour different from red?" Unknown. So the doorkeeper sent them away. A test on the right table in `WHERE` turns your left join back into a normal one.

Say what should happen with the empty side:

```sql
SELECT o.id, c.name
FROM orders o
JOIN customers c  ON c.id = o.customer_id
LEFT JOIN rolls r ON r.id = o.roll_id
WHERE r.colour <> 'red' OR r.id IS NULL
ORDER BY o.id;
```

Now there are seven rows. Seven and five are twelve. Nobody is lost.

There's a second place for a condition: behind `ON`. It means something else. Compare the two:

| Where you write `r.colour = 'red'` | What it does | Rows |
|---|---|---|
| `WHERE r.colour = 'red'` | Keeps only red orders | 5 |
| `LEFT JOIN rolls r ON r.id = o.roll_id AND r.colour = 'red'` | Keeps all orders, and shows the roll only if it's red | 12 |

- `ON` decides **who is a partner**.
- `WHERE` decides **who stays in the answer**.

## The roll that nobody has touched

Raju, the second one, isn't angry. His kurta is still being cut. But he needs a new one by Friday, in another colour. Sunita asks for a roll that hasn't been used for any order, so that there's enough cloth on it.

"Not used" means: a roll without a partner in `orders`. So keep all rolls, and then take only those with an empty other side:

```sql
SELECT r.id, r.cloth, r.colour
FROM rolls r
LEFT JOIN orders o ON o.roll_id = r.id
WHERE o.id IS NULL;
```

| id | cloth | colour |
|---|---|---|
| 6 | cotton | blue |

- The first table changed. Now you ask about rolls, so `rolls` stands on the left.
- Test the primary key of the other table, here `o.id`. It's never empty in a real order. So if it's empty here, there was no partner.

This form is called an **anti join**. You'll use it often: customers without an order, orders without a payment, products that nobody buys.

> **Sunita:** "Blue! It suits him better anyway."

## Five rows, and still two mistakes

At two o'clock, Sunita has one more wish. "When you call them again, tell me what they've already paid. I want to give something back." The payments stand in a fourth table. Nisha has just typed them in from the paper book, for the red orders only. People pay 500 when they order, and the rest when they fetch the garment. Some pay everything at once:

| id | order_id | amount |
|---|---|---|
| 1 | 102 | 500 |
| 2 | 106 | 650 |
| 3 | 107 | 500 |
| 4 | 108 | 500 |
| 5 | 108 | 6400 |

Neha adds one more join to the red list:

```sql
SELECT o.id, c.name, c.phone, p.amount
FROM orders o
JOIN customers c ON c.id = o.customer_id
JOIN rolls r     ON r.id = o.roll_id
JOIN payments p  ON p.order_id = o.id
WHERE r.colour = 'red'
ORDER BY o.id;
```

She counts the rows, as she has learned. Five before, five now. It looks right. Look closer:

| id | name | phone | amount |
|---|---|---|---|
| 102 | Lata | 4421 | 500 |
| 106 | Asha | 4465 | 650 |
| 107 | Raju | 4476 | 500 |
| 108 | Radha | 4487 | 500 |
| 108 | Radha | 4487 | 6400 |

Two things went wrong, and they hide each other:

1. Radha paid two times. So there are two pairs, and she's on the list twice.
2. Lata wants to pay for her kurta, order 112, together with the blouse. So there's no payment for it yet, no partner, and it's gone.

One too many and one too few make five again. If Kavya works with this list, Radha's phone rings twice while she's getting dressed. And nobody speaks about Lata's kurta.

> **Neha:** "But I counted!"
>
> **Nisha:** "Count the orders, not only the rows. Each order number should be there once."

What can you do? It depends on the question:

- **You don't need the payments:** leave the table out. Join only what the question needs.
- **You want to see each payment:** the double rows are right. Say it in the title: "one line for each payment".
- **You want one line for each order, with the total paid:** first add up the payments for each order, then join. [Ch 3 · Groups and sums](#sql-grouping) shows how.

`DISTINCT` doesn't help here. The two rows of Radha have different amounts, so they aren't equal. And it can't bring order 112 back.

> **Rule:** Before you join, ask: "How many partners can one row have?" None, one or many. If it can be none, think of `LEFT JOIN`. If it can be many, expect double rows.

## Twelve orders, and 120 rows

At three o'clock, Kavya's screen is suddenly full. Neha wrote this:

```sql
SELECT o.id, c.name
FROM orders o, customers c;
```

A comma between two tables is the old way to write a join. The condition then belongs in `WHERE`, and she forgot it. So the database puts **every** order beside **every** customer. 12 times 10 is 120 rows.

With real tables, this is dangerous. Ten thousand orders and five thousand customers give fifty million rows.

If you write `JOIN`, PostgreSQL protects you. Without `ON`, you get a syntax error, and no row at all. That's a good reason to always write `JOIN ... ON`.

Sometimes you want every row with every row. Then say it aloud with `CROSS JOIN`. For example, three shops and seven days give 21 empty lines for a plan of the week.

## LEFT, RIGHT, FULL: which one do you need?

You've seen three joins. There are two more. This table shows them all with `orders` first and `rolls` second:

| Join | What stays in the answer | Rows here |
|---|---|---|
| `JOIN` | Only pairs | 10 |
| `LEFT JOIN` | Pairs, and orders without a roll | 12 |
| `RIGHT JOIN` | Pairs, and rolls without an order | 11 |
| `FULL JOIN` | Pairs, and both sides without a partner | 13 |
| `CROSS JOIN` | Every order with every roll | 60 |

- A `RIGHT JOIN` is a `LEFT JOIN` with the tables changed around. Most teams write only `LEFT JOIN`, because it's easier to read in one direction.
- `FULL JOIN` helps when you compare two lists: the bank's file and your own, for example. You see what's missing on each side.
- In older queries, you'll find `INNER JOIN` and `LEFT OUTER JOIN`. They're the same as `JOIN` and `LEFT JOIN`. The extra words are optional.

**The fact that decides:** which side may lose rows? If neither may, use `FULL JOIN`. If one must be complete, put it on the left. If both may, use `JOIN`.

## Messages and silent mistakes

These are the mistakes from Neha's Monday. The first four stop you. The last two don't:

| What Neha wrote | What the database did | What it means |
|---|---|---|
| `SELECT id FROM orders JOIN customers ...` | column reference "id" is ambiguous | Both tables have it. Write `o.id` |
| `SELECT orders.id FROM orders o ...` | invalid reference to FROM-clause entry for table "orders" | The table has a short name now. Use it |
| `FROM orders o JOIN customers c WHERE ...` | syntax error at or near "WHERE" | `ON` is missing |
| `ON c.phone = o.customer_id` | operator does not exist: text = integer | You compare text with a number. Mostly it's the wrong column |
| `ON o.id = c.id` | 0 rows | Order 101 is compared with customer 101. The two numbers have nothing to do with each other |
| `ON c.id = c.id` | 120 rows | The condition is always true, so every order gets every customer |

The two silent ones come from the same small mistake: the wrong letter in front of `id`. So read each `ON` aloud: "the customer number **in the order** is the id **of the customer**".

## The same joins on Azure SQL

Joins are the same in PostgreSQL, Azure SQL Database and SQL Server: `JOIN`, `LEFT JOIN`, `RIGHT JOIN`, `FULL JOIN` and `CROSS JOIN`. Three details around them are worth knowing:

| What you want | PostgreSQL | Azure SQL and SQL Server |
|---|---|---|
| Compare text with a number in `ON` | An error, before anything runs | It tries to change the text into a number. It fails only when it meets a text that isn't a number |
| "Different, and empty counts as different" | `r.colour IS DISTINCT FROM 'red'` | The same words, from SQL Server 2022 on and in Azure SQL Database |
| An index on the foreign key | Not made for you | Not made for you |

An **index** is a sorted list that helps to find rows quickly. The primary key has one. The foreign key doesn't, in both databases. With 12 orders, nobody feels it. With millions, a join on `customer_id` can be slow until you make an index yourself. See [Indexing mastery](#db-indexing).

> 🔗 **Later:** how the database really puts two big tables together, and why it's sometimes slow, stands in [Reading execution plans](#db-execution-plans).

## Production checklist: before you trust a join

A join can lose rows and double rows in the same answer. So go through these points:

- [ ] I can say what one row of the answer is: one order, one payment, or one customer.
- [ ] For each join, I know how many partners a row can have: none, one or many.
- [ ] I join on keys, never on names.
- [ ] I counted the rows before and after each join. Each order number is there as often as it should be.
- [ ] If a row must not disappear, there's a `LEFT JOIN`, and no test in `WHERE` that throws it out again.
- [ ] Every column has its table in front.
- [ ] I joined only the tables that the question needs.

## Interview corner

Joins are in almost every SQL interview. The good questions are about rows that are missing or double.

**1. What's the difference between `JOIN` and `LEFT JOIN`? When do you choose which?**

<details><summary>Show answer</summary>

`JOIN` gives only pairs. `LEFT JOIN` also keeps the rows of the first table that have no partner, with empty columns on the other side.

I ask: may a row disappear when the other side is missing? For "orders with their payments", an unpaid order must stay, so I use `LEFT JOIN`.

</details>

**2. You add a join to a report, and the total amount doubles. What happened?**

<details><summary>Show answer</summary>

Some rows have more than one partner in the new table, for example two payments for one order. So the order is there twice, and its price is added twice.

I look for order numbers that come more than once. Then I add up the payments for each order first, and join that result. `DISTINCT` would only hide the fault.

</details>

**3. A colleague uses `LEFT JOIN`, but customers without orders are still missing. Where do you look first?**

<details><summary>Show answer</summary>

In `WHERE`. A test such as `o.status = 'paid'` is never true for an empty side, so it throws these customers out again. Move the test behind `ON`, if it should only decide who is a partner.

</details>

**4. How do you find all customers who have never ordered?**

<details><summary>Show answer</summary>

`FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL`. I test the primary key of `orders`, because it can't be empty in a real row. `NOT EXISTS` is another good way. `NOT IN` has a trap with NULL.

</details>

## Check your understanding

**1. `orders` has 12 rows. `orders JOIN rolls` gives 10. Is that a mistake?**

<details><summary>Show answer</summary>

It depends on the question. Two orders have no roll, because the customers brought their own cloth. For a list of red orders, it's fine. For a list of all orders, it's a mistake.

</details>

**2. Why does Lata stand on the red list twice, and is that wrong?**

<details><summary>Show answer</summary>

She has two orders from roll 7, so there are two pairs. As a list of orders, it's right. As a list of people to call, she should be there once.

</details>

**3. What does `customers c LEFT JOIN orders o ON o.customer_id = c.id` promise?**

<details><summary>Show answer</summary>

Every customer is in the answer at least once. A customer with three orders is there three times. A customer without an order is there once, with empty order columns.

</details>

**4. You join orders with payments. The number of rows is the same as before. Can you trust the list?**

<details><summary>Show answer</summary>

Not yet. One order can be there twice, while another one is gone. Check that each order number is there once.

</details>

## Key takeaways

At five o'clock, the rain comes. At six, Radha walks to her wedding under a long roof of cloth. It didn't stand there in the morning. For the last three steps, Sunita holds an umbrella. The silk stays dry. The street stays grey.

- A join gives one row for each **pair**, not for each order.
- `JOIN` keeps only pairs. `LEFT JOIN` keeps every row of the first table.
- `ON` says who is a partner. `WHERE` says who stays. A test on the right table in `WHERE` undoes a left join.
- Join on keys, never on names. There can always be a second Raju.
- `LEFT JOIN` and `IS NULL` find the rows without a partner.
- The right number of rows isn't a proof. Lost rows and double rows can hide each other.

## Next steps

- Go on with the story: [Ch 3 · Groups and sums](#sql-grouping). It's Tuesday, and one shop may have to close before the evening.
- Practise now, in the browser: [Five calls, but only three people](#labs/lab-sql-first-join). It takes 20 minutes, and the page checks your query.
- A harder one after that: [The customer who paid 2,400 for an order of 1,200](#labs/lab-sql-join-multiplies).
- Read again how an empty field hides a row: [Ch 1 · Ask one table a question](#sql-select).
- See how a program writes joins for you, and when it writes too many: [EF Core](#net-efcore).

## Sources

- PostgreSQL documentation: [Table expressions, joined tables](https://www.postgresql.org/docs/current/queries-table-expressions.html)
- PostgreSQL documentation: [Joins between tables](https://www.postgresql.org/docs/current/tutorial-join.html)
- PostgreSQL documentation: [Constraints, foreign keys](https://www.postgresql.org/docs/current/ddl-constraints.html)
- Microsoft Learn: [FROM clause plus JOIN](https://learn.microsoft.com/en-us/sql/t-sql/queries/from-transact-sql)
- Microsoft Learn: [IS DISTINCT FROM](https://learn.microsoft.com/en-us/sql/t-sql/queries/is-distinct-from-transact-sql)
- Microsoft Learn: [Data type precedence](https://learn.microsoft.com/en-us/sql/t-sql/data-types/data-type-precedence-transact-sql)
- Microsoft Learn: [Primary and foreign key constraints](https://learn.microsoft.com/en-us/sql/relational-databases/tables/primary-and-foreign-key-constraints)
