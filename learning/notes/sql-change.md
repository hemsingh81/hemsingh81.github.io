---
title: Ch 6 · Change data safely
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Learn to add, change and delete rows with INSERT, UPDATE and DELETE, and to try a change before it counts. See how one missing line gives sixteen orders the same date, and how the old dates come back. Told in a tailor's shop on the night before a wedding. Every query on the page ran on a real PostgreSQL.
---

It's five to nine in the evening. Neha changes two dates in the system. The database answers with a number, and the number is 16. After this page, you can add, change and delete rows yourself. And you know three small habits that would have saved this evening.

## Learning objectives

After reading this page, you'll be able to:

- Add new rows with `INSERT`, and understand why the database refuses some of them.
- Change rows with `UPDATE`, and only the rows that you mean.
- Try a change with `BEGIN`, look at it, and take it back with `ROLLBACK`.
- Bring lost values back from a copy, without destroying what's new.
- Decide if a row should be deleted or only marked.
- Write a change that does no harm when it runs twice.

## In short

Until now, you only asked questions. A wrong question gives a wrong answer, but the data stays as it is. Now you **change** the data, and a mistake stays, too.

There are three commands:

1. `INSERT` adds rows.
2. `UPDATE` changes rows.
3. `DELETE` takes rows away.

The big trap is the `WHERE`. If you forget it, `UPDATE` changes **every** row, and `DELETE` takes away every row. The database doesn't ask "Are you sure?". It does it, and it tells you how many rows it was.

So work in this order. Look first, with a `SELECT` and the same `WHERE`. Then write `BEGIN`, make the change, and read the number. If the number is right, write `COMMIT`. If not, write `ROLLBACK`, and nothing has happened.

You need [Ch 1 · Ask one table a question](#sql-select) and [Ch 2 · Join two tables](#sql-joins) for this page: `WHERE`, primary key and foreign key.

## Words you need

| Word | Simple meaning |
|---|---|
| `INSERT` | Add new rows to a table |
| `UPDATE` | Change values in rows that are already there |
| `DELETE` | Take whole rows away |
| Transaction | Several steps that count together: all of them, or none |
| `BEGIN` | Start a transaction: from here on, it's only a trial |
| `COMMIT` | Save the trial, for everybody |
| `ROLLBACK` | Take the trial back, as if nothing had happened |
| `RETURNING` | Show me the rows that you have just changed |
| Constraint | A rule of the table, for example "the price can't be empty" |
| Backup | A copy of the data from an earlier moment |

## Thursday, 20:55: sixteen instead of two

Tomorrow is Friday, the day of the wedding. All three shops close at noon. At Station, two orders were promised for tomorrow evening: a shirt and a blouse. They must move to Saturday. Pankaj has asked Neha to change that in the system.

Neha sits in the office, alone. Nisha is at home already. It's only one small line:

```sql
UPDATE orders
SET promised_on = '2026-11-21';
```

The database answers: `UPDATE 16`.

Neha looks at the number. There are two garments. Why sixteen?

At Lake Road, it's nine o'clock. Each evening, Sunita prints the list for the night: everything that must be finished by tomorrow. Today, the printer makes a short noise. The paper is empty.

> **Sunita:** "Nothing for tomorrow? Then go home, all of you. Tomorrow, we'll dance!"

Three tailors take their coats and turn off the lamps. On the last table, there's a blue kurta with one sleeve. It belongs to Raju. He needs it tomorrow, for the wedding.

## INSERT: a new row in the table

Let's go back a quarter of an hour. At twenty to nine, everything was still fine. Neha had the four paper receipts from today, and she typed them in:

```sql
INSERT INTO orders
  (id, customer_id, shop, garment, status, price, promised_on)
VALUES
  (113, 9, 'Station', 'Shirt',  'cutting',  800, '2026-11-20'),
  (114, 6, 'Station', 'Blouse', 'cutting',  650, '2026-11-20'),
  (115, 3, 'Station', 'Kurta',  'cutting',  900, '2026-11-25'),
  (116, 1, 'Station', 'Suit',   'cutting', 4200, '2026-12-02');
```

The database answers: `INSERT 0 4`. The last number counts. Four new rows are in the table. The 0 in front is only there for old programs.

- After the name of the table, you write the columns. After `VALUES`, you write the values in the same order.
- One pair of brackets is one row. So one command can add many rows.
- A text or a date stands in single quotes. A number doesn't.

It's like a form at the post office. The columns are the printed words, and the values are what you write beside them.

> **Rule:** Always write the names of the columns. Without them, the values go into the table from left to right. If somebody adds a column next year, your old command breaks, or it puts a value in the wrong place.

## The rules that refuse a bad row

A table can say no. When the table was made, Nisha wrote a few rules into it. Such a rule is called a **constraint**. These four rows don't get in:

| What somebody types | What the database says | The rule behind it |
|---|---|---|
| A second order with the number 113 | duplicate key value violates unique constraint | Primary key: each number only once |
| An order without a price | null value in column "price" violates not-null constraint | `NOT NULL`: this field must be filled |
| The status "redy" | new row violates check constraint | `CHECK`: only the five known words are allowed |
| A payment for order 170, which doesn't exist | insert or update violates foreign key constraint | Foreign key: the partner must exist |

The messages are cut a little here. The real ones also name the table and the rule.

> **Neha:** "I hate these red messages."
>
> **Nisha:** "I love them. Each one is a mistake that nobody has to look for next month."

The rules check each row on its own. They're good at finding a **bad** row. But they can't know what you **meant**. A Saturday is a perfectly good date, sixteen times. So no rule stopped Neha.

> **What decides if you need a rule?** Ask: "Can this value ever be right?" If the answer is no, write a constraint. Then no program and no tired person can save it.

## UPDATE: change what is already there

`UPDATE` has three parts, and each one answers a question:

```sql
UPDATE orders
SET promised_on = '2026-11-21'
WHERE shop = 'Station'
  AND promised_on = '2026-11-20';
```

- `UPDATE orders`: in which table?
- `SET promised_on = ...`: which column gets which value?
- `WHERE ...`: in which rows?

The database answers: `UPDATE 2`. That's the shirt and the blouse. This is the command that Neha wanted to write.

You can change several columns at once, with a comma between them: `SET status = 'ready', promised_on = '2026-11-21'`. And the new value may use the old one: `SET price = price + 100` makes each price a hundred rupees higher.

> **Watch out!** The number after `UPDATE` counts the rows that fitted the `WHERE`, also those that already had the new value. And `UPDATE 0` isn't an error. It means: "I found no such row." If you typed a wrong number, you get no red message, only this zero.

## The WHERE that was missing

Look at Neha's line again. The last part isn't there. No `WHERE` means: no condition. So every row fits.

```mermaid
flowchart LR
  A["UPDATE orders"] --> B["WHERE Station, Friday"]
  A --> C["No WHERE"]
  B --> D["2 rows: shirt and blouse"]
  C --> E["16 rows: everything"]
```

What did these sixteen new dates destroy?

- Raju's kurta isn't promised for tomorrow any more. That's why the list for the night is empty.
- Two orders had no date on purpose, because nobody had promised one. Now they have one.
- All orders that were collected long ago now say that they were promised for Saturday. No report about late orders will ever be right again.

And the worst thing: the old dates aren't hidden somewhere below. They've been overwritten. The database doesn't keep a list of old values for you.

> **Neha:** "Why didn't it ask me?"
>
> **Nisha:** "You didn't ask it, either."

Nisha says this on the phone, at five past nine. And then she says the most important sentence of the evening: "Take your hands off the keyboard. Don't repair anything yet."

## Look first, then change

There's a habit that costs ten seconds. Before each `UPDATE`, write a `SELECT` with the same `WHERE`:

```sql
SELECT id, garment, promised_on
FROM orders
WHERE shop = 'Station'
  AND promised_on = '2026-11-20';
```

| id | garment | promised_on |
|---|---|---|
| 113 | Shirt | 2026-11-20 |
| 114 | Blouse | 2026-11-20 |

Two rows, and they're the right ones. Now you know two things: your condition is right, and the number must be 2. Only then, replace the first line by `UPDATE` and `SET`, and leave the `WHERE` as it is.

It's like painting a wall. First you put tape around the edge, and you look at it from a few steps away. Then you open the paint.

> **Rule:** Know the number before you change anything. If you expect 2, a 16 is an alarm. If you expect nothing, a 16 is only a number.

## A transaction: try it and take it back

Neha had one more chance, and she didn't use it. You can tell the database: "From here on, it's only a trial."

```sql
BEGIN;

UPDATE orders
SET promised_on = '2026-11-21'
WHERE shop = 'Station'
  AND promised_on = '2026-11-20';

ROLLBACK;
```

- `BEGIN` starts a **transaction**.
- After that, you can change and look, as often as you want. Only you see the new values. For everybody else, the old ones are still there.
- `ROLLBACK` takes everything back to the moment of `BEGIN`.

With `BEGIN` in front, the wrong line wouldn't have been a problem at all. `UPDATE 16`, a small shock, `ROLLBACK`, and a second try.

> **Nisha:** "Did you write `BEGIN`?"
>
> **Neha:** "No."
>
> **Nisha:** "Then it's saved. Each command alone is a small transaction of its own. When it works, it's saved at once."

So a `ROLLBACK` now, ten minutes later, helps nothing. There's no open transaction that it could take back.

## COMMIT: now everybody can see it

`COMMIT` is the other end of a transaction. It means: "I've looked at it. Save it."

```mermaid
flowchart LR
  A["BEGIN"] --> B["Change and look"]
  B --> C["COMMIT: saved for everybody"]
  B --> D["ROLLBACK: as if nothing happened"]
```

But a transaction can do more than a trial. It holds steps together that belong together. When Raju fetches his kurta, two things change: the order is collected, and he pays the last 400 rupees.

```sql
BEGIN;

UPDATE orders
SET status = 'collected'
WHERE id = 107;

INSERT INTO payments (order_id, amount)
VALUES (107, 400);

COMMIT;
```

What if the power goes off between the two steps? Without a transaction, the kurta would be collected, and the payment would be missing. Somebody would write to Raju and ask him for money that he has paid. With a transaction, there's no half. Both steps count, or neither of them.

> **Watch out!** If one step fails in PostgreSQL, the whole transaction is broken. It says `current transaction is aborted, commands ignored until end of transaction block`. Write `ROLLBACK`, repair the step, and begin again.

And don't leave a transaction open while you drink tea. The rows that you've changed are locked, and other people who want to change them must wait. More about that in [Concurrency](#db-concurrency).

## RETURNING: see each row that changed

`UPDATE 2` tells you how many rows it was. It doesn't tell you which ones. PostgreSQL can show them to you in the same moment:

```sql
UPDATE orders
SET promised_on = '2026-11-21'
WHERE shop = 'Station'
  AND promised_on = '2026-11-20'
RETURNING id, garment, promised_on;
```

| id | garment | promised_on |
|---|---|---|
| 113 | Shirt | 2026-11-21 |
| 114 | Blouse | 2026-11-21 |

- `RETURNING` works with `INSERT`, `UPDATE` and `DELETE`.
- After an `UPDATE`, you see the new values. After a `DELETE`, you see the rows that are gone now.
- It's also useful in programs. If the database chooses the number of a new row by itself, `RETURNING id` gives you this number at once.

From version 18 on, PostgreSQL can show both: `RETURNING old.promised_on, new.promised_on`. With that, you have the old values on your screen, and you could still write them down.

> **Together, this is the safe way:** `BEGIN`, then the `UPDATE` with `RETURNING`, then read, then `COMMIT` or `ROLLBACK`.

## Bring the old dates back from the copy

It's twenty past nine. Silai Ghar makes a **backup** each evening at eight: a copy of the whole database. Nisha opens this copy beside the real one, as the table `orders_eight`. The real table isn't touched yet.

Now look at both, side by side. That's a join, as in chapter 2:

```sql
SELECT o.id, o.promised_on AS now, c.promised_on AS at_eight
FROM orders o
JOIN orders_eight c ON c.id = o.id
WHERE o.id IN (102, 107, 111)
ORDER BY o.id;
```

| id | now | at_eight |
|---|---|---|
| 102 | 2026-11-21 | 2026-11-12 |
| 107 | 2026-11-21 | 2026-11-20 |
| 111 | 2026-11-21 | (empty) |

There they are. An `UPDATE` can take its new values from a second table. In PostgreSQL, you write `FROM`:

```sql
BEGIN;

UPDATE orders o
SET promised_on = c.promised_on
FROM orders_eight c
WHERE c.id = o.id;
```

The database answers: `UPDATE 12`.

- `FROM orders_eight c` brings the copy in.
- `WHERE c.id = o.id` says which row belongs to which. Here, it does the work of the `ON` in a join.
- Only one column is set. Everything else stays as it is.

> **Watch out!** Each row should find **one** partner. If the copy had two rows for one order, PostgreSQL would take one of them, and you couldn't know which.

> **Neha:** "Twelve? But I broke sixteen!"

## What the copy can't know

Why not simply put the whole copy back? It would be one step, and all the dates would be right.

But the copy is from eight o'clock. Neha typed in the four new orders at twenty to nine. In the copy, they don't exist. Whoever puts the whole copy back repairs twelve dates and loses four orders.

```mermaid
flowchart LR
  A["20:00 copy"] --> B["20:40 four new orders"]
  B --> C["20:55 wrong UPDATE"]
  C --> D["21:20 repair"]
```

Which rows are new since the copy? You know this question from chapter 2: keep all rows, and take those without a partner.

```sql
SELECT o.id, o.garment
FROM orders o
LEFT JOIN orders_eight c ON c.id = o.id
WHERE c.id IS NULL
ORDER BY o.id;
```

| id | garment |
|---|---|
| 113 | Shirt |
| 114 | Blouse |
| 115 | Kurta |
| 116 | Suit |

The shirt and the blouse have to be on Saturday anyway. They're the only two rows that are right since five to nine! For the kurta and the suit, Neha takes the paper receipts out of her bag:

```sql
UPDATE orders SET promised_on = '2026-11-25' WHERE id = 115;
UPDATE orders SET promised_on = '2026-12-02' WHERE id = 116;

COMMIT;
```

Before she writes `COMMIT`, she checks all sixteen rows. This time, Nisha doesn't have to say it.

> **Copy back everything, or only one column?** The fact that decides: did anything good happen after the copy? If yes, bring back only what was lost.

It's twenty to ten. Neha calls Lake Road. Sunita is still there, with the lamp on the last table. "One more sleeve," she says, "and I've sent everybody home."

## DELETE: take rows away

Sonu has a shirt at Lake Road, the order 111. This evening, he wrote a message: he has found another shirt, and he doesn't need this one any more. Neha wants to take the order out:

```sql
DELETE FROM orders
WHERE id = 111;
```

The database refuses: `update or delete on table "orders" violates foreign key constraint`. There's a payment for this order: 500 rupees, from the day when he ordered. If the order disappears, nobody knows any more what these 500 rupees were for.

- `DELETE` has no list of columns. It always takes whole rows.
- For the `WHERE`, everything counts that you've learned about `UPDATE`. Without it, the table is empty.
- An empty table is still there. `DELETE` takes the rows and not the table.

When you make a foreign key, you can choose what happens to the partner rows:

| Rule at the foreign key | What happens when you delete the order | When it fits |
|---|---|---|
| Nothing written (`NO ACTION`) | The database refuses | Money, contracts, everything that must be kept |
| `ON DELETE CASCADE` | The partner rows are deleted, too | Parts that make no sense alone, like the lines of a shopping list |
| `ON DELETE SET NULL` | The partner rows stay, and their field becomes empty | The partner can live alone, like a photo without an album |

> **Watch out!** `CASCADE` is quiet. You delete one row, the answer says `DELETE 1`, and a hundred other rows are gone with it.

## Delete a row, or mark it?

Nisha has a better idea for Sonu's shirt. The order isn't wrong. It really happened, and then it ended. So she changes its status:

```sql
UPDATE orders
SET status = 'cancelled'
WHERE id = 111;
```

The row stays. Tomorrow, Kavya can see that Sonu gets his 500 rupees back. In January, Sunita can count how many people cancelled.

| Question | Delete the row | Mark the row |
|---|---|---|
| Can you still see what happened? | No | Yes |
| Can you take it back easily? | Only from a copy | Yes, with one `UPDATE` |
| Must every query think of it? | No | Yes: "but not the cancelled ones" |
| When it's right | The row was a mistake, or it must be gone | It really happened |

**The fact that decides:** did it happen in the real world? A cancelled order happened, so mark it. An order that somebody typed in twice never happened, so delete it.

Sometimes the law decides. If a person asks you to remove their personal data, a mark may not be enough. That's a question for the people in your company who know these rules.

## Add it, or change it: ON CONFLICT

One piece of paper is still lying on Neha's table. It's the delivery note for the 200 buttons that she brought to Pankaj this evening. The table `stock` knows for each shop how many pieces there are. Is there already a row for the buttons at Station? If yes, the number must grow. If not, a new row is needed.

You could ask first and then decide. But between your question and your answer, somebody else could add the same row. So do both in one command:

```sql
INSERT INTO stock (shop, item, pieces)
VALUES ('Station', 'Buttons', 200)
ON CONFLICT (shop, item)
DO UPDATE SET pieces = stock.pieces + EXCLUDED.pieces;
```

- First, the database tries to add the row.
- `ON CONFLICT (shop, item)` means: "If this pair is there already ..."
- `DO UPDATE` means: "... then change that row."
- `EXCLUDED` is the row that didn't get in. So `EXCLUDED.pieces` is 200.

This works only if there's a unique rule on `shop` and `item`. Without it, the database can't see a conflict. People call this command an **upsert**: update or insert.

With `DO NOTHING` in place of `DO UPDATE`, the second row is simply left out, without an error.

## The same line, run twice

Neha is tired. She isn't sure if she has already sent the line with the buttons. So she sends it again. The answer looks good. But now the table says 400 buttons, and in Pankaj's bag, there are 200.

Compare it with these two changes:

| Change | Run once | Run twice |
|---|---|---|
| `SET pieces = pieces + 200` | 200 more | 400 more |
| `SET status = 'cancelled'` | cancelled | cancelled, the same |

The second one is safe. It says how the row should look **at the end**. The first one says what should be **added**, and each run adds it again. A change that you can repeat without harm is called **idempotent**.

This isn't only about tired people. A program sends a command, the network breaks, and no answer comes. Did it work? The program can't know, so it tries again.

For deliveries, there's a simple way. Each delivery note has a number. Save the notes in a table of their own, with this number as the primary key. Then a second try finds its number already there, and nothing is added twice.

> **Rule:** Before you send a change, ask: "What if this runs twice?"

## Messages and silent mistakes

These are the mistakes from Neha's evening. The first four stop you. The last four don't:

| What somebody wrote | What the database did | What it means |
|---|---|---|
| An order with a number that exists | duplicate key value violates unique constraint | Take the next number, or use `ON CONFLICT` |
| `SET price = NULL` | null value in column "price" violates not-null constraint | The rule works for changes, too, not only for new rows |
| `DELETE` of an order with a payment | update or delete violates foreign key constraint | Mark it, or think about what should happen to the payment |
| Another command after an error in a transaction | current transaction is aborted, commands ignored | Write `ROLLBACK` and begin again |
| `UPDATE` without `WHERE` | `UPDATE 16` | Every row has changed |
| `WHERE id = 999` | `UPDATE 0` | No such row. It isn't an error |
| `pieces + 200`, sent twice | 400 more | Say how it should be at the end, or remember the number of the delivery |
| The whole copy put back | All dates are right, and four orders are gone | Bring back only what was lost |

## The same changes on Azure SQL

`INSERT`, `UPDATE`, `DELETE` and `WHERE` are the same in PostgreSQL, in Azure SQL Database and in SQL Server. And there, too, a single command is saved at once if you don't open a transaction yourself. These things are different:

| What you want | PostgreSQL | Azure SQL and SQL Server |
|---|---|---|
| Start a transaction | `BEGIN` | `BEGIN TRANSACTION`. A `BEGIN` alone only opens a block of commands |
| See the changed rows | `RETURNING id` | `OUTPUT inserted.id`, and `deleted.id` for the old value |
| How many rows? | The answer `UPDATE 2` | "2 rows affected", or `@@ROWCOUNT` in a script |
| Add or change in one step | `ON CONFLICT` | `MERGE`. It must end with a semicolon, and Microsoft warns that it can be tricky when many people write at once |

Azure SQL Database makes copies by itself. You can go back to a moment of the last 7 days, and you can set this to up to 35 days. Such a restore always makes a **new** database beside the old one. It never writes over the old one. So you're in the same place as Nisha at twenty past nine: both are open, and you bring back only what was lost.

> 🔗 **Later:** Should a table remember its old values by itself, so that nobody needs a copy? Yes, that's possible. Chapter 9 of this track is about history.

## Production checklist: before you change real data

- [ ] I ran a `SELECT` with the same `WHERE`, and I know how many rows it must be.
- [ ] My change begins with `BEGIN`.
- [ ] The number in the answer is the number that I expected.
- [ ] I looked at a few changed rows before `COMMIT`.
- [ ] I know from when the last copy is, and how to open it.
- [ ] It does no harm if the change runs twice.
- [ ] The row should really be gone, or do I only have to mark it?
- [ ] A second person has read the command, if it changes many rows.

## Interview corner

Everybody in an interview can write an `UPDATE`. The good question is what you do before it and after it.

**1. You ran an `UPDATE` without `WHERE` on the real database. What do you do?**

<details><summary>Show answer</summary>

First, I don't change anything else, and I tell my team at once. If the transaction is still open, I write `ROLLBACK`, and it's over.

If it's saved, I need the old values. I restore the last copy into a second database, not over the real one. Then I compare both, and I bring back only the damaged column. Rows that are newer than the copy need another source, for example a log or a receipt. At the end, I say what happened, and we change the way we work, so that it can't happen again so easily.

</details>

**2. What is a transaction good for?**

<details><summary>Show answer</summary>

It makes several steps count as one. All of them are saved, or none. For example, an order becomes "collected" and the payment is saved in the same transaction. Until `COMMIT`, other people don't see my changes, and I can take them back with `ROLLBACK`.

</details>

**3. When do you delete a row, and when do you only mark it?**

<details><summary>Show answer</summary>

If it really happened, I mark it, for example as cancelled. Then reports and old payments still make sense. If the row was a mistake, or if it must be gone for legal reasons, I delete it. Marking has a price: each query must remember to leave out the marked rows.

</details>

**4. What does "idempotent" mean, and why do you need it?**

<details><summary>Show answer</summary>

I can run the change twice, and the result is the same as after one run. I need it because networks break. A program that gets no answer tries again. "Set the status to ready" is idempotent. "Add 200" isn't, so I give each delivery a unique number and let the database refuse the second one.

</details>

## Check your understanding

**1. The database answers `UPDATE 0`. Was that an error?**

<details><summary>Show answer</summary>

Not for the database. No row fitted the `WHERE`. But for you, it's probably a sign that the number or the condition is wrong.

</details>

**2. You wrote `BEGIN` and an `UPDATE`. A colleague looks at the same row. What do they see?**

<details><summary>Show answer</summary>

The old value. Your change is only visible to you until you write `COMMIT`.

</details>

**3. Why does the database refuse to delete an order that has a payment?**

<details><summary>Show answer</summary>

The payment points to the order with a foreign key. Without the order, the payment would point to nothing. So you have to decide what should happen to the payment first.

</details>

**4. The copy is from eight o'clock, and the mistake happened at five to nine. Why don't you simply put the whole copy back?**

<details><summary>Show answer</summary>

Everything that was right and new between eight and nine would be lost. So you open the copy beside the real data, and you bring back only what was damaged.

</details>

## Key takeaways

At eleven on Friday morning, Raju had put on his blue kurta and turned around in front of the mirror. One seam wasn't quite straight. "That one is mine," Sunita had said. "I haven't sat at a machine for years." Raju said that it was the most beautiful one. And at noon, all three shops were closed.

- `INSERT` adds rows, `UPDATE` changes them, and `DELETE` takes them away.
- Without `WHERE`, every row is meant. The database doesn't ask.
- Look first with a `SELECT`, and know the number before you change anything.
- `BEGIN` makes it a trial. `COMMIT` saves it, and `ROLLBACK` takes it back.
- A saved mistake needs a copy. Open it beside the real data, and bring back only what was lost.
- If it really happened, mark the row. If it was a mistake, delete it.
- Ask of each change: what if this runs twice?

## Next steps

- Go on with the story: [Ch 7 · From a story to tables](#sql-modelling). A man at the wedding rents out two hundred and fifty chairs, and he doesn't know where they are.
- Practise now, in the browser: [Every child has a birthday today](#labs/lab-sql-first-change). It takes 25 minutes, and the page checks your changes.
- The same command for two deliveries at the same moment: [Insert or update stock in one statement](#labs/lab-sql-upsert).
- Two people change the same row: [The second save must not win silently](#labs/lab-sql-version).
- Read again how a number can be wrong about a person: [Ch 5 · Window functions](#sql-windows).

## Sources

- PostgreSQL documentation: [UPDATE](https://www.postgresql.org/docs/current/sql-update.html)
- PostgreSQL documentation: [INSERT](https://www.postgresql.org/docs/current/sql-insert.html)
- PostgreSQL documentation: [DELETE](https://www.postgresql.org/docs/current/sql-delete.html)
- PostgreSQL documentation: [Transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html)
- PostgreSQL documentation: [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- Microsoft Learn: [UPDATE](https://learn.microsoft.com/en-us/sql/t-sql/queries/update-transact-sql)
- Microsoft Learn: [BEGIN TRANSACTION](https://learn.microsoft.com/en-us/sql/t-sql/language-elements/begin-transaction-transact-sql)
- Microsoft Learn: [MERGE](https://learn.microsoft.com/en-us/sql/t-sql/statements/merge-transact-sql)
- Microsoft Learn: [Restore a database from a backup](https://learn.microsoft.com/en-us/azure/azure-sql/database/recovery-using-backups)
- Microsoft Learn: [Automated backups](https://learn.microsoft.com/en-us/azure/azure-sql/database/automated-backups-overview)
