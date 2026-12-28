---
title: Ch 7 · From a story to tables
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Learn data modelling from zero. Listen to how a business works, find the things in it, draw them with their links, and turn the drawing into tables. Told with a man who rents out tents and chairs, one notebook, and a truck that leaves at two. Every query on the page ran on a real PostgreSQL.
---

A birthday party begins at five. In the notebook, the order is five words long: "Asha, chairs, as last time". How many chairs is that? After this page, you can listen to somebody who knows a business, and turn what they say into tables that can answer their questions.

## Learning objectives

After reading this page, you'll be able to:

- Find the things of a business in what people tell you, and decide which of them get a table.
- Say in one sentence what one row of a table is.
- Link tables with keys: one to many, and many to many with a table in the middle.
- Decide which field must be filled, and which type it needs.
- Write the model as `CREATE TABLE`, with rules that refuse nonsense.
- Test a model with real questions, before anybody builds a program on it.

## In short

A **data model** says which things you save, what you know about each of them, and how they belong together. You can draw it on a paper bag. It's only a plan, but every query and every program will stand on it.

The way is always the same:

1. Ask which questions the system must answer.
2. Find the **things**, for example a customer, a booking, a chair.
3. Say for each table what **one row** is.
4. Draw the **links**: one customer has many bookings.
5. Write it down as tables, with keys and rules.
6. Put in a few real rows and **ask your questions**. If one has no answer, the model isn't ready.

The most important tool isn't SQL. It's the question: "Can you give me an example?"

You need [Ch 1 · Ask one table a question](#sql-select), [Ch 2 · Join two tables](#sql-joins) and [Ch 6 · Change data safely](#sql-change). For the queries near the end, [Ch 3 · Groups and sums](#sql-grouping) and [Ch 4 · Queries inside queries](#sql-subqueries) help, too.

## Words you need

| Word | Simple meaning |
|---|---|
| Data model | The plan of your data: things, facts about them, links |
| Entity | A thing that you want to know something about, for example a customer. It gets a table |
| Attribute | One fact about a thing, for example a phone number. It gets a column |
| Relationship | A link between two things: a customer makes a booking |
| Primary key | The column that names exactly one row |
| Foreign key | A column that points to a row in another table |
| One to many | One customer, many bookings. Each booking has only one customer |
| Many to many | One booking has many kinds of things, and each kind is in many bookings |
| Junction table | The table in the middle of a many to many link |

## Saturday, 11:10: chairs, as last time

On the morning after the wedding, Shyam stands in the tailor's shop at Station and tries on his new shirt. It fits. Neha is there too, because he asked her last night if she could look at his notebook.

Shyam rents out tents, chairs and lamps. People need them for weddings and birthdays, and for one evening, a dusty yard is a palace. He has one truck. Today, it leaves at two.

His phone rings. It's Asha. Her mother is seventy years old today.

> **Asha:** "I only want to be sure that you're bringing everything today. The guests come at five."

Shyam says yes, of course. Then he opens the notebook. The line is there, between a telephone number and a drawing of a fish:

*Asha, chairs, as last time.*

He turns one page back, and then another. There are names with no date. There are dates with no name. "Two tents" is crossed out, and nobody knows why.

> **Neha:** "How many was it last time?"
>
> **Shyam:** "I'd know it if I knew when last time was."

It's ten past eleven. In less than three hours, the truck must be loaded, and he doesn't know with what.

## Begin with questions, not with tables

Pankaj looks for the old notebook in Shyam's bag. Neha takes a brown paper bag and a pencil. She wants to draw tables at once. But then she remembers how Nisha begins, and she asks:

> **Neha:** "What do you want to ask this notebook, and it doesn't answer?"

Shyam doesn't need long:

1. What must be on the truck today?
2. How many chairs are still free on a certain day?
3. Who must bring something back, and when?
4. How much does this customer pay?

These four questions are worth more than any drawing. They say what must be in the system. And they say what can stay out: nobody asked for the colour of the lamps.

```mermaid
flowchart LR
  A["Questions"] --> B["Things"]
  B --> C["Links"]
  C --> D["Tables"]
  D --> E["Test with the questions"]
  E --> A
```

Look at the last arrow. It goes back to the questions. A model is right when it can answer them, and not when it looks beautiful.

> **Rule:** Write down three to five real questions, in the words of the people who ask them. Keep the paper. You'll need it for the test.

## Find the things in the story

Now Neha asks for an example: "Tell me about yesterday, from the beginning."

> **Shyam:** "My brother Babu called. He needed a big tent, two hundred chairs and thirty lamps, in his garden, from Friday to Sunday."

Listen for the nouns, the words for things. In this one sentence, there are many: brother, tent, chairs, lamps, garden, Friday, Sunday. Which of them get a table of their own?

| Word | Do we know several facts about it? | Are there many of them? | So it's |
|---|---|---|---|
| Customer (Babu) | Name, phone | Yes | A table |
| Tent, chair, lamp | Name, price, how many we own | Yes | A table: items |
| The call, the order | Who, where, from, to | Yes | A table: bookings |
| Garden | Only its name | Yes | A column of the booking |
| Friday, Sunday | Only a date | Yes | Two columns of the booking |
| The truck | Nothing that we need | No, only one | Nothing. Leave it out |

The booking is the one that beginners miss. You can't touch it, and in the sentence, it hides behind a verb: he *called*, he *needed*. But most of Shyam's questions are about it. Things that **happen** need a table as often as things that you can touch.

> **What decides if a word gets a table?** Do you want to know several facts about it, and are there many of them? Then it's a table. If it's one single fact about something else, it's a column.

## One row is one what?

Before you name a column, finish this sentence for each table: "One row is one ...".

- `customers`: one row is one person who books with us.
- `bookings`: one row is one event of one customer, from one day to another.
- `items`: one row is one **kind** of thing that we rent out.

The last one took ten minutes. Because "chair" has two meanings:

> **Neha:** "How many chairs do you have?"
>
> **Shyam:** "One. The white one. I have it two hundred and fifty times."

For Neha, a chair was one piece that somebody can sit on. For Shyam, it was a kind of thing, with a price. Both are right. But a table can hold only one of the two meanings.

Does Shyam ever need to know *which* chair was at Asha's party? No. All of them are the same. So one row is one kind, and a column says how many pieces he owns: 250.

A shop that rents out cars would decide differently. There, each car has its own number plate, its own scratches and its own day at the garage. So one row would be one single car.

> **Rule:** If you can't finish the sentence "One row is one ..." in a few simple words, two things are living in one table.

## One fact in each field

"Here it is!" says Pankaj. He has found the old notebook. In March, there's a page with a tea stain: *Asha, small tent + 80 chairs + 10 lamps, school yard, 1 day.*

So that was "last time". Now they know it. But look at how the two notebooks save the facts:

| What stands in the notebook | What's wrong with it |
|---|---|
| as last time | The fact isn't here. It's somewhere else, if the page still exists |
| small tent + 80 chairs + 10 lamps | Three things and three numbers in one field |
| Fri to Sun | Which Friday? |
| Asha (the tall one) | The name and a remark are mixed |

A person can read that. A database can't add up "small tent + 80 chairs". So each field gets **one** fact, and the whole fact:

| customer | item | quantity | from_day | to_day |
|---|---|---|---|---|
| Asha | Small tent | 1 | 2026-11-21 | 2026-11-21 |
| Asha | Chair | 80 | 2026-11-21 | 2026-11-21 |
| Asha | Lamp | 10 | 2026-11-21 | 2026-11-21 |

That's already better: now you can count chairs. But Asha and her date stand there three times. This is only a list on the way to the model. In the next topics, it becomes four tables.

> **How do you see it?** If you need "and", a plus or a comma to fill a field, it holds more than one fact.

## A number as the key

Each row needs a name that belongs only to it. That's the primary key. What could it be for a customer?

- The name? Two people can be called Raju. You've seen that in chapter 2.
- The phone number? It can change. And a mother and her daughter may share one.
- Both together? Then every booking must carry both, and all of them change when the number changes.

So the customer gets a number that means nothing: 1, 2, 3. It says nothing about the person, and that's its strength. Nothing in the world can happen that makes the number wrong.

| | A key from real life (phone) | A number without meaning |
|---|---|---|
| Can it change? | Yes | No |
| Can two rows have the same one? | Sometimes, and you notice it late | No |
| Can a person read it? | Yes | No, you need a join |

In books and interviews, the first one is called a natural key, and the second one a surrogate key.

The database can count for you. In PostgreSQL, you write `GENERATED ALWAYS AS IDENTITY`. Sometimes a number is missing in the row, for example after an insert that failed. That does no harm, because the number means nothing.

But a number alone has a weak point. If somebody types in "Chair" twice, both rows get their own number, and the database is happy. So keep the real rule, too: the name of an item must be unique.

> **Rule:** The number is for the links between tables. A `UNIQUE` rule protects what must exist only once in the real world.

## One to many: where the link belongs

Asha booked in March, and she has booked again today. One customer, many bookings. And each booking belongs to exactly one customer. This link is called **one to many**, and it's the most common one of all.

Where do you write it down? There are two sides, and only one of them works:

| Idea | What happens |
|---|---|
| The customer holds the numbers of her bookings | How many columns do you need? She may come ten times |
| The booking holds the number of its customer | One column is always enough |

```mermaid
flowchart LR
  A["Customer Asha"] --> B["Booking in March"]
  A --> C["Booking in November"]
```

So the foreign key stands on the **many** side: `customer_id` is a column of `bookings`. It's like a school bag. Each bag has a label with the name of its child. Nobody writes the names of all bags on the child.

To find out which side is the many side, ask in both directions:

> **Neha:** "Can one customer have several bookings?"
>
> **Shyam:** "I hope so!"
>
> **Neha:** "And can one booking belong to several customers?"
>
> **Shyam:** "No. I send one bill, to one person."

> **Watch out!** Always ask both questions. People like to answer only the first one, and the second one decides where the key goes.

## Many to many: the table in the middle

Now the things on the truck. At ten past twelve, Neha draws her first idea:

| id | customer_id | item1 | item2 | item3 |
|---|---|---|---|---|
| 1 | 1 | Big tent | Chair | Lamp |
| 2 | 2 | Small tent | Chair | Lamp |

> **Shyam:** "Very nice. And where do the carpets go?"
>
> **Neha:** "You have carpets?"
>
> **Shyam:** "From January on."

A fourth thing has no place. And try to answer the question "Who has chairs?": you have to look in three columns, and in four from January on. As soon as column names get numbers, something is wrong.

Ask in both directions again. Can one booking hold several kinds of things? Yes. Can one kind of thing be in several bookings? Yes, chairs are in nearly all of them. Two times yes means **many to many**. Then no side can hold the link, and it gets a table of its own, in the middle:

```mermaid
flowchart LR
  A["Customers"] --> B["Bookings"]
  B --> C["Booking items"]
  D["Items"] --> C
```

One row of `booking_items` is one kind of thing in one booking. Asha's party gets three rows. A party with ten kinds of things gets ten rows, and no column has to be added.

This table is called a **junction table**. Its key is made of both numbers together: `booking_id` and `item_id`. So the same item can't stand in one booking twice.

## What belongs to the pair

Where do you write the 80? Try each place:

- In `bookings`? 80 of what? The booking has a tent and lamps, too.
- In `items`? Then every customer would get 80 chairs.
- In `booking_items`? Yes. The 80 belongs to neither of them alone. It belongs to **the pair**: these chairs in this booking.

At twenty past twelve, Neha sends a photo of the paper bag to Nisha. The answer is one line long:

> **Nisha:** "What does a chair cost next year?"

Neha doesn't understand it at first. The price stands in `items`: 5 rupees a day. Next year, Shyam wants to take 6. He changes one row. And then? Every old booking is suddenly calculated with 6, also those that were paid long ago.

And there's a second case, says Shyam. "From my brother, I don't take any money for the chairs."

So there are two prices, and they mean different things:

| Column | What it means | Does it change? |
|---|---|---|
| `items.day_price` | The price that we ask today | Yes, once a year |
| `booking_items.day_price` | The price that we agreed on for this booking | No, it's a promise |

It looks as if the same fact were saved twice. But these are two facts that happen to have the same value on the first day.

> **What decides if you copy a value?** Ask: "If it changes there, should it change here, too?" If yes, don't copy it. If no, it's a fact of its own.

## Must it be there, or may it be empty?

For each column, ask: "Can this booking exist without it?"

> **Neha:** "Can there be a booking without a customer?"
>
> **Shyam:** "Then who do I send the bill to?"
>
> **Neha:** "Without a place?"
>
> **Shyam:** "Oh yes. In spring, people book for November. They tell me the place later."

So `customer_id` gets `NOT NULL`, and `place` may stay empty. Empty has a clear meaning here: "We don't know it yet."

Don't make everything a must. If the place has to be filled and nobody knows it, people type something, only to get on: "xxx", or "later", or a dot. An honest empty field is better than an invented value.

And there are rules about two fields together. The last day can't be before the first one. A `CHECK` sees to that: `CHECK (to_day >= from_day)`.

| Question | The rule |
|---|---|
| Can the row exist without this value? | No: `NOT NULL` |
| Can two rows have the same value? | No: `UNIQUE` |
| Is there a value that never makes sense? | Yes: `CHECK` |
| Does it point to another table? | Yes: `REFERENCES`, the foreign key |

> **Watch out!** A `CHECK` can only see its own row. The rule "never rent out more chairs than we own" looks at many rows, so it can't stand there.

## The right type for each column

The type says which values are possible at all. In a field for whole numbers, "as last time" isn't possible. That alone would have saved this morning.

| Fact | Type | Why not another one |
|---|---|---|
| First day | `date` | As text, "21.11." and "Nov 21" are two different values, and the sorting is wrong |
| Quantity | `int`, a whole number | Nobody rents half a chair |
| Price | `int` here, or `numeric` with paise | Never `real` or `double precision`: they calculate with tiny errors, and money must be exact |
| Phone | `text` | It looks like a number, but you never add it up. And a zero in front would be lost |
| Name | `text` | |

Phone numbers, postcodes and the numbers of bills consist of digits. But ask: "Does it make sense to calculate with it?" If not, it's text.

Shyam's prices are whole rupees, so `int` is enough. If he had prices with paise, `numeric(10,2)` would be right: ten digits, and two of them after the point.

> **Rule:** Take the narrowest type that fits every real value. Each wrong value that the type refuses is a mistake that nobody has to look for.

## Write it down as tables

It's one o'clock. The paper bag is full on both sides. Now the drawing becomes SQL. First, the two tables from which the arrows start:

```sql
CREATE TABLE customers (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL,
  phone text NOT NULL
);

CREATE TABLE items (
  id        int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name      text NOT NULL UNIQUE,
  owned     int  NOT NULL CHECK (owned >= 0),
  day_price int  NOT NULL CHECK (day_price >= 0)
);
```

Then the two that point to others:

```sql
CREATE TABLE bookings (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id int  NOT NULL REFERENCES customers (id),
  place       text,
  from_day    date NOT NULL,
  to_day      date NOT NULL,
  CHECK (to_day >= from_day)
);

CREATE TABLE booking_items (
  booking_id int NOT NULL REFERENCES bookings (id),
  item_id    int NOT NULL REFERENCES items (id),
  quantity   int NOT NULL CHECK (quantity > 0),
  day_price  int NOT NULL CHECK (day_price >= 0),
  PRIMARY KEY (booking_id, item_id)
);
```

- The order matters. A table must exist before another one can point to it.
- Each line is a decision from the last hour. Read it aloud: "A booking must have a customer. It may have a place."
- The names are simple and always built in the same way: tables in the plural, and `customer_id` for the number of a customer.

> **Shyam:** "That's my whole business? It fits on one page."
>
> **Neha:** "Only the part that you asked for."

## Store it, or calculate it?

One question was: "How many chairs are still free?" So does `items` need a column `free`?

Think about what would happen. With each new booking, somebody must make the number smaller. When the chairs come back, it must grow. If a booking is cancelled, it must grow, too. If this is forgotten once, the number is wrong, and it stays wrong. And free *when*? Today, or next Saturday?

Everything that's needed is there already: how many he owns, and what's booked from when to when. So calculate it when somebody asks.

The same is true for the total:

```sql
SELECT c.name,
       b.to_day - b.from_day + 1 AS days,
       SUM(bi.quantity * bi.day_price) AS per_day
FROM bookings b
JOIN customers c      ON c.id = b.customer_id
JOIN booking_items bi ON bi.booking_id = b.id
WHERE b.from_day <= '2026-11-21'
GROUP BY b.id, c.name
ORDER BY b.id;
```

| name | days | per_day |
|---|---|---|
| Babu | 3 | 2100 |
| Asha | 1 | 1400 |

Asha pays 800 for the tent, 400 for 80 chairs and 200 for 10 lamps. Together, that's 1,400 rupees for one day.

> **What decides if you store a value?** Can you calculate it from facts that you have? Then don't store it. If a calculation is really too slow one day, you can still store the result, and then you must say who keeps it right.

## Ask the model your questions

At twenty past one, Neha types in four real bookings from the notebook: Babu's wedding, Asha's party, and two for next Saturday. Now the paper with the four questions comes back on the counter.

What must be on the truck today?

```sql
SELECT i.name AS item, bi.quantity
FROM bookings b
JOIN booking_items bi ON bi.booking_id = b.id
JOIN items i          ON i.id = bi.item_id
WHERE b.from_day = '2026-11-21'
ORDER BY i.id;
```

| item | quantity |
|---|---|
| Small tent | 1 |
| Chair | 80 |
| Lamp | 10 |

"As last time", in three rows. Shyam is already looking for his keys. But Neha isn't finished. How much is free today?

```sql
WITH out_today AS (
  SELECT bi.item_id, SUM(bi.quantity) AS pieces
  FROM booking_items bi
  JOIN bookings b ON b.id = bi.booking_id
  WHERE b.from_day <= '2026-11-21'
    AND b.to_day   >= '2026-11-21'
  GROUP BY bi.item_id
)
SELECT i.name, i.owned,
       COALESCE(o.pieces, 0) AS booked,
       i.owned - COALESCE(o.pieces, 0) AS free
FROM items i
LEFT JOIN out_today o ON o.item_id = i.id
ORDER BY i.id;
```

| name | owned | booked | free |
|---|---|---|---|
| Big tent | 2 | 1 | 1 |
| Small tent | 3 | 1 | 2 |
| Chair | 250 | 280 | -30 |
| Lamp | 40 | 40 | 0 |

- A booking counts today if it began today or earlier, **and** ends today or later. That's how you find everything that overlaps a day.
- `COALESCE` turns "nothing booked" into a 0.

Minus thirty. Two hundred chairs are still standing in Babu's garden, until Sunday. In the store, there are only fifty, and Asha needs eighty.

> **Shyam:** "I'd have noticed that at half past four. In front of the guests."

It's twenty-five to two. He calls his brother. Most of the guests from the wedding have gone home, and Babu is sitting between two hundred empty chairs. The truck takes a small detour.

## What stays outside the model

On the way out, Shyam has more ideas. The driver! The petrol! The colour of the carpets! Neha writes them on a second paper bag, with the title "Later".

A model is never the whole world. It's the part that you need for your questions. Each table more must be filled by somebody, every day.

| Idea | Decision | Why |
|---|---|---|
| Payments | Soon, as the next table | It's behind question 4: who still has to pay? |
| Driver and truck | Later | There's one truck, and he drives it himself |
| Each single chair | Not needed | All chairs are the same |
| Birthday of the customer | Leave it out | Nobody needs it. And personal data that you don't have can't get lost |

It isn't dangerous to begin small. A new table or a new column is easy to add later, with `ALTER TABLE`. It's much harder to change what one row *means*, when ten thousand rows are already there. So take your time for the sentence "One row is one ...", and be quick with the rest.

> **What decides if it belongs in the model?** Which of your questions needs it? If none does, write it on the paper "Later".

## Messages and silent mistakes

The new tables refuse a lot. But the biggest modelling mistakes make no noise at all:

| What somebody does | What happens | What it means |
|---|---|---|
| Quantity "as last time" | invalid input syntax for type integer | The type refuses it |
| The last day is before the first | new row violates check constraint | Two dates were swapped |
| The same item in a booking twice | duplicate key value violates unique constraint | Change the quantity of the first row |
| A booking without a customer | null value in column "customer_id" violates not-null constraint | A must is missing |
| Columns `item1`, `item2`, `item3` | No message | The fourth thing has no place. Make a table in the middle |
| Only one price, in `items` | No message | A new price changes all old bills |
| A column `free` | No message | One day, the number is wrong, and nobody knows since when |
| "Chair" means one piece here and a kind there | No message | Two people read the same table differently |

The first four are found by the database in a second. The last four are found by people, often after a year. That's why somebody else should read a model before it's built.

## The same model on Azure SQL

The thinking is the same in PostgreSQL, in Azure SQL Database and in SQL Server. Only a few words in `CREATE TABLE` are different:

| What you want | PostgreSQL | Azure SQL and SQL Server |
|---|---|---|
| The database counts the key | `GENERATED ALWAYS AS IDENTITY` | `IDENTITY(1,1)` |
| A name | `text` | `nvarchar(100)`, with a length that fits |
| A day | `date` | `date` |
| An exact amount | `numeric(10,2)` | `decimal(10,2)`, or `numeric(10,2)` |
| Days between two dates | `to_day - from_day` | `DATEDIFF(day, from_day, to_day)` |

Two things are the same in both, and many people don't expect them. The counted numbers can have gaps. And a primary key gets an index by itself, but a foreign key doesn't. If you often look for all bookings of one customer, make an index on `customer_id` yourself. More about that in [Indexing](#db-indexing).

> 🔗 **Later:** Two people book the last tent in the same minute. The model alone doesn't stop that. How a database can refuse the second one, you can try in the lab [Two meetings, one room](#labs/lab-sql-room-booking).

## Production checklist: before you create the tables

- [ ] I have three to five real questions, in the words of the people who ask them.
- [ ] For each table, I can finish the sentence "One row is one ...".
- [ ] I asked about each link in both directions.
- [ ] Each field holds one fact, and no column name ends with a number.
- [ ] Each table has a key that never changes, and a `UNIQUE` rule for what must exist only once.
- [ ] For each column, I know if it must be filled.
- [ ] Prices and names that were true at that moment are saved with the event.
- [ ] I put in real examples, also the strange ones, and all my questions have an answer.
- [ ] Somebody who knows the business has seen the drawing.

## Interview corner

In an interview, you often hear only one sentence, like "Design the tables for a library". They don't want to see tables at once. They want to hear your questions.

**1. "Design the tables for a tent rental." How do you begin?**

<details><summary>Show answer</summary>

I ask what the system must answer, for example "What's free on Saturday?". Then I ask for a real example and look for the things in it: customers, items and bookings.

I say for each table what one row is, and I ask about each link in both directions. A booking has many items, and an item is in many bookings, so I need a table in the middle, with the quantity and the agreed price. At the end, I test the model with the questions from the beginning.

</details>

**2. What's the difference between one to many and many to many?**

<details><summary>Show answer</summary>

With one to many, one side has only one partner: each booking has one customer. So the booking holds the foreign key. With many to many, both sides can have several partners. Then no side can hold the link, and a junction table holds one row for each pair.

</details>

**3. Why do you save the price in the booking, when it's in the table of items already?**

<details><summary>Show answer</summary>

These are two facts. The price of the item is what we ask today, and it changes. The price in the booking is what we agreed on, and it must stay. If I only kept the first one, a new price would change all the old bills.

</details>

**4. Do you take a number without meaning as the key, or something from real life?**

<details><summary>Show answer</summary>

Mostly a number without meaning. Phone numbers and emails change, and then every row that points to them would have to change, too. But I also put a `UNIQUE` rule on the real value if it must exist only once. Otherwise, the same thing can be in the table twice, with two numbers.

</details>

## Check your understanding

**1. A school has pupils and courses. Where do you save who takes which course?**

<details><summary>Show answer</summary>

A pupil takes many courses, and a course has many pupils. So it's a table in the middle: one row is one pupil in one course. The mark belongs there, too.

</details>

**2. A table `books` has the columns `author1` and `author2`. What do you ask?**

<details><summary>Show answer</summary>

"What if there are three authors?" And "How do I find all books of one author?" Both show that the authors need a table of their own, and a table in the middle.

</details>

**3. Should you save a phone number as a number?**

<details><summary>Show answer</summary>

As text. Nobody calculates with it, and a zero in front would be lost.

</details>

**4. Somebody wants a column `age` in the table of customers. What do you suggest?**

<details><summary>Show answer</summary>

First I ask who needs it. If nobody does, leave it out. If it's needed, save the date of birth and calculate the age. A saved age is wrong after one year at the latest.

</details>

## Key takeaways

At five o'clock on Saturday, eighty people had sat down in a school yard, under ten lamps. Nobody had to stand. Asha's mother had asked for a chair with arms, and there wasn't one. "Write it down," Shyam had said to Neha on the phone. "One row, one kind of thing!"

- Begin with the questions that the system must answer.
- A thing with several facts gets a table. One single fact gets a column. Events are things, too.
- Finish the sentence "One row is one ..." for each table.
- One to many: the key stands on the many side. Many to many: a table in the middle.
- What belongs to the pair, like quantity and agreed price, stands in the middle table.
- Store facts. Calculate the rest.
- Test the model with real questions, before anybody builds on it.

## Next steps

- Practise now, in the browser: [The cake that has no column](#labs/lab-sql-first-model). It takes 30 minutes, and the page checks your tables.
- Go on with the story: [Ch 8 · Normal forms](#sql-normal-forms). One man is in a list thirty times, with three phone numbers, and a van leaves at nine.
- Make double bookings impossible: [Two meetings, one room](#labs/lab-sql-room-booking).
- Change a table while people are using it: [Schema migrations](#db-schema-migrations).
- Read again how a change goes wrong, and how it's repaired: [Ch 6 · Change data safely](#sql-change).

## Sources

- Microsoft Support: [Database design basics](https://support.microsoft.com/en-us/office/database-design-basics-eb2159cf-1e30-401a-8084-bd4f9c9ca1f5)
- PostgreSQL documentation: [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- PostgreSQL documentation: [Identity columns](https://www.postgresql.org/docs/current/ddl-identity-columns.html)
- PostgreSQL documentation: [Numeric types](https://www.postgresql.org/docs/current/datatype-numeric.html)
- PostgreSQL documentation: [Character types](https://www.postgresql.org/docs/current/datatype-character.html)
- PostgreSQL documentation: [Date and time types](https://www.postgresql.org/docs/current/datatype-datetime.html)
- Microsoft Learn: [Primary and foreign key constraints](https://learn.microsoft.com/en-us/sql/relational-databases/tables/primary-and-foreign-key-constraints)
- Microsoft Learn: [IDENTITY](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-table-transact-sql-identity-property)
