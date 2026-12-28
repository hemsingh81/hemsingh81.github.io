---
title: Ch 8 · Normal forms
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Learn the first, second and third normal form with one untidy list. See why a fact that stands in thirty rows goes wrong, find out what decides each value, and split the list into four clean tables. Told on a Saturday evening with three phone numbers for one man, a van that leaves at nine, and a piece of silk in a glass of water. Every query on the page ran on a real PostgreSQL.
---

One man, thirty rows, three phone numbers. Twenty-three rows say the same. One row says something else, and that one is right. After this page, you know how such a list comes into the world, and how to build tables in which a fact can't disagree with itself.

## Learning objectives

After reading this page, you'll be able to:

- See which facts are saved more than once, and what goes wrong with them.
- Say for each column what decides its value.
- Bring a table into the first, second and third normal form.
- Move the rows from one big list into small tables, and prove that nothing got lost.
- Find contradictions in old data before you move it.
- Say when a copy is a good idea, and who must keep it right.

## In short

**Normalizing** means: you split a table until each fact stands in one place only. Then you change it in one place, and it's right everywhere.

There are three steps, and each one has a simple question:

1. **First normal form:** Is there only one value in each field?
2. **Second normal form:** Does each value depend on the *whole* key, and not only on a part of it?
3. **Third normal form:** Does each value depend *only* on the key, and not on some other column?

You don't lose anything. With a join, you can show the big list again at any time.

## Words you need

| Word | What it means |
|---|---|
| Redundancy | The same fact is saved more than once |
| Anomaly | Trouble that comes from redundancy, when you change, add or delete a row |
| Dependency | One value decides another one. If you know the dealer, you know the phone number |
| Composite key | A primary key made of two or more columns |
| Normal form | A rule that a table follows. Each form is a bit stricter than the one before |
| Normalize | To split tables until they follow these rules |
| Denormalize | To save a copy again, on purpose, mostly so that reading is faster |
| View | A saved query that you can read like a table |

## Half past seven: three numbers for one man

It's Saturday evening. The street in Old Market is open again, and Kavya is back at her own counter. In front of her stands Usha. She needs a dress for next Saturday, and it isn't even cut.

The silk for it must come from Silk House, a dealer in Varanasi. Sunita has bought from him all year. His van leaves tonight, at nine o'clock. What isn't on it comes a week later, and that's too late for Usha.

So somebody must call him. But at noon, Sunita called the number from the buying list, and a dentist answered.

Neha opens the list. Each time cloth arrives, somebody types in a row. Here are the newest ones:

```sql
SELECT bill, dealer, phone, cloth, wash, metres
FROM buying_list
ORDER BY bill DESC, cloth_id
LIMIT 5;
```

| bill | dealer | phone | cloth | wash | metres |
|---|---|---|---|---|---|
| 27 | Silk House | 7790 | Red silk | never in water | 20 |
| 27 | Silk House | 7712 | Green silk | cold water | 12 |
| 26 | Silk House | 7712 | Green silk | cold water | 20 |
| 25 | Silk House | 7712 | Red silk | cold water | 18 |
| 25 | Silk House | 7712 | Gold silk | cold water | 12 |

Look at the first two rows. It's the same bill, the same day and the same dealer. And there are two phone numbers.

> **Neha:** "How many numbers does he have?"
>
> **Sunita:** "One. Like everybody else."

## The same fact, thirty times

Neha counts. She has learned that in chapter 3:

```sql
SELECT phone,
       COUNT(*) AS how_often,
       MAX(day) AS last_bill
FROM buying_list
WHERE dealer = 'Silk House'
GROUP BY phone
ORDER BY how_often DESC;
```

| phone | how_often | last_bill |
|---|---|---|
| 7712 | 23 | 2026-11-02 |
| 7721 | 6 | 2026-05-04 |
| 7790 | 1 | 2026-11-02 |

> **Kavya:** "Twenty-three against one. That's clear, isn't it?"
>
> **Sunita:** "The twenty-three are the dentist."

So what happened? The first number, 7712, was right until last week. In spring, somebody typed two digits the wrong way round, 7721, and then copied that row a few times. And last week, Sunita heard about the new number. She changed it in the row that she saw first. That's the one row with 7790.

Nobody was lazy. The list simply asks for the impossible: one phone number, in thirty rows, always the same. If the same fact is saved more than once, that's called **redundancy**. And as soon as two copies disagree, the table can't tell you which one is right. It can only count. But being repeated often doesn't make a value true.

They call 7790. It rings for a long time. Then a man with a full mouth answers. He's having dinner. Which silk does she want, and how many metres? He'll pack it until nine.

> **Rule:** Each fact stands in one place. A second copy doesn't make it safer. It only gives it a chance to be wrong.

## Three kinds of trouble

A changed phone number is only the first kind of trouble. There are three, and each has a name.

**1. You change something.** The number is new, and thirty rows must be changed. If you forget some, the table contradicts itself. That's an *update anomaly*.

**2. You add something.** On Thursday, a man from Button House left his card at the counter. His phone number is important. But where does Kavya write it? In this list, a row is a piece of cloth on a bill, and from him, they haven't bought anything yet. So there's no row for him. Some people then invent one: bill 0, cloth 0, 0 metres. That's an *insert anomaly*.

**3. You delete something.** In October, Sunita bought lace from Lace House, one time only. It was the wrong lace, and it went back. Should somebody delete that bill? Then the phone number of the dealer is gone, too, because it stood nowhere else. That's a *delete anomaly*.

| What you do | What goes wrong | Why |
|---|---|---|
| Change a fact | Some copies stay old | It stands in many rows |
| Add a fact | It has no place | It needs a row that's about something else |
| Delete a row | You lose a fact that you wanted to keep | It stood only in that row |

All three have the same cause: one row tells you about several things at once. About a bill, about a dealer, and about a cloth.

And there's a phone number behind it only by chance. It could be any fact. That becomes clear in the next minute. Usha has chosen the red silk.

> **Usha:** "How do I wash it? My grandson eats with both hands."

Kavya looks at the list and reads aloud: "In cold water."

> **Sunita:** "Stop! Who says that?"

On Monday, Sunita washed a piece of this red silk, and her hands were red until Wednesday. She wrote it down at once: *never in water*. In one row. Seven other rows still say: *cold water*.

## One value in each field: the first normal form

Red is out, then. Usha looks at the green silk. The list says: *cold water*, in all twelve rows.

> **Sunita:** "It said that about the red one, too."

She cuts a thin strip of green silk, and puts it into a glass of water, next to the till. In half an hour, they'll know. And Neha has half an hour for the list.

She calls Nisha and reads the columns to her. Nisha's first question is about January.

In January, the list was even simpler. Each bill had only one row, and everything that was bought stood in one field:

| bill | day | dealer | phone | what |
|---|---|---|---|---|
| 1 | 2026-01-12 | Silk House | 7712 | red silk 15 m, green silk 10 m |
| 2 | 2026-01-19 | Cotton Corner | 7805 | white cotton 30 m |

Try to answer this: how many metres of red silk have we bought? The database can't add up "red silk 15 m, green silk 10 m". You know that from the notebook in chapter 7.

A table is in the **first normal form** when each field holds one single value. No lists, no "and", and no columns `what1`, `what2`, `what3`. So bill 1 gets two rows, one for each cloth:

| bill | cloth_id | day | dealer | phone | cloth | metres |
|---|---|---|---|---|---|---|
| 1 | 1 | 2026-01-12 | Silk House | 7712 | Red silk | 15 |
| 1 | 2 | 2026-01-12 | Silk House | 7712 | Green silk | 10 |

Now you can count and add. But look at what else happened. The day, the dealer and the phone number stand there twice. The first step makes the repetition *visible*. The next two steps take it away.

> **Nisha:** "Most people stop here. It looks like a table, so they think it's finished."

## What names one row?

The next two steps ask about the **key**. So first, you must know it. Which columns name exactly one row of this list?

- `bill` alone? No. Bill 27 has two rows.
- `cloth_id` alone? No. Red silk was bought eight times.
- Both together? One cloth on one bill. That sounds right.

Don't trust the sound of it. Ask the data:

```sql
SELECT bill, cloth_id, COUNT(*) AS how_often
FROM buying_list
GROUP BY bill, cloth_id
HAVING COUNT(*) > 1;
```

No row comes back. So no pair is there twice, and the key is `bill` and `cloth_id` **together**. A key made of several columns is called a **composite key**.

Finish the sentence from chapter 7: "One row is one ..." One row is one cloth on one bill. Keep this sentence. You'll test every column against it.

> **Watch out!** The data can show you that a key is wrong. It can't prove that it's right. Maybe next week somebody writes red silk on the same bill twice. So also ask a person: "Can that happen?" Here, Sunita says no: "Then I'd write more metres."

## Who decides this value?

Now comes the most important question on this page. For each column, ask: **what do I have to know, so that I know this value?**

> **Nisha:** "I tell you the bill is 27. Which dealer is it?"
>
> **Neha:** "Silk House."
>
> **Nisha:** "And how many metres?"
>
> **Neha:** "Of what? Of the red one or the green one?"

That's the difference. The bill alone decides the dealer. But only the bill *and* the cloth decide the metres. When one value decides another one, this is called a **dependency**: the dealer depends on the bill.

Neha goes through all the columns:

```mermaid
flowchart LR
  A["Bill and cloth"] --> B["Metres and price"]
  C["Bill"] --> D["Day"]
  C --> E["Dealer"]
  E --> F["Phone and city"]
  G["Cloth"] --> H["Name and wash note"]
```

Only one arrow starts at the whole key. The others start at the bill, at the dealer and at the cloth. These are the three tables that are still missing.

You can test a dependency. If the dealer decides the phone number, each dealer has exactly one:

```sql
SELECT dealer,
       COUNT(DISTINCT phone) AS phones,
       COUNT(DISTINCT city)  AS cities
FROM buying_list
GROUP BY dealer
ORDER BY dealer;
```

| dealer | phones | cities |
|---|---|---|
| Cotton Corner | 1 | 1 |
| Lace House | 1 | 1 |
| Silk House | 3 | 1 |

`COUNT(DISTINCT phone)` counts each different number once. Three phones for one dealer: either the rule is wrong, or the data is wrong. A person must say which. Sunita has said it already: "One. Like everybody else." So the data is wrong.

> **Rule:** Dependencies come from the business, and not from the table. Ask somebody who knows it. The table can only show you where it breaks the rule.

## The whole key: the second normal form

The key is `bill` and `cloth_id` together. Now look for values that need only **one half** of it.

- The day and the dealer need only the bill.
- The name of the cloth and the wash note need only the cloth.
- The metres and the price need both.

A table is in the **second normal form** when it's in the first one, and each value depends on the whole key. So everything that's happy with half of it moves out, and takes its half along as its own key:

| Table | Key | What stands in it |
|---|---|---|
| `bill_lines` | bill and cloth | metres, price for a metre |
| `bills` | bill | day, dealer, phone, city |
| `cloths` | cloth | name, wash note |

The wash note of the red silk stood in eight rows, seven times wrong. Now there's one row for red silk, with one note. When Sunita changes it, it's changed for everybody. At Station too, where Pankaj reads the same table.

And why does the price stay with the metres? Because it isn't the same on each bill. Red silk was 390 rupees in January, and it's 410 now. The price belongs to this cloth on this bill. That's the pair from chapter 7.

> **When can you skip this step?** If the key has only one column, there's no half. Then a table in the first normal form is in the second one, too.

## Nothing but the key: the third normal form

`bills` looks good now. One row is one bill, and the key is one column. But the phone number still stands there twenty times, once for each bill from Silk House. Why?

Ask again: who decides the phone number? Not the bill. The bill decides the **dealer**, and the dealer decides the phone. The phone number is there only as a guest of somebody else.

| bill | day | dealer | phone | city |
|---|---|---|---|---|
| 25 | 2026-10-19 | Silk House | 7712 | Varanasi |
| 26 | 2026-10-26 | Silk House | 7712 | Varanasi |
| 27 | 2026-11-02 | Silk House | 7790 | Varanasi |

A table is in the **third normal form** when it's in the second one, and no value depends on another column that isn't the key. So the dealer gets a table, and phone and city go with him. In `bills`, only the number of the dealer stays: a foreign key.

You can remember all three forms with one sentence:

> **Rule:** Each value depends on **the key**, on **the whole key**, and on **nothing but the key**.

It's like the coats at a big party. If everybody throws their coat on one bed, you find your own only with luck. After the third step, each coat hangs on the hook of the person it belongs to.

## Four tables instead of one

It's eight o'clock. In the glass, the water is still clear, but it's too early to be sure. Neha writes the four tables. The order matters again: first the ones that others point to.

```sql
CREATE TABLE dealers (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL UNIQUE,
  phone text NOT NULL,
  city  text NOT NULL
);

CREATE TABLE cloths (
  id   int  PRIMARY KEY,
  name text NOT NULL UNIQUE,
  wash text NOT NULL
);

CREATE TABLE bills (
  id        int  PRIMARY KEY,
  day       date NOT NULL,
  dealer_id int  NOT NULL REFERENCES dealers (id)
);

CREATE TABLE bill_lines (
  bill_id     int NOT NULL REFERENCES bills (id),
  cloth_id    int NOT NULL REFERENCES cloths (id),
  metres      int NOT NULL CHECK (metres > 0),
  metre_price int NOT NULL CHECK (metre_price >= 0),
  PRIMARY KEY (bill_id, cloth_id)
);
```

```mermaid
flowchart LR
  A["Dealers"] --> B["Bills"]
  B --> C["Bill lines"]
  D["Cloths"] --> C
```

- Sunita writes a number on each bill, and each cloth has a number on the shelf. So these two keys exist already. Only the dealers need a number from the database.
- `UNIQUE` on the name is the guard. It says: each dealer is there only once. Remember it. In five minutes, it'll be important.

You may have noticed: it's the same shape as Shyam's tables from today at noon. In chapter 7, you went from the story to the tables. Today, you start with an old list and come out at the same place. Both ways are used in real projects, and each is a good test for the other.

## Move the rows, and hear the truth

Now the forty rows must move. First the dealers. `SELECT DISTINCT` makes one row out of all equal rows:

```sql
INSERT INTO dealers (name, phone, city)
SELECT DISTINCT dealer, phone, city
FROM buying_list;
```

The database says no:

`duplicate key value violates unique constraint "dealers_name_key"`

For the database, these are three different rows: Silk House with 7712, with 7721 and with 7790. But the name may be there only once. The old list has lived with this contradiction since spring, and it never said a word. The new table doesn't let it in.

> **Kavya:** "So the new table is worse? The old one took everything."
>
> **Nisha:** "It took everything. That was the trouble."

This isn't a mistake of the new table. It's a question to a person: which number is right? And now, that's easy to answer. So Neha repairs the old rows first, and moves them after that:

```sql
UPDATE buying_list SET phone = '7790'
WHERE dealer = 'Silk House';

UPDATE buying_list SET wash = 'never in water'
WHERE cloth = 'Red silk';
```

The database reports 30 rows and 8 rows. Those are the numbers that she expected. She has learned to look at them, since Thursday. Now all four tables can be filled:

```sql
INSERT INTO dealers (name, phone, city)
SELECT DISTINCT dealer, phone, city FROM buying_list;

INSERT INTO cloths (id, name, wash)
SELECT DISTINCT cloth_id, cloth, wash FROM buying_list;

INSERT INTO bills (id, day, dealer_id)
SELECT DISTINCT l.bill, l.day, d.id
FROM buying_list l
JOIN dealers d ON d.name = l.dealer;

INSERT INTO bill_lines (bill_id, cloth_id, metres, metre_price)
SELECT bill, cloth_id, metres, metre_price
FROM buying_list;
```

That makes 3 dealers, 6 cloths, 27 bills and 40 lines. In `bills`, the join turns the name of the dealer into his number.

> **Watch out!** Don't make the error go away by removing the `UNIQUE` rule. Then you have three rows for Silk House in the new table, and the old trouble has only moved house.

## Nothing got lost

> **Sunita:** "And my list? I liked my list."

She gets it back. A **view** is a query with a name. You read it like a table, but it holds no rows of its own. Each time, it takes them from the four tables:

```sql
CREATE VIEW buying_report AS
SELECT b.id AS bill, c.id AS cloth_id, b.day,
       d.name AS dealer, d.phone, d.city,
       c.name AS cloth, c.wash,
       bl.metres, bl.metre_price
FROM bill_lines bl
JOIN bills b   ON b.id = bl.bill_id
JOIN dealers d ON d.id = b.dealer_id
JOIN cloths c  ON c.id = bl.cloth_id;
```

Is it really the same list? Don't look at forty rows with your eyes. Let the database compare. `EXCEPT` gives all rows from the first query that aren't in the second one:

```sql
SELECT * FROM buying_list
EXCEPT
SELECT * FROM buying_report;
```

No row. Then turn it around, `buying_report` first, and there's no row again. Both have forty rows. So nothing is missing, and nothing was added.

What has changed is the number of places. The phone number of Silk House stood in thirty fields, and now it stands in one. And Sunita still sees her list.

It's half past eight. Everybody looks at the glass. The green strip lies on the bottom, and the water is as clear as before.

> **Usha:** "Then I'll take the green one."

## The three troubles, once again

Before Nisha hangs up, she wants to see the three troubles again. This time in the new tables.

**Change something.** One day, Silk House gets another number. Neha only tries it, between `BEGIN` and `ROLLBACK`, as in chapter 6:

```sql
BEGIN;
UPDATE dealers SET phone = '7761'
WHERE name = 'Silk House';
ROLLBACK;
```

The database reports `UPDATE 1`. One row, and there's no second place that somebody could forget.

**Add something.** The man from Button House gets a row, also without a bill:

```sql
INSERT INTO dealers (name, phone, city)
VALUES ('Button House', '7846', 'Jaipur');
```

**Delete something.** The bill for the wrong lace can go. First its line, then the bill:

```sql
DELETE FROM bill_lines WHERE bill_id = 23;
DELETE FROM bills      WHERE id = 23;
```

Lace House is still in `dealers`, with its phone number. And the other way round, the database protects you: if you try to delete Silk House, it refuses, because twenty bills point to it.

> **What's the test for a good split?** Do the three things: change, add, delete. If each of them touches only what you mean, the tables are right.

## When a copy is right

Are copies always bad, then? No. But there are two cases, and you should know which one you have.

**It only looks like a copy.** The price on the bill was 410 rupees. If silk gets dearer, the old bill stays as it was. So it's a fact of its own: the price on that day. It isn't redundant, and it stays.

**It's a real copy, and you want it.** Normalized tables are good for writing: each change touches one place. But a big report has to put them together again, with many joins over millions of rows. That can be slow. Then people save the finished result once more. That's called **denormalizing**.

| Question | If yes |
|---|---|
| Is it really too slow? Has somebody measured it? | Go on. If not, stop here |
| Would an index help? | Take the index. It's kept up to date by the database |
| May the number be a few hours old? | Save a copy, and make a new one every night |
| Must it always be right at once? | Let the database keep the copy right, or stay with the join |

In PostgreSQL, a **materialized view** is such a copy. It holds its rows, and `REFRESH MATERIALIZED VIEW` makes them new. Until then, it shows the old state.

First build clean tables. Then copy what you need, on purpose. The buying list was a copy, too. But nobody had decided on it, and nobody took care of it.

> **What decides if a copy is allowed?** Can you name the original, and who or what keeps the copy right? If you can't, don't make it.

## Is there more after the third form?

Yes, but you'll rarely need it. For most designs, the first three forms are enough. In interviews, you may hear two more names:

- **Boyce-Codd normal form (BCNF).** It's a slightly stricter third form: *whatever decides a value must be a key*. An example: a pupil has one teacher for each subject, and each teacher teaches only one subject. The key is pupil and subject. But the teacher decides the subject, and the teacher isn't a key. So the subject of each teacher is repeated for every pupil.
- **Fourth normal form.** Two lists that have nothing to do with each other don't belong in one table. A tailor speaks three languages and can sew four garments. In one table, that makes twelve rows, one for each pair, and none of the pairs means anything. Make two tables.

You don't have to know them by heart. If you ask "Who decides this value?" about each column, you'll notice both cases by yourself.

And you can go too far. A table with only a number and a city, so that "Varanasi" is written once? The city of a dealer is one fact, in one place. It's fine as it is.

> **Rule:** Stop when each fact stands in one place. More tables aren't better tables.

## Messages and silent mistakes

| What somebody does | What happens | What it means |
|---|---|---|
| Move three versions of one dealer | duplicate key value violates unique constraint | The old data contradicts itself. Ask a person |
| Write a bill for dealer 9, who doesn't exist | violates foreign key constraint | First the dealer, then the bill |
| Delete a dealer who has bills | violates foreign key constraint | Somebody still needs this row |
| The same cloth on a bill twice | duplicate key value violates unique constraint | Change the metres of the first row |
| Change a phone number in one of thirty rows | `UPDATE 1`, and no message | Now there are two truths |
| Take the value that's there most often | No message | You've chosen the dentist |
| Leave out `UNIQUE` on the name | No message | The next person types in "Silk House" again |
| Move the price into `cloths` | No message | A new price changes all old bills |

Look at the fifth row. `UPDATE 1` looks like success. In the old list, it was the beginning of the trouble. In the new tables, it's the right answer.

## The same on Azure SQL

Normal forms have nothing to do with a product. They're about your facts. So everything on this page is also true for Azure SQL Database and SQL Server. The differences are small:

| What you want | PostgreSQL | Azure SQL and SQL Server |
|---|---|---|
| Rows that are only in the first query | `EXCEPT` | `EXCEPT` |
| Count different values | `COUNT(DISTINCT phone)` | `COUNT(DISTINCT phone)` |
| A saved query | `CREATE VIEW` | `CREATE VIEW` |
| A saved result | Materialized view: it's made new when you say so | Indexed view: it changes together with the tables |

The last row is a real difference. An indexed view is always up to date, because each change of the tables also changes the view. That makes writing slower. A materialized view doesn't slow down writing, but it can be old. And an indexed view has many rules about what may stand in it. For example, an outer join isn't allowed.

Transaction systems, such as a shop or a bank, mostly work with normalized tables. Reports over years often get tables of their own. Later in this course, you'll build some.

## Production checklist: before you split a table

- [ ] I can finish the sentence "One row is one ..." for the old table and for each new one.
- [ ] I know the key, and I've tested it with `GROUP BY` and `HAVING`.
- [ ] For each column, I can say who decides its value, and somebody from the business agrees.
- [ ] I looked for contradictions with `COUNT(DISTINCT ...)`, and a person has decided which value is right.
- [ ] Each new table has a `UNIQUE` rule on the name from real life.
- [ ] I've compared the old list and the new tables with `EXCEPT`, in both directions.
- [ ] I tried the three troubles: change, add, delete.
- [ ] Prices that were true on that day are still on the bill.
- [ ] For each copy that I kept, it's written down who keeps it right.

## Interview corner

Normal forms are asked in nearly every SQL interview. Many people learn three definitions by heart, and get lost with the first example. So always take one small table, and show it on that.

**1. Explain the first three normal forms with one example.**

<details><summary>Show answer</summary>

I take a list of bills with cloth. First form: one value in each field, so each cloth on a bill gets its own row. The key is then bill and cloth.

Second form: each value needs the whole key. The name of the cloth needs only the cloth, so it moves to a table of cloths. The day needs only the bill, so it moves to bills.

Third form: no value depends on another column that isn't the key. The phone number depends on the dealer, so the dealer gets a table of his own.

</details>

**2. What goes wrong when a table isn't normalized?**

<details><summary>Show answer</summary>

Three things. If a fact changes, some copies stay old. A new fact may have no place, for example a dealer without a bill. And when I delete a row, I can lose a fact that stood only there. Behind all three, there's the same cause: a row tells about several things.

</details>

**3. When would you denormalize?**

<details><summary>Show answer</summary>

When reading is measured to be too slow, and an index doesn't help enough. Then I save a result once more, for example for a report. I decide how old it may be, and what keeps it right: the database itself, or a job at night. The clean tables stay the original.

</details>

**4. The price stands on the bill and in the price list. Is that against the third normal form?**

<details><summary>Show answer</summary>

No. The price list says what it costs today. The bill says what it cost on that day. The cloth alone doesn't decide the price on the bill, so it isn't a copy.

</details>

## Check your understanding

**1. A table has the key `order_id` and `product_id`, and a column `product_name`. Which normal form does it break?**

<details><summary>Show answer</summary>

The second one. The name needs only the product, and that's half of the key. It belongs in a table of products.

</details>

**2. A table of employees has the columns `id`, `name`, `department` and `department_phone`. What's wrong?**

<details><summary>Show answer</summary>

The department decides the phone, and the department isn't the key. That breaks the third normal form. Make a table of departments.

</details>

**3. In a list, 90 rows say one thing and 10 rows say another. Which one do you take?**

<details><summary>Show answer</summary>

Neither, until you've asked. The number of copies says how often a value was typed in or copied. It doesn't say if it's true.

</details>

**4. You've split a table. How do you show that nothing is missing?**

<details><summary>Show answer</summary>

Join the new tables together again, and compare with `EXCEPT` in both directions. Both must give no row, and the number of rows must be the same.

</details>

## Key takeaways

At ten to nine, Kavya had called Silk House again. This time, she had read the number from a table with one row for him. Twelve metres of green silk were on the van when it left. "One more thing," the man had said. "Which number is yours? In my list, this shop has three."

- Each fact stands in one place. Then it can't disagree with itself.
- A value that's repeated often isn't more true.
- Redundancy makes trouble in three ways: when you change, add or delete.
- For each column, ask: who decides this value?
- The key, the whole key, and nothing but the key.
- A clean table refuses contradictions. That's a question to a person, and not a mistake.
- A copy is fine if you made it on purpose, and somebody keeps it right.

## Next steps

- Practise now, in the browser: [The teacher with two phone numbers](#labs/lab-sql-first-split). It takes 30 minutes, and the page checks your tables.
- Keep the old values, too: [Ch 9 · Keep the history](#sql-history).
- Go the other way, from a story to the tables: [Ch 7 · From a story to tables](#sql-modelling).
- See how an index makes the joins fast: [Indexing](#db-indexing).
- Split a table while people are using it: [Schema migrations](#db-schema-migrations).

## Sources

- Microsoft Support: [Database design basics](https://support.microsoft.com/en-us/office/database-design-basics-eb2159cf-1e30-401a-8084-bd4f9c9ca1f5)
- Azure Architecture Center: [Online transaction processing](https://learn.microsoft.com/en-us/azure/architecture/data-guide/relational-data/online-transaction-processing)
- PostgreSQL documentation: [Materialized views](https://www.postgresql.org/docs/current/rules-materializedviews.html)
- PostgreSQL documentation: [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- PostgreSQL documentation: [Aggregate expressions](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-AGGREGATES)
- PostgreSQL documentation: [Combining queries: UNION, INTERSECT, EXCEPT](https://www.postgresql.org/docs/current/queries-union.html)
- Microsoft Learn: [Create indexed views](https://learn.microsoft.com/en-us/sql/relational-databases/views/create-indexed-views)
