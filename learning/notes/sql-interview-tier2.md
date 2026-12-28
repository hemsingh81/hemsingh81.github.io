---
title: Interview bank · Tier 2, changing data, designing tables, history and the star
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Eighteen more SQL questions for your first job with data. Safe changes, a payment that arrives twice, tables for a real problem, keys, rules and types, one fact in one place, prices that change, and the star schema. Each one has a good answer, a weak answer and a follow-up, and every query ran on a real database.
---

Yesterday, Rohan answered questions about tables. Today, he must build one. But there's already somebody in the waiting room, and she isn't here for a job. She's here for her sleeves, for the third time.

After this page, you can answer the questions that come after "Write a query". How do you change data without fear? And how do you begin when somebody says: "Design a table"?

## Learning objectives

After reading this page, you'll be able to:

- Say how you change real data, and what you do when it goes wrong.
- Begin a design question with a question, and not with `CREATE TABLE`.
- Explain keys, rules, types and normal forms on one small example.
- Answer the usual questions about changing prices and the star schema.

## In short

This is part 2 of the SQL interview bank: **Q19 to Q36**. It covers chapters 6 to 10. If you want to practise filters, joins, groups and windows first, take [part 1](#sql-interview-tier1).

In part 1, there was mostly one right number. Here, there often isn't one right answer. "Design a table for fittings" has ten good solutions. So the other side listens for something else:

- Do you ask what the table is for, before you build it?
- Can you say in one sentence what **one row** is?
- Do you see how a wrong row could get in?

The examples use the orders and payments that you know, and one new table: the fittings. A *fitting* is the moment when a customer tries on a garment that isn't finished yet.

## Wednesday, ten o'clock: somebody is sitting there already

Rohan is ten minutes early. There's only one bench in the shop at Old Market, and a woman is sitting on it, with a big bag.

> **Rohan:** "Are you here for the job, too?"
>
> **Usha:** "I'm here for my sleeves."

Then the door opens. Neha has the list. Nisha has a cup of tea with honey, and still no voice. Of her yellow slips, only four are left. "We need to be careful with them," says Neha.

They begin with the easy part. At least, it looks like the easy part.

## What counts when you build something

On the back of yesterday's list, Nisha has written four new lines. She pushes it over to Neha before the first question.

| Nisha's line | What it sounds like |
|---|---|
| *Does he ask for a real case?* | "Can you tell me about the last time it went wrong?" |
| *Does he say what one row is?* | "One row is one fitting, and not one customer." |
| *Does he give it rules?* | "A fitting without an order must be impossible." |
| *Does he try to break it?* | "What if two people come for the same tailor at ten?" |

That's also your way through every design question:

```mermaid
flowchart TB
  A["Ask for a real case"] --> B["Say what one row is"]
  B --> C["Give it rules"]
  C --> D["Try to break it"]
```

Most candidates begin at the third step. They write columns, and they write fast. But if you don't know what one row is, you can't know which columns belong to it.

> **Practise it like this:** take something from your day, for example the dentist, the bus or the gym. Say aloud what one row is. Then find one real case that doesn't fit.

## Group 1: Change it safely

These questions belong to chapter 6, [Change data safely](#sql-change). Everybody can write an `UPDATE`. The interviewer wants to hear what comes before it, and what comes after.

### Q19. Two customers have collected their garments. You must correct the status in the real database. Tell me each step.

> **The idea:** Know the number before you change anything. Then compare.

**A good answer:** "First I look. I write a `SELECT` with the same condition, and I see the two orders, 105 and 112. So I expect the number two. Then I write `BEGIN`, so that the change is only a trial. I run the `UPDATE`, and I read what the database reports. If it says two, I look at the rows once more, and I write `COMMIT`. If it says any other number, I write `ROLLBACK`, and I think again. I also put the old status into the condition. If somebody else has changed an order in the meantime, I don't write over it. Then the number is smaller, and I notice it."

```sql
BEGIN;

UPDATE orders
SET status = 'collected'
WHERE id IN (105, 112)
  AND status = 'ready'
RETURNING id, garment, status;

-- Two rows? COMMIT;  Any other number? ROLLBACK;
```

| id | garment | status |
|---|---|---|
| 105 | Suit | collected |
| 112 | Kurta | collected |

`RETURNING` is PostgreSQL. On Azure SQL, `OUTPUT` does the same job, and a transaction begins with `BEGIN TRANSACTION`.

**Weak answer:** "I write the `UPDATE` carefully, and I always check the `WHERE`." (Everybody does that, until one evening they don't.)

**Interviewer follow-up:** *You've typed BEGIN, and then you go to lunch. What happens?*

**Answer:** "My two rows stay locked. Whoever wants to change them has to wait for me. In PostgreSQL and in Azure SQL Database, other people can still read the old values. On a SQL Server with its normal settings, even readers wait. So I prepare everything first, and I keep the transaction short."

### Q20. You expected two changed rows. The database says UPDATE 12. What do you do now?

> **The idea:** The first question is: is it saved already?

> **Scenario:** The table has twelve orders. The whole condition was missing.

**A good answer:** "First I stop, and I type nothing. Then I ask one question: is the transaction still open? If yes, I write `ROLLBACK`, and nothing has happened. If it's saved, I tell my team at once, because other people are working with wrong data right now. I don't try to guess the old values. I restore a copy *beside* the real database, if possible from the minute before my mistake. Azure SQL can do that. PostgreSQL can, too, if somebody has set it up. If not, I take the last backup. I compare the two, and I bring back only the status, and only for the orders that I damaged. Orders that changed after the copy need another source, such as a receipt or a message. When it's repaired, I write down what happened, and what we'll do differently."

**Weak answer:** "I'd set the ten orders back by hand." (Back to what? Nobody has written it down.)

**Interviewer follow-up:** *Why don't you restore the backup over the real database? That's faster.*

**Answer:** "Because everything that came after the backup would be gone: new orders, new payments. I'd repair one column, and I'd lose all the newer work. So I open the copy beside it, and take only what I need."

### Q21. A program sends a payment. The network breaks, so it sends the payment again. How do you stop the second one?

> **The idea:** Give the payment a number before the first try. The database refuses the same number twice.

**A good answer:** "The program can't know if the first try has worked. So it's right to try again, and my table must be ready for it. The sender gives each payment its own number, *before* the first try, and uses the same number for each new try. This number is the key of my table. The first try adds a row. The second one finds the number there, and nothing happens. Then I can run it five times, and the result is the same as after one time. That's called idempotent. I wouldn't compare the order and the amount. A customer can really pay 200 rupees twice on one day."

```sql
CREATE TABLE received_payments (
  payment_key text PRIMARY KEY,
  order_id    int  NOT NULL REFERENCES orders (id),
  amount      int  NOT NULL CHECK (amount > 0)
);

INSERT INTO received_payments (payment_key, order_id, amount)
VALUES ('p-7001', 103, 200)
ON CONFLICT (payment_key) DO NOTHING;
```

| The same `INSERT` | The database says | Rows in the table |
|---|---|---|
| First try | `INSERT 0 1` | 1 |
| Second try | `INSERT 0 0` | 1 |

**Weak answer:** "First I look if the payment is there, and then I add it." (Two tries at the same moment both look, both see nothing, and both add.)

**Interviewer follow-up:** *And if your database has no ON CONFLICT, like SQL Server?*

**Answer:** "The key does the real work. It refuses the second row with an error. My program catches exactly this error, and says 'that one is done already'. All other errors stay errors."

### Q22. A customer cancels an order. Do you delete the row?

> **The idea:** If it really happened, keep it. Delete only what never happened.

**A good answer:** "No, I set the status to 'cancelled'. The order was real, and there may be a payment for it that we have to give back. If I delete the order, nobody knows what the money was for. If there's a payment, the foreign key stops me, and it's right. But marking has a price, too. From now on, each report has to think of the cancelled orders. So I make a view that shows only the active ones, and people use that. I do delete an order that somebody has typed in twice. It never happened."

**Weak answer:** "I'd delete the payments first, then it works." (Yes, it works. And 500 rupees have disappeared from the books.)

**Interviewer follow-up:** *A person asks you to remove all their personal data. Is a mark enough?*

**Answer:** "Probably not, but I don't decide that alone. I ask the person who's responsible for data protection. Often, there are two parts: the name and the phone number must go, and the bill must stay for some years. A good design keeps these two apart."

## Group 2: Build a table

Now Nisha takes the first of her four slips. She writes one line, and puts it in front of Rohan. *Build us a table for the fittings.*

Rohan reads it. He looks at his pen. Then he stands up, says "One moment, please", and walks out of the room.

> **Neha:** "Was that too hard? Has he gone home?"

Nisha listens. She lifts one finger. *Wait.* For that, she doesn't need a slip.

These questions belong to chapter 7, [From a story to tables](#sql-modelling).

### Q23. "Build us a table for the fittings." What is the first thing that you do?

> **The idea:** Ask somebody to whom it has really happened.

> **Scenario:** Through the open door, they hear Usha. "On Monday, I came here. My kurta was in Station. On Tuesday, I went to Station. They'd sent it here. Now I'm here, and it's in Station again. Nobody knew which tailor had it. My kurta has seen more of this town than I have!"

**A good answer:** "I look for a real case, and I ask what went wrong. There's a customer outside, so I asked her. The order belongs to Station, but she wants to try it on in Old Market, because she lives here. Nobody had written that down. So each fitting needs its own shop. I'd never have thought of that at this desk. Then I ask you what the table must answer. Who comes today? What must be here by ten? How often has somebody been here already? And then I say what one row is: one row is one fitting of one order, at one time, in one shop."

| What Usha said | What the table needs |
|---|---|
| "I wanted to try it on here." | The shop of the fitting, not only the shop of the order |
| "It's the third time." | One order can have several fittings |
| "Nobody knew which tailor had it." | The tailor, and the time |
| "They asked me again what's wrong with the sleeves." | The result of each fitting |

**Weak answer:** "A table with `id`, `name`, `date` and `comment`." (Finished in ten seconds. And tomorrow, the kurta is in the wrong shop again.)

**Interviewer follow-up:** *And if no customer is sitting outside?*

**Answer:** "Then I ask the person who does the work today, and I ask to see their notebook. People often write small notes at the side of the page. Mostly, these notes are the column that's missing. If I can't ask anybody, I say my assumptions aloud, so that you can stop me."

### Q24. How does a fitting belong to an order, to a customer and to a tailor? Where do the keys go?

> **The idea:** Ask each link in both directions. Then the place of the key is clear.

**A good answer:** "I ask twice for each link. Can one order have many fittings? Yes, Usha has three. Can one fitting be for many orders? No, because a fitting is for one garment. So it's one to many, and the key stands on the many side: `order_id` goes into the fittings. It's the same with the tailor. And the customer? I leave the customer out. The order knows its customer already. If I save it here, too, the two can disagree one day. I don't need it, because a join brings it to me."

```sql
SELECT f.starts_at::date AS day, f.shop AS fitting_in,
       o.shop AS order_from, c.name, o.garment
FROM fittings f
JOIN orders o    ON o.id = f.order_id
JOIN customers c ON c.id = o.customer_id
WHERE f.order_id = 103
ORDER BY f.starts_at;
```

| day | fitting_in | order_from | name | garment |
|---|---|---|---|---|
| 2026-11-30 | Old Market | Station | Usha | Kurta |
| 2026-12-01 | Station | Station | Usha | Kurta |
| 2026-12-02 | Old Market | Station | Usha | Kurta |

**Weak answer:** "I'd put `fitting_1`, `fitting_2` and `fitting_3` into the orders." (Usha is lucky that she didn't come a fourth time.)

**Interviewer follow-up:** *From January on, two tailors can work on one fitting. What changes?*

**Answer:** "Then both directions say 'many'. Neither side can hold the link any more. I take `tailor_id` out of the fittings, and I make a table in the middle: one row for each pair of fitting and tailor. The two numbers together are the key, so nobody can be there twice."

### Q25. Every customer has a phone number, and no two are the same. Why don't you take it as the key?

> **The idea:** A key must never change. Facts from real life do.

**A good answer:** "Because it's true today, and not for ever. People get a new number, and then I'd have to change it in each order that uses it. A mother and a daughter share one phone. Somebody doesn't want to give a number at all. A key must be there, it must be unique, and it should never change. So I take a number without a meaning, which the database makes. It's called a surrogate key. The name is even worse. We have two customers called Raju. But a number without a meaning has a weakness: it doesn't stop me from adding the same person twice."

**Weak answer:** "Because numbers are faster than text." (Sometimes that's true. But it isn't the reason why it breaks.)

**Interviewer follow-up:** *So how do you stop the same person from being there twice?*

**Answer:** "If a value must really be unique, I add a `UNIQUE` rule beside the key. For bills or email logins, that works. For phone numbers in a family, it doesn't. There, the screen searches first and shows: 'We know this number already. Is it one of these people?' A person decides that, not the database."

### Q26. Your program checks every input. Why do you put rules into the database as well?

> **The idea:** There are many ways into a table. The rule must stand where all of them meet.

**A good answer:** "Because my program won't be the only one. There's an import at night, a second program next year, and somebody who repairs something by hand. The table is the only place where all of them pass. So the simple rules stand there. An order must exist. A fitting must have a time. The same tailor can't start two fittings at the same moment. The program checks, too, because it can say it in a friendly way, next to the right field. But the database checks last."

```sql
CREATE TABLE fittings (
  id        int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id  int         NOT NULL REFERENCES orders (id),
  tailor_id int         NOT NULL REFERENCES tailors (id),
  shop      text        NOT NULL,
  starts_at timestamptz NOT NULL,
  result    text,
  UNIQUE (tailor_id, starts_at)
);
```

And then you try to break it:

| You try to add | The database answers |
|---|---|
| A fitting for order 999 | `violates foreign key constraint "fittings_order_id_fkey"` |
| A fitting without a time | `null value in column "starts_at" ... violates not-null constraint` |
| A second one for the same tailor at ten | `duplicate key value violates unique constraint "fittings_tailor_id_starts_at_key"` |

Only `result` may be empty. Before the fitting, nobody can know it.

**Weak answer:** "The rules make it slow, so I leave them out." (Checking costs a little. Looking for wrong rows costs days.)

**Interviewer follow-up:** *One fitting takes half an hour. Does your UNIQUE rule stop a second one at 10:15?*

**Answer:** "No. For the rule, 10:00 and 10:15 are just two different values. I'd need a rule for periods that overlap. PostgreSQL has an exclusion constraint for that. Azure SQL has no such rule, so there I check it in the transaction that saves the fitting, with a lock. Or we agree on fixed times, only full and half hours, with a `CHECK`. Then the simple rule is enough. I'd ask the tailors which one fits their day."

### Q27. Which types do you take for a price, a phone number and the time of a fitting?

> **The idea:** Ask what you want to do with the value. Not what it looks like.

**A good answer:** "For a price, I need exact numbers. So I take `numeric(10,2)`, or whole numbers if there are no paise. Never a floating-point type, because it can't store 0.1 exactly. A phone number looks like a number, but nobody adds up phone numbers. So it's text. Otherwise, a zero or a plus sign in front is lost. The time of a fitting is a moment. In PostgreSQL, I take `timestamptz`. It stores the exact moment, and shows it in the time zone of the connection. And I never save a date as text."

```sql
SELECT 0.1::double precision + 0.2::double precision AS floating,
       0.1::numeric + 0.2::numeric                   AS exact;
```

| floating | exact |
|---|---|
| 0.30000000000000004 | 0.3 |

On Azure SQL, the exact type is called `decimal`. For a moment, there's `datetimeoffset`. It works a little differently: it also keeps the time zone offset that you saved.

**Weak answer:** "I take text for everything. Then nothing can go wrong." (Then everything can get in: "tomorrow", "about 900", "ask Kavya".)

**Interviewer follow-up:** *What happens if a date is saved as text, like '2.12.2026'?*

**Answer:** "It sorts like words, letter by letter. So '10.12.2026' comes before '2.12.2026', because 1 comes before 2. I can't calculate the days between them, and '31.02.2026' is accepted. With the type `date`, all three problems are gone."

## Group 3: Each fact once

Rohan is back at the table. He has drawn four boxes, and one of them has a coffee stain. Nisha writes on the second slip, looks at it, and turns it over. Two are left.

These questions belong to chapter 8, [Normal forms](#sql-normal-forms).

### Q28. Somebody shows you this list. What's wrong with it, and how do you see it?

> **The idea:** Ask for each column: who decides this value?

> **Scenario:** One row is one fitting. The key is the order together with the number of its fitting.

| order_id | fitting_no | garment | starts_at | tailor | tailor_phone |
|---|---|---|---|---|---|
| 103 | 1 | Kurta | 30 Nov, 10:00 | T2 | 5520 |
| 103 | 2 | Kurta | 1 Dec, 16:00 | T1 | 5511 |
| 107 | 1 | Kurta | 1 Dec, 16:30 | T1 | 5511 |

**A good answer:** "I first say the key: order and fitting number together. Then I go from column to column and ask who decides it. The time and the tailor need both parts of the key, so they're fine. The garment needs only the order. It's the same for all fittings of 103. That breaks the second normal form, so the garment belongs to the orders. The phone number hangs on the key only through the tailor: the key decides the tailor, and the tailor decides the number. That breaks the third normal form, so the tailors get their own table. You can also see it without the names of the forms. 5511 is there twice. If T1 gets a new number, somebody will change only one of them."

**Weak answer:** "Some values are there twice, so it's wrong." (T1 is also there twice, and that's right. He has two fittings.)

**Interviewer follow-up:** *Is such a wide list always wrong?*

**Answer:** "No. As a report, it's exactly what people want to see. It's only a bad place to *keep* the facts. So I store them apart, and I put them together with a join or a view."

### Q29. A colleague wants to save the paid sum in each order, because the screen gets faster. What do you say?

> **The idea:** A copy needs somebody who keeps it right.

**A good answer:** "I'd ask how slow it is, and if an index on the payments has been tried. For a few thousand orders, adding up is quick. If we really need the copy, that's all right, but then we decide three things. Which one is the original? The payments. Who changes the copy? The same transaction that saves the payment, or the database itself. And who notices when they disagree? A small query, each night. It shows every order whose sum isn't the same as its payments."

```sql
SELECT o.id, o.paid_total,
       COALESCE(SUM(p.amount), 0) AS really_paid
FROM orders o
LEFT JOIN payments p ON p.order_id = o.id
GROUP BY o.id, o.paid_total
HAVING o.paid_total <> COALESCE(SUM(p.amount), 0);
```

| id | paid_total | really_paid |
|---|---|---|
| 102 | 650 | 500 |

Here, somebody has written "650, paid" into the order of Lata. But only 500 rupees have come in.

**Weak answer:** "Never. That's against the third normal form." (It's a second copy of a fact, that's true. But a copy can be worth it, if somebody keeps it right.)

**Interviewer follow-up:** *Which of the two do you believe, 650 or 500?*

**Answer:** "Neither, yet. The payments are the original, so probably 500. But maybe a payment wasn't written down. I look at the cash book, and I ask Kavya. The query only shows me that somebody has to look."

### Q30. You split an old list into clean tables. The database stops with "duplicate key". What does it want to tell you?

> **The idea:** The old list contradicts itself. The new table is the first one to say so.

> **Scenario:** You fill the new table of tailors from the list, with `SELECT DISTINCT tailor, tailor_phone`. The name of each tailor may be there only once.

**A good answer:** "It tells me that one tailor stands in the old list with two different phone numbers. For `DISTINCT`, these are two different rows. So the clean table gets the same tailor twice, and it refuses. That's good news. The mistake is old, and now somebody has found it. I look for the tailors with more than one number. Then I ask a person which one is right. I correct the old list, and I try again. What I don't do is remove the rule, or take just any of the numbers with `MAX`. Then the message is gone, and the mistake moves into the new table."

```sql
SELECT tailor, COUNT(DISTINCT tailor_phone) AS numbers
FROM old_list
GROUP BY tailor
HAVING COUNT(DISTINCT tailor_phone) > 1;
```

| tailor | numbers |
|---|---|
| T1 | 2 |

**Weak answer:** "Then I take out the `UNIQUE` rule for the import." (Many people do. It's the reason why old mistakes live so long.)

**Interviewer follow-up:** *How do you prove that nothing was lost?*

**Answer:** "I join the new tables back to the old list. Then I compare both with a command that I learned yesterday: `EXCEPT`, in both directions. Both must be empty. And I count the rows on both sides, because `EXCEPT` doesn't show me if a row is there twice."

Neha looks up from her list. Yesterday, he didn't know this command.

## Group 4: Yesterday's truth

The telephone rings in the shop. "Is the kurta on its way?" they hear Kavya say. "No, *to* us. Not *from* us."

These questions belong to chapter 9, [Keep the history](#sql-history).

### Q31. What did a kurta cost on 1 October? Your query gives two prices, 850 and 900. Where is the mistake?

> **The idea:** The first day belongs to the period. The end doesn't.

> **Scenario:** The price 850 is saved with `valid_to` 1 October, and the price 900 with `valid_from` 1 October. The query uses `BETWEEN valid_from AND valid_to`.

**A good answer:** "The table is right, and the query is wrong. `BETWEEN` takes both ends. So 1 October belongs to the old price *and* to the new one. In our table, `valid_to` is the first day on which the price is no longer true. So I ask for 'from this day or earlier' and 'ends later than this day'. Then each day has exactly one price. The answer is 900. This mistake is dangerous in a join. All orders of that one day are counted twice, and all other days look fine."

```sql
SELECT price
FROM prices
WHERE garment_id = 3
  AND valid_from <= DATE '2026-10-01'
  AND (valid_to > DATE '2026-10-01' OR valid_to IS NULL);
```

| price |
|---|
| 900 |

**Weak answer:** "I'd set the end to 30 September, then it fits." (For days, that works. As soon as you save hours, there's a hole between the two rows.)

**Interviewer follow-up:** *And what does the query with BETWEEN say if you ask for today?*

**Answer:** "Nothing at all. The price of today has no end yet, so `valid_to` is empty. A comparison with an empty field is never true. So the one row that everybody needs is missing."

### Q32. A value changes. When do you write over it, and when do you add a new row?

> **The idea:** Will somebody ask what it was before? That decides.

**A good answer:** "I ask who needs the old value. If nobody does, I write over it. In the world of reports, that's called type 1. A typing mistake is the best example: the wrong name was never true. If somebody will ask about the past, I close the old row and add a new one. That's type 2. A price is the best example, because old reports need the old price. And I wouldn't do it for every column. Each history makes the queries longer, and each join needs the day as well."

| What changes | What I do | Why |
|---|---|---|
| "Ushaa" becomes "Usha" | Write over it (type 1) | The old value was a mistake |
| A tailor moves from Station to Lake Road | Close and add (type 2) | The hours of November belong to Station |
| A customer gets a new phone number | Write over it (type 1) | Nobody calls the old one |

**Weak answer:** "Always keep everything. Storage is cheap." (Storage is. The attention of everybody who must think of the date isn't.)

**Interviewer follow-up:** *What's type 3?*

**Answer:** "An extra column for the value before, such as `previous_price`. It's good for a sign that says 'before 900, now 950'. But it remembers only one step."

### Q33. Last week, your report for November said 41,000. Today it says 41,900. Nobody has made a mistake. How is that possible?

> **The idea:** There are two times: when it was true, and when you learned it.

**A good answer:** "Probably something came in late. Say, an order from 24 November that was typed in on 1 December. It happened in November, so it belongs to November. But last week, the table didn't know it yet. So I save two times. One says when it happened, and the other one says when it was entered. With the second one, I can calculate the report again as it was last week, if I leave out everything that was entered later. That works if nobody has written over a row in the meantime. Then I can say: 'Both numbers were right, on the day when we made them.' And I ask Ashok from which day on a month is closed."

**Weak answer:** "The new number is the right one, so I send it again." (And next week, there may be a third one. Then nobody believes any of them.)

**Interviewer follow-up:** *Azure SQL can keep old versions of a table by itself. Does that solve it?*

**Answer:** "It solves one half. A temporal table knows when the *database* was changed, so I can ask what it showed last week. It doesn't know when something was true in the shop. That date I still have to save myself."

## Group 5: The star

Nisha's third slip says only: *Three more.* She holds it up like a referee.

These questions belong to chapter 10, [The star schema](#sql-star).

### Q34. For the report, somebody wants one row for each shop and month. "Nobody asks for more." Do you agree?

> **The idea:** From small rows, you can always build big ones. Never the other way round.

**A good answer:** "For the report on the screen, yes. For the table behind it, no. Before I draw anything, I say what one row is. That's called the grain. If one row is a shop and a month, then next week somebody asks: 'And on Saturdays?' or 'And only the kurtas?' From a month, I can't get back to a Saturday. So I take the smallest thing that we have, one garment on one order. Then month, shop and garment are only different ways to add up. And all rows of one fact table have the same grain. If I put a monthly sum between the single sales, each total is wrong."

**Weak answer:** "Yes, then the table is small and fast." (It's small, fast, and finished on the day when the second question comes.)

**Interviewer follow-up:** *You said "fact table". What's the difference between a fact table and a dimension?*

**Answer:** "A fact table says what happened: one row for each sale, with numbers that I can add up. A dimension says who, where, what and when: the shop, the garment, the day. It holds the words by which I filter and group. In the drawing, the facts are in the middle, and the dimensions stand around them. That's why it's called a star."

### Q35. The report shows the booked fittings for each day of this week. Thursday isn't there at all. Is the report broken?

> **The idea:** What didn't happen has no row. Ask the calendar.

**A good answer:** "The numbers in it are right, but it hides something. The query starts with the fittings, and on Thursday, there's none. So there's nothing to group. The day isn't zero, it's missing. I turn it around. I start with the calendar, which knows every day, and I add the fittings with a `LEFT JOIN`. I count a column of the fittings and not the star. Otherwise, the empty day would give 1. If I want only one shop, that condition goes into `ON`. In `WHERE`, it would throw the empty days out again. At the end I check: five days, five lines."

```sql
SELECT d.day, COUNT(f.id) AS fittings
FROM dim_date d
LEFT JOIN fittings f ON f.starts_at::date = d.day
WHERE d.day BETWEEN DATE '2026-11-30' AND DATE '2026-12-04'
GROUP BY d.day
ORDER BY d.day;
```

| day | fittings |
|---|---|
| 2026-11-30 | 1 |
| 2026-12-01 | 2 |
| 2026-12-02 | 1 |
| 2026-12-03 | 0 |
| 2026-12-04 | 1 |

`starts_at::date` cuts the time off. It uses the time zone of the connection, so that must be the one of the shop. On Azure SQL, you write `CAST(f.starts_at AS date)`, and it uses the offset that's saved in the value.

**Weak answer:** "I'd add Thursday by hand." (And next week, too?)

**Interviewer follow-up:** *Is a zero really better than a missing line?*

**Answer:** "Yes, because a zero is a statement. 'Nobody is booked' is something that I can ask about. A missing line, nobody sees. And if I calculate an average for each day, the missing day makes it too high."

### Q36. Station sells for 64,250 rupees in ten months and pays 2,000 rupees of rent a month. The report says that its rent was 174,000. What has happened?

> **The idea:** Two fact tables were joined directly. So the rent was counted again for each sale.

**A good answer:** "Ten times 2,000 is 20,000. I can calculate that in my head, so I know that the report is wrong, and not the shop. The sales have one row for each garment. The rent has one row for each month. If I join them by shop and month, the one rent stands beside every sale of that month, and it's added each time. I add up each table alone first: one row for each shop. Then I join the two results by the shop. That works because both use the same table of shops. It's the same mistake as with the payments and the orders yesterday, only bigger."

| Way | Sales | Rent | Left over |
|---|---|---|---|
| Joined first, then added up | 64,250 | 174,000 | -109,750 |
| Added up first, then joined | 64,250 | 20,000 | 44,250 |

**Weak answer:** "I'd divide the rent by the number of sales." (It may even fit, for one shop. Nobody will understand it in a month.)

**Interviewer follow-up:** *We have three shops and a few hundred orders a year. Would you build a star for us?*

**Answer:** "Not at once. I'd begin with a few views on the tables that you have. If many people ask, if there are several sources, or if you need the old versions of a shop, then a star is worth the work. I'd rather build it late than build it for nobody."

Nisha puts her pen down. That was number thirty-six.

## "Do you have a question for us?"

This question comes in nearly every interview, and many people say: "No, thank you, everything is clear." It's a wasted minute. You can learn here if you want to work with these people. Rohan thinks for a moment.

> **Rohan:** "What was the last thing that went wrong here? And what did you do on the next day?"

It's quiet. Nisha looks at Neha. Then Neha takes a breath.

> **Neha:** "I did. In my first week, sixteen orders got the same date. I'd forgotten one line. Nisha opened the copy with me, and nobody shouted. On the next day, we wrote a list that everybody uses now."

Here are four questions that tell you a lot:

1. **"What was the last thing that went wrong, and what happened then?"** You hear if people look for the cause, or for somebody to blame.
2. **"What will I do in my first two weeks?"** You hear if somebody has thought about you.
3. **"Who looks at my work before it goes live?"** For a beginner, "nobody" is a warning.
4. **"Which data here do you trust least?"** Everybody has such a table. A good team knows its name.

Ask one or two, and then listen. You don't get points for asking all four.

## Rapid-fire round

Cover the right column with your hand. One breath for each answer. But be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| `UPDATE` without `WHERE`? | Every row changes, and nobody asks you |
| What's a transaction? | Several steps that count as one: all are saved, or none |
| What does ACID stand for, in simple words? | All or nothing, the rules hold, nobody disturbs me, and saved stays saved |
| What takes back a change that isn't saved yet? | `ROLLBACK` |
| `DELETE` or `TRUNCATE`? | `DELETE` can take some rows. `TRUNCATE` always empties the whole table, and a foreign key to this table stops it |
| Primary key or `UNIQUE`? | One primary key for each table, never empty. `UNIQUE` as often as you need, and the field may be empty |
| Can a foreign key be empty? | Yes, unless you write `NOT NULL` |
| Many to many? | A table in the middle, with both keys |
| Money: which type? | `numeric`, or `decimal` on Azure SQL. Never a floating-point type |
| First normal form, in one sentence? | One value in each field |
| Second and third, in one sentence? | Each value depends on the whole key, and on nothing but the key |
| Is an old price on an order a copy? | No. It says what was agreed on that day |
| When may you store a copy? | When you've measured, and when somebody keeps it right |
| `valid_to`: is this day included? | Not in a half-open period. It's the first day of the next row |
| Type 1 or type 2? | Write over it, or keep both versions |
| What's the grain? | What exactly one row stands for |
| A billion facts, and the report is slow? | Keep them, and add a small table with the sums beside them |
| What stands in a fact table? | Numbers to add up, and keys to the dimensions |
| What stands in a dimension? | The words by which you filter and group |
| What's a surrogate key? | A number without a meaning. In a star, each version of a shop gets its own |

## Key takeaways

At twenty to twelve, the door of the shop flies open. It's Pankaj, with a kurta over his arm. He has brought it himself, because he doesn't trust anybody with it any more. Yesterday, he sewed a button on Rohan's shirt. He looks at it first. It's still there.

Usha puts on the kurta, and lifts both arms. The sleeves end where her hands begin.

> **Usha:** "And what about this young man, Rohan? He's the first one who asked me."

Nisha looks at her last yellow slip. Neha already holds out the pen, Rohan's pen from yesterday. But Nisha shakes her head. She drinks the rest of her tea. Then there's a sound like a door that needs oil, and it's one word.

> **Nisha:** "Monday."

She pushes the empty slip and the pen over to Rohan. He understands. He writes: *Monday, 7 December, nine o'clock.* This week, everybody in this shop has learned what happens when nobody writes it down.

Only then does Neha turn over today's second slip. On yesterday's slip, Nisha had written *He came back*. Today's slip says: *He went out.*

- Know the number before you change something, and compare it afterwards.
- A second try must do no harm. Give each payment its own number first.
- Before you build a table, ask somebody to whom it has happened.
- Say what one row is. All columns follow from that.
- Put the rules where every new row must pass them.
- For each value, ask who decides it. Then you know where it lives.
- When it was true and when you learned it are two different times.
- Add up each fact alone, and only then join.

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. For design questions, draw while you speak.
- Practise with somebody who asks back: [SQL in your first job](#mock/mi-sql-start) is a mock interview with five other questions.
- Do it with your hands: [your first model](#labs/lab-sql-first-model), [split a table](#labs/lab-sql-first-split) and [build a small star](#labs/lab-sql-first-star).
- Did a question about joins or sums stop you? Go back to [part 1](#sql-interview-tier1).
- Are these easy for you? Then go on with [indexes, plans and isolation](#db-interview-tier1).

## Sources

- PostgreSQL documentation: [UPDATE, with RETURNING](https://www.postgresql.org/docs/current/sql-update.html)
- PostgreSQL documentation: [INSERT, with ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html)
- PostgreSQL documentation: [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- PostgreSQL documentation: [Numeric types](https://www.postgresql.org/docs/current/datatype-numeric.html)
- PostgreSQL documentation: [Date and time types](https://www.postgresql.org/docs/current/datatype-datetime.html)
- Microsoft Learn: [OUTPUT clause](https://learn.microsoft.com/en-us/sql/t-sql/queries/output-clause-transact-sql)
- Microsoft Learn: [Temporal tables](https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal-tables)
- Microsoft Learn: [Fact tables](https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-fact-tables)
- Microsoft Learn: [Dimension tables](https://learn.microsoft.com/en-us/fabric/data-warehouse/dimensional-modeling-dimension-tables)
