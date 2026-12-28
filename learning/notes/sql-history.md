---
title: Ch 9 · Keep the history
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Learn how a table remembers what was true before. See why UPDATE paints over the past, give each price a first and a last day, find the price of any date, plan a price for Monday, and stop two prices on one day. Told on a Saturday night with 1,050 missing rupees, a wooden board with four layers of paint, and a bus that leaves at half past ten. Every query on the page ran on a real PostgreSQL.
---

What did it cost in August? It's a simple question. But most price lists can't answer it, because they know only today. After this page, you can build a table that remembers, and you know which values need that and which don't.

## Learning objectives

After reading this page, you'll be able to:

- Say what is lost when you overwrite a value.
- Decide which values need a history, and which ones don't.
- Build a table in which each row has a first day and an end.
- Find the value that was true on any day, and join each order with its right price.
- Enter a new price today that begins next Monday.
- Stop two rows for the same day with a rule of the database.
- Explain the difference between "true since" and "entered at".

## In short

An `UPDATE` keeps only the newest value. If somebody will ask for the old one, don't overwrite it. **Write a new row**, and give each row the time in which it's true:

- `valid_from`: the first day on which it's true.
- `valid_to`: the first day on which it's **not** true any more. Empty means: it's still true.

Then "today" is only one question of many. The same table also answers "on the first of August" and "from Monday on".

## Words you need

| Word | What it means |
|---|---|
| History | The old values, and when each of them was true |
| Overwrite | To replace a value, so that the old one is gone |
| Period | The time from a first day to an end |
| `valid_from`, `valid_to` | The two columns that hold the period of a row |
| Half-open period | The first day belongs to it, and the last date doesn't |
| Valid time | When something is true in the real world |
| System time | When the database learned about it |
| Audit log | A list of who changed what, and when |

## Ten past nine: 1,050 rupees are missing

It's still Saturday, 21 November. The van with the green silk has left, and Usha has gone home. The shop in Old Market is closed. But the lamp is on, because Ashok is here. He does the books for all three shops, and he's come for the papers for the tax. His bus leaves at half past ten.

He's nearly finished. Only August doesn't fit.

The system with the orders is new. In August, there was a box of cards: one card for each garment, with the day and the garment. No price. "Why should I write the price?" says Sunita. "It's in the price list!"

Neha has typed in the twelve cards of that month. Now she multiplies them with the price list:

```sql
SELECT COUNT(*) AS cards, SUM(p.price) AS total
FROM cards c
JOIN price_list p ON p.garment_id = c.garment_id;
```

| cards | total |
|---|---|
| 12 | 10200 |

Ashok puts his cash book beside it. In August, 9,150 rupees came in for these twelve garments.

> **Ashok:** "Then 1,050 rupees are missing. Who was at the counter in August?"

Nobody says anything. Kavya was at the counter in August.

## UPDATE paints over the old value

Kavya counts the cards again. Twelve. Eight kurtas and four blouses. She counts them a third time.

Then Neha looks at the screen, and not at the cards.

> **Neha:** "Kavya, what did you do ten minutes ago?"
>
> **Kavya:** "I only changed the price of the kurta!"

This is what she did:

```sql
UPDATE price_list SET price = 950
WHERE garment_id = 3;
```

`UPDATE 1`. In chapter 8, that was the goal: one fact, one place, one change. And it was right for a phone number. But look at what the database knows now:

| garment_id | price |
|---|---|
| 1 | 800 |
| 2 | 650 |
| 3 | 950 |
| 4 | 4200 |

The kurta costs 950. Did it ever cost anything else? The table has no idea. The old value isn't hidden somewhere. It's gone.

So the 10,200 rupees are a sum that never existed: the kurtas of August with the price of tonight.

And there's a second surprise. The phone rings. It's Pankaj, from the shop at Station. On Saturdays, he's open until ten, because of the trains.

> **Pankaj:** "Sonu is here. He'd like a kurta. The sign says 900, and the screen says 950. And he's holding exactly nine hundred."
>
> **Sunita:** "From Monday on, I said! Not from tonight!"

Sonu pays 900. But one `UPDATE` has made two mistakes. It has changed the past, and it has started the future too early.

> **Rule:** `UPDATE` is a brush. It paints the new value over the old one. That's fine, as long as nobody ever asks what was there before.

## What needs a history?

Not everything does. If you kept the history of each field, your tables would be full of things that nobody ever asks for. So ask two questions about a change:

```mermaid
flowchart TD
  A["A value changes"] --> B["Was the old value ever true?"]
  B -->|"no"| C["Correct it"]
  B -->|"yes"| D["Will somebody ask for it?"]
  D -->|"no"| E["Overwrite it"]
  D -->|"yes"| F["Keep both, with dates"]
```

Try it with four changes from the shop:

| What changes | Was the old one true? | Will somebody ask? | So |
|---|---|---|---|
| The phone number 7721, two digits swapped | No, never | | Correct it |
| The new phone number of Silk House | Yes | No. Who wants to call the dentist? | Overwrite it |
| The price of a kurta | Yes | Yes. Ashok, tonight | Keep both |
| The shop in which a tailor works | Yes | Yes, for the hours of each shop | Keep both |

The first question is easy to forget. A typing mistake isn't history. If you keep it like a real old value, somebody will later believe that it was once true.

And the second question isn't for the database. It's for the people who work with the numbers. Ask them: "Will anybody want to know what this was last year?" Finance nearly always says yes.

> **The fact that decides:** is there a question about the past that needs this value? If you can name the question and the person who asks it, keep the history. If you can't, overwrite.

## One row for each price, with two dates

But where are the old prices now? The table has lost them. Is there any place in this shop that still knows them?

There is. Next to the door hangs a wooden board with all the prices. When a price changes, Sunita paints over the old one and writes the new one on top. She's done that for years. She takes a coin and scratches, very carefully, next to the word *Kurta*. Under the 900, there's an 850. And under the 850, there's an 800.

> **Sunita:** "You see? It's all still there."
>
> **Ashok:** "And *when* did you paint it?"

The board doesn't say that. But Kavya takes a photo of nearly every customer who leaves with something new, and behind them, there's always the board. On 11 August, Lata stands in front of a kurta for 800. On 12 August, there's no customer at all. There's Sunita, with an 850 behind her, and white paint on her sleeve. And in the photos from October, a kurta costs 900, from the first day on.

So now they have what a history needs: **the value and the time**. One of them alone is useless. The board had the values, and the photos had the days. The other prices come from the same two places.

Neha writes a new table. It doesn't say "a kurta costs". It says "a kurta costs this, from this day until that day":

```sql
CREATE TABLE prices (
  garment_id int  NOT NULL REFERENCES garments (id),
  price      int  NOT NULL CHECK (price > 0),
  valid_from date NOT NULL,
  valid_to   date,
  PRIMARY KEY (garment_id, valid_from),
  CHECK (valid_to > valid_from)
);

INSERT INTO prices (garment_id, price, valid_from, valid_to) VALUES
  (1,  750, '2026-01-01', '2026-07-01'),
  (1,  800, '2026-07-01', NULL),
  (2,  650, '2026-01-01', NULL),
  (3,  800, '2026-01-01', '2026-08-12'),
  (3,  850, '2026-08-12', '2026-10-01'),
  (3,  900, '2026-10-01', NULL),
  (4, 4200, '2026-01-01', NULL),
  (5, 1100, '2026-01-01', NULL);
```

- **What's one row now?** One row is one price of one garment for one period. So the garment alone can't be the key any more. The kurta is there three times. The key is the garment *and* the first day.
- **`valid_to` may be empty.** Empty means: still true, and nobody knows until when.
- **The last `CHECK`** says that a period can't end before it has begun.

Does that break the third normal form? No. The kurta alone doesn't decide the price. The kurta *and the day* decide it. The day was always a part of the truth. It just wasn't in the table.

## Until, but not including

Look at the 12th of August. It stands in the table twice:

| price | valid_from | valid_to |
|---|---|---|
| 800 | 2026-01-01 | 2026-08-12 |
| 850 | 2026-08-12 | 2026-10-01 |

So what did a kurta cost on that day, 800 or 850?

It cost 850. The first date belongs to the period, and the second one doesn't. `valid_to` is **the first day on which the price is no longer true**. This is called a *half-open* period. You know it from hotels: you've booked from the 10th to the 12th. On the 12th, somebody else sleeps in your bed.

Why not simply write the last day, 11 August? Because then you'd always have to add or take away a day. When does the next price start? One day after the end. How many days did it last? The difference plus one. And as soon as you save hours and minutes, "one day before" doesn't work at all. With half-open periods, the end of one row is the start of the next one. The same date, twice. If the dates are equal, there's no hole between them.

That's why `BETWEEN` is the wrong tool here. You met it in chapter 1: it takes *both* ends.

```sql
SELECT price, valid_from, valid_to
FROM prices
WHERE garment_id = 3
  AND DATE '2026-08-12' BETWEEN valid_from AND valid_to;
```

| price | valid_from | valid_to |
|---|---|---|
| 800 | 2026-01-01 | 2026-08-12 |
| 850 | 2026-08-12 | 2026-10-01 |

Two prices for one day. And it gets worse: if you ask the same for today, no row comes back at all. The price of today has an empty `valid_to`, and a comparison with an empty value is never true.

> **Rule:** From is included, to is not. Write it down for your team, once. If half of the people think differently, every report is wrong by one day.

## What did it cost on the first of August?

Now Ashok's question becomes a normal `WHERE`. A row is right for a day if two things are true:

1. It had begun: `valid_from` is that day, or earlier.
2. It hadn't ended: `valid_to` is later than that day, or it's empty.

```sql
SELECT price
FROM prices
WHERE garment_id = 3
  AND valid_from <= DATE '2026-08-01'
  AND (valid_to > DATE '2026-08-01' OR valid_to IS NULL);
```

| price |
|---|
| 800 |

> **Ashok:** "Eight hundred. Thank you. That's all I wanted to know."

Look at the signs: `<=` for the first day, `>` for the end. That's the half-open period, written in SQL. And don't forget the brackets around the `OR`. Without them, the last part stands alone, and you get every garment whose price is still true.

This kind of question has a name: an **as-of query**. What was true *as of* this day? You'll see that word in many products.

## The right price for each card

One date is easy. But the twelve cards have twelve different days. Each one needs the price of **its own** day.

You know joins with one condition: the numbers must be equal. A join can have more conditions. Here, the day of the card must lie in the period of the price:

```sql
SELECT g.name, p.price,
       COUNT(*)     AS cards,
       SUM(p.price) AS total
FROM cards c
JOIN garments g ON g.id = c.garment_id
JOIN prices p   ON p.garment_id = c.garment_id
               AND p.valid_from <= c.day
               AND (p.valid_to > c.day OR p.valid_to IS NULL)
GROUP BY g.name, p.price
ORDER BY g.name, p.price;
```

| name | price | cards | total |
|---|---|---|---|
| Blouse | 650 | 4 | 2600 |
| Kurta | 800 | 5 | 4000 |
| Kurta | 850 | 3 | 2550 |

Five kurtas were ordered before the 12th, and three from that day on. 2,600 and 4,000 and 2,550. Ashok adds it up with his pencil, because he always does. Then he turns his cash book around, so that everybody can see it.

9,150.

> **Kavya:** "So nothing is missing?"
>
> **Ashok:** "Nothing was ever missing. I'm sorry that I asked who was at the counter."

What happens if you forget the condition with the dates? Then each kurta meets all three prices. Twelve cards become 28 rows, and the total is 23,000 rupees. In chapter 2, you learned the check for that: count the rows before the join, and after it. Twelve cards must stay twelve.

> **Rule:** If you join with a table that has a history, the time belongs in the `ON`. One key, one day, one row.

## A new price: close one row, open the next

It's ten to ten. Now Kavya may enter her new price again. This time, she doesn't paint over anything. A new price takes two steps:

1. **Close** the row that's open. It gets an end.
2. **Open** a new row. It begins on the same date.

```sql
BEGIN;

UPDATE prices SET valid_to = '2026-11-23'
WHERE garment_id = 3 AND valid_to IS NULL;

INSERT INTO prices (garment_id, price, valid_from, valid_to)
VALUES (3, 950, '2026-11-23', NULL);

COMMIT;
```

The database reports `UPDATE 1` and `INSERT 0 1`. The two steps stand between `BEGIN` and `COMMIT`, because they belong together. If the power went off between them, the kurta would have no price from Monday on. You know that from chapter 6: both, or none.

This is the whole life of a kurta now:

```mermaid
flowchart LR
  A["800 from January"] --> B["850 from August"]
  B --> C["900 from October"]
  C --> D["950 from Monday"]
```

| price | valid_from | valid_to |
|---|---|---|
| 800 | 2026-01-01 | 2026-08-12 |
| 850 | 2026-08-12 | 2026-10-01 |
| 900 | 2026-10-01 | 2026-11-23 |
| 950 | 2026-11-23 | (empty) |

There's still an `UPDATE` in it. But it doesn't destroy anything. It only fills an empty field.

> **Watch out!** The date must be the same in both steps. If you close the old row on the 22nd and open the new one on the 23rd, the kurta has no price on Sunday. The query for Sunday gives no row, and no message.

## The price of today, and the price of Monday

Look at the last row again. It begins on Monday, and it's already in the table on Saturday. That's no problem. The table doesn't say what's true *now*. It says what's true *when*.

So the screen at the counter must not simply take the newest row. It must ask for today. Neha makes a view for that, so that nobody has to write the condition again:

```sql
CREATE VIEW prices_today AS
SELECT g.name, p.price
FROM prices p
JOIN garments g ON g.id = p.garment_id
WHERE p.valid_from <= CURRENT_DATE
  AND (p.valid_to > CURRENT_DATE OR p.valid_to IS NULL);
```

`CURRENT_DATE` is the day on which somebody asks. So the same view gives two answers:

| Who asks | Kurta |
|---|---|
| Pankaj, tonight | 900 |
| Pankaj, on Monday morning | 950 |

In the night to Monday, nobody has to get up and change a price. Nobody types anything. The day changes, and the answer changes with it.

> **Kavya:** "So I can enter the prices for Diwali now? For next year?"
>
> **Neha:** "You can. The table will wait."

> **Watch out!** Whose midnight is it? `CURRENT_DATE` follows the time zone of the database connection. Many servers run on UTC. In India, Monday begins five and a half hours earlier than there. So the new price would only start at half past five in the morning. Set the time zone for the connection, or give the query the date of the shop.

## Never two prices on one day

Everything works. But only as long as everybody does it right. Kavya wants to raise the price of the blouse, too. The phone rings, she forgets step one, and enters only the new row: 700 rupees from Monday on.

The key doesn't stop her. The blouse with the first day 23 November isn't there yet, so it's a new pair. No message. But from Monday on, two rows are true for the blouse: 650 *and* 700. Each join with that day finds both, and each order is counted twice. This time, Neha sees it and takes the row out again.

A person will forget it one day. So the rule must live in the database. You need a rule that says: **for the same garment, two periods may not overlap.** `UNIQUE` can't do that, because it only knows "equal". PostgreSQL has an *exclusion constraint* for it:

```sql
CREATE EXTENSION btree_gist;

ALTER TABLE prices ADD CONSTRAINT one_price_a_day
  EXCLUDE USING gist (
    garment_id WITH =,
    daterange(valid_from, valid_to) WITH &&
  );
```

Read it like this: no two rows where the garment is **equal** and the periods **overlap**. The sign `&&` means "overlaps". `daterange` makes one period out of two dates, and it's half-open by itself. That's one more reason to use this way of counting.

Now the database answers when somebody forgets step one:

`conflicting key value violates exclusion constraint "one_price_a_day"`

Since PostgreSQL 18, there's a shorter way. You save the period in one single column, for example `valid daterange`, and write it into the key: `PRIMARY KEY (garment_id, valid WITHOUT OVERLAPS)`. It's the same rule. And it needs the same extension, `btree_gist`, as soon as a normal number like `garment_id` is part of the key.

> **When do you need this rule?** Always, when a person or a program can write into the table. If you can't have it, for example in an older system, then search for overlaps each night.

## When something ends, don't delete it

Since October, the shop doesn't sew waistcoats any more. The tailor who made them has moved to Jaipur.

> **Sunita:** "Then throw the waistcoat out of the list."
>
> **Ashok:** "Please don't. You sold some in September."

If Neha deletes the garment, she also has to delete its prices. Then September can never be added up again. That's the same mistake as with the brush, only bigger. So the waistcoat gets an end:

```sql
UPDATE prices SET valid_to = '2026-10-01'
WHERE garment_id = 5 AND valid_to IS NULL;
```

`UPDATE 1`. It's no longer in `prices_today`, so nobody can sell one by mistake. But for a day in September, it's still there, with 1,100 rupees.

People often do the same with a column such as `ended_on` or `deleted_at`. It's called a **soft delete**: the row stays, and it's marked as finished. It's a good way for customers, products and contracts. But it has a price: from now on, *each* query must leave out the finished rows. One forgotten `WHERE`, and old customers get a letter. A view helps here, too.

And sometimes you must really delete. If a customer has the right to be forgotten, a mark isn't enough. Then the old addresses in the history must go as well. Ask the people who are responsible for data protection *before* you build a history of people.

## Is one date enough?

You may have noticed something. The end of each row is the start of the next one. The same date stands there twice. After chapter 8, that should make you nervous: isn't `valid_to` a copy?

Often, it is. You could save only `valid_from`, and calculate the end. `LEAD` from chapter 5 looks at the next row:

```sql
SELECT price, valid_from,
       LEAD(valid_from) OVER (
         PARTITION BY garment_id ORDER BY valid_from
       ) AS valid_to
FROM prices
WHERE garment_id = 3
ORDER BY valid_from;
```

It gives the same four rows with the same dates. So with one date, there are no holes and no overlaps. They can't even happen. And a new price is one `INSERT`, with nothing to close. For the price of one day, you take the newest row that had already begun on that day.

So which one is better?

| | Only `valid_from` | `valid_from` and `valid_to` |
|---|---|---|
| A new value | One new row | Close one row, open one |
| Holes and overlaps | Impossible | Possible, so you need a rule |
| "It ended, and nothing came after it" | Can't be said | Can be said |
| The value on one day | Sort, and take the first row | A simple `WHERE` |
| Join with many orders | Harder to write | Easy to write |

> **The fact that decides:** can something end without a next value? A waistcoat can. A contract can, and a room in a hotel can be empty. Then you need the second date. If there's always exactly one value, such as a tax rate or the price of a ticket, one date is enough.

## Or write the price on the order?

Ashok closes his book. But he's Ashok, so he has one more question.

> **Ashok:** "Why isn't the price on the card? Then we'd have finished an hour ago."

He's right. In the new system, each order has its own price. In chapter 8, you saw why: the price on the bill is a fact of its own. So do you still need the history of the price list? You need both, because they answer different questions:

| Question | Who knows it |
|---|---|
| What did Lata pay? | The order |
| What did the sign say on that day? | The price list, with its history |
| Did somebody get a discount? | Both. Compare them |
| What does it cost from Monday on? | The price list |
| How much would we have earned with the old price? | The price list, with its history |

Lata may have paid 750 because she brought her own cloth. The history of the price list can't know that. So never calculate old bills again from the price list, if you can also save the price when the order is made.

> **Rule:** Save on the order what you agreed on. Save in the history what was offered.

## Two clocks: true in the shop, known in the table

It's a quarter past ten. Ashok is already in his coat. Then he sees one thing that he doesn't like.

> **Ashok:** "This table says that the kurta has cost 850 since 12 August. But you wrote that tonight. If somebody checks our books, I want to be able to say so."

There are two different times here, and most people mix them up:

- **Valid time:** when is it true in the shop? The 850 rupees are true since 12 August.
- **System time:** when did the database learn it? Tonight, at twenty to ten.

`valid_from` is the first clock. For the second one, Neha adds two columns:

```sql
ALTER TABLE prices
  ADD COLUMN entered_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN entered_by text;
```

From now on, the database writes the time by itself. For the rows that are already there, Neha fills it in by hand. Now the kurta looks like this:

| price | valid_from | entered_at | entered_by |
|---|---|---|---|
| 800 | 2026-01-01 | 2026-11-21 21:40 | Neha |
| 850 | 2026-08-12 | 2026-11-21 21:40 | Neha |
| 900 | 2026-10-01 | 2026-11-21 21:40 | Neha |
| 950 | 2026-11-23 | 2026-11-21 21:52 | Kavya |

Three rows were entered *after* they became true. One was entered *before*. Both are normal. News often comes late, and plans come early.

When do you need the second clock? When somebody asks: "Why did your report show another number last week?" Then you can say: "Because last week, we didn't know it yet."

These two columns show who entered a row. They don't show each later change, for example when Kavya closed the old row. If you must be able to prove every change, you need an **audit log**: a second table, into which the database writes each change by itself, with a trigger.

## Type 1, type 2, type 3: the names in an interview

What you did tonight has a name in the world of reports: a *slowly changing dimension*. A dimension is a table that describes something, such as garments, customers or shops. It changes slowly, now and then. In interviews, people ask for the types:

| Type | What happens to the old value | Example from tonight |
|---|---|---|
| Type 1 | It's overwritten | The phone number of Silk House |
| Type 2 | It gets an end, and there's a new row | The price of the kurta |
| Type 3 | It moves to an extra column, such as `previous_price` | "Before 900, now 950" on a sign |

Type 2 is what most people mean by "keep the history". Type 3 remembers only one step back. It's good for a comparison, such as "before and after", but after the next change, the first value is gone.

In tables for reports, you'll often see two more columns with type 2. One is `is_current`, a simple yes or no for the newest row. The other one is a number of its own for each version of a garment. The next chapter shows what that's good for.

> **When which type?** Correct a mistake: type 1. Somebody asks about the past: type 2. Somebody only wants to compare with the value before: type 3.

## Messages and silent mistakes

| What somebody does | What happens | What it means |
|---|---|---|
| Enter the same garment and first day twice | duplicate key value violates unique constraint | Is it a correction? Then change the row |
| Enter an end that lies before the start | violates check constraint | The two dates are probably swapped |
| Open a new row without closing the old one | conflicting key value violates exclusion constraint | Step one is missing |
| The same, but without that rule | No message | Two prices on one day. Every sum is too high |
| Close on the 22nd, open on the 23rd | No message | A hole. On one day, there's no price |
| Use `BETWEEN` for the day | No message | Two prices on the day of the change, and none for today |
| Join only with the garment | No message | Each order meets every price that ever existed |
| Overwrite a price | `UPDATE 1` | The past has changed, too |

Most of them are silent. So after each new join with a history, count: are there as many rows as before?

## The same on Azure SQL

The idea with two dates works in the same way in Azure SQL Database and SQL Server. The conditions with `<=` and `>` are the same. But two things are different.

**The rule against overlaps.** SQL Server doesn't have an exclusion constraint. There, a trigger or the program must check it.

**Temporal tables.** Azure SQL can keep a history by itself. You switch it on for a table, and the database adds two times to each row. With each `UPDATE` and `DELETE`, it moves the old row to a second table. You ask like this: `SELECT price FROM price_list FOR SYSTEM_TIME AS OF '2026-08-01'`.

That sounds like the perfect answer for tonight. But look closely at which clock it uses:

| | Your own two dates | Temporal table |
|---|---|---|
| Which time? | Valid time: when it's true in the shop | System time: when the database was changed |
| Who writes the dates? | You | The database, in UTC |
| A price for next Monday | Yes | No. It counts from the moment of the change |
| Enter an old price later | Yes | No. The history can't be edited while it's switched on |
| Somebody makes a mistake with `UPDATE` | The old value is lost | The old value is in the history |

So they aren't rivals. Use your own dates for prices, contracts and addresses. Use a temporal table to see what was changed and when, and to bring a row back. It doesn't tell you *who* did it. For that, you need a column of your own or an audit log. The history grows all the time, so set how long it should be kept: `HISTORY_RETENTION_PERIOD`.

PostgreSQL doesn't have system time built in. You do it with a trigger or an extension. And if you must prove that nobody has changed the history secretly, not even an administrator, Azure SQL offers **ledger** tables.

## Production checklist: before you overwrite a value

- [ ] I've asked if the old value was ever true, and if somebody will need it.
- [ ] I can finish the sentence "One row is one ... for one period".
- [ ] The first day is included, and the end isn't. The whole team knows it.
- [ ] A new value closes the old row and opens a new one, in one transaction.
- [ ] A rule in the database stops two rows for the same day.
- [ ] Each join with the history has the day in its `ON`, and I've counted the rows.
- [ ] The screens read a view for today, and not simply the newest row.
- [ ] I know whose midnight counts.
- [ ] The order has its own price.
- [ ] For data about people, it's decided how long the history may be kept.

## Interview corner

Questions about history come up in many interviews, because everybody who has worked with reports knows the problem. Tell a small story with one price. Then say the two dates, and what can go wrong.

**1. A price changes. How do you design the table, so that old reports stay right?**

<details><summary>Show answer</summary>

I don't overwrite it. I keep one row for each price and period, with `valid_from` and `valid_to`. The first day is included, and the end isn't. A report joins each order with the price that was valid on its day.

I also save the agreed price on the order, because there may have been a discount.

</details>

**2. What's the difference between type 1 and type 2?**

<details><summary>Show answer</summary>

Type 1 overwrites the value, so there's no history. I use it for corrections, and for values that nobody asks for later. Type 2 closes the old row and adds a new one. I use it when somebody asks what was true at that time.

</details>

**3. How do you make sure that two periods never overlap?**

<details><summary>Show answer</summary>

With a rule in the database, and not only in the program. In PostgreSQL, that's an exclusion constraint on the garment and the period. Since version 18, I can also write `WITHOUT OVERLAPS` in the key. In SQL Server, I check it in a trigger.

Or I save only the first day. Then overlaps can't happen, but I can't say that something has ended.

</details>

**4. You have temporal tables in Azure SQL. Do you still need your own dates?**

<details><summary>Show answer</summary>

Often, yes. A temporal table knows when the database was changed. It doesn't know from when a price is true in the shop. If I enter the price for Monday on Saturday, the temporal table says Saturday. For audits and for repairing mistakes, it's very good.

</details>

## Check your understanding

**1. A row has `valid_from` 1 March and `valid_to` 1 June. Is it true on 1 June?**

<details><summary>Show answer</summary>

No. The end isn't included. On 1 June, the next row is true.

</details>

**2. You look for the price of today with `BETWEEN valid_from AND valid_to`, and no row comes back. Why?**

<details><summary>Show answer</summary>

The price of today has no end yet, so `valid_to` is empty. A comparison with an empty value is never true. Write `valid_to > CURRENT_DATE OR valid_to IS NULL`, in brackets.

</details>

**3. A customer's name was typed in wrongly. Do you add a new row to the history?**

<details><summary>Show answer</summary>

No. The wrong name was never true, so it's a correction. Overwrite it. If somebody marries and takes a new name, that's different: then both names were true.

</details>

**4. Before the join, there are 200 orders. After the join with the price history, there are 230 rows. What do you check?**

<details><summary>Show answer</summary>

Some orders met more than one price. Either the condition with the day is missing or wrong, or two periods overlap. Look at the days on which a price changed first.

</details>

## Key takeaways

At twenty-five past ten, Ashok ran for his bus with one sheet of paper: August, 9,150 rupees, nothing missing. Behind him, Sunita was painting the new price for Monday on the board. This time, she wrote the date beside it.

- `UPDATE` keeps only the newest value. The old one is gone.
- Keep a history only if you can name the question that needs it.
- One row is one value for one period. The day belongs in the key.
- The first day is included, and the end isn't.
- Close one row, open the next, both in one transaction.
- Join with the key *and* the day. Then count the rows.
- When it's true and when you learned it are two different times.

## Next steps

- Practise now, in the browser: [The bus ticket from March](#labs/lab-sql-first-history). It takes 30 minutes, and the page checks your tables.
- Read on: put a whole year on one sheet, in [Ch 10 · The star schema](#sql-star).
- Look again at who decides a value: [Ch 8 · Normal forms](#sql-normal-forms).
- See how a data team keeps versions of whole tables: [Delta and streaming](#de-delta-streaming).
- Save each change as an event, and calculate the state from it: [CQRS and event sourcing](#dp-cqrs-event-sourcing).

## Sources

- PostgreSQL documentation: [Temporal tables](https://www.postgresql.org/docs/current/ddl-temporal-tables.html)
- PostgreSQL documentation: [Range types, with exclusion constraints](https://www.postgresql.org/docs/current/rangetypes.html)
- PostgreSQL documentation: [CREATE TABLE, WITHOUT OVERLAPS](https://www.postgresql.org/docs/current/sql-createtable.html)
- PostgreSQL documentation: [Release notes for version 18](https://www.postgresql.org/docs/release/18.0/)
- Microsoft Learn: [Temporal tables](https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal-tables)
- Microsoft Learn: [Temporal table usage scenarios](https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal-table-usage-scenarios)
- Microsoft Learn: [Manage retention of historical data](https://learn.microsoft.com/en-us/sql/relational-databases/tables/manage-retention-of-historical-data-in-system-versioned-temporal-tables)
- Microsoft Learn: [Ledger overview](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview)
- Microsoft Learn: [Dimension tables and slowly changing dimensions](https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-dimension-tables)
