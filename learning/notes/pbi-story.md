---
title: Start here · Eleven departures and one empty line
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: The map of the track. Two people take an old departure board from a bus station. They write the eleven chapters on it, each with the minute when somebody needed an answer. Read one small formula, and follow a number from the paper to the person. Then choose the chapter that helps you today.
---

Rohan has drawn a map of everything that he's learned in three weeks. It's as large as a tablecloth, and nothing is missing. Kavya looks at it for a whole minute. "And where do I get on?" she asks. He doesn't know.

After this page, you know what the eleven chapters are about, and which one you need first.

## Learning objectives

After reading this page, you'll be able to:

- Say what Power BI is for, and when SQL is the better tool.
- Read a first small formula aloud, and say why it gives a different answer in each row.
- Name the six stops of a number, from the paper to the person.
- Find the chapter for the problem that you have today.
- Plan your practice, with one lab for each chapter.

## In short

**Power BI** turns tables into pages that other people can click. You don't write a new question for each of them. You build a **model** once, and the page asks it again with every click.

This track teaches that from zero. It has eleven chapters:

- Chapters 1 to 3: bring the data in, clean it, and connect it.
- Chapters 4 to 7: write formulas, and know what they count.
- Chapters 8 to 11: give the page to people, and keep it fresh, safe and fast.

After them, there are two pages with interview questions.

In each chapter, somebody needs a number at a fixed time. Nearly always, the first number is wrong or misleading. And the page looks perfect.

The shops and the people are invented. Power BI doesn't run on this website. So we calculated the numbers with a program of our own, and we checked the rules in Microsoft's documentation.

## Words you need

| Word | Simple meaning |
|---|---|
| Report | One or more pages with charts and tables that people can click |
| Visual | One chart, table or number on a page |
| Semantic model | The tables behind the page, the lines between them, and the formulas |
| Measure | A formula with a name. It's worked out again in each place where you use it |
| DAX | The language for these formulas |
| Refresh | To fetch a new copy of the data |
| Power BI Desktop | The free Windows program in which you build all this |
| Power BI service | The website where other people open it |

## Tuesday evening: a map without a van

The shop in Old Market is closed. Kavya only wants to wait until the rain stops. But on the floor lies Rohan's map. On Monday, a new colleague begins, and this person will ask where to start. Who is it? The name is in an envelope on Nisha's table. You'll hear it at the end of the interview pages.

Kavya stands at the counter all day. She has Rohan's page on her phone, but she's never built one. She walks around the paper once, very carefully, because of her wet shoes.

> **Kavya:** "Get data. Transform. Relationships. Evaluation context. Is that a place?"
>
> **Rohan:** "It's everything! I've checked it twice."
>
> **Kavya:** "Then where's the van?"
>
> **Rohan:** "Which van?"
>
> **Kavya:** "The one that stood in front of the door, with twelve rolls in it. And you ran into the street with your laptop!"

He looks at his map. There are forty-one boxes on it. There's no van in it, no sweets, and no Pankaj. He's written down every word of the program. And he's left out everything that helped *him* to remember it.

> **Kavya:** "I'd remember a van."

Behind the door stands something long, wrapped in newspaper. Nisha brought it from the next town at lunchtime. It's a departure board from the old bus station. Nobody there needs it any more. It has twelve lines, and a small tin clock at the top.

Rohan wipes the dust off the first line. Then he looks at Kavya. "At eleven," he says slowly. "The van had to leave at eleven."

## Three shops, and what each person asks

The company is called **Silai Ghar**, which means "sewing house". It has three tailor shops: Old Market, Lake Road and Station. If you know the [SQL track](#sql-story), you've met some of these people. If not, that's fine. (Geeta from Lake Road isn't the bride from the SQL track.)

The eleven chapters begin on Monday, 7 December 2026. That's Rohan's first day.

| Person | Job | The question this person asks |
|---|---|---|
| **Rohan** | Junior developer, new in the company | "Why does the total say something else?" |
| **Nisha** | Looks after the data | "And what will she do with this number?" |
| **Sunita** | Owns the three shops | "Was it a good year?" |
| **Ashok** | Does the books | "Does it fit what my pencil says?" |
| **Pankaj** | Runs the shop at Station | "Who can see that?" |
| **Geeta** | Runs the shop at Lake Road | "Can I have only my shop, please?" |
| **Kavya** | Stands at the counter in Old Market | "Has anybody phoned them?" |

Read the last column again. Nobody asks for a chart. They want to know if the number is right, what they should do next, and who can see it. That's the whole job in one table.

## One formula, a different answer in each row

> **Kavya:** "Show me one thing. A small one. But not a word from this map."

Rohan opens his very first file. In it, there's a list of all the pieces that the shops sold from January to November. He writes one line:

```dax
Pieces sold = SUM(Sales[pieces])
```

Kavya reads it aloud: "Pieces sold is the sum of the pieces in the sales." That's right. Then he puts it into a table, beside the names of the shops:

| shop | Pieces sold |
|---|---|
| Lake Road | 125 |
| Old Market | 140 |
| Station | 112 |
| Total | 377 |

> **Kavya:** "A hundred and forty is right. I packed them. But you've only written *one* formula. Why are there four numbers?"

It's the best question that you can ask about Power BI. A **measure** doesn't have one answer. It's worked out again in each cell. In the row *Old Market*, it only sees the sales of Old Market. In the last row, it sees everything.

If somebody clicks on *November*, all four numbers change. Rohan doesn't have to write anything new.

**Think of it like this:** a measure is like a kitchen scale. You don't buy a new one for the rice and another one for the sugar. It shows the weight of whatever lies on it. So before you believe the number, look at what's on the scale.

Remember the scale in chapters 4 to 7. There, a formula often runs without a message. But it weighs something else than you think.

## Do you need SQL first?

No. You can begin without SQL. But the two answer different needs:

| | SQL | Power BI |
|---|---|---|
| Who asks the question? | You do | Everybody who opens the page |
| The next question | You write a new query | Somebody clicks |
| What you build | A query for one answer | A model for many answers |
| A typical mistake | A row is missing in the list | The right number for another question |
| Good for | Searching, checking, preparing data | The same questions, every day, for many people |

> **The fact that decides:** will other people ask the same kind of question tomorrow? Then build a page. Do you need one answer, once? Then write a query, or use Excel.

Many people use both. With SQL, you build good tables. With Power BI, you show them.

Chapter 1 uses two words from the world of tables. A **fact table** holds what happened, for example the sales. A **dimension** holds the things that you group by, for example the shops. Together, they make a shape that Power BI likes best. If you want to know more about it, read [The star schema](#sql-star) first.

## The six stops of a number

Kavya has pulled a chair to the counter. "This 140," she says. "Where was it before it was here?"

So Rohan takes a clean sheet, and he draws the way of one number. It begins with a person, and it ends with a person:

```mermaid
flowchart TB
  A["Somebody types it<br/>Ch 2 and 9"] --> B["Cleaned<br/>Ch 2"]
  B --> C["Connected<br/>Ch 1 and 3"]
  C --> D["Calculated<br/>Ch 4 to 7"]
  D --> E["Shown on a page<br/>Ch 8 and 11"]
  E --> F["Read by a person<br/>Ch 9 and 10"]
```

At each stop, the number can go wrong. And here's the difficult part: at the end, it looks the same.

| Stop | What can happen there | What you see on the page |
|---|---|---|
| Typed | One shop has forgotten its row | A number that's a bit too low |
| Cleaned | A date is read in the wrong way | A dress in the wrong month |
| Connected | A line between two tables is missing | Three shops with the same number |
| Calculated | A filter counts that nobody remembers | A percent that looks normal |
| Shown | The bars don't begin at zero | A small difference that looks huge |
| Read | The copy is two days old | Everything looks perfect |

When a number is wrong, begin at the end and walk back, stop by stop. Don't begin with the formula, only because it looks difficult.

> **Kavya:** "At the first stop, that's me. I type it."
>
> **Rohan:** "Yes. You're on my map now."

## The board with eleven departures

Now they fill in the board, line by line. For each chapter, Rohan has to say the time first. He finds that he knows all of them.

A bus leaves, whether you're ready or not. It was the same with these numbers. Read the middle column. Does one line sound like your own week? Then you've found your chapter:

| Leaves at | The trouble | After it, you can |
|---|---|---|
| **Mon, 11:00** · [Ch 1 · From four tables to one page](#pbi-first-report) | The van is waiting. How many rolls does each shop get? All three have sold exactly the same, says the page | Load tables, connect them, and build a first page |
| **Tue, 13:00** · [Ch 2 · The book that three people typed](#pbi-power-query) | At one, Sunita must phone the workshop. The page counts too few wedding dresses | Clean a file so that the next one cleans itself |
| **Fri, 16:00** · [Ch 3 · Two dates and a train ticket](#pbi-relationships) | Pankaj wants to travel, and the ticket window closes at four. "December is quiet," says the page | Connect a calendar, and know which date counts |
| **Fri, 18:00** · [Ch 4 · Forty dresses at the average price](#pbi-measures) | Somebody must sign at six. Two people have two different averages | Write a measure, and build a fair average |
| **Sat, 13:00** · [Ch 5 · A hundred sweets for three shops](#pbi-calculate) | At one, the tailors go home. Before that, a hundred sweets must go into three bags. How many in each? | Say "percent of what", and change a filter |
| **Sat, 18:00** · [Ch 6 · Four envelopes before six](#pbi-iterators) | Four tailors are waiting for their money. The total is nearly three times too high | Calculate row by row |
| **Mon, 12:00** · [Ch 7 · December is twelve days old](#pbi-time) | Sunita must sign, and by noon, the paper must be at the bank. "Seventy percent worse," says the page | Compare two pieces of time in a fair way |
| **Tue, 7:00** · [Ch 8 · Before the tea is ready](#pbi-page) | Sunita reads the page in her kitchen. All the numbers are right. And still, the wrong phone rings | Build a page that people understand in five seconds |
| **Thu, 7:00** · [Ch 9 · The page that looked perfect](#pbi-refresh) | Nobody has loaded the new numbers, and nobody notices it | Let a page refresh itself, and say how old it is |
| **Mon, 21:30** · [Ch 10 · Not into my till](#pbi-sharing) | Sharing takes ten seconds. Then somebody sees too much, and a shop wants to stop typing | Show each person only their own rows |
| **Wed, 10:00** · [Ch 11 · Count to nineteen](#pbi-slow) | A page needs nineteen seconds. And in the morning, a van is waiting for an answer | Find out why a page is slow |

The eleven chapters are one long story, from 7 to 23 December. But each one explains its own problem from the start. If you begin in the middle, you only miss how the story started.

## The map of the eleven chapters

The large map is still on the floor. Kavya puts a small sheet on top of it, not larger than a tray.

> **Kavya:** "Once more. But only eleven boxes. And no word that I'd have to look up."

An arrow means: you need this one first.

```mermaid
flowchart TB
  A["First page<br/>Ch 1"] --> B["Clean data<br/>Ch 2"]
  A --> C["Lines and dates<br/>Ch 3"]
  C --> D["Measures<br/>Ch 4"]
  D --> E["Percent of what?<br/>Ch 5"]
  E --> F["Row by row<br/>Ch 6"]
  F --> G["Time<br/>Ch 7"]
  G --> H["A page for people<br/>Ch 8"]
  H --> I["Fresh numbers<br/>Ch 9"]
  I --> J["Who sees what<br/>Ch 10"]
  F --> K["Slow pages<br/>Ch 11"]
```

- **Everything goes through chapter 1.** It shows the whole way once: get the data, connect it, and build a page.
- **Chapter 2 can wait**, if you only read or listen. If you build along, read it before chapter 3. The later chapters use its window again and again.
- **Chapter 5 is the narrow door.** Go through it slowly, and do it twice. Chapters 6 and 7 need it all the time.
- **Chapters 8 to 10 are mostly about people.** If somebody else writes the formulas, you can begin with chapter 8.

## The page always looks finished

Rohan writes the last time onto the board. Kavya reads all eleven lines once more, from the top.

> **Kavya:** "In all these stories, did Power BI ever say that something was wrong?"
>
> **Rohan:** "Twice. Once, I didn't listen. And once, it was in the middle of the night."

A page with a wrong number has the same fine colours as a page with a right one. That's why it's dangerous. In Excel, people often look twice. A clean chart calms them down.

Three habits protect you. You'll meet them again and again in the chapters:

1. **Begin with one number that somebody already knows.** Kavya knew the 140. If this one doesn't fit, don't look at the others.
2. **Ask what one row is, and what's filtered.** One sale, or one day? All shops, or only the ones that somebody clicked an hour ago?
3. **Ask what the reader does next.** If nobody does anything with a number, it can go.

## If a tool writes the formula

There are AI tools that write a measure from a sentence. In Power BI, the helper is called *Copilot*. It needs a paid capacity of the company. A normal Pro licence isn't enough for it.

Such a tool can save you a lot of typing. But think about the board. What did Rohan need in all these minutes?

- **The question.** "How much comes from Station?" can mean all the dresses, or only the finished ones. The tool can't know that. Somebody has to ask.
- **The check.** The formula runs, and a number appears. Is it the right one? For that, you need a number that you know from another place.
- **The model.** The tool also works with your tables. If they have clear names and the right lines, its answers get better, too.

A good way to learn with it: write your own measure first. Then ask the tool, and put both into the same table. If two rows differ, find out why.

> **Limit:** don't give a tool the data of real customers, unless your company allows it.

## What you need on your desk

You can read and listen to everything here without installing a thing. If you want to build along, you have two ways:

| | Power BI Desktop | Power BI in the browser |
|---|---|---|
| Runs on | Windows | Any computer with a browser |
| Costs | Free | Free for yourself, in your own workspace |
| You need | To install it | An account from your work or school. A private address, for example from Gmail, isn't accepted |
| Good for | This track, step by step | A Mac, or a computer where you can't install anything |

Each chapter has its own Excel file with the data of the three shops. You find the link near the end of each chapter, in the part that begins with *Try it*. So your numbers can be the same as Rohan's. If they aren't, you've found something to learn from.

To share a page with other people, you normally need a paid licence. [Chapter 10](#pbi-sharing/h-who-needs-which-licence) explains who needs which one. While you're learning alone, you don't need a paid one.

## Where should you begin?

It's late now. The rain has stopped, but nobody has noticed. Choose the line that fits you:

| Your situation | Read in this order |
|---|---|
| You've never built a page in Power BI | [1](#pbi-first-report), [2](#pbi-power-query), [3](#pbi-relationships), and then one after the other |
| You clean the same Excel file every Monday | [2](#pbi-power-query), then [9](#pbi-refresh) |
| Your page has a number that nobody believes | [3](#pbi-relationships), [4](#pbi-measures), [5](#pbi-calculate) |
| Your boss compares months | [7](#pbi-time), then [8](#pbi-page) |
| Your page is right, but nobody uses it | [8](#pbi-page). If it's also slow, [11](#pbi-slow) |
| You must share a page this week | [10](#pbi-sharing), before you press the button |
| You have an interview soon | [Part 1](#pbi-interview-tier1) and [part 2](#pbi-interview-tier2). They show you which chapters you need |

These are short ways. If you meet something that you don't know, follow the arrow back on the map.

Each chapter is cut into seven to nine lessons, and most of them take 10 to 15 minutes. All eleven chapters have 88 lessons. So with one lesson a day, you need about three months.

## Practise: eleven small labs

Each chapter has a lab, with a little story of its own. The labs run here in your browser, and you can't break anything.

One thing is important to know: in the labs, you write **SQL**, and not DAX, because Power BI doesn't run here. But the problem is the same as in the chapter. If you can solve it in one language, you know what to look for in the other one.

| After chapter | Lab | Minutes |
|---|---|---|
| 1 | [Three equal branches at the toy library](#labs/lab-pbi-first-visuals) | 25 |
| 2 | [Race numbers and shirts](#labs/lab-pbi-clean-signups) | 25 |
| 3 | [Tickets for the village theatre](#labs/lab-pbi-two-dates) | 25 |
| 4 | [How full are the boats?](#labs/lab-pbi-full-boats) | 25 |
| 5 | [The most wanted song](#labs/lab-pbi-percent-of-what) | 25 |
| 6 | [The market with four stalls](#labs/lab-pbi-row-by-row) | 25 |
| 7 | [Ten days of June at the lake](#labs/lab-pbi-same-days) | 30 |
| 8 | [One sentence at six in the morning](#labs/lab-pbi-one-sentence) | 30 |
| 9 | [Only the last seven days](#labs/lab-pbi-last-seven-days) | 35 |
| 10 | [Who may read which diary?](#labs/lab-pbi-own-rows) | 35 |
| 11 | [A small table, the same answers](#labs/lab-pbi-small-table) | 35 |

Do the lab on the day after the chapter. A small pause makes it harder, and that helps you to remember.

Have you never written SQL? Then read the first three chapters of the SQL track before your first lab: [one table](#sql-select), [two tables](#sql-joins) and [groups](#sql-grouping).

## What these chapters leave out

These chapters make you good at one model for one company. In a large company, other questions come up:

| Your next question | Where to go |
|---|---|
| How do I design the tables before Power BI sees them? | [The star schema](#sql-star) |
| How does data from many systems get into one place? | [ELT and the medallion layers](#de-elt-medallion) |
| Which data platform stands behind the page? | [Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown) |
| How do I show numbers to people with no time? | [Dashboards for executives](#ea-exec-communication) |

Keep these for later. First build one small page that one person really opens every morning.

## The twelfth line

The board is nearly full. Eleven lines have a time. The twelfth one is still empty. Rohan wants to put a strip of paper over it.

> **Kavya:** "Leave it. That one's mine."

She takes the chalk. She writes slowly, and in very large letters: *12:00. When do most people stand at my counter?*

> **Rohan:** "Why do you want to know that?"
>
> **Kavya:** "Because I want to eat my lunch once, while it's warm."

He thinks about the tables. Sales, shops, garments, calendar. There's a day in them, but no hour. He opens his mouth to say that it can't be done.

> **Kavya:** "I know. Nobody writes it down. So I'll do it. One line on a paper for each customer. I've had some practice with that."
>
> **Rohan:** "And what's one line? One customer, or one piece of clothing?"
>
> **Kavya:** "One customer. And the time beside it."

She stops. "Was that already Power BI?" Not yet. But *What is one row?* is a question that every chapter needs, and she's answered it.

Now it's your turn. Take a real question from your work or your home, and write your own twelfth line:

```text
MY TWELFTH LINE
The question, in one sentence:
Leaves at (when does somebody need the answer?):
What this person does next:
What is one row:
One number that I know already:
Who types it, and who shouldn't see it:
```

A small question is fine. For example: "On which evenings does the whole family eat together?" Keep the paper. After each chapter, look at it again.

## Check your understanding

**1. One measure stands in a table with three shops and a total. Why does it show four different numbers?**

<details><summary>Show answer</summary>

It's worked out again in each cell. In each row, it only sees the sales of this shop. In the total, it sees all of them.

</details>

**2. A number on your page is too low, and there's no message. Where do you begin to search?**

<details><summary>Show answer</summary>

At the end, and then you walk back. How old is the copy? What's filtered? Is the formula right? Is a line missing? Was something lost during the cleaning? And has everybody typed their rows?

</details>

**3. You need one answer, once, and nobody will ask again. Do you build a Power BI page?**

<details><summary>Show answer</summary>

No. A query or Excel is faster. A page is worth it when many people ask the same kind of question again and again.

</details>

## Key takeaways

On Wednesday morning, the board hangs above the counter. At ten past nine, a man comes in with an umbrella and a suitcase. He looks at the board for a while.

> **The man:** "Excuse me. The one at eleven, does it go to the river?"
>
> **Kavya:** "No, sir. That one only takes cloth. And it left three weeks ago."

He thanks her. Then he sits down on his suitcase, to wait for the next one.

- Power BI turns tables into pages that other people can click.
- A measure is one formula, and it has a different answer in each cell.
- A number has six stops, from the person who types it to the person who reads it. It can go wrong at each of them.
- The page always looks finished, also when it's wrong.
- Begin with one number that somebody knows. Ask what one row is. Ask what the reader does next.
- Chapter 5 is the narrow door. Take your time there.

## Next steps

- The van is waiting: [Ch 1 · From four tables to one page](#pbi-first-report). It's Monday, nine o'clock.
- Have you built pages already? Try the labs of [chapter 4](#labs/lab-pbi-full-boats) and [chapter 5](#labs/lab-pbi-percent-of-what). If both are easy, begin with [chapter 6](#pbi-iterators).
- Do you only need a formula, quickly? [The cheat sheet](#pbi-cheatsheet) has them all on one page.
- Do you want to meet the shops from the beginning? That's three weeks earlier: [Three shops and ten questions](#sql-story).

## Sources

- Microsoft Learn: [What is Power BI?](https://learn.microsoft.com/en-us/power-bi/fundamentals/power-bi-overview)
- Microsoft Learn: [Get Power BI Desktop](https://learn.microsoft.com/en-us/power-bi/fundamentals/desktop-get-the-desktop)
- Microsoft Learn: [Edit semantic models in the browser](https://learn.microsoft.com/en-us/power-bi/transform-model/service-edit-data-models)
- Microsoft Learn: [Copilot in Power BI](https://learn.microsoft.com/en-us/power-bi/create-reports/copilot-introduction)
