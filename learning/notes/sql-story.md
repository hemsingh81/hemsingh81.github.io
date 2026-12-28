---
title: Start here · Three shops and ten questions
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: The map of the track. Meet the people of three small tailor shops, see the ten questions that they ask in the wedding season, write one tiny query, and choose the chapter that helps you today.
---

Pankaj has run a tailor's shop at a railway station for eleven years. He can sew a button in the dark. But last week, a list said something about him, and he couldn't read how it was made. "I never want that again," he says. "Teach me to ask the questions myself."

This page is his first evening. After it, you know what the ten chapters are about, and which one you need first.

## Learning objectives

After reading this page, you'll be able to:

- Say what SQL is for, and what data modelling is for.
- Read a small query aloud, as a normal sentence.
- Name three habits that protect you from a wrong answer.
- Find the chapter for the problem that you have today.
- Plan your practice, with one lab for each chapter.

## In short

**SQL** is the language in which you ask a database a question. **Data modelling** is the work before that: you decide which tables there are, and what one row means. If the tables are good, the questions are easy.

This track teaches both, from zero. It has ten chapters:

- Chapters 1 to 5: ask questions.
- Chapter 6: change data, without doing harm.
- Chapters 7 to 10: design your own tables.

Each chapter begins with a person who needs an answer, and not with a command. Nearly always, the first answer is wrong. And the database says nothing about it.

The shops and the people are invented. But every query in the chapters ran on a real database.

## Words you need

| Word | Simple meaning |
|---|---|
| Database | A program that keeps data safe and answers questions about it |
| Table | A list in which every line has the same fields |
| Row | One line of a table, for example one order |
| Column | One field that every row has, for example the price |
| Query | A question to the database, written in SQL |
| Data model | The plan of the tables: which ones there are, and how they are linked |
| Lab | An exercise in your browser, which checks your answer |

## Wednesday, nine in the evening: a notebook with ten pages

The shop at Station is closed. The iron is still warm. Neha sits on the counter, because her train goes at twenty to ten. Pankaj sweeps up the threads. He sweeps the same corner for the third time.

> **Pankaj:** "Is it hard, what you do there?"
>
> **Neha:** "Three weeks ago, I couldn't do most of it."

She takes a notebook out of her bag. It has a blue thread as a bookmark. Pankaj wipes his hands and opens it. He expects strange signs and brackets. But on the first page stands one sentence:

*Friday, ten past six. Where is Geeta's wedding dress?*

He turns the page. *Monday. Who has a garment made from the red silk?* He turns another one. *Tuesday. What does each shop bring in?*

> **Pankaj:** "But these aren't computer things. These are our questions!"
>
> **Neha:** "Yes. The SQL is on the back. It always comes second."

He turns more pages. At the fifth one, he stops. *Thursday, half past six. Who took 500 rupees out of the box?* He knows that evening. He was there.

> **Pankaj:** "Who took them?"
>
> **Neha:** "That's chapter five. You can't begin there."

Pankaj looks at the clock above the door. He has forty minutes. "Then where do I begin?"

## Three shops, and the people in them

The company is called **Silai Ghar**, which means "sewing house". It has three tailor shops. Old Market is the oldest one. Lake Road has the most work. Station is the smallest one, between two platforms.

The story takes eleven days, from a Friday in November to a Monday. It's the wedding season, so everything is urgent. You'll meet these people again and again:

| Person | Job | The question this person asks |
|---|---|---|
| **Kavya** | Stands at the counter in Old Market | "What do I tell the customer?" |
| **Neha** | Junior developer, new in the company | "Why does the list say that?" |
| **Nisha** | Looks after the data | "What is one row?" |
| **Sunita** | Owns the three shops | "What does that mean for us?" |
| **Pankaj** | Runs the shop at Station | "Have you asked the person, too?" |
| **Ashok** | Does the books | "Does it fit the cash book?" |

Then there are the customers. Geeta is waiting for a wedding dress. Raju is waiting for a blue kurta. Shyam rents out tents and chairs, and has his whole business in one notebook.

Read the last column of the table again. No question in it is about a computer. That's normal. The people who need your answer don't care how you got it. They want to know if they can trust it.

## Your first question, in five lines

> **Neha:** "What do you ask yourself every morning, when you open the door?"
>
> **Pankaj:** "Which garments are ready. So that I can put them at the front."

Neha opens her practice table. It has twelve old orders from all three shops. Then she writes down his question:

```sql
SELECT garment, customer
FROM orders
WHERE shop = 'Station'
  AND status = 'ready'
ORDER BY customer;
```

And the database answers:

| garment | customer |
|---|---|
| Blouse | Asha |
| Shirt | Shyam |

Pankaj reads it aloud, slowly, line by line: "Show me the garment and the customer. From the orders. Where the shop is Station, and the status is ready. In the order of the names."

> **Pankaj:** "That's just a sentence."

It is. That's the good news about SQL. You say *what* you want, and the database finds out *how* to get it. You don't need to understand each word tonight. Chapter 1 explains them, one after the other.

The bad news is small, and it comes in the same chapter. The database answers exactly what you wrote. It never says: "Did you mean something else?"

## Ask a question, or build the table?

Two different skills hide in this track. Many courses teach only the first one.

| | Ask a question (SQL) | Design the tables (data modelling) |
|---|---|---|
| You begin with | A table that is there already | A person who tells you about their work |
| You need | A clear question | Patience, and many questions |
| A typical mistake | One row is missing in the answer | One man has three phone numbers |
| When do you notice it? | Today, if you check | In half a year |
| Chapters | 1 to 6 | 7 to 10 |

**Think of it like this:** a query is like taking a spool of thread from a shelf. It takes a second, if somebody has thought about the shelf before. If all the threads lie in one big box, even a simple wish takes an hour.

So why does the track begin with questions? Because a good shelf is built by somebody who has searched for a thread in the wrong one. After six chapters, you know which questions people ask. Then you can build tables that answer them.

> **The fact that decides:** do you work with tables that other people have made? Then chapters 1 to 6 help you at once. Do you start something new? Then don't stop before chapter 7.

## The map of the ten chapters

> **Neha:** "You don't have to learn this picture. Just look what comes before what."

She draws it on the back of a paper pattern. An arrow means: you need this one first.

```mermaid
flowchart TB
  A["One table<br/>Ch 1"] --> B["Two tables<br/>Ch 2"]
  B --> C["Groups and sums<br/>Ch 3"]
  C --> D["Queries inside queries<br/>Ch 4"]
  D --> E["Windows<br/>Ch 5"]
  B --> F["Change data<br/>Ch 6"]
  F --> G["Story to tables<br/>Ch 7"]
  G --> H["Normal forms<br/>Ch 8"]
  H --> I["Keep the history<br/>Ch 9"]
  I --> J["Star schema<br/>Ch 10"]
  C --> J
```

- Everything goes through chapter 2. If joins aren't clear to you, all the other chapters are hard. So take your time there.
- After chapter 2, there are two ways. On one side, you learn to ask harder questions. On the other side, you change data, and then you build your own tables.
- Chapter 10 comes last, because it uses nearly everything: sums, history and good tables.

Pankaj puts his finger on chapter 5. Then he follows the arrows back up, with his lips moving. Four boxes. "All right," he says. "First the dress."

## Ten questions from eleven days

These are the ten pages of the notebook. Read the middle column. If you think "I know that problem", you've found your chapter:

| Chapter | The question, and what goes wrong | After it, you can |
|---|---|---|
| **1** · [Ask one table a question](#sql-select) | Geeta gets married tomorrow. The computer says that she has her dress already | Ask for exactly the rows you need |
| **2** · [Join two tables](#sql-joins) | The red silk loses its colour in water, and it will rain at five. Who must be called? | Put names and orders side by side |
| **3** · [Groups and sums](#sql-grouping) | One shop may have to close by six. All three sums on the list are wrong | Add up, and prove the sum |
| **4** · [Queries inside queries](#sql-subqueries) | Who doesn't know yet that the street closes? "Nobody," says the list. Then Babu calls | Test an empty answer |
| **5** · [Window functions](#sql-windows) | 500 rupees are gone for forty minutes, says a list. A key lies on the counter | Write a list line by line, with a running total |
| **6** · [Change data safely](#sql-change) | Two dates should move. The database answers: 16 | Try a change before it counts |
| **7** · [From a story to tables](#sql-modelling) | "Asha, chairs, as last time." The truck leaves at two. How many chairs? | Turn a talk into tables |
| **8** · [Normal forms](#sql-normal-forms) | One man has three phone numbers, and the van leaves at nine | Keep each fact in one place |
| **9** · [Keep the history](#sql-history) | August doesn't fit: 1,050 rupees are missing. Kavya was at the counter | Find the value of any day |
| **10** · [The star schema](#sql-star) | The bank wants a whole year on one sheet, and two people get two totals | Build tables for reports |

The chapters are one long story. But each one stands on its own, too. If you begin in the middle, you only miss a few old jokes.

## The mistake that makes no noise

Pankaj reads all ten pages. Then he goes back to the beginning, as if he had lost something.

> **Pankaj:** "In all these stories, was the computer broken?"
>
> **Neha:** "Never. Not once."

That's the thread through the whole track. When you write a wrong word, the database reports an error, and you repair it. That's easy. The dangerous mistake looks like an answer: a list with one person missing, a sum that's a bit too high, an empty list that calms everybody down.

Three habits protect you. You'll meet them in every chapter:

1. **Say the question aloud, before you write it.** "Which orders are due today?" and "Who is waiting for something?" sound nearly the same. They give different lists.
2. **Know one thing before you look.** How many rows do you expect? Which person must be on the list? Without that, every answer looks right.
3. **Ask a person before you act.** A list doesn't know that somebody was at lunch. The person does.

> **Pankaj:** "I do number two every day. I count the box, and then I look into the book."
>
> **Neha:** "I know. That's why it was worth looking again."

## Do I still need this if a tool writes SQL?

Today, an AI tool can write a query for you. You type a sentence, and it gives you SQL. That's a real help, and you can use it while you learn. So is this track a waste of time?

Think about the notebook. The tool can write the *back* of the page. But three things stay with you:

- **The question.** The tool doesn't know that Geeta's dress has no date, or that a street closes at six.
- **The check.** The query runs, and there's no error. Is it right? Only somebody who can read it can say.
- **The responsibility.** If a list says that money is missing, a person will be blamed, and not the tool.

A good way to learn with such a tool: first write your own query. Then ask the tool, and compare. If the two answers differ, find out why. You often learn the most from that.

> **Limit:** don't paste real customer data into a tool unless your company allows it. For practice, invented rows are just as good.

## Where should you begin?

It's twenty past nine. "All ten?" asks Pankaj. "In which order?" Choose the line that fits you:

| Your situation | Read in this order |
|---|---|
| You've never seen a database | [1](#sql-select), [2](#sql-joins), [3](#sql-grouping), and then one after the other |
| You write queries, but the numbers are sometimes strange | [2](#sql-joins), [3](#sql-grouping), [4](#sql-subqueries) |
| You must change real data this week | [6](#sql-change), before you touch anything |
| You start a new app | [6](#sql-change), [7](#sql-modelling), [8](#sql-normal-forms), [9](#sql-history) |
| You build reports | [3](#sql-grouping), [5](#sql-windows), [10](#sql-star) |
| You have an interview soon | [2](#sql-joins), [3](#sql-grouping), [5](#sql-windows), [8](#sql-normal-forms). Read the interview corner of each |

Each chapter is cut into seven to ten lessons, and most of them take 10 to 15 minutes. All ten chapters have 80 lessons. So with one lesson a day, you need less than three months. Pankaj wants to do his in the morning, before the first train.

## Practise: ten small labs

You can't learn sewing from a book. It's the same with SQL. So each chapter has a lab, and each lab has a little story of its own. Everything runs in your browser. You don't have to install anything, and you can't break anything.

| After chapter | Lab | Minutes |
|---|---|---|
| 1 | [Tonight's list has forgotten two people](#labs/lab-sql-first-questions) | 20 |
| 2 | [Five calls, but only three people](#labs/lab-sql-first-join) | 20 |
| 3 | [The tailor with an order that didn't exist](#labs/lab-sql-first-groups) | 20 |
| 4 | [Nobody is missing, says the list](#labs/lab-sql-first-subquery) | 20 |
| 5 | [Lata turns her bag inside out](#labs/lab-sql-first-window) | 20 |
| 6 | [Every child has a birthday today](#labs/lab-sql-first-change) | 25 |
| 7 | [The cake that has no column](#labs/lab-sql-first-model) | 30 |
| 8 | [The teacher with two phone numbers](#labs/lab-sql-first-split) | 30 |
| 9 | [The bus ticket from March](#labs/lab-sql-first-history) | 30 |
| 10 | [One sheet for the swimming pool](#labs/lab-sql-first-star) | 40 |

Do the lab on the day after the chapter, and not at once. When you have to remember something, it stays longer. If you get stuck, read only the topic that you need, and try again.

The labs and the chapters use **PostgreSQL**, a free database. Do you work with Azure SQL or SQL Server? Nearly everything is the same there. Each chapter has a short part that shows the differences.

## What these chapters leave out

These ten chapters make you good at right answers. They don't make you good at *fast* answers. With twelve orders, every query is fast. With a hundred million rows, that changes. When you get there, go on here:

| Your next question | Where to go |
|---|---|
| Why is my query so slow? | [Indexing mastery](#db-indexing) and [execution plans](#db-execution-plans) |
| What happens when two people change the same row? | [Concurrency](#db-concurrency) |
| How does a program use my tables? | [EF Core](#net-efcore) |
| How does data get from many systems into one place? | [ELT and the medallion layers](#de-elt-medallion) |

Don't begin there. A fast wrong answer is still wrong. It's only wrong sooner.

## Page eleven

It's half past nine. Far away, a train whistles. Neha puts on her coat, but Pankaj doesn't give the notebook back. He has turned to page eleven. It's empty.

> **Pankaj:** "May I?"

He takes the pencil from behind his ear and writes, slowly and very neatly: *Who hasn't been here for a year, and why?*

> **Neha:** "The first half, the database can tell you. After chapter four."
>
> **Pankaj:** "And the second half?"
>
> **Neha:** "For that, you'll have to call them."

Now it's your turn. Take a real question from your work or your home, and write your own page eleven:

```text
MY PAGE ELEVEN
The question, in one sentence:
Who needs the answer, and by when:
What will this person do with it:
One thing I know already, to check the answer:
Which chapter could help me:
```

A question about a small thing is fine. For example: "Which books have I lent to friends, and who still has them?" Keep the page. After each chapter, look at it again, and try to write a bit more of its back.

## Check your understanding

**1. What's the difference between SQL and data modelling?**

<details><summary>Show answer</summary>

With SQL, you ask questions to tables that are there already. With data modelling, you decide which tables there are, and what one row means. Good tables make the questions easy.

</details>

**2. A query runs without an error. What do you know now?**

<details><summary>Show answer</summary>

Only that the database understood your sentence. You don't know yet if it was the right question, or if a row is missing. So compare the answer with something that you know from somewhere else.

</details>

**3. You want to understand window functions, but joins aren't clear to you. Where do you begin?**

<details><summary>Show answer</summary>

With chapter 2. On the map, every way goes through it. Then come chapters 3 and 4, and after that the windows in chapter 5.

</details>

## Key takeaways

The train is there. Neha jumps in, and the door closes behind her. Only then does she notice that her bag is so light. On the platform stands Pankaj, and waves with the notebook.

- First the question, then the SQL. It stands on the back of the page.
- A query is a sentence. Read it aloud.
- The dangerous mistake makes no noise. It looks like an answer.
- Say the question, know one thing before you look, and ask a person before you act.
- Everything goes through chapter 2.
- Good tables come from good questions. That's why modelling comes second.

## Next steps

- Begin with the dress: [Ch 1 · Ask one table a question](#sql-select). It's Friday, ten past six, and the wedding is tomorrow.
- Do you know SQL already? Try the labs of [chapter 3](#labs/lab-sql-first-groups) and [chapter 4](#labs/lab-sql-first-subquery). If both are easy, begin with [chapter 5](#sql-windows).
- Have you forgotten how something is written? Look at [the cheat sheet](#sql-cheatsheet).

## Sources

- PostgreSQL documentation: [The SQL language, a tutorial](https://www.postgresql.org/docs/current/tutorial-sql.html)
- Microsoft Learn: [Transact-SQL reference](https://learn.microsoft.com/en-us/sql/t-sql/language-reference)
