---
title: Interview bank · Tier 1, queries, joins, groups and windows
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Eighteen SQL questions for your first job with data. Filters and empty fields, joins that lose or double rows, sums that are too high, queries inside queries, the newest row, ranks and running totals. Each one has a good answer, a weak answer and a follow-up, and every query ran on a real database.
---

Yesterday, Neha was the one who was asked. Today, she must ask. On the other chair sits Rohan, who hopes to get a job. And Nisha, who has done this for years, can't say a single word.

After this page, you know 18 questions that a beginner is often asked. You also know what the other side of the table listens for.

## Learning objectives

After reading this page, you'll be able to:

- Answer 18 common SQL questions aloud, in about one minute each.
- Say what goes wrong, and not only which command you'd write.
- Find the hidden trap in a question that sounds easy.
- Say "I don't know" in a way that helps you.

## In short

This is part 1 of the SQL interview bank: **Q1 to Q18**. It covers chapters 1 to 5: how you ask questions. For changing data, designing tables, history and the star schema, go on with [part 2](#sql-interview-tier2), Q19 to Q36.

Most candidates know the commands. But that doesn't decide who gets the job. An interviewer wants to know three things:

- Do you understand the question behind the query?
- Do you know where a wrong answer can hide?
- Would you notice it?

So a good answer has a small example, a trap, and a check. All examples here use the same small tables of a tailor's company: twelve orders, their payments, and a cash book. You find them in the [cheat sheet](#sql-cheatsheet/h-the-tables-behind-the-examples).

## Tuesday, 10:50: the wrong chair

Silai Ghar needs a second junior. At eleven, a young man called Rohan is coming. Nisha has prepared everything: 18 questions, two glasses, one plate of biscuits.

She has only lost one thing. Her voice.

She opens her mouth, and there's a sound like a door that needs oil. Then she takes a block of yellow slips and writes:

*You ask. I listen.*

> **Neha:** "Me? I've had a real contract since yesterday!"

Nisha writes a second slip. *Then you still remember what it feels like.*

Neha looks at the list of questions. She knows the answers. But how do you hear if somebody else knows them? She has ten minutes to find out. Then somebody knocks at the door.

## What the other side listens for

"What must I listen for?" asks Neha quickly. Nisha doesn't write a list of commands. She writes four short lines.

| Nisha's slip | What it sounds like |
|---|---|
| *Does he say the question back?* | "So you want all orders, also those without a roll?" |
| *Does he give a reason?* | "I take a left join, because an order must not get lost." |
| *Does he see the trap?* | "One order can have two payments. Then the sum is too high." |
| *Does he check?* | "I compare it with the sum of the orders alone." |

These four lines are also the plan for your answer:

```mermaid
flowchart TB
  A["Say the question back"] --> B["Name the tool<br/>and the reason"]
  B --> C["Name the trap"]
  C --> D["Say how you check it"]
```

It takes about a minute. If you stop after the second step, you've given a correct answer. The last two steps are the ones that people remember.

> **Practise it like this:** read a question, and close your eyes. Answer aloud. Then look. If you read the answer first, you only remember our words.

## Group 1: One table

These questions belong to chapter 1, [Ask one table a question](#sql-select). They sound easy. That's why many people answer too fast.

### Q1. You write SELECT first. What does the database do first, and why should you care?

> **The idea:** The written order and the working order are different. That explains many messages.

**A good answer:** "It starts with `FROM`. First it needs the rows. Then it filters them with `WHERE`, makes groups, and filters the groups with `HAVING`. Only then comes `SELECT`, which chooses and calculates the columns. Sorting and cutting off come last. I care because of the names. If I write `price * 2 AS double_price`, I can use the new name in `ORDER BY`. In `WHERE` I can't, because the name doesn't exist at that moment. This is the order of the meaning. Inside, the database may work in another way, if the result is the same."

**Weak answer:** "It runs from top to bottom, like every program." (Then nobody can explain why a new name fails in `WHERE`.)

**Interviewer follow-up:** *You need the calculated value in the filter. What do you do?*

**Answer:** "I write the calculation again in `WHERE`. If it's long, I calculate it in a `WITH` step and filter outside. Then it has a name, and I write it only once."

### Q2. Twelve orders, five are made from red silk. Your list of all orders that aren't red has five rows. What do you say?

> **The idea:** An empty field isn't "different from red". It's unknown.

**A good answer:** "Five and five is ten, so two orders are missing. I think that they have no colour in our table. For an empty field, the comparison `colour <> 'red'` gives neither true nor false. It gives unknown. And `WHERE` keeps only what is true. So these two are on no list, not on the red one and not on the other one. Before I repair it, I ask what the list is for. Do we want all orders that weren't made from our red cloth? Then these two belong on it. Or do we want garments that are surely not red, for example to wash them with white ones? Then they stay out, and somebody must look at them."

Here is the list with these two:

```sql
SELECT o.id, o.garment, r.colour
FROM orders o
LEFT JOIN rolls r ON r.id = o.roll_id
WHERE r.colour <> 'red' OR r.colour IS NULL
ORDER BY o.id;
```

| id | garment | colour |
|---|---|---|
| 101 | Suit | grey |
| 103 | Kurta | white |
| 104 | Lehenga | |
| 105 | Suit | grey |
| 109 | Shirt | white |
| 110 | Blouse | green |
| 111 | Shirt | |

**Weak answer:** "Then there must be an error in the data." (The data is fine. Two customers brought their own cloth.)

**Interviewer follow-up:** *Is there a shorter way to write it?*

**Answer:** "In PostgreSQL, I can write `colour IS DISTINCT FROM 'red'`. It treats an empty field like a normal value. SQL Server knows it, too, from version 2022 on. The long form works everywhere."

### Q3. Somebody wants the ready garments from Station and Old Market. The list shows garments that were collected long ago. Where do you look?

> **The idea:** `AND` comes before `OR`. Only brackets show what you mean.

> **Scenario:** The condition is `WHERE shop = 'Station' OR shop = 'Old Market' AND status = 'ready'`. The list has five rows. Two of them, both from Station, are already collected.

**A good answer:** "I look at the `OR`. `AND` is stronger than `OR`, like 'times' is stronger than 'plus'. So the database reads: everything from Station, or the ready ones from Old Market. That's why the wrong rows come only from Station. I put the two shops in brackets, or I write `shop IN ('Station', 'Old Market')`. With `IN`, the mistake can't happen at all. Then I expect three rows."

```sql
SELECT id, shop, garment, status
FROM orders
WHERE shop IN ('Station', 'Old Market')
  AND status = 'ready'
ORDER BY id;
```

| id | shop | garment | status |
|---|---|---|---|
| 103 | Station | Kurta | ready |
| 105 | Old Market | Suit | ready |
| 112 | Old Market | Kurta | ready |

**Weak answer:** "Somebody forgot to change the status." (Possible, but both rows come from one shop. That's a sign.)

**Interviewer follow-up:** *How would you have noticed it without the customer?*

**Answer:** "I show the column that I filter by, here the status. Then a wrong row is easy to see. If I leave it out, the list looks clean."

### Q4. The owner wants to see our three most expensive orders. What do you ask before you write the query?

> **The idea:** "The first three" isn't clear when two values are equal.

**A good answer:** "I ask what should happen if two orders cost the same. In our data, that's the case: 7,800, then 6,900, and then two suits for 4,200 each. `LIMIT 3` shows one of the suits and hides the other. Which one? Without a second sort column, the database may choose. So there are two honest ways. If exactly three are needed, I sort by price and then by `id`, and I say that there's a fourth one. If all equal ones should be there, I use `WITH TIES`, and then the list has four rows."

```sql
SELECT id, garment, price
FROM orders
ORDER BY price DESC
FETCH FIRST 3 ROWS WITH TIES;
```

That's PostgreSQL. On Azure SQL, you write `SELECT TOP (3) WITH TIES id, garment, price`, and then the same `ORDER BY`.

**Weak answer:** "`ORDER BY price DESC LIMIT 3`, done." (It's a correct query, and one suit is missing without a word.)

**Interviewer follow-up:** *Why can the list change from one day to the next, if nobody has changed the data?*

**Answer:** "Because equal rows have no fixed order. The database may read them in another way tomorrow. A unique column at the end of `ORDER BY` stops that."

## Group 2: Two tables

> **Rohan:** "May I have a glass of water?"

He has finished the first four questions. Nisha has written one slip, and turned it over. Neha can't see what it says.

These questions belong to chapter 2, [Join two tables](#sql-joins).

### Q5. Your list has 12 orders. You join one table, and there are 10. You join another one instead, and there are 15. What does that tell you?

> **The idea:** A join makes pairs. No partner, no row. Two partners, two rows.

**A good answer:** "It tells me how the tables fit together. With the first table, two orders have no partner, so a plain `JOIN` has dropped them. Here it's the rolls of cloth: two customers brought their own. With the second table, some orders have more than one partner. Here it's the payments: four orders have two of them, because people pay a part first. And one order has none, so it's lost. This join does both things at the same time. So before I join, I ask two questions. Can the partner be missing? And can there be several? The first question decides between `JOIN` and `LEFT JOIN`. The second one tells me if I may add up afterwards."

| Join | Rows | Reason |
|---|---|---|
| `orders JOIN rolls` | 10 | Two orders have no roll |
| `orders LEFT JOIN rolls` | 12 | They stay, with empty fields |
| `orders JOIN payments` | 15 | Four orders have two payments, and one has none |

**Weak answer:** "The first join was an inner join, and the second one an outer join." (Both are plain joins. The data is different, not the command.)

**Interviewer follow-up:** *Can a join lose rows and double rows, and still give 12?*

**Answer:** "Yes. One order gets lost, another one is there twice, and the count looks right. So I don't only count the rows. I also count the different order numbers, with `COUNT(DISTINCT o.id)`. If there are 11 of them and not 12, one is gone."

### Q6. You use LEFT JOIN, so that no order gets lost. But the list has only 5 of 12. What has happened?

> **The idea:** A condition on the right table in `WHERE` throws the empty rows out again.

> **Scenario:** The list should show all 12 orders and, beside each one, whether it's made from red silk. The query ends with `LEFT JOIN rolls r ON r.id = o.roll_id WHERE r.colour = 'red'`.

**A good answer:** "The `LEFT JOIN` did its work. It kept all twelve. But then `WHERE` asks each row: is the colour red? For the other cloths, the answer is no. For an empty field, it's unknown. So only the five red ones stay. I ask what the condition should decide. Should it choose the orders? Then `WHERE` is right. Should it only choose the partner? Then it belongs in `ON`. Here, all orders must stay, so I move it."

```sql
SELECT o.id, o.garment, r.colour
FROM orders o
LEFT JOIN rolls r ON r.id = o.roll_id
                 AND r.colour = 'red'
ORDER BY o.id;
```

Now there are twelve rows. Five have the word "red", and seven have an empty field.

**Weak answer:** "I'd try a `FULL JOIN`." (That's guessing. The next filter would throw the rows out again.)

**Interviewer follow-up:** *Does the same trap exist with a plain JOIN?*

**Answer:** "No. With a plain `JOIN`, a row without a partner is gone anyway. So it makes no difference to the result whether the condition stands in `ON` or in `WHERE`."

### Q7. A list shows some people twice. Your colleague writes DISTINCT, and it looks fine. Are you happy?

> **The idea:** `DISTINCT` hides a double row. It doesn't tell you why it was there.

**A good answer:** "Not yet. First I want to know where the double rows came from. Mostly it's a join with several partners. If I need only the people, I ask with `EXISTS`: is there an order for this customer? Then nobody is doubled at all. And `DISTINCT` can do harm. It compares only the columns that I show. We have ten customers with orders, and two of them are called Raju. `SELECT DISTINCT name` gives nine names. One Raju has disappeared, and he's a different person. So if I really use it, the customer's `id` must be in the list."

**Weak answer:** "Yes, that's what `DISTINCT` is for." (Sometimes it is. But then you can say why the rows were double.)

**Interviewer follow-up:** *When is DISTINCT the right choice?*

**Answer:** "When the question itself is 'which different values are there?'. For example: which kinds of garments did we sew this month? There, I expect many equal values, and I want each one once."

## Group 3: Groups and sums

Rohan takes a biscuit. It's a good sign, or a very bad one.

These questions belong to chapter 3, [Groups and sums](#sql-grouping).

### Q8. The database says: aggregate functions are not allowed in WHERE. What did the person want, and how do you help?

> **The idea:** `WHERE` looks at one row. `HAVING` looks at a finished group.

> **Scenario:** The question was: "Which shops have ready garments for more than 1,000 rupees together?" The query says `WHERE status = 'ready' AND SUM(price) > 1000`.

**A good answer:** "There are two conditions, and they look at different things. 'Ready' is about one order. The database can decide it row by row, so it stays in `WHERE`. 'More than 1,000 together' is about a whole shop. At the time of `WHERE`, there's no sum yet. So it goes to `HAVING`, after the groups are made. I read the question again to check it: first keep the ready ones, then add up for each shop, then keep the big sums."

```sql
SELECT shop, SUM(price) AS waiting
FROM orders
WHERE status = 'ready'
GROUP BY shop
HAVING SUM(price) > 1000;
```

| shop | waiting |
|---|---|
| Old Market | 5100 |

**Weak answer:** "I change `WHERE` to `HAVING`, then the message is gone." (Then the status stands in `HAVING`, too, and the next message comes.)

**Interviewer follow-up:** *A condition on the shop name works in both places. Where do you put it?*

**Answer:** "In `WHERE`. The result is the same, but the database has fewer rows to add up. And the next reader sees at once that it's a filter for rows."

### Q9. Three people count the same orders. They get 12, 10 and 4. Can all three be right?

> **The idea:** `COUNT` answers three different questions.

**A good answer:** "Yes, if each of them has asked something else. `COUNT(*)` counts rows: twelve orders. `COUNT(roll_id)` counts only the rows in which this field is filled: ten orders with a roll from our shelf. `COUNT(DISTINCT roll_id)` counts different values: four rolls were used. So I don't ask who's wrong. I ask what each person wanted to know. In a report, I'd never write just 'count' above a column. I'd write 'orders' or 'rolls used'."

```sql
SELECT COUNT(*)                AS orders,
       COUNT(roll_id)          AS with_our_cloth,
       COUNT(DISTINCT roll_id) AS rolls_used
FROM orders;
```

| orders | with_our_cloth | rolls_used |
|---|---|---|
| 12 | 10 | 4 |

**Weak answer:** "`COUNT(*)` is always the right one." (Then a customer without orders gets a 1 after a left join.)

**Interviewer follow-up:** *Show all customers with their number of orders, also those with none. Which count do you take?*

**Answer:** "I begin with the customers, use a `LEFT JOIN` to the orders, and count `o.id`. For a customer without an order, that field is empty, so the count is 0. `COUNT(*)` would count the empty row and say 1."

### Q10. Two reports add up the prices of the same orders. One says 29,350 rupees, the other says 48,150. How do you find the mistake?

> **The idea:** A join with a "many" side counts the same price several times.

**A good answer:** "I don't start with the long query. I start with the simplest one: the sum of the orders alone. That gives 29,350. So the other one is too high. Now I add its joins one by one, and look when the sum jumps. It jumps with the payments. An order with two payments is there twice, and its price is added twice. The repair is: first add up the payments, so that there's one row for each order. Then join, with a `LEFT JOIN`, so that the order without a payment stays. At the end, I compare with 29,350 again."

```sql
WITH paid AS (
  SELECT order_id, SUM(amount) AS amount
  FROM payments
  GROUP BY order_id
)
SELECT SUM(o.price)  AS total,
       SUM(p.amount) AS paid
FROM orders o
LEFT JOIN paid p ON p.order_id = o.id;
```

| total | paid |
|---|---|
| 29350 | 23500 |

**Weak answer:** "I'd write `SUM(DISTINCT price)`." (Then each price counts only once. There are two suits for 4,200, and one of them would be missing.)

**Interviewer follow-up:** *The sum is too high, but not exactly two times as high. Does that speak against your idea?*

**Answer:** "No, it fits. Only orders with two payments are counted twice. Orders with one payment are right, and an order without a payment is even missing. So the result can be any strange number."

### Q11. A colleague has the average price of each shop. For the whole company, they take the average of the three averages. What do you say?

> **The idea:** A small group must not count as much as a big one.

**A good answer:** "I'd say: it's a different number, and probably not the one that you want. Old Market has six orders, and the other shops have three each. In the average of averages, each shop counts the same. So one order from a small shop has more weight. Here, we'd get about 2,614. If I add up all prices and divide once by twelve, I get about 2,446. The second one is the average price of an order. If somebody only has the averages, I ask for the sums and the counts. With those, I can always calculate it again."

| shop | orders | average |
|---|---|---|
| Lake Road | 3 | 5116.67 |
| Old Market | 6 | 1941.67 |
| Station | 3 | 783.33 |

**Weak answer:** "The difference is small, so it doesn't matter." (Today it's small. With one big and one tiny shop, it isn't.)

**Interviewer follow-up:** *Is the average the right number at all?*

**Answer:** "Not always. Two very expensive orders pull it up. No order here costs about 2,446. If somebody wants to know what a normal order costs, I'd show the middle value, too. It's called the median, and here it's 900."

## Group 4: Queries inside queries

> **Rohan:** "Can we go back for a moment? To the third question?"

Neha looks at Nisha. Nisha nods.

> **Rohan:** "I said that I'd filter the status in a second step. That was too complicated. The brackets were missing."

Nisha takes a new slip. This time, she writes three words.

These questions belong to chapter 4, [Queries inside queries](#sql-subqueries).

### Q12. Which orders have had no message? Your query says: none. But ten orders are still waiting for one. What's wrong?

> **The idea:** One empty field in a `NOT IN` list makes the whole answer empty.

**A good answer:** "I'd look for a `NOT IN`. If the inner list holds an empty value, the database can't be sure about anybody. Is order 101 different from 'we don't know'? The answer is unknown, so the order isn't shown. That happens with every order that has no message. In our table, one message belongs to no order, and this one row is enough. I write `NOT EXISTS` instead. It asks for each order: is there a message with this number? The empty one simply fits nobody."

```sql
SELECT o.id
FROM orders o
WHERE NOT EXISTS (SELECT 1
                  FROM messages m
                  WHERE m.order_id = o.id)
ORDER BY o.id;
```

This gives ten orders. Only 107 and 112 are missing, and they had a message.

**Weak answer:** "If the list is empty, then everybody has been told." (That's the dangerous part. An empty list looks like good news.)

**Interviewer follow-up:** *Could you also keep NOT IN and repair it?*

**Answer:** "Yes, with `WHERE order_id IS NOT NULL` in the inner query. It works, but the next person must think of it again. So I prefer `NOT EXISTS`. And I'd ask why a message without an order is possible."

### Q13. Show each order that costs more than the average of its own shop. How do you do it?

> **The idea:** Each row needs its own comparison value. There are two good ways to get it.

**A good answer:** "The small words are 'of its own shop'. So I can't use one average for all. One way is a correlated subquery: a query in brackets that uses the shop of the outer row. The other way is a window: I write the average of the shop beside each order, and then I filter outside. I take the window here, because I can also show the average. That makes it easy to check. The result has a nice surprise. A kurta for 900 is on the list for Station, but the same price isn't on the list for Old Market."

```sql
WITH compared AS (
  SELECT id, shop, garment, price,
         AVG(price) OVER (PARTITION BY shop) AS shop_average
  FROM orders
)
SELECT id, shop, garment, price
FROM compared
WHERE price > shop_average
ORDER BY id;
```

| id | shop | garment | price |
|---|---|---|---|
| 101 | Old Market | Suit | 4200 |
| 103 | Station | Kurta | 900 |
| 104 | Lake Road | Lehenga | 7800 |
| 105 | Old Market | Suit | 4200 |
| 108 | Lake Road | Lehenga | 6900 |
| 109 | Station | Shirt | 800 |

**Weak answer:** "`WHERE price > AVG(price)`." (It gives an error. And it would forget "of its own shop".)

**Interviewer follow-up:** *What does your first way cost, with a million orders?*

**Answer:** "In principle, the inner query runs once for each order. A good index on the shop helps, and the database may find a better way by itself. I'd look at the plan before I say that it's slow."

### Q14. A query has sixty lines and four levels of brackets. How do you make it readable? And does it get faster?

> **The idea:** `WITH` gives names to the steps. That's for people. Speed is another question.

**A good answer:** "I take it apart from the inside. Each inner query becomes a step in a `WITH`, and it gets a name that says what one row is, for example `paid_per_order`. Then I can read it from top to bottom. I can also run each step alone and look at its rows. That's how I find mistakes. Does it get faster? Not by itself. It depends on the database, and on how often a step is used. So I promise that it's readable, and I measure the speed."

**Weak answer:** "`WITH` is faster, because the result is saved." (PostgreSQL normally does that when a step is used twice. SQL Server doesn't.)

**Interviewer follow-up:** *How do you prove that your new query does the same as the old one?*

**Answer:** "I run both on the same data and compare: the number of rows, the sums, and the rows that are only in one of them. For the last part, `EXCEPT` helps, in both directions. If a row may come several times, I count, too, because `EXCEPT` shows each row once."

## Group 5: Windows

Neha looks at the clock. Fourteen questions, and she has forgotten to be nervous.

These questions belong to chapter 5, [Window functions](#sql-windows).

### Q15. You need the last entry of each clerk in the cash book. Why isn't MAX enough?

> **The idea:** Two `MAX` values can come from two different rows.

> **Scenario:** Somebody writes `SELECT clerk, MAX(booked_at), MAX(amount) FROM cash GROUP BY clerk`. For Kavya, it shows 16:45 and 500 rupees.

**A good answer:** "`MAX` takes the largest value of each column alone. Kavya's last entry was at 16:45, that's right. But it was 150 rupees. The 500 comes from another entry. So this line shows an entry that never existed, and it looks real. I need the whole row. I number the entries of each clerk from new to old, and I keep number 1. As a last sort column I take the `id`, so that two entries in the same minute have a clear order."

```sql
WITH numbered AS (
  SELECT id, clerk, booked_at, amount,
         ROW_NUMBER() OVER (PARTITION BY clerk
                            ORDER BY booked_at DESC, id DESC) AS rn
  FROM cash
)
SELECT clerk, booked_at, amount
FROM numbered
WHERE rn = 1
ORDER BY clerk;
```

| clerk | booked_at | amount |
|---|---|---|
| Kavya | 16:45:00 | 150 |
| Pankaj | 15:00:00 | -100 |

**Weak answer:** "I group by clerk and take the maximum of everything." (That builds a new row out of old pieces.)

**Interviewer follow-up:** *Why do you need the WITH step?*

**Answer:** "Because `WHERE` works before the windows are calculated. At that moment, the number doesn't exist yet. In the outer query, it's a normal column."

### Q16. Find the fourth highest price. Somebody suggests: sort, skip three rows, take one. What do you think?

> **The idea:** The fourth row isn't always the fourth value.

**A good answer:** "First I ask: do you mean the fourth order in the list, or the fourth different price? It's not the same here. The prices begin with 7,800, 6,900, 4,200, and again 4,200. If I skip three rows, I get 4,200. But the fourth different price is 900. For different prices, I use `DENSE_RANK`. Equal prices share a number, and there's no gap after them."

```sql
WITH ranked AS (
  SELECT price,
         DENSE_RANK() OVER (ORDER BY price DESC) AS place
  FROM orders
)
SELECT DISTINCT price
FROM ranked
WHERE place = 4;
```

| price |
|---|
| 900 |

**Weak answer:** "`ORDER BY price DESC LIMIT 1 OFFSET 3`." (It answers another question, and it doesn't tell you.)

**Interviewer follow-up:** *What would RANK give you here?*

**Answer:** "Nothing, for number four. `RANK` gives 1, 2, 3, 3 and then 5. It leaves a gap after equal values. So a filter on 4 finds no row at all."

### Q17. In the cash book, two entries have the same time. The running balance shows 4,250 beside both of them, and neither amount is zero. Is the money wrong?

> **The idea:** Equal times are one step for the window, unless you say more.

> **Scenario:** The balance is `SUM(amount) OVER (ORDER BY booked_at)`. Both entries were booked at 12:30, 500 rupees each. The line before them shows 3,250.

**A good answer:** "The money is right, and the list isn't. At the end, the total is correct. But both entries have the same time. If I say nothing else, the window uses `RANGE`. It goes up to the current row, *and* it includes all rows with the same time. So both lines show the sum after both entries. I add the `id` to the sorting, so that each row has its own place. Then the first line shows 3,750, and the second one 4,250. I can also write `ROWS UNBOUNDED PRECEDING`. But without the `id`, the two lines could still change places."

| id | booked_at | amount | sorted by time | sorted by time and id |
|---|---|---|---|---|
| 5 | 11:50 | 500 | 3250 | 3250 |
| 6 | 12:30 | 500 | 4250 | 3750 |
| 7 | 12:30 | 500 | 4250 | 4250 |

**Weak answer:** "Somebody has booked 500 rupees twice." (Be careful. That sentence is about a person, and the mistake is in the query.)

**Interviewer follow-up:** *How do you check a running balance quickly?*

**Answer:** "The last line must be the same as the plain sum of all amounts. Then I take one line in the middle where two times are equal, and I calculate it by hand. The last line alone isn't enough. Here, it was right all the time."

## Group 6: The last question

### Q18. An AI tool has written this query for you. It runs, and the result looks good. You have five minutes. What do you check?

> **The idea:** "It runs" only says that the words are right. It doesn't say that the answer is.

**A good answer:** "First I read the query aloud, and compare it with the question. The tool only knows what I told it. Then I ask what one row of the result is, and I count the rows. After each join, the number may change, and I want to know why. Then I look for the usual traps: an empty field in a condition, `NOT IN`, a sum after a join, equal values in a sort. At the end, I take one thing that I know from another place. One name that must be there, or one sum from the cash book. If I can't explain a line, I don't send it. I'm responsible for it, not the tool."

**Weak answer:** "I ask the tool if it's right." (It may help to find a mistake. But it doesn't know your cash book.)

**Interviewer follow-up:** *What don't you paste into such a tool?*

**Answer:** "Real customer data, unless the company allows it. The names of the tables and a few invented rows are mostly enough for a good query."

## When you don't know the answer

It happened at question 14. Rohan was silent for a moment. Then he said:

> **Rohan:** "I don't know the command for that. I'd look for a way to find the rows that are only in one list. How do you do that here?"

Neha told him about `EXCEPT`, in two sentences. He wrote it down. Nisha wrote something, too.

Nobody knows everything. What you do in this moment tells more than a learned answer. Three sentences help you:

1. **Say what you know.** "I know that both lists must have the same rows."
2. **Say what's missing.** "I don't know the command for it."
3. **Say how you'd find out.** "I'd try it with five rows that I can check by hand."

What should you never do? Invent a command, and hope. The next question is always: "And how exactly does that work?"

> **Limit:** if you need these three sentences for every second question, the job may still be too big for today. That's no shame. Go back to the chapter, and come again.

## Rapid-fire round

Cover the right column with your hand. One breath for each answer. But be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| What comes first, `WHERE` or `SELECT`? | `WHERE`. So a new name from `SELECT` isn't known there |
| `= NULL` or `IS NULL`? | `IS NULL`. A comparison with an empty field is never true |
| Does `BETWEEN 800 AND 900` include 900? | Yes, both ends belong to it |
| What's stronger, `AND` or `OR`? | `AND`. So write the brackets |
| `JOIN` or `LEFT JOIN`? | Must a row without a partner stay? Then `LEFT JOIN`. If not, `JOIN` |
| How many rows has a `CROSS JOIN` of 12 and 10? | 120. Each one meets each one |
| `WHERE` or `HAVING`? | One row, or a whole group |
| What does `AVG(hours)` do with empty fields? | It skips them. They don't count when it divides |
| What's the `SUM` of no rows? | Empty, not zero. `COALESCE` makes a zero from it |
| `UNION` or `UNION ALL`? | `UNION` removes double rows. `UNION ALL` keeps them |
| A question with "nobody", "never" or "without": what do you use? | `NOT EXISTS` |
| Subquery after `=`, and it finds two rows? | An error. Use `IN` |
| Group or window? | A group makes one row out of many. A window keeps them all |
| `RANK` for 9, 7, 7, 5? | 1, 2, 2, 4 |
| `DENSE_RANK` for 9, 7, 7, 5? | 1, 2, 2, 3 |
| How do you see the row before? | `LAG` |
| The first three rows on Azure SQL? | `SELECT TOP (3)`, and always with `ORDER BY` |

## Key takeaways

It's ten past twelve. Rohan has left, and forgotten his pen. Neha turns to Nisha.

> **Neha:** "He was wrong about the brackets. And he didn't know EXCEPT. So, no?"

Nisha pushes the yellow slips across the table. Neha turns them over, one by one. *Asks what the list is for. Knows about the two suits.* And then the one with the three words, from the middle of the talk:

*He came back.*

Neha reads it twice. A person who finds his own mistake, and says it. She thinks of her lists from the first week.

The last slip is still empty. Nisha takes the pen, Rohan's pen, and writes: *Tomorrow, ten o'clock. Now he must build a table.*

- First say the question back. Many traps are in the small words.
- Name the tool, the reason, the trap and the check.
- Unknown isn't true. It explains the missing rows.
- No partner, no row. Two partners, two rows.
- Equal values need a decision: in a sort, in a rank, in a balance.
- An answer that you correct yourself is better than one that somebody else must correct.

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. Then take the next three.
- Practise with somebody who asks back: [SQL in your first job](#mock/mi-sql-start) is a mock interview with five other questions.
- Do it with your hands: [the newest row of each group](#labs/lab-sql-latest-row), [the join that multiplies](#labs/lab-sql-join-multiplies) and [the trap with the empty field](#labs/lab-sql-null-trap).
- Before the interview, read the [cheat sheet](#sql-cheatsheet) once.
- What happens to Rohan on the next day? [Part 2](#sql-interview-tier2) begins at ten o'clock, with a customer on the bench.
- Are these easy for you? Then go on with [indexes, plans and isolation](#db-interview-tier1).

## Sources

- PostgreSQL documentation: [SELECT](https://www.postgresql.org/docs/current/sql-select.html)
- PostgreSQL documentation: [Comparison functions and operators](https://www.postgresql.org/docs/current/functions-comparison.html)
- PostgreSQL documentation: [Window functions](https://www.postgresql.org/docs/current/tutorial-window.html)
- PostgreSQL documentation: [WITH queries](https://www.postgresql.org/docs/current/queries-with.html)
- Microsoft Learn: [IS DISTINCT FROM](https://learn.microsoft.com/en-us/sql/t-sql/queries/is-distinct-from-transact-sql)
- Microsoft Learn: [TOP](https://learn.microsoft.com/en-us/sql/t-sql/queries/top-transact-sql)
