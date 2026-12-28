---
title: Ch 11 · Count to nineteen
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Find out why a report is slow, and repair the right thing first. Measure each visual, and read the three kinds of time. Write measures that don't ask a million small questions. And choose how fine a table must be. Told with a very proud accountant, a van that can't wait, and a lamp that burns at night.
---

A slow page has a hidden price. People stop asking the second question. After this page, you can find out why a report is slow. You can repair the right thing first. And you'll know when to stop.

## Learning objectives

After reading this page, you'll be able to:

- Find the slow visual with the Performance analyzer, and not by guessing.
- Read the three kinds of time: *DAX query*, *Visual display* and *Other*.
- Find the measure that asks a million small questions, and write it in a better way.
- Say why each visual and each click costs time.
- Make a large table small, and choose how fine it must be.
- Say what gets lost when you group rows.
- Say when the page isn't the reason: the network, the capacity or the source.

## In short

Don't guess. Measure, change one thing, and measure again.

1. **Measure first.** The Performance analyzer shows the time of each visual.
2. **Begin with the longest DAX query.** Often, one measure is the reason.
3. **Fewer visuals, fewer questions.** Each visual asks the model for itself.
4. **Load only what somebody needs.** Fewer rows, and fewer different values in a column.
5. **Write down the questions before you group.** A small table is fast, but it has forgotten something.
6. **Stop when it's fast enough.** More speed always costs something.

## Words you need

| Word | Simple meaning |
|---|---|
| Log | A table that a machine writes by itself, row after row |
| Performance analyzer | A stopwatch in Power BI, for each visual |
| Millisecond (ms) | A second has a thousand of them |
| DAX query | The question that a visual sends to the model |
| Cache | A place where a program keeps answers for a while |
| Cardinality | How many *different* values a column has |
| Grain | What one row of a table stands for |
| Group By | Many rows become one, for example one per hour |
| Aggregation | A small table with sums that were made earlier |

## Tuesday, seven in the evening: count with me

It's Tuesday, 22 December, in the shop at Old Market. Ashok has invited two guests. There's tea, and he has moved the chairs, as if it were a cinema.

He looks after the money. But for a week, he has had a secret. At the end of October, the machine company put a small grey box on one sewing machine in each shop. Since 1 November, it writes down whether the machine is running. The mechanic wants to know when a machine needs new oil. In the night after each Monday, the boxes send their files. Nobody else has ever looked at them.

Ashok has. And he has built a page: how busy are our machines?

There are fourteen visuals. There's even the drawn sewing machine that Rohan had to take off his own page. Here, it's twice as large.

He clicks on *Station*. A small circle turns.

> **Ashok:** "Count with me. It's worth it!"

They count. At five, Nisha drinks some tea. At eleven, Rohan stops counting aloud. At nineteen, the page is there. Ashok isn't smiling any more.

> **Ashok:** "Yesterday, I wanted to ask it five things. I asked it two. Then I went home."

That's what a slow page costs. It isn't the nineteen seconds. It's the three questions that he never asked.

## Slow for whom, and when?

Ashok already knows what he needs. "A faster computer." Rohan looks at the large sewing machine. "The picture must go," he says.

> **Nisha:** "Two people, two ideas. And nobody has measured anything yet."

First, she asks two questions. Is the page slow for everybody? And is it slow at any time?

The answers send you to different places:

```mermaid
flowchart TD
  A["Somebody waits"] --> B{"Everybody?"}
  B -- "only one town" --> C["Look at the network"]
  B -- "only one browser" --> D["Look at the device"]
  B -- "yes" --> E{"All day long?"}
  E -- "only at nine" --> F["Look at the capacity"]
  E -- "yes" --> G["Measure each visual"]
```

- **One town or one country is slow:** the way through the network is long. Perhaps the data or a gateway is far away.
- **One browser or one kind of device is slow:** compare it with another one, on the same page.
- **Only at nine in the morning:** many people use the same capacity. That's the part of Microsoft's computers that you share or rent.
- **Always, and for everybody:** the page itself is slow. Then a faster computer rarely helps.

Rohan tries it on his own laptop. Then he tries it on Nisha's. Nineteen seconds, and eighteen. "Yesterday at noon, it was the same," says Ashok. So it's the page.

## Measure each visual

Power BI has a stopwatch of its own. In Power BI Desktop, it's under **Optimize > Performance analyzer**. On the website, open the report with *Edit*. Then it's in the menu *View*.

**Power BI Desktop, the Performance analyzer.** It stands on the right side, beside the page.

<img src="shots/pbi-performance-analyzer.webp" width="530" height="345" loading="lazy" alt="Power BI Desktop, the Performance analyzer pane: Start recording, Refresh visuals and Stop in the first row, Clear and Export under it, then a list with five visuals and their duration in milliseconds.">

- **Start recording**: from now on, it writes down everything.
- **Refresh visuals**: all visuals on this page ask the model again.
- **Clear**: makes the list empty.
- **Duration (ms)**: how long each visual took. Click on it, and the slowest one stands at the top.
- **The plus sign**: opens a visual, and shows its kinds of time.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-fabric.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/mslearn-fabric/blob/2f862da67e103eff0b8ca57b6432f1f9b26195d7/Instructions/Labs/Images/16-performance-analyzer.png">source</a>, 2025. The program changes over time.</p>

There's one trap. The program keeps some answers for a while, in a **cache**. So the second try can be faster, although you've repaired nothing. That's why you measure in the same way, before and after: choose *Clear*, then *Refresh visuals*. Do it three times, because one number alone can be luck.

Do you want to be sure that the cache is empty? Save the file while an empty page is open. Close Power BI Desktop, and open the file again. Then start the recording, and go to your page.

Rohan writes the first number on a piece of paper: 19.0 seconds. Without a *before*, there's no *after*.

## Three kinds of time

Now the list is there. Rohan sorts it by duration. In third place, there's the picture of the sewing machine.

> **Rohan:** "I said so! Nine seconds for a picture!"
>
> **Nisha:** "Open the small plus."

Here are five of the fourteen visuals. The times are in milliseconds. They come from the story, so they'll be different on your computer.

| Visual | DAX query | Visual display | Other | Together |
|---|---|---|---|---|
| Table with every row | 3,900 | 420 | 14,620 | 18,940 |
| Line: hours for each day | 9,380 | 140 | 8,730 | 18,250 |
| Picture of a sewing machine | none | 40 | 9,060 | 9,100 |
| Bars: hours for each shop | 8,450 | 90 | 160 | 8,700 |
| Card: last day in the log | 60 | 30 | 8,810 | 8,900 |

The three columns say very different things:

- **DAX query**: the visual asks the model, and it waits for the answer. If this is long, look at the measure or the model.
- **Visual display**: the visual draws itself. If this is long, it has too many points, or it's a heavy visual from the store.
- **Other**: the visual prepares itself, or it waits until others have finished.

The picture needed 40 milliseconds. The rest of the time, it stood in a queue behind the others. So it isn't slow. It only waits.

> **Rule:** Don't look for the visual that took the longest. Look for the one that made the others wait.

With DirectQuery, there's a fourth line: **Direct query**. If it's long, the database is slow, and not Power BI. You know this from [chapter 9](#pbi-refresh).

You may add up the three times of one visual. But don't add up the visuals. They wait for each other, so you'd count the same seconds twice.

## A million small questions

Three visuals have a long DAX query. The table comes later. The two longest ones are the line and the bars. They have one thing in common: both use Ashok's measure *Hours running*.

The box writes one row for each ten seconds. In the column `running`, there's a 1 or a 0. So Ashok has written two measures:

```dax
Pieces = SUM('Machine log'[running])

Hours running =
SUMX('Machine log', [Pieces]) * 10 / 3600
```

A *piece* is ten seconds. An hour has 3,600 seconds. The result is right: about 890 hours for all three shops. So nobody had a reason to look at it.

> **Nisha:** "What does `SUMX` do?"
>
> **Rohan:** "It goes through the table, row by row. That's from the evening with the envelopes."
>
> **Nisha:** "And what happens when there's a measure inside?"

You know it from [chapter 6](#pbi-iterators). A measure inside an iterator turns each row into a filter. Then it asks its whole question again. Ashok had ten dresses in chapter 6. Here, he has 1,321,920 rows. So he asks 1,321,920 small questions, and each answer is a 1 or a 0.

In truth, the engine puts many of these questions together. But it must still build a list with more than a million rows. That needs time and memory.

But he only wants *one* answer. So one question is enough:

```dax
Hours running =
SUM('Machine log'[running]) * 10 / 3600
```

Rohan clears the list, and he measures again. The bars now need 70 milliseconds, not 8,450. The whole page needs 5.2 seconds, not 19.

Ashok looks at his old formula. "It was right," he says. "It was right," says Nisha. "It was only very, very thorough."

## Habits that make a measure slow

The formula with `SUMX` isn't the only one. These four habits are common. Here, all of them give the right answer, and that's why they stay hidden:

| Slow habit | Better | Why |
|---|---|---|
| `SUMX(table, [Measure])` | `SUM(column)`, if that's enough | One question, and not one for each row |
| `FILTER('Machine log', … = 1)` inside `CALCULATE` | The short condition: `'Machine log'[running] = 1` | It only looks at one column |
| `COUNTROWS(FILTER(…))` | `CALCULATE(COUNTROWS(…), condition)` | It doesn't test row by row |
| The same long part twice | Save it once with `VAR` | It's worked out only once |

Be careful with the second one. A short condition takes the place of a filter on the same column. If both must count, write `KEEPFILTERS` around it. You know that from [chapter 5](#pbi-calculate).

Remember [chapter 6](#pbi-iterators), too. If two rows are exactly the same, the first habit even gives a wrong number. In the log, that can't happen, because time and shop together are different in each row.

An iterator isn't bad. For hours times money, you need `SUMX`, because each row is different. With ten rows, nobody notices it. With a million rows, everybody does.

And after each change, there's a second test. Is the *answer* still the same? Write down three numbers before you begin. For Ashok, they're 188.9, 363.1 and 337.7 hours, for Lake Road, Old Market and Station. A fast wrong number is worse than a slow right one.

## Each visual asks for itself

The page still needs 5.2 seconds. Nisha takes a pencil, and she makes a mark for each question.

When the page opens, each visual asks the model for itself. The picture asks nothing. So that's thirteen questions. Then somebody clicks on a bar. Normally, the click filters all the other visuals. So twelve of them ask again. The next click, the next twelve.

There are four ways to get fewer questions:

| Way | Where you find it | What it does |
|---|---|---|
| Fewer visuals on the page | Move them to page 2 | A page only asks when somebody opens it |
| Drillthrough | A page of its own for the details | Only the person who wants the details pays for them |
| Edit interactions | **Format > Edit interactions**, then *None* | A click no longer reaches this visual |
| One button for the slicers | **Insert > Buttons > Apply all slicers** | Five choices, but only one round of questions |

As a rough guide, Microsoft's course says: no more than eight visuals on one page.

> **Ashok:** "But I love them all."
>
> **Nisha:** "Which five questions did you want to ask yesterday?"

He writes them down. Five visuals answer them. Eight others move to page 2, and nobody deletes them. The picture may stay, because it costs nothing. But it gets smaller.

## The table that nobody reads to the end

One of the eight is a large table. It shows every row of the log. Ashok wanted to be honest: "Everybody may check it."

Nisha works it out. If he reads one row per second, without sleep, he needs fifteen days.

A table visual only brings 500 rows at a time. But the program still has to sort all of them, for a table that nobody reads to the end. So give each visual only what somebody will really look at:

- Set a filter on the page, for example *this month*. It must already be there when the page opens.
- Use **Top N** in the filters of the visual, for example the 100 newest rows.
- Show the details on a drillthrough page, for one shop and one day.

Now Rohan measures again. The page is there after 1.4 seconds.

| Step | Time until the page is ready |
|---|---|
| Before | 19.0 seconds |
| A better measure | 5.2 seconds |
| Six visuals, and no endless table | 1.4 seconds |

It's a quarter past nine. Here, they could go home.

## What makes a table heavy

But now Rohan wants more. From nineteen seconds to one and a half! Could it be less than one?

He looks at the log. The three boxes write one row for each ten seconds, day and night. In 51 days, that's 1,321,920 rows. In a year, it will be nine and a half million. And each refresh reads all the files again.

Power BI keeps the imported data in memory, and for that, a million rows aren't many. A simple sum is still quick. But the model grows every week, and it needs more memory. So there *is* a reason to make it smaller, only not the one that Rohan is thinking of.

What makes a table heavy? Not only the number of rows. Power BI stores each column for itself, and it packs equal values together. So what counts is the **cardinality**: how many *different* values are there?

| Column | Example | Different values |
|---|---|---|
| `time` | 21 December, 23:56:50 | 440,640 |
| `day` | 21 December | 51 |
| `hour` | 23 | 24 |
| `shop` | Station | 3 |
| `running` | 1 | 2 |
| `message` | Machine is ready | 1 |

> **Ashok:** "Then `message` must go. It's the longest text."
>
> **Nisha:** "It's always the same text. That's packed into nearly nothing. Look at the first row!"

Nearly each moment in `time` is different. There's hardly anything to pack. And who needs to know the second? Nobody on this list of five questions.

To find such columns in your own model, open the **DAX query view**. It's one of the signs on the left side of Power BI Desktop. Run this:

```dax
DEFINE
    VAR ColumnList = COLUMNSTATISTICS()
EVALUATE
    FILTER(ColumnList, NOT CONTAINSSTRING([Column Name], "RowNumber-"))
ORDER BY [Cardinality] DESC
```

It gives you one row for each column. The heaviest candidates stand at the top. The filter leaves out hidden columns that Power BI makes for itself.

## Many rows become one

The repair happens in Power Query, before the data comes into the model. The box answers "Did the machine run?" every ten seconds. Ashok asks "How many hours?" So many rows may become one.

1. Right-click on the query *Machine log*, and choose **Reference**. Call the new query *Machine days*.
2. Choose **Transform > Group By**, and then **Advanced**.
3. Group by `day` and `shop`. The new column is called `pieces`. It's the *Sum* of `running`.
4. Right-click on *Machine log*, and take the tick away from **Enable load**. The query still works, but the table no longer goes into the model.

At step 4, Power BI warns you, and it's right. Measures that are stored in this table disappear with it. Visuals that use its columns break. So first give the measures another home, for example the table *Shop names*. And afterwards, draw the two lines to the new table, one from the calendar and one from the shops.

This is the new way of the data:

```mermaid
flowchart TD
  A["51 files, one for each day"] --> B["Machine log: only a step on the way"]
  B -- "Group By" --> C["Machine days: 153 rows"]
  C --> D["Ashok's page"]
```

51 days and three shops: that's 153 rows, and not 1.3 million. Rohan changes the measure to `SUM('Machine days'[pieces]) * 10 / 3600`. He compares the three numbers: 188.9, 363.1, 337.7. All the same. Only the visual with every row can't work any more. Ashok deletes it himself, and it hurts a little.

He clicks. Ashok takes a deep breath, and he says "One…" The page is already there. 0.4 seconds.

Ashok is a little sad. He'd been looking forward to counting.

The model is small now. But the refresh still reads all the files. Is your data in a database? Then let the database do the grouping, and the million rows never travel to you. Or load only the last days, as in [chapter 9](#pbi-refresh).

## Wednesday, twenty to ten: the van can't wait

On Wednesday morning, the telephone rings. It's Sunita. Behind her, you can hear an engine.

She's sitting in a van, beside Shyam, the mechanic. On the back, there's Pankaj's second sewing machine. The bank has paid for it. Shyam installs it himself, but he has one condition. The shop at Station is one small room. While he works, the old machine must stand still. He needs two hours.

> **Sunita:** "I've asked Pankaj when that's possible. *Never*, he said. *My machine never stands still. Let him come at night!* And he laughed. But Ashok phoned me last night. He's got a page about the machines! At what time does this one stand still? At ten, Shyam decides which shops he visits today. The next time is in January."

"That's easy," says Rohan. He opens the page. It's there at once. *Station, December: 127.7 hours.* For each day, there's a beautiful bar.

He clicks. He looks for the hours. He clicks again.

There are no hours. There's Monday, and there's Tuesday. What happens *inside* a day, the table doesn't know any more. He threw it away last night, for one second.

> **Nisha:** "On Tuesday, the page was slow, and it knew the answer. Today, it's fast, and it doesn't."

## How fine must a table be?

What one row stands for is called the **grain** of a table. When you group, you choose a new grain. Everything that's finer is gone.

So before you group, write down the questions. Then look at which table can still answer them:

| Question | One row for ten seconds | One row for an hour | One row for a day |
|---|---|---|---|
| How many hours in December? | Yes | Yes | Yes |
| Which shop has the busiest machine? | Yes | Yes | Yes |
| At what time does a machine stand still? | Yes | Yes | No |
| How long was the shortest pause? | Yes | No | No |
| Rows in 51 days | 1,321,920 | 3,672 | 153 |

You don't take the smallest table. You take the smallest one that answers *all* the questions on your list.

"3,672 rows," says Rohan. "That's nothing, either." To save 3,519 rows, he had thrown away the answer.

But he's lucky. He never deleted the files. *Machine log* is still there in Power Query, as a step on the way. He goes back to **Group By**, and he adds one more field: `hour`. Then he calls the table *Machine hours*, and he loads it again. The files need three minutes. In the van, nobody says anything.

> **Rule:** Keep the fine data at the source. You can always make it coarser. You can never make it finer.

## The lamp at Station

It's eight minutes to ten. Rohan puts `hour` on the X-axis. He chooses Station and December, and he looks at the days one by one. Until 5 December, the machine also ran after one o'clock. Since Monday, 7 December, it doesn't. So he takes only the days since then. On paper, the chart looks like this:

| Time of the day | Hours running |
|---|---|
| 9 to 13 | 27.1 |
| 13 to 15 | 0.0 |
| 15 to 19 | 28.9 |
| 19 to 22 | 0.0 |
| 22 to 1 at night | 29.6 |

> **Rohan:** "From one to three! There, it never runs. Not on a single day."

You can hear Sunita talk to Shyam. Station, at one o'clock. The engine gets louder. Then she comes back to the phone.

> **Sunita:** "Send me the picture, please. And what are these three bars at 22, 23 and 0?"

Rohan looks. They're the three tallest bars of all. "That must be a mistake," he says. "Perhaps the clock in the box is wrong."

He checks it. At Old Market, the last hour with a running machine is 19. That fits. Then he opens the fine log in Power Query, only for Station and only for Monday. The last row with a 1 is from 23:56:50.

The clock is right. Since 7 December, Pankaj's machine has run for nearly 86 hours. Of these, nearly 30 were at night, between ten and one. That's more than a third.

And after lunch? For two weeks, nobody has reached him between one and three. "I'm doing the paperwork," he says.

> **Rohan:** "He told us. On the day with the sweets. *We've sewn until midnight*, he said. I thought it was a joke."

Last Thursday, the old machine broke down. "At eight hours a day?" Shyam had asked. "That's strange."

In the table with one row for each day, nobody could see it. Take Wednesday, 16 December: Old Market 8.5 hours, Station 8.4. Two busy shops, nearly the same. There were only two tiny bars, on two Sundays, when all the shops are closed. Nobody had asked about them.

> **Sunita:** "*Let him come at night*, he said. And I laughed, too."

## A log about a machine is a log about a person

Nisha waits until the call is over. Then she turns the screen away from the street.

> **Nisha:** "The box counts for the oil. Nobody told Pankaj that it also tells us when he sleeps."

There's always somebody who sits at a machine. The finer a log is, the more it tells about this person. So decide three things before you build such a page:

- **What do we really need?** For the oil, the hours of a week are enough.
- **Do the people know it?** Tell them what's written down, and why.
- **Who may see it?** The page with the hours is for Sunita and for Pankaj. For the others, one number per week is enough.

A rule from [chapter 10](#pbi-sharing) can hide rows. But it can't make them coarser. So the others need a second small model, with one row for each week.

In many countries, there are also laws about this. Ask somebody who knows them before you begin.

## When you need both tables

Sometimes, one table isn't enough. The page must be fast, and somebody still wants to see each row. Then you can have both.

- **Two pages.** The first page uses the small table. A drillthrough page shows the rows for one shop and one day. The fine table can stay in the database, with DirectQuery. So it only answers small questions.
- **An aggregation table.** You tell Power BI that the small table belongs to the large one, under *Manage aggregations*. If a question fits the small table, Power BI takes it by itself. If not, it asks the large one. The large table must use DirectQuery for this.

The second way is for very large tables, with hundreds of millions of rows. For three grey boxes, it would be much too much.

What does it cost? Two tables can say two different things, if one is loaded and the other isn't. So load them together, and compare the sums.

## Numbers that you can't add up

A small table has a second trap. You may add up sums. You may *not* add up everything.

- **An average.** The average of 24 hours often isn't the average of the day. Some hours have more rows than others. So don't save an average. Save the sum and the number of rows, and divide at the end. That was the lesson with [forty dresses](#pbi-measures).
- **Different things.** On Monday, 40 different customers came, and on Tuesday 50. How many different customers came in the two days? Not 90, if somebody came twice. For this, you need a table that still knows the customers.
- **The largest value.** The largest one of all the hours is right. But only the value stays. *When* it was, you must save, too.

> **Rule:** Before you group, ask of each number: may I add it up later?

In the lab for this chapter, you meet the second trap at a swimming pool.

## The same in SQL

In a database, it's the same work, with the same result. Here's the small table:

```sql
CREATE TABLE machine_hours AS
SELECT day, hour, shop, SUM(running) AS pieces
FROM machine_log
GROUP BY day, hour, shop;
```

The question is nearly the same as before. Only the table has another name:

```sql
SELECT shop, ROUND(SUM(pieces) * 10 / 3600.0, 1) AS hours
FROM machine_hours
GROUP BY shop
ORDER BY shop;
```

We've really measured this, in the small PostgreSQL that also runs in the labs of this site. The log had a text in each row, too.

| | Log | Hours |
|---|---|---|
| Rows | 1,321,920 | 3,672 |
| Size | 109 MB | 0.3 MB |
| Time for the question | About 480 ms | About 1 ms |
| Lake Road, Old Market, Station | 188.9, 363.1, 337.7 | 188.9, 363.1, 337.7 |

On another computer, the times are different. The difference between them stays large.

In SQL, you'd look at the plan with `EXPLAIN` to find out where the time goes. In Power BI, the Performance analyzer does this job.

## Try it with the same tables

Here's the file: [silai-ghar-machines.xlsx](files/silai-ghar-machines.xlsx). It has three sheets: *Hours* (3,672 rows), *Calendar* and *Shop names*. A log with a million rows doesn't fit into an Excel sheet. So you build it yourself, out of the hours.

1. Open an empty file in Power BI Desktop. Load the three sheets with **Transform data**. Look at the types: `day` must be *Date*, and not *Date/Time*. `hour` and `pieces` are whole numbers. If *Shop names* has a column *Column1*, choose **Use First Row as Headers**.
2. Right-click on *Hours*, and choose **Reference**. Call the new query `Machine log`.
3. Choose **Add Column > Custom Column**. Name it `piece`. After the equals sign, write `{0..359}`. Then click on the double arrow at the top of the column, and choose **Expand to New Rows**. Now each hour has 360 rows.
4. Add a second custom column, `running`:

```m
if [piece] < [pieces] then 1 else 0
```

5. Add a third one, `time`:

```m
([day] & #time([hour], 0, 0)) + #duration(0, 0, 0, [piece] * 10)
```

6. Give `piece` and `running` the type whole number, and `time` the type Date/Time. Remove the column `pieces`. Take the tick away from **Enable load** for *Hours*. Then choose **Close & Apply**, and wait a little. The log has 1,321,920 rows.
7. Look in the *Model view*. You need two lines to *Machine log*: from *Calendar* over `day`, and from *Shop names* over `shop`. If a line is already there, keep it. Draw the missing one.
8. Click on *Shop names*, and only then on *New measure*. This matters, because later the log will go, and its measures would go with it. Write *Pieces* and the slow *Hours running*.
9. Make a bar chart with `shop` from *Shop names* and *Hours running*. It should show 188.9, 363.1 and 337.7. Be patient: this can take some seconds, or even minutes. If you see *Visual has exceeded the available resources*, make the question smaller. Drag `year_month` from *Calendar* to *Filters on this page*, and choose 2026-12. Then it's 74.5, 151.8 and 127.7.
10. Open **Optimize > Performance analyzer**. Choose *Start recording* and *Refresh visuals*. Open the plus sign, and write down the *DAX query* time.
11. Now change the measure to `SUM('Machine log'[running]) * 10 / 3600`. Choose *Clear*, then *Refresh visuals*. Compare the time, and compare the three numbers.
12. In Power Query, make another reference to *Machine log*. Call it `Machine hours`. With **Group By > Advanced**, group by `day`, `hour` and `shop`, and add up `running` as `pieces`. You get 3,672 rows.
13. Take the tick away from **Enable load** for *Machine log*. A warning appears. You've already moved the measures, so confirm it. Look for the two lines to *Machine hours*, and draw them if they're missing. Then change the measure to `SUM('Machine hours'[pieces]) * 10 / 3600`. Delete *Pieces*. Measure once more.
14. Make a column chart with `hour` on the X-axis. Choose Station, and in the filters the days from 7 December. Do you see the lamp?

We can't run Power BI on this site. So we've checked all the numbers with SQL, and the formulas with Microsoft's documentation. Your times will be your own.

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| *Visual has exceeded the available resources* | The question took more than 225 seconds or 1 GB of memory, on a shared capacity | Repair the measure, or show fewer rows |
| It works in Desktop, but not on the website | In Desktop, the limits can be switched off | **Options > Report settings > Query limit simulations** |
| The second try is fast, although nothing has changed | The answer came out of the cache | Measure three times, or start cold with an empty page |
| A long time under *Other* | The visual waits for its neighbours | Repair the neighbour |
| A long time under *Visual display* | Too many points, or a heavy visual | Top N, or another visual |
| All visuals are broken after you've grouped | They still ask the old table, and it's no longer loaded | Change the measures, the columns in the visuals, the filters and the lines |
| The page is fast, and a sum is right, but an average is wrong | Somebody has averaged averages | Save sums and numbers of rows |
| The page is fast, but nobody can answer a new question | The grain is too coarse | Group again, finer |

The last two come without any message.

## Production checklist: before you make it faster

- [ ] I know who's waiting, for what, and at what time of the day.
- [ ] I've measured three times, always in the same way, and I've written it down.
- [ ] I've written down three right numbers, so I can compare them later.
- [ ] I change one thing at a time.
- [ ] No measure goes row by row if a simple sum is enough.
- [ ] The first page has as few visuals as possible, and a filter from the beginning.
- [ ] No column is in the model only because it was in the source.
- [ ] *Auto date/time* is off. It makes hidden calendars, as you know from [chapter 7](#pbi-time).
- [ ] My list of questions fits the grain of the table.
- [ ] The fine data still exists at the source.
- [ ] I've tested on the website and on a phone, with as many rows as in real life.
- [ ] I've decided what *fast enough* means, and I stop there.

## Interview corner

**A manager says: "The report is slow." What do you do first?**

<details><summary>Show answer</summary>

I ask before I repair. Is it slow for everybody, or only in one place? Always, or only in the morning? Which page, and which click? If it's always slow for everybody, I open the Performance analyzer. I refresh the visuals three times, and I write the times down. Then I open the visual with the longest DAX query, and I begin there. I change one thing, and I measure again. I also check that the numbers are still the same.

</details>

**What's the difference between *DAX query*, *Visual display* and *Other*?**

<details><summary>Show answer</summary>

*DAX query* is the time until the model has answered. If it's long, I look at the measure and at the model. *Visual display* is the time for drawing. If it's long, there are too many points, or it's a heavy visual. *Other* is mostly waiting for other visuals. So a small card can have a long time, and it still isn't the problem. With DirectQuery, there's also the time of the source.

</details>

**How do you make an import model smaller?**

<details><summary>Show answer</summary>

First, I remove columns that nobody uses. I begin with the ones that have the most different values. That can be a time with seconds, or a number that's new in each row. If I need the time, I split it into a day and an hour. Then I load fewer rows: only the years that people ask about. If the questions allow it, I group the rows. I turn off Auto date/time. And I make new columns in Power Query or in the source, and not with DAX, because they're packed better.

</details>

**A measure is slow, but its result is right. What do you look for?**

<details><summary>Show answer</summary>

I look for work that's done again and again. A measure inside `SUMX` over a large table is the classic one: it asks a new question for each row. Then `FILTER` over a whole table, where a short condition on one column would be enough. And the same part twice, where a variable would save it once. I copy the query from the Performance analyzer into the DAX query view. There, I test the old and the new measure side by side.

</details>

**You want to load a table by day, and not each row. What do you ask first?**

<details><summary>Show answer</summary>

I ask for the list of questions. Does anybody ask about hours, or about a single order? Then a day is too coarse. Next, I look at each number. Sums can be added up later. An average can't, so I save the sum and the number of rows. The same goes for different customers. And I keep the fine rows at the source, because the next question always comes.

</details>

## Check your understanding

**1. A card shows 8,900 ms. Of these, 60 are *DAX query*, 30 are *Visual display*, and the rest is *Other*. Do you repair the card?**

<details><summary>Show answer</summary>

No. The card needs less than a tenth of a second for its own work. The rest of the time, it waits. Look for the visual with the long DAX query. If that one gets faster, the card gets faster, too.

</details>

**2. You've changed a measure. The page is much faster. What else must you check?**

<details><summary>Show answer</summary>

The numbers. Compare them with the ones that you wrote down before, for the total and for some rows. And measure again, three times. Perhaps the answer only came out of the cache.

</details>

**3. In a log, `message` always has the same long text. In `time`, nearly each value is different. Which column is heavier in Power BI?**

<details><summary>Show answer</summary>

`time`. Power BI packs equal values together, so one text a million times costs nearly nothing. In `time`, there's hardly anything to pack.

</details>

**4. You've grouped a log by day. Now somebody asks how long the shortest pause was. What do you do?**

<details><summary>Show answer</summary>

The daily table can't answer it, and an hourly table can't, either. The question needs the fine rows. So go back to the source, and work out the pauses there. Then save this result in the model. You don't need to load the whole log for it.

</details>

## Key takeaways

At one o'clock, Sunita opens the door at Station. Behind her, Shyam is carrying the front half of a sewing machine.

The old machine is standing still. Pankaj is sitting in front of it. His head lies on a piece of white cloth, and he's asleep. Beside him, there's the book with the accounts. It's closed.

Shyam puts the machine down on the floor. Then he takes off his shoes. For two hours, he works in his socks, and he doesn't drop a single screw.

At three, Pankaj wakes up. There are two sewing machines in the room. On the second chair sits Geeta. Today, two helpers look after her own shop at Lake Road.

> **Pankaj:** "I was only doing the paperwork."
>
> **Sunita:** "I know. And your paperwork snores. From today, do it at night, at home, in your bed."

Pankaj laughs first.

- Measure before you repair. Two people had two ideas, and both were wrong.
- *Other* is waiting. Look for the visual that makes the others wait.
- A measure inside `SUMX` asks one question for each row.
- Each visual asks for itself, again after each click.
- Many different values make a column heavy, and not a long text.
- Group rows only when you know the questions. Keep the fine data at the source.
- Never add up averages, or numbers of different people.
- Stop when it's fast enough.

In the evening, Ashok shows his page once more. He clicks. "One…", he says. The page is already there. He looks at Nisha. "And what shall I count now?"

Nisha doesn't answer. She has a letter in her hand. Four shops from the next town want pages like this, too. She needs a second person beside Rohan. On Monday, the first people come to introduce themselves. "And you," she says to Rohan, "will ask the questions."

## Next steps

- Now answer aloud: [18 interview questions about the model, measures and filters](#pbi-interview-tier1). One of the interviewer's own answers is wrong.
- And 18 more about the last five chapters: [time, pages, refresh, sharing and speed](#pbi-interview-tier2).
- Practise now, in the browser: [A small table, the same answers](#labs/lab-pbi-small-table). At a swimming pool, the board is slow. You build small tables, and the numbers must stay right.
- Keep the most important things of all eleven chapters beside you: [the cheat sheet](#pbi-cheatsheet).
- See again why a measure inside an iterator is so thorough: [Ch 6 · Four envelopes before six](#pbi-iterators).
- See again how to refresh only the last days of a large table: [Ch 9 · The page that looked perfect](#pbi-refresh).

## Sources

- Microsoft Learn: [Performance analyzer](https://learn.microsoft.com/en-us/power-bi/create-reports/performance-analyzer)
- Microsoft Learn: [Optimization guide for Power BI](https://learn.microsoft.com/en-us/power-bi/guidance/power-bi-optimization)
- Microsoft Learn: [Troubleshoot report performance](https://learn.microsoft.com/en-us/power-bi/guidance/report-performance-troubleshoot)
- Microsoft Learn: [Make an import model smaller](https://learn.microsoft.com/en-us/power-bi/guidance/import-modeling-data-reduction)
- Microsoft Learn: [Course: Optimize semantic model performance](https://learn.microsoft.com/en-us/training/modules/optimize-semantic-model-performance/)
- Microsoft Learn: [Avoid FILTER as a filter argument](https://learn.microsoft.com/en-us/dax/best-practices/dax-avoid-avoid-filter-as-filter-argument)
- Microsoft Learn: [Use variables in DAX](https://learn.microsoft.com/en-us/dax/best-practices/dax-variables)
- Microsoft Learn: [COLUMNSTATISTICS function](https://learn.microsoft.com/en-us/dax/columnstatistics-function-dax)
- Microsoft Learn: [Data points in each kind of visual](https://learn.microsoft.com/en-us/power-bi/visuals/power-bi-data-points)
- Microsoft Learn: [Visual interactions](https://learn.microsoft.com/en-us/power-bi/create-reports/service-reports-visual-interactions)
- Microsoft Learn: [One button for all slicers](https://learn.microsoft.com/en-us/power-bi/create-reports/buttons-apply-all-clear-all-slicers)
- Microsoft Learn: [Limits for the queries of a visual](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-set-visual-query-limits)
- Microsoft Learn: [Group rows in Power Query](https://learn.microsoft.com/en-us/power-query/group-by)
- Microsoft Learn: [Aggregations](https://learn.microsoft.com/en-us/power-bi/transform-model/aggregations-advanced)
- Microsoft Learning: [Lab: Optimize semantic model performance](https://github.com/MicrosoftLearning/mslearn-fabric/blob/2f862da67e103eff0b8ca57b6432f1f9b26195d7/Instructions/Labs/16-optimize-semantic-model-performance.md)
