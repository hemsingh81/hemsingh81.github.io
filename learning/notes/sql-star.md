---
title: Ch 10 · The star schema
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Learn to build tables for questions, not for daily work. Say what one row is, put the numbers in the middle and the words around them, add a calendar, and answer each new question with the same short query. Told on a Sunday with three boxes of cards, two different totals, a month that is missing, and a copy shop that closes at eight. Every query on the page ran on a real PostgreSQL.
---

"Each shop, each month, each garment. On one sheet, please!" Your tables know all that. But they're made for the work at the counter, and not for questions like this. After this page, you can build a small second set of tables that is made for questions. It's called a star schema.

## Learning objectives

After reading this page, you'll be able to:

- Explain why daily work and reports need different tables.
- Say what one row of a fact table is, before you build it.
- Tell facts from dimensions: the numbers, and the words around them.
- Build a calendar table, and see the months in which nothing happened.
- Keep two versions of a shop, so that old numbers stay right.
- Fill a star, and prove that nothing got lost or counted twice.
- Say when a star is too much, and a simple view is enough.

## In short

A star schema has one table in the middle and a few tables around it:

- **The fact table** in the middle: what happened, one row for each time. It holds numbers, such as pieces and rupees.
- **The dimensions** around it: when, where, what. They hold the words by which you filter and group.

You do the hard work once, when you fill the star: the right price, the right day, the right version of the shop. After that, each question is a short query, and everybody gets the same answer.

## Words you need

| Word | What it means |
|---|---|
| Fact | Something that happened and that you can count or add up |
| Fact table | The table in the middle, with one row for each thing that happened |
| Dimension | A table that describes the facts: when, where, what, who |
| Grain | What exactly one row of the fact table stands for |
| Surrogate key | A number that only the star uses, with no meaning of its own |
| Business key | The number that the shop itself uses, such as the number of a garment |
| Measure | A number in the fact table that you calculate with |
| Load | To fill the star from the tables of the daily work |
| OLTP | Online transaction processing: many small changes, all day |
| OLAP | Online analytical processing: few, but big questions |

## Sunday, ten o'clock: three boxes of cards

It's Sunday, 22 November. All three shops are closed. But in Old Market, there's light, and three boxes stand on the cutting table. One comes from each shop. Pankaj has carried his on the train, on his knees.

Tomorrow at nine, Sunita has an appointment at the bank. She'd like to buy a new sewing machine, and she needs a loan for it. Ashok goes with her. The bank wants to see the year so far: each shop, each month, each garment. On one sheet of paper.

> **Ashok:** "It must be printed. The copy shop at the bus stand is open until eight tonight."

The new system has only been running since this month. The ten months before that are on cards: one card for each garment, with the day. So Kavya reads, and Neha types. It takes until two in the afternoon. Then the boxes are empty, and there's a table with 317 rows:

| id | day | shop_id | garment_id |
|---|---|---|---|
| 1 | 2026-01-01 | 2 | 1 |
| 2 | 2026-01-02 | 1 | 1 |
| 3 | 2026-01-02 | 3 | 1 |
| … | | | |

The big wedding dresses aren't in it. Each of them has its own price, so Sunita writes them in a book of their own. Ashok has already added up that book. Today, it's only about the cards.

## One question, four tables

Everything is there. But it's spread out. The card knows only numbers. The name of the shop is in `shops`, the name of the garment is in `garments`, and since last night, the prices are in `prices`, with their two dates. That's exactly what you learned in chapters 7 to 9: each fact in one place.

So Neha puts it together:

```sql
SELECT s.name AS shop, COUNT(*) AS cards, SUM(p.price) AS total
FROM cards c
JOIN shops s  ON s.id = c.shop_id
JOIN prices p ON p.garment_id = c.garment_id
             AND p.valid_from <= c.day
             AND (p.valid_to > c.day OR p.valid_to IS NULL)
GROUP BY s.name
ORDER BY s.name;
```

| shop | cards | total |
|---|---|---|
| Lake Road | 110 | 79850 |
| Old Market | 120 | 105550 |
| Station | 87 | 64250 |

That's 317 cards and 249,650 rupees. It's right. Neha sends a photo of it to Ashok.

Then the phone rings. "Very nice. And now by quarter?" She writes it again, with one more line. The phone rings. "And only the festive things, the suits and waistcoats?" One more join. The phone rings. "And what about Saturdays?"

Each time, she copies the long query and changes something in the middle. Each time, the three lines with the dates must come along. Soon there are four copies on her screen, and she's no longer sure which one was right.

## Two people, two totals

Kavya wants to help. She writes a query of her own for the total of all shops. But she doesn't know the three lines with the dates. She takes the view that Neha made last night, `prices_today`. It has a price for each garment, and it sounds right:

```sql
SELECT COUNT(*) AS cards, SUM(p.price) AS total
FROM cards c
JOIN garments g     ON g.id = c.garment_id
JOIN prices_today p ON p.name = g.name;
```

| cards | total |
|---|---|
| 312 | 254700 |

Neha has 249,650. Kavya has 254,700. Both numbers are on Ashok's phone now, within ten minutes.

> **Ashok:** "Which one do I show to the bank?"

Kavya's query has two mistakes, and neither gives a message. It counts all old kurtas with the price of today. And five cards are missing: the waistcoats. The shop doesn't sew them any more, so they have no price of today, and the join drops them. One mistake makes the total too high, and the other one makes it too low. So the result looks nearly right. That's the worst kind of wrong.

Kavya isn't to blame. She asked a simple question, and she had to know three secrets to get it right. As long as each question needs these secrets, somebody will forget one.

> **Rule:** If the same rule must stand in every query, it's in the wrong place. Use it once, and save the result.

## Tables for work, and tables for questions

It's three o'clock. Nisha comes in with a bag of oranges. She works with data all day, and she looks at the four copies on Neha's screen.

> **Nisha:** "Your tables are good. They're just made for something else."

Think of the two kinds of work:

| | At the counter | At the bank |
|---|---|---|
| A typical question | "Is Lata's kurta ready?" | "How did the year go?" |
| How many rows? | One, or a few | All of them |
| Who writes? | Everybody, all day | One program, once a night |
| What must never happen? | Two different phone numbers for one man | Two different totals for one year |
| Good tables | Each fact in one place, many joins | The answer is prepared, few joins |

The left side is called **OLTP**: many small changes. The right side is called **OLAP**: few, but big questions. The names are ugly, but interviewers love them.

You can't have both in one set of tables. The normal forms protect you when somebody *changes* something. For reports, nobody changes anything. You only read. So a copy isn't dangerous there, as long as one program makes it, always in the same way.

So you keep the tables for the counter exactly as they are. And next to them, you build a second, small set for questions.

> **The fact that decides:** do people change single rows here, or do they add up many? For changes, use normal forms. For adding up, use a star.

## Four steps, and the first word is "one"

Nisha takes a piece of blue tailor's chalk and pushes the boxes aside. On the dark cutting table, she draws a circle.

> **Nisha:** "In the middle is what happened. What happens in your shop?"
>
> **Neha:** "Somebody orders something."

There are four steps, and people have used them for decades. The order is important:

1. **What happened?** Choose one thing that the business does. Here: a garment is ordered.
2. **What is one row?** This is called the **grain**.
3. **Which words belong to it?** When, where, what, who. These become the dimensions.
4. **Which numbers do you get?** Pieces and rupees. These become the measures.

Step two is the one that people forget. Neha says: "One row is one shop in one month. That's what the bank wants." Then there would be only thirty rows. Very handy. But then Ashok calls: "And what about Saturdays?" A row for a whole month doesn't know any Saturdays. You could never find them again.

So Nisha writes one sentence on the table, in chalk:

*One row is one card: one garment, ordered on one day, in one shop.*

You can always add small rows up to big ones. You can never cut a big one into small ones. So take the smallest thing that you have.

> **Watch out!** Never mix two kinds of rows in one fact table, for example single cards and a line with the total of the month. Every sum would count the money twice.

And look at what the sentence does *not* say. It doesn't say who ordered. The old cards have no customer on them. So the star can't answer "Who are our ten best customers?" It's better to say that today than tomorrow at the bank.

## The words around the number

Now the third step. Three lines go out from the circle: when, where, and what. At the end of each line, there's a **dimension**. It holds everything that somebody may want to filter or group by.

The simplest one is "what":

```sql
CREATE TABLE dim_garment (
  garment_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  garment_id  int  NOT NULL,
  name        text NOT NULL,
  kind        text NOT NULL
);

INSERT INTO dim_garment (garment_id, name, kind)
SELECT id, name, kind
FROM garments
ORDER BY id;
```

| garment_key | garment_id | name | kind |
|---|---|---|---|
| 1 | 1 | Shirt | Everyday |
| 2 | 2 | Blouse | Everyday |
| 3 | 3 | Kurta | Everyday |
| 4 | 4 | Suit | Festive |
| 5 | 5 | Waistcoat | Festive |

*Everyday* is in there three times. In chapter 8, you'd have made a table of its own for the kinds. Here, you don't. Nobody types in this table. A program fills it. And each question needs one join less.

How do you know if something is a dimension or a fact? Listen to the question. "Show me the **rupees** by **shop** and by **month**." What comes after *by* is a dimension. What is added up is a measure.

But why are there two numbers in each row, `garment_key` and `garment_id`? They're even equal! For garments, they are. For the shops, you'll need the difference in a minute.

## One shop, two rows

Now "where". Three shops, three rows. That seems easy. But Sunita looks at the chalk and says something important.

> **Sunita:** "They'll ask what the last machine brought. Lake Road got its third one on the first of June."

So the number of machines belongs in the dimension. And Lake Road has two different answers: two machines until the end of May, and three from June on. You know that problem from last night. If you write only "3", then the sales of January also belong to a shop with three machines. That was never true.

The answer is the same as for the prices: two rows, each with its period.

```sql
CREATE TABLE dim_shop (
  shop_key   int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id    int  NOT NULL,
  name       text NOT NULL,
  machines   int  NOT NULL,
  valid_from date NOT NULL,
  valid_to   date
);

INSERT INTO dim_shop
  (shop_id, name, machines, valid_from, valid_to) VALUES
  (1, 'Old Market', 3, '2026-01-01', NULL),
  (2, 'Lake Road',  2, '2026-01-01', '2026-06-01'),
  (2, 'Lake Road',  3, '2026-06-01', NULL),
  (3, 'Station',    1, '2026-01-01', NULL);
```

| shop_key | shop_id | name | machines | valid_from | valid_to |
|---|---|---|---|---|---|
| 1 | 1 | Old Market | 3 | 2026-01-01 | (empty) |
| 2 | 2 | Lake Road | 2 | 2026-01-01 | 2026-06-01 |
| 3 | 2 | Lake Road | 3 | 2026-06-01 | (empty) |
| 4 | 3 | Station | 1 | 2026-01-01 | (empty) |

Now you see what the second number is for. `shop_id` is the **business key**: the shop, as everybody knows it. Lake Road is number 2, and it stays number 2. `shop_key` is the **surrogate key**: one number for each *version* of a shop. A card from May gets key 2, and a card from June gets key 3.

After that, no query needs to think about the dates again. The key already points to the right version.

In chapter 9, you learned the name for this: type 2. In a star, it's the normal way for everything that somebody will ask about later.

## A calendar is a table, too

"When" is the third line. Isn't that silly? The card already has the day!

But the day alone doesn't know much. Ashok asks for quarters, for months, for weekends. You can calculate all of that in each query. But then everybody calculates it in their own way. So the calendar gets a table, with one row for each day of the year. Nobody types it in:

```sql
CREATE TABLE dim_date (
  day        date PRIMARY KEY,
  year       int     NOT NULL,
  quarter    int     NOT NULL,
  month      int     NOT NULL,
  month_name text    NOT NULL,
  is_weekend boolean NOT NULL
);

INSERT INTO dim_date
SELECT d::date,
       EXTRACT(YEAR FROM d),
       EXTRACT(QUARTER FROM d),
       EXTRACT(MONTH FROM d),
       TO_CHAR(d, 'FMMonth'),
       EXTRACT(ISODOW FROM d) IN (6, 7)
FROM generate_series(TIMESTAMP '2026-01-01',
                     TIMESTAMP '2026-12-31',
                     INTERVAL '1 day') AS d;
```

The database reports `INSERT 0 365`. `generate_series` counts from the first day to the last one, in steps of one day. `ISODOW` is the number of the weekday: Monday is 1, Saturday is 6, and Sunday is 7.

| day | year | quarter | month | month_name | is_weekend |
|---|---|---|---|---|---|
| 2026-01-01 | 2026 | 1 | 1 | January | false |
| 2026-08-01 | 2026 | 3 | 8 | August | true |

Why both `month` and `month_name`? You show the name, and you sort by the number. If you sort by the name, the year begins with April.

Later, you can add what a computer can't calculate: Diwali, the wedding season, the days on which a shop was closed. You write it once, and each report knows it.

There's one more reason for this table, and it's the best one. A calendar also has the days on which **nothing** happened. Remember that until six o'clock.

> **Is the day itself a good key?** In PostgreSQL, a `date` works well. In many companies, you'll see a number instead, such as 20260801. Both are fine. Just don't mix them.

## The middle of the star

Now the circle in the middle. The **fact table** has one row for each card. It holds the three keys that point outwards, and the numbers:

```sql
CREATE TABLE fact_sales (
  card_id     int  PRIMARY KEY,
  day         date NOT NULL REFERENCES dim_date (day),
  shop_key    int  NOT NULL REFERENCES dim_shop (shop_key),
  garment_key int  NOT NULL REFERENCES dim_garment (garment_key),
  pieces      int  NOT NULL,
  amount      int  NOT NULL
);
```

Look at the picture that comes out of it. There's one table in the middle, and three around it. Now you know where the name comes from.

```mermaid
flowchart TD
  D["When: the calendar"] --- F["Middle: one row for each card"]
  F --- S["Where: the shop"]
  F --- G["What: the garment"]
```

- **`amount`** is the price of that day. It's calculated once, and then it stands there. Nobody has to look for the right price again.
- **`pieces`** is always 1 here, because each card is one garment. It still helps: "how many" is then a sum, like everything else.
- **`card_id`** is the way back. If somebody doubts a number, you can take the card out of the box. And as the key, it stops you from loading a card twice.

A fact table is long and thin. It has few columns, and it grows every day. A dimension is short and wide. It has few rows, and as many words as you like.

> **Rule:** Numbers in the middle, words around it. If you want to put a name into the fact table, ask first if it belongs in a dimension.

## Fill the star, then count

It's half past four. Now comes the hard work, but only once. For each card, look up the garment, the version of the shop on that day, and the price of that day:

```sql
INSERT INTO fact_sales
  (card_id, day, shop_key, garment_key, pieces, amount)
SELECT c.id, c.day, s.shop_key, g.garment_key, 1, p.price
FROM cards c
JOIN dim_garment g ON g.garment_id = c.garment_id
JOIN dim_shop s    ON s.shop_id = c.shop_id
                  AND s.valid_from <= c.day
                  AND (s.valid_to > c.day OR s.valid_to IS NULL)
JOIN prices p      ON p.garment_id = c.garment_id
                  AND p.valid_from <= c.day
                  AND (p.valid_to > c.day OR p.valid_to IS NULL);
```

`INSERT 0 317`. The dimensions must be full before you do this. Otherwise, there's nothing to look up.

There are the three secrets again, all of them. But they stand in **one** place now, and nobody at the phone has to know them.

And then you check, before anybody sees a number. Do the rows and the money agree with the source?

```sql
SELECT (SELECT COUNT(*) FROM cards)          AS cards,
       (SELECT COUNT(*) FROM fact_sales)     AS facts,
       (SELECT SUM(amount) FROM fact_sales)  AS total;
```

| cards | facts | total |
|---|---|---|
| 317 | 317 | 249650 |

What would have happened without the dates of the shop? Each card from Lake Road would have met both versions: 427 facts, and a total of 329,500. The key on `card_id` stops that at once. But count anyway. If a card finds *no* partner, it simply disappears, and no key can see that.

> **What if one card has no garment?** Don't leave it out, because then the total is wrong. Many teams add a special row to each dimension, such as "Unknown", with the key -1. The money is counted, and everybody can see that something is still open.

## Every question has the same shape

The phone rings. "By quarter, please. And how much of it was festive?" This time, Neha smiles.

```sql
SELECT d.quarter, g.kind,
       SUM(f.pieces) AS pieces,
       SUM(f.amount) AS total
FROM fact_sales f
JOIN dim_date d    ON d.day = f.day
JOIN dim_garment g ON g.garment_key = f.garment_key
GROUP BY d.quarter, g.kind
ORDER BY d.quarter, g.kind;
```

| quarter | kind | pieces | total |
|---|---|---|---|
| 1 | Everyday | 81 | 58750 |
| 1 | Festive | 3 | 6400 |
| 2 | Everyday | 95 | 68650 |
| 2 | Festive | 3 | 9500 |
| 3 | Everyday | 92 | 68950 |
| 3 | Festive | 2 | 2200 |
| 4 | Everyday | 40 | 31000 |
| 4 | Festive | 1 | 4200 |

The fourth quarter has only October in it. Say that aloud when you show it.

"And Saturdays?" Neha replaces the words after `SELECT` and `GROUP BY`, and takes `is_weekend`. That's all. Every question to a star has the same three parts:

1. Start with the fact table, and add up a measure.
2. Join the dimensions that you need. Each join is one key, with one equal sign.
3. Filter and group by the words in the dimensions.

Each join finds exactly one row, because it goes to a primary key. So no fact is ever doubled, however many dimensions you add. In chapters 2 and 3, a join doubled an order, and the sum was much too high. Here, that can't happen.

> **Kavya:** "And I get the same number as you?"
>
> **Neha:** "Try it."

She tries it. 249,650.

## The month that isn't there

It's six o'clock. Ashok wants to see each shop, month by month. Pankaj stands behind Neha, because Station comes first.

```sql
SELECT d.month, d.month_name,
       COUNT(*) AS cards, SUM(f.amount) AS total
FROM fact_sales f
JOIN dim_date d ON d.day = f.day
JOIN dim_shop s ON s.shop_key = f.shop_key
WHERE s.name = 'Station'
GROUP BY d.month, d.month_name
ORDER BY d.month;
```

| month | month_name | cards | total |
|---|---|---|---|
| 1 | January | 9 | 6550 |
| 2 | February | 8 | 5800 |
| 3 | March | 9 | 6550 |
| 4 | April | 10 | 7200 |
| 5 | May | 10 | 7250 |
| 6 | June | 9 | 6550 |
| 8 | August | 10 | 7500 |
| 9 | September | 11 | 8350 |
| 10 | October | 11 | 8500 |

A quiet, steady shop. Neha already wants to send it. Pankaj says nothing. He looks at the ceiling.

Do you see it? After June comes August. The table has nine lines, and the year so far has ten months. The query isn't wrong. It started with the facts, and in July, there are none. What didn't happen has no row.

> **Neha:** "Pankaj? What was in July?"
>
> **Pankaj:** "Rain. Through the roof. For four weeks. I told you all. You said: 'We'll see.'"

So turn it around. Start with the calendar, because it knows every month. Then add the facts with a `LEFT JOIN`:

```sql
WITH station AS (
  SELECT f.card_id, f.day, f.amount
  FROM fact_sales f
  JOIN dim_shop s ON s.shop_key = f.shop_key
  WHERE s.name = 'Station'
)
SELECT d.month, d.month_name,
       COUNT(st.card_id)           AS cards,
       COALESCE(SUM(st.amount), 0) AS total
FROM dim_date d
LEFT JOIN station st ON st.day = d.day
WHERE d.day < DATE '2026-11-01'
GROUP BY d.month, d.month_name
ORDER BY d.month;
```

Now there are ten lines, and one of them is new:

| month | month_name | cards | total |
|---|---|---|---|
| 6 | June | 9 | 6550 |
| 7 | July | 0 | 0 |
| 8 | August | 10 | 7500 |

Why is the shop filtered in the `WITH`, and not in the `WHERE` at the end? You know that from chapter 2: a test on the right table in `WHERE` throws the empty rows out again.

This changes more than one line. How much does Station make in a normal month? 64,250 divided by nine lines is 7,139. Divided by ten months, it's 6,425. The first number is a month in which the shop is open. The second one is what the year really brings. Both can be right, but you must say which one you mean.

> **Rule:** Ask the facts what happened. Ask the calendar what's missing.

## What did the new machine bring?

Half past six. Now the question that the bank will surely ask. Lake Road had two machines, and then three:

```sql
SELECT s.machines,
       COUNT(DISTINCT d.month) AS months,
       SUM(f.pieces)           AS pieces,
       SUM(f.amount)           AS total,
       SUM(f.amount) / COUNT(DISTINCT d.month) AS per_month
FROM fact_sales f
JOIN dim_date d ON d.day = f.day
JOIN dim_shop s ON s.shop_key = f.shop_key
WHERE s.name = 'Lake Road'
GROUP BY s.machines
ORDER BY s.machines;
```

| machines | months | pieces | total | per_month |
|---|---|---|---|---|
| 2 | 5 | 45 | 32000 | 6400 |
| 3 | 5 | 65 | 47850 | 9570 |

There isn't one date in this query. The key did it: cards until May point to the version with two machines, and cards from June on point to the one with three. If somebody had simply overwritten the 2 with a 3, there would be one line here, and no answer.

> **Sunita:** "Three thousand more, each month! That's the machine!"
>
> **Ashok:** "Or it's the season. Or the new prices."

He's right to ask. A number shows *that* something changed, but not *why*. So look at the shops that got no machine. If it's the season, they must have grown as well:

| Shop | January to May, per month | June to October, per month |
|---|---|---|
| Lake Road, one more machine | 6400 | 9570 |
| Old Market, no change | 10950 | 10160 |
| Station, no change | 6670 | 6180 |

They didn't grow. That isn't proof. But it's a much better answer than "sales went up".

## Never join two facts

Seven o'clock. One hour left. "And the rent?" says Ashok. Of course. The bank wants to know what's left.

The rent is another thing that happens, so it gets its own fact table. And it has another grain: one row is one shop in one *month*.

```sql
CREATE TABLE fact_rents (
  month_start date NOT NULL REFERENCES dim_date (day),
  shop_key    int  NOT NULL REFERENCES dim_shop (shop_key),
  rent        int  NOT NULL,
  PRIMARY KEY (month_start, shop_key)
);

INSERT INTO fact_rents
SELECT r.month_start, s.shop_key, r.rent
FROM rents r
JOIN dim_shop s ON s.shop_id = r.shop_id
               AND s.valid_from <= r.month_start
               AND (s.valid_to > r.month_start OR s.valid_to IS NULL);
```

Station costs 2,000 a month. Neha is in a hurry. She joins the two fact tables by shop and month, adds everything up, and gets this:

| name | sales | rent | left_over |
|---|---|---|---|
| Lake Road | 79850 | 330000 | -250150 |
| Old Market | 105550 | 480000 | -374450 |
| Station | 64250 | 174000 | -109750 |

Pankaj sits down.

Ten times 2,000 is 20,000, and not 174,000. What happened? In January, Station has nine cards and one rent. The join puts that one rent next to each card. So it's counted nine times. It's the same mistake as in chapter 3, but now with two fact tables. And it always happens when two facts are joined directly.

The way out is also the same: **add up each fact on its own first, then join the results.**

```sql
WITH sales AS (
  SELECT s.name, SUM(f.amount) AS sales
  FROM fact_sales f
  JOIN dim_shop s ON s.shop_key = f.shop_key
  GROUP BY s.name
), rents AS (
  SELECT s.name, SUM(r.rent) AS rent
  FROM fact_rents r
  JOIN dim_shop s ON s.shop_key = r.shop_key
  GROUP BY s.name
)
SELECT rents.name, sales, rent, sales - rent AS left_over
FROM rents
LEFT JOIN sales ON sales.name = rents.name
ORDER BY rents.name;
```

| name | sales | rent | left_over |
|---|---|---|---|
| Lake Road | 79850 | 30000 | 49850 |
| Old Market | 105550 | 40000 | 65550 |
| Station | 64250 | 20000 | 44250 |

That works because both facts use the *same* `dim_shop`. A dimension that is shared like this is called a **conformed dimension**. It's the bridge between two stars. If each team had its own list of shops, with its own names, you couldn't put the results side by side.

It isn't the profit yet. Cloth and wages aren't in it. But no shop loses 100,000 rupees, and Pankaj drinks a glass of water.

## Which numbers may you add up?

A star makes it very easy to add things up. That's also its danger. Not every number likes it:

| Kind of measure | Example | What you may do |
|---|---|---|
| **Additive** | Pieces, rupees | Add it up over shops, garments and months |
| **Semi-additive** | Buttons in stock | Add it up over the shops, but not over the days |
| **Non-additive** | An average price, a percentage | Never add it up. Calculate it again |

The buttons are the interesting ones. On Monday, there are 200 in the box, and on Tuesday, there are 180. You don't have 380 buttons. For a stock, take the last day of the month, or an average.

And the average price? At Lake Road, a garment costs 726 rupees on average, in Old Market 880, and at Station 739. The average of these three is 782. But all cards together give 788, because the shops have different numbers of cards. So don't save an average in the fact table. Save the two parts, rupees and pieces. Then each query can divide them at the end.

> **Rule:** In the fact table, save the numbers that you can add up. Calculate everything else from them.

## One sheet, please

Half past seven. Now the sheet. Months go down, shops go across, and there's a last line with the total. You know both tools from chapter 3: `FILTER` makes the columns, and `ROLLUP` adds the last line.

```sql
SELECT CASE WHEN GROUPING(d.month) = 1 THEN 'Total'
            ELSE d.month_name END AS month,
  COALESCE(SUM(f.amount) FILTER (WHERE s.name = 'Old Market'), 0)
    AS old_market,
  COALESCE(SUM(f.amount) FILTER (WHERE s.name = 'Lake Road'), 0)
    AS lake_road,
  COALESCE(SUM(f.amount) FILTER (WHERE s.name = 'Station'), 0)
    AS station,
  SUM(f.amount) AS total
FROM dim_date d
LEFT JOIN fact_sales f ON f.day = d.day
LEFT JOIN dim_shop s   ON s.shop_key = f.shop_key
WHERE d.day < DATE '2026-11-01'
GROUP BY ROLLUP ((d.month, d.month_name))
ORDER BY GROUPING(d.month), d.month;
```

| month | old_market | lake_road | station | total |
|---|---|---|---|---|
| January | 8500 | 6400 | 6550 | 21450 |
| February | 10800 | 5750 | 5800 | 22350 |
| March | 8400 | 6400 | 6550 | 21350 |
| April | 14150 | 6400 | 7200 | 27750 |
| May | 12900 | 7050 | 7250 | 27200 |
| June | 7400 | 9250 | 6550 | 23200 |
| July | 6750 | 8700 | 0 | 15450 |
| August | 9150 | 9500 | 7500 | 26150 |
| September | 11450 | 9750 | 8350 | 29550 |
| October | 16050 | 10650 | 8500 | 35200 |
| Total | 105550 | 79850 | 64250 | 249650 |

`GROUPING(d.month)` is 1 only in the line that `ROLLUP` has added. That's how the query knows where to write "Total", and it keeps this line at the bottom.

For the garments, Neha replaces the calendar by `dim_garment`, and takes the same three columns. Both small tables fit on one sheet. August in Old Market says 9,150. Ashok finds his number from last night, and smiles.

Next to the zero in July, Neha writes by hand: *rain, roof open, four weeks.*

It's a quarter to eight. Pankaj takes the memory stick and runs.

## Star, snowflake, or one wide table?

While he runs, Kavya looks at the chalk on the table. "Couldn't we have done it in another way?" Yes, there are two other ways, and you'll meet both of them:

- **Snowflake:** you split the dimensions again, as in chapter 8. The kinds get a table of their own, and `dim_garment` points to it. The star gets small arms on its arms.
- **One wide table:** you write everything into each row, also the names and the month. No joins at all.

| | Star | Snowflake | One wide table |
|---|---|---|---|
| Joins for one question | One for each dimension | More | None |
| A shop gets a new name | Change one row | Change one row | Change every row of that shop |
| Two facts share the shops | Yes | Yes | No |
| A month without sales | The calendar shows it | The calendar shows it | Nobody sees it |
| Good for | Most reports | Very large dimensions | One single report, or a file for somebody |

> **The fact that decides:** will a second fact table use the same words? Here, sales and rents both need the shops. So the words need a place of their own, and that's a star. Take a snowflake only if a dimension is so large that the copies in it really hurt.

## Do you need a star at all?

Now an honest question. There are 317 cards. Any computer adds them up in a moment, with or without a star. So was the afternoon too much work?

For the speed, yes. Here, a **view** would have been enough: the long query from the beginning, saved once under a name. Everybody would have used the same rules, and Kavya would have got the right total. So choose the smallest thing that solves your problem:

| Your problem | The smallest thing that helps |
|---|---|
| Everybody writes the rules in their own way | A view |
| The view is right, but it's slow | A materialized view. It saves the result, and you refresh it |
| Many different questions, a history, or more than one fact | A star |

Sunita's shops have the third problem: machines that change, a rent, and a phone that rings all afternoon. And next month, there are more cards.

A star is a copy, so it gets old. Somebody must fill it again, usually at night. The safe way is to take out the last days and load them again, all in one transaction. Then it doesn't matter if the program runs twice:

```sql
BEGIN;

DELETE FROM fact_sales
WHERE day >= DATE '2026-10-01';

INSERT INTO fact_sales
  (card_id, day, shop_key, garment_key, pieces, amount)
SELECT c.id, c.day, s.shop_key, g.garment_key, 1, p.price
FROM cards c
JOIN dim_garment g ON g.garment_id = c.garment_id
JOIN dim_shop s    ON s.shop_id = c.shop_id
                  AND s.valid_from <= c.day
                  AND (s.valid_to > c.day OR s.valid_to IS NULL)
JOIN prices p      ON p.garment_id = c.garment_id
                  AND p.valid_from <= c.day
                  AND (p.valid_to > c.day OR p.valid_to IS NULL)
WHERE c.day >= DATE '2026-10-01';

COMMIT;
```

`DELETE 41`, then `INSERT 0 41`. Run it again, and you get the same star. And write on each report how fresh it is: "Data until last night".

## Messages and silent mistakes

| What somebody does | What happens | What it means |
|---|---|---|
| Load the same cards twice | duplicate key value violates unique constraint | The key protects you. Delete these days first, then load |
| Load a card from January 2027 | violates foreign key constraint on `day` | The calendar ends in December. Make it longer |
| Delete a version of a shop | violates foreign key constraint | Old facts still point to it. Give it an end instead |
| Forget the dates of the shop when loading | A duplicate key, or too many rows | One card meets two versions |
| Load a card before its garment is there | No message | The join drops the card. Count the rows |
| Start with the facts | No message | Months without sales are missing |
| Join two fact tables directly | No message | Sums are many times too high |
| Take the average of averages | No message | Small shops count too much |
| Sort by the name of the month | No message | The year begins with April |

The database can only stop the first ones. For the others, you need one number that you know from somewhere else. Ashok's 9,150 for August is such a number. Always ask for one before you begin.

## The same on Azure

The idea is the same everywhere: facts in the middle, dimensions around them. In Azure SQL Database and SQL Server, only a few words change:

| PostgreSQL | Azure SQL and SQL Server |
|---|---|
| `GENERATED ALWAYS AS IDENTITY` | `IDENTITY(1,1)` |
| `boolean` | `bit` |
| `SUM(x) FILTER (WHERE ...)` | `SUM(CASE WHEN ... THEN x END)` |
| `GROUP BY ROLLUP (...)` | The same |
| `TO_CHAR(d, 'FMMonth')` | `DATENAME(month, d)` |

Three things are good to know for larger systems:

**Columnstore index.** A normal table is saved row by row. A columnstore saves it column by column. A sum over `amount` then reads only that column. Microsoft recommends it for fact tables and large dimensions. It says that queries and compression can be up to ten times better. With 317 cards, you won't notice anything. With 300 million, you will.

**Microsoft Fabric.** In a Fabric warehouse, you can write down primary and foreign keys, but only with `NOT ENFORCED`. So they're a note, and not a guard. Nothing stops you there from loading a card twice. Your own counting is the only check.

**Power BI.** It works best with a star, too. Dimensions are there to filter and group, and fact tables are there to add up. If somebody loads one long file into Power BI and the numbers look strange, building a star is often the first repair.

## Production checklist: before you show a number

- [ ] The sentence "One row is one ..." stands above the fact table.
- [ ] I've taken the smallest grain that the source has.
- [ ] The fact table has keys and numbers. The words are in the dimensions.
- [ ] There's a calendar with every day, also those without sales.
- [ ] What changes, and is asked for later, has one row for each version.
- [ ] After each load, I compare the rows and the total with the source.
- [ ] A second run of the load changes nothing.
- [ ] Two facts are added up first, and joined only after that.
- [ ] One total was checked against a number from outside.
- [ ] The report says how fresh its data is.

## Interview corner

The star schema is one of the most common topics in interviews about data. Don't begin with the drawing. Begin with the question that somebody wants to ask, and then say what one row is.

**1. What's a star schema, and why do people use it?**

<details><summary>Show answer</summary>

There's one fact table in the middle, with the numbers and one row for each thing that happened. Around it are dimensions with the words: when, where, what. I use it because each question then has the same simple shape. The hard rules are used once, when the star is loaded, so everybody gets the same total.

</details>

**2. What's the grain, and why do you decide it first?**

<details><summary>Show answer</summary>

The grain says what exactly one row stands for, for example one garment on one order. It decides which questions can be answered. From single rows, I can calculate a month. From a month, I can never get back to a Saturday. So I take the smallest one that the source has, and I never mix two.

</details>

**3. Why does a dimension have a key of its own? You already have the number of the shop.**

<details><summary>Show answer</summary>

Because a shop can have several versions. The number of the shop stays the same, and each version gets its own surrogate key. A fact points to the version that was true on its day. It also protects me if two source systems use the same number for different things, or change their numbers.

</details>

**4. Sales are for each day, and the budget is for each month. How do you compare them?**

<details><summary>Show answer</summary>

They're two fact tables with different grains, so I don't join them directly. I add up the sales for each month and shop first. Then I join the two results by month and shop. For that, both must use the same dimensions.

</details>

## Check your understanding

**1. "Show me the pieces by garment and by weekday." What's the measure, and what are the dimensions?**

<details><summary>Show answer</summary>

The pieces are the measure. The garment and the calendar are the dimensions. What comes after *by* is a dimension.

</details>

**2. A report shows eleven lines for a year. No message, no error. What do you look for?**

<details><summary>Show answer</summary>

A month in which nothing happened. The query began with the facts. Begin with the calendar, and add the facts with a `LEFT JOIN`.

</details>

**3. Station had 200 buttons on Monday, 180 on Tuesday and 150 on Wednesday. How many is that for the three days?**

<details><summary>Show answer</summary>

Not 530. A stock can't be added up over time. Take the last day, 150, or the average, about 177.

</details>

**4. You load the star, and there are 317 cards, but only 312 facts. What happened?**

<details><summary>Show answer</summary>

Five cards found no partner in one of the joins, so they disappeared. Look for cards whose garment, shop version or price is missing on that day. That's exactly what happened to Kavya's waistcoats.

</details>

## Key takeaways

On Monday at nine, Sunita puts one sheet of paper on the desk at the bank. The woman there is called Seema, and she reads it slowly, from top to bottom. Her finger stops at July.

> **Seema:** "Zero?"
>
> **Sunita:** "The roof. It's written beside it."
>
> **Seema:** "Most people don't show me their zero."

She says yes to one machine. It goes to Station, because that shop earns its 6,425 rupees a month with only one. But first, Sunita has the roof repaired.

- Tables for work, and tables for questions: build both, and never mix them.
- First say what one row is. Take the smallest thing that you have.
- Numbers in the middle, words around it.
- Use the difficult rules once, when you load. Then count.
- Ask the calendar what's missing. The facts can't tell you.
- Add up each fact on its own, and only then join.
- For a small problem, a view is enough.

You've come a long way. In chapter 1, you asked one table a question. Now you can ask a year.

## Next steps

- Practise now, in the browser: [One sheet for the swimming pool](#labs/lab-sql-first-star). It takes 40 minutes, and the page checks your star.
- See all ten chapters on one page: [the SQL cheat sheet](#sql-cheatsheet).
- Say it aloud: [eighteen interview questions](#sql-interview-tier2) about chapters 6 to 10. Somebody must build a table there, and he walks out of the room.
- Look again at the two dates: [Ch 9 · Keep the history](#sql-history).
- See a star inside a large data platform: [ELT and the medallion layers](#de-elt-medallion).
- Read how a data team takes rows out of a live database, without slowing it down: [Connecting operational databases safely](#de-oltp-ingestion).
- Compare three large warehouses for a star: [Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown).

## Sources

- Kimball Group: [Four-step dimensional design process](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/four-4-step-design-process/)
- Microsoft Learn: [Dimensional modeling in Fabric, overview](https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-overview)
- Microsoft Learn: [Fact tables](https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-fact-tables)
- Microsoft Learn: [Dimension tables](https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-dimension-tables)
- Microsoft Learn: [Load tables of a star](https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-load-tables)
- Microsoft Learn: [Star schema and Power BI](https://learn.microsoft.com/en-us/power-bi/guidance/star-schema)
- Microsoft Learn: [Constraints in a Fabric warehouse](https://learn.microsoft.com/en-us/fabric/data-warehouse/table-constraints)
- Microsoft Learn: [Columnstore indexes, overview](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/columnstore-indexes-overview)
- PostgreSQL documentation: [GROUP BY, GROUPING SETS, CUBE and ROLLUP](https://www.postgresql.org/docs/current/queries-table-expressions.html)
- PostgreSQL documentation: [Materialized views](https://www.postgresql.org/docs/current/rules-materializedviews.html)
