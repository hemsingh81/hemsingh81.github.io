---
title: Ch 3 · Two dates and a train ticket
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Connect one calendar with two dates, give a date table the days it needs, and choose the direction of a filter. Learn what a dotted line does, when you need two calendars, and how many-to-many works. Told with a tailor who wants to travel in the busiest month of all. The numbers come from a real database.
---

"December is quiet. You can travel." The page shows two dresses for December, and a tailor runs off to buy a train ticket. But thirteen brides are waiting for December. The page hasn't lied. It has answered another question. After this page, you'll know which date a chart is really using, and how to give each question its own date.

## Learning objectives

After reading this page, you'll be able to:

- Say what a solid line and a dotted line do in the model view.
- Use the dotted line for one calculation.
- Build a calendar that has all the days it needs.
- Decide between one line in a measure and a second calendar.
- Connect two tables when both sides have many partners.
- Choose the direction of a filter, and say why "both" isn't the normal choice.

## In short

A **relationship** carries a filter from one table to another. In chapter 1, a line was missing. Here, there are too many lines, and that's harder to see.

Three rules carry you through nearly every model:

1. **Between two tables, only one line works by itself.** All the others are dotted, and they wait until somebody calls them.
2. **A calendar needs every day of every year in your data.** A day that isn't there becomes *(Blank)*.
3. **A filter travels in one direction.** Open the second direction only where a question needs it.

## Words you need

| Word | Simple meaning |
|---|---|
| Relationship | A line between two tables. A filter travels along it |
| Active | A solid line. Every visual uses it by itself |
| Inactive | A dotted line. It works only when a formula calls it |
| Date table | A table with one row for each day |
| Role | The job that a date does: the day of the order, the day of the wedding |
| Measure | A formula with a name. The program works it out when a visual needs it |
| Cardinality | How often a value can be there on each side: once or many times |
| Many-to-many | One dress has many extras, and one extra is on many dresses |
| Bridge | A small table in the middle that holds the pairs |

## Friday, ten o'clock: Pankaj wants to travel

It's Friday, 11 December, Rohan's fifth day at **Silai Ghar**, the company with the three tailor shops. Yesterday, Sunita asked two questions about her wedding dresses. "In which month did I take the most orders? And in which month must the most be ready?"

Today, somebody needs the second answer. Pankaj stands in the door. He runs the shop at Station, alone, with one machine. On his arm, there's a bag that's much too big for a normal Friday.

> **Pankaj:** "I haven't seen my mother since spring. I need one week. When is it quiet?"

Without him, the shop at Station is closed. And when a wedding dress is due, Sunita needs every tailor. So it must be a week without a wedding dress, in all three shops. And there's a second problem. The trains fill up. At four o'clock, the window at the railway station closes, and tomorrow the cheap seats may be gone.

> **Sunita:** "Ask Rohan. He has a page for that now."

Rohan sits up straight. The book with the red cover is clean since Tuesday. There are 25 dresses in the table *Dresses*, and each one has two dates:

| page | shop | ordered | needed_on | price |
|---|---|---|---|---|
| 1 | Old Market | 5 October 2026 | 14 November 2026 | 18,500 |
| 16 | Station | 10 November 2026 | 15 December 2026 | 17,500 |
| 25 | Old Market | 8 December 2026 | 27 February 2027 | 19,500 |

## Two dates, one calendar

In the model, there's one table with the name *Calendar*. It has one row for each day, with the month and the year. In chapter 1, it helped the table *Sales*. Now it can help *Dresses*, too.

Yesterday evening, Rohan drew two lines in the model view. First, he dragged `day` from *Calendar* onto `ordered`. A solid line appeared. Then he dragged `day` onto `needed_on`. A line appeared again, but this one was dotted. Now he opens the view once more:

```mermaid
flowchart TD
  C["Calendar: one row for each day"] -->|"solid: ordered"| D["Dresses: 25 rows"]
  C -.->|"dotted: needed_on"| D
```

He pulls at the second line a little with the mouse. It stays dotted.

Why does the program do that? Imagine a chart with a bar for December. The calendar chooses the days of December, and the filter runs to *Dresses*. If both lines worked at once, which dresses should come back? Those that were *ordered* in December, or those that are *needed* in December? The program can't guess it. So there's a fixed rule:

> **Rule:** Between two tables, only one line can be active. It's solid, and every visual uses it. All the others are inactive and dotted. The visuals don't use them.

This is how it looks on the real screen. The example is from Microsoft's own course. Here, two tables are connected by a dotted line:

**Power BI Desktop.** A line that isn't active.

<img src="shots/pbi-inactive-line.webp" width="412" height="359" loading="lazy" alt="Power BI Desktop: model view, a dotted line between the tables Salesperson and Sales.">

- **The dotted line**: this relationship exists, but no visual uses it by itself.
- **The 1**: the one side. Each person is in this table only once.
- **The star**: the many side. One person can have many sales.
- **The arrow**: the direction for a filter, if somebody calls this line.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/03-configure-semantic-model_u_image17.png">source</a>, 2025. The program changes over time.</p>

## December looks quiet

It's half past ten. Pankaj is looking over his shoulder. Rohan doesn't want to explain dotted lines now. He takes the month from *Calendar*, and counts the dresses:

| year_month | Dresses |
|---|---|
| 2026-10 | 12 |
| 2026-11 | 11 |
| 2026-12 | 2 |

He checks the total, as he has learned. 12 and 11 and 2 make 25. It fits.

> **Rohan:** "October was wild. But December has only two dresses!"
>
> **Pankaj:** "Two? Then I'll go on Monday!"

And he's out of the door, with his bag. Rohan smiles. Everything is right: the total, the months, the names. There's no *(Blank)*, and there's no message.

Stop here for a moment. The 25 is a correct number. So what's wrong with this table?

## The calendar from the milk shop

A minute later, Kavya comes in. She has a finished dress over her arm, and she looks for a pen.

> **Kavya:** "Why is Pankaj so happy?"
>
> **Rohan:** "He's going away on Monday. There are only two dresses in December."
>
> **Kavya:** "In *December*?"

She takes him by the sleeve and pulls him to the counter. On the wall behind it, there's a paper calendar. It's a present from the milk shop, with a cow on every page. For each wedding, Kavya has put a small gold star on the day. In December, you can hardly see the cow.

They count together. Thirteen stars.

Rohan goes back to his table, much slower than before. Two dresses were *ordered* in December. That's what the solid line says. But nobody had asked for that. Pankaj had asked when the dresses must be *ready*.

Next week alone, four dresses are needed. Three of them are from Station:

| page | shop | needed_on |
|---|---|---|
| 16 | Station | Tuesday, 15 December |
| 7 | Lake Road | Friday, 18 December |
| 10 | Station | Saturday, 19 December |
| 12 | Station | Sunday, 20 December |

> **Rule:** A total can't show you a wrong date. Every dress is counted once, whichever date you use. So always ask: "By which date is this chart counting?"

Kavya already has the telephone in her hand. Pankaj doesn't pick up. He's on his bicycle.

## Exchange the two lines?

What's the quickest repair? Rohan opens the settings of the solid line and takes away the tick at **Make this relationship active**. Then he sets the tick at the dotted one. Now the lines have changed places, and the chart shows December with 13.

He wants to show it to Kavya at once. Then he sees the other chart, the one for Sunita's first question. It's called *Orders per month*. A minute ago, it showed 12 for October. Now October has disappeared, and November has 3.

> **Nisha:** "You haven't repaired anything. You've only moved the mistake."

She's right. An active line isn't a setting of one chart. It's true for the *whole* model, for every page that anybody has built with it. The title of the chart still says *Orders*, and the numbers below it are weddings. Nobody gets a message.

So he puts the two lines back as they were. He needs both dates at the same time. There are two good ways, and he'll need both of them today.

## Call the dotted line in a measure

The first way is a small formula. In Power BI, a formula with a name is called a **measure**. Chapter 4 is all about them. For now, you only need to read this one. The language is called DAX:

```dax
Dresses ordered = COUNTROWS(Dresses)

Dresses needed =
CALCULATE(
    COUNTROWS(Dresses),
    USERELATIONSHIP('Calendar'[day], Dresses[needed_on])
)
```

The first measure counts the rows of *Dresses*. It says nothing about a line, so it uses the solid one.

The second measure counts the same rows. But it says: "For this one calculation, use the line between the day and `needed_on`." The solid line isn't used for that. `USERELATIONSHIP` calls the dotted line, only here and only now. All the other charts stay as they are.

Rohan puts both of them into one table:

| year_month | Dresses ordered | Dresses needed |
|---|---|---|
| *(Blank)* | | 9 |
| 2026-10 | 12 | |
| 2026-11 | 11 | 3 |
| 2026-12 | 2 | 13 |

There they are, both answers for Sunita. She took the most orders in October. The most must be ready in December. It's thirteen, as on the wall.

> **Watch out:** the formula can't invent a line. The dotted relationship must already be there in the model. Without it, you get an error message.

But one row in this table has no name. Nine dresses are needed in a month that's called *(Blank)*.

## Nine stars beside the calendar

"Has somebody typed a wrong date again?" asks Rohan. He looks at the nine rows. The dates are perfect: 9 January 2027, 16 January 2027, and so on, up to 27 February.

He walks to the counter once more. The paper calendar ends on 31 December. Under it, there are some more gold stars. They're simply stuck to the wall. He counts them. Nine.

> **Kavya:** "Where should I put them? The milk shop only gives me the new one in January!"

His model has the same problem as Kavya. The table *Calendar* has 365 rows, from 1 January to 31 December 2026. For a wedding in January 2027, there's no row on the one side. The program doesn't throw these dresses away. It adds an empty row to the calendar, and puts them there.

```mermaid
flowchart TD
  D["Dresses: 25"] --> A["16 find their day in 2026"]
  D --> B["9 find no day"]
  B --> E["Row (Blank)"]
```

> **Rule:** If a dimension shows *(Blank)*, look first for a missing row on the one side. The data can be right, and the calendar too short.

The repair is an old friend from chapter 2. Nisha gives him a second table for the year 2027. In the Power Query Editor, he selects *Calendar* and chooses **Append Queries**. He doesn't take *as New* this time. A new table would have no lines to the dresses. He also switches off *Enable load* for the helper table. Now *Calendar* has 730 rows, and every dress has a day:

| year_month | Dresses needed |
|---|---|
| 2026-11 | 3 |
| 2026-12 | 13 |
| 2027-01 | 5 |
| 2027-02 | 4 |

With two years in the calendar, a small thing becomes important. Rohan used to group by `month_name`. But *January* is now there twice, in 2026 and in 2027. In the table *Sales*, 29 pieces were sold in January 2026. The five wedding dresses are for January 2027. With the name alone, both stand in one row, as if they belonged together. So he groups by `year_month`. This text has the year at the front, and it's in the right order by itself.

## What a good calendar needs

A date table is a simple thing, but it has strict rules. Microsoft names five of them:

| Rule | Why |
|---|---|
| One column has the type *date* | The program must know that these are days |
| Every day is there only once | It's the one side of the line |
| No day is empty | An empty day can't be a partner |
| No day is missing in between | Calculations like "the month before" need every day |
| The years are complete | From the first to the last day of the year, also when the data ends earlier |

A year doesn't have to begin in January. Many companies count from April to March. That's fine, as long as it's a full year.

And where do you get such a table? If your database already has one, take that. It's the same for everybody then. Is there none at all? Then one line of DAX makes a new one:

```dax
Calendar = CALENDAR(DATE(2026, 1, 1), DATE(2027, 12, 31))
```

That gives you one column with the name *Date*. The columns for the month and the year, you add yourself. Rohan doesn't need this line today, because he already has a calendar.

There's also `CALENDARAUTO()`. It looks at all the dates in the model and takes full years around them. When a wedding for 2028 comes in, the table grows by itself at the next refresh. But look at the first and the last day. One mistyped date in the year 2062, and the calendar becomes very long.

After that, Rohan tells the program that this table is the calendar. He selects *Calendar*, opens the tab *Table tools*, chooses **Mark as date table**, and then the column `day`. In the course from Microsoft, it looks like this:

**Power BI Desktop.** The switch for a date table.

<img src="shots/pbi-date-table.webp" width="396" height="168" loading="lazy" alt="Power BI Desktop: the switch Mark as a date table is on, and the column Date is chosen.">

- **Mark as a date table**: this setting belongs to the table that you've selected.
- **On**: the switch. Now the program takes this table for calculations with time.
- **Choose a date column**: the column with one row for each day.
- **Validated successfully**: the program has checked it. No day is there twice, none is empty, and none is missing in between.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/04-create-dax-calculations_date-table.png">source</a>, 2025. The program changes over time.</p>

The check has a gap, and you know it already. A calendar that ends on 31 December 2026 passes. The program doesn't compare it with the dates of your dresses.

## The hidden calendars

Perhaps you ask yourself: "I've never made a calendar, and my charts had months anyway." That's possible. Power BI has an option with the name **Auto date/time**. When it's on, the program secretly builds a small calendar for date columns that have no other one. You notice it when you drag a date into a chart, and *Year*, *Quarter*, *Month* and *Day* appear by themselves.

For a quick look, that's nice. For a real model, it has limits:

| | Hidden calendars | Your own date table |
|---|---|---|
| How many? | One for each date column | One for the model, or one for each role |
| One slicer for sales *and* dresses? | No, each column has its own | Yes |
| Year from April to March? | No, always January to December | Yes |
| Own columns, like *wedding season*? | No | Yes |
| Size of the model | Grows with each date column | One small table |

> **The fact that decides:** is there more than one table with a date? If so, you want one slicer for all of them. Then you need your own calendar.

Many teams switch the option off for all new files. You find it under *File*, *Options and settings*, *Options*, *Data Load*.

## Who ordered for December?

It's twenty past eleven. Pankaj has called back from the railway station. He's standing in a queue, and there are eighteen people in front of him. "Find me a week!" he shouts. "I'll stay here!"

But first, Sunita wants to know something. She's thinking about next year.

> **Sunita:** "The dresses for December. When did people order them? If they all come in October, I need more people at the counter in October."

That's a new kind of question. It has *both* dates in it, at the same time. The rows should be the month of the order, and the columns the month of the wedding.

Rohan tries it with his two measures. It doesn't work. There's only one column `year_month` in the model. If he puts it into the rows, it can't be in the columns as well with another meaning. He'd need the calendar twice.

> **Nisha:** "Then take it twice."

In the tab *Modeling*, he chooses **New table**, and types one short line:

```dax
Needed calendar = 'Calendar'
```

That's a complete copy, with all its days. When the first calendar grows, the copy grows with it. Now he deletes the dotted line, and draws a new one from the copy. The two lines are solid, because each one comes from another table:

```mermaid
flowchart TD
  C["Calendar"] -->|"ordered"| D["Dresses"]
  N["Needed calendar"] -->|"needed_on"| D
```

Two small things belong to this step, and people forget them:

- **The names.** In the copy, he renames `year_month` to `needed_month`. Otherwise, there would be two fields with the same name, and next week nobody would know which is which.
- **The measures.** *Dresses needed* called the dotted line. That line is gone, so the measure shows an error now. He deletes it. The other measure gets a new name, *Number of dresses*. Now the calendar in the visual decides by which date it counts.

And here's Sunita's answer:

| Ordered in | Nov 2026 | Dec 2026 | Jan 2027 | Feb 2027 | Total |
|---|---|---|---|---|---|
| 2026-10 | 3 | 8 | 1 | | 12 |
| 2026-11 | | 5 | 4 | 2 | 11 |
| 2026-12 | | | | 2 | 2 |
| Total | 3 | 13 | 5 | 4 | 25 |

Of the thirteen dresses for December, eight were ordered in October and five in November. So Sunita needs more people at the counter in October, and more people at the machines in December. She writes both on a piece of paper and puts it into the red book.

One calendar that does two jobs is called a **role-playing dimension**. It's like an actor who plays the uncle and the policeman. If both must be on the stage together, you need two actors.

## One dotted line, or two calendars?

Both ways are correct. Rohan has used both of them within an hour. Which one should you take?

| | Dotted line and `USERELATIONSHIP` | A calendar for each role |
|---|---|---|
| What do you build? | A measure for each number that uses the second date | One more table, and new names |
| Both dates in one visual? | Two measures side by side: yes. Rows by one date, columns by the other: no | Yes |
| Slicer for the second date? | No, the slicer uses the solid line | Yes |
| Many measures? | Each one is needed twice | One measure works with both |
| Size | Nothing more | One more small table |
| Danger | Somebody forgets the function, and gets the other date | Two calendars with the same field names |

> **The fact that decides:** does anybody want to *filter* or *group* by both dates at once? If so, take two calendars. If only a few numbers need the second date, the dotted line is enough.

Microsoft recommends active lines whenever that's possible. The reason is simple. A person who builds a page doesn't have to know anything about a hidden second line.

There's one more point for later. In chapter 10, you'll meet rules that decide which rows a person may see. Those rules travel only along active lines, and a measure can't call a dotted one for them.

## A dress with beads and a veil

Ten to twelve. There are still twelve people in front of Pankaj. And Ashok, who looks after the money, looks in at the door. He's ordering supplies.

> **Ashok:** "Beads, mirrors, veils. How many dresses have each of them?"

One dress can have several extras. Page 6 has beads *and* small mirrors. And beads are on many dresses. So there are many on both sides. That's a **many-to-many** relationship.

You can't write it into one of the two tables. A column *extra* in *Dresses* would have to hold two values. So you put a third table in the middle, with one row for each pair. It's called a **bridge**:

```mermaid
flowchart TD
  E["Extras: 3 rows"] --> B["DressExtras: 37 rows"]
  D["Dresses: 25 rows"] --> B
```

| page | extra |
|---|---|
| 5 | Veil |
| 6 | Beads |
| 6 | Mirrors |

In the SQL track, you've met such a table with the name *junction table*. It's the same idea: two simple lines, each from one to many, and the pairs in the middle.

## The same number three times

The program has already drawn both lines, because the columns have the same names. Rohan puts *extra* beside the number of dresses:

| extra | Number of dresses |
|---|---|
| Beads | 25 |
| Mirrors | 25 |
| Veil | 25 |

This time, he doesn't run outside. On Monday, he had 377 three times. He knows that picture. The filter doesn't arrive.

But no line is missing. He looks at the arrows. *Extras* filters the bridge, and that works. From the bridge, the filter should go on to *Dresses*. But the arrow there points the other way, from *Dresses* to the bridge. The filter stands at the end of a one-way street.

So he opens this one line, and changes the **Cross-filter direction** from *Single* to **Both**. In the course from Microsoft, the same thing looks like this:

**Power BI Desktop.** A line that filters in both directions.

<img src="shots/pbi-both-arrow.webp" width="438" height="337" loading="lazy" alt="Power BI Desktop: model view, the line between Region and SalespersonRegion has a double arrow.">

- **The two arrows**: the filter may now travel up and down.
- **SalespersonRegion**: the bridge. It holds only pairs of keys.
- **The 1**: the one side. Each region is there once.
- **The star**: the many side, at the bridge.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/03-configure-semantic-model_u_image14.png">source</a>, 2025. The program changes over time.</p>

Now the numbers are different:

| extra | Number of dresses |
|---|---|
| Beads | 13 |
| Mirrors | 13 |
| Veil | 11 |
| Total | 25 |

> **Ashok:** "Thirteen, thirteen, eleven. That's thirty-seven. Below it, there's twenty-five. Your page is wrong!"

But it isn't. Twelve dresses have two extras, so they stand in two rows. The total counts each dress once. With many-to-many, the rows may add up to more than the total. Write a small sentence beside such a table. Otherwise, somebody like Ashok will ask you every week.

## Why not "Both" everywhere?

"That was easy," says Rohan. "Why don't I set *Both* on every line? Then every filter arrives everywhere."

Nisha takes a pencil and draws two ways from *Calendar* to *Dresses*. In her drawing, the shops are connected with the dresses, too. The first one is direct: the day of the order. For the second one, all the lines are set to *Both*, and the filter makes a long walk:

```mermaid
flowchart TD
  C["Calendar: October"] --> D["Dresses"]
  C --> S["Sales"]
  S --> H["Shops"]
  H --> D
```

The direct way says: dresses that were *ordered* in October. The long way says: dresses of all the shops that *sold something* in October. These are two different questions. Which one does the chart answer?

That's an **ambiguous** model. Sometimes, the program refuses to switch on such a line. In other cases, it accepts it, and chooses a way by fixed rules. Here, it would take the direct way. But very few people know these rules. Then somebody reads a number, and can't say what it means.

| | Single | Both |
|---|---|---|
| Direction | From the one side to the many side | Both ways |
| Good for | Nearly every line in a star | A bridge, and a line from one to one |
| Danger | A filter doesn't arrive, and you see the same number in each row | Several ways, and slower visuals |

> **Rule:** *Single* is the normal case. Set *Both* on one line, for one question that you can say in a sentence.

## A key that is there twice

One thing is still missing: the shops. *Dresses* has the name of the shop, and no key. So Rohan drags `shop` from *Shops* onto `shop` in *Dresses*. The program suggests *Many to many*. That's strange. A dress belongs to one shop.

He remembers it from Monday. *Lake Road* has two rows in *Shops*, because it got a third machine in June. So the name is there twice, and it can't be the one side.

There are four kinds of lines. The program looks at the values and suggests one of them:

| Cardinality | Meaning | When |
|---|---|---|
| One to many | One shop, many dresses | The normal line of a star |
| Many to one | The same line, seen from the other side | The same |
| One to one | One row here, one row there | Rare. Often, one table would be enough |
| Many to many | No side is unique | First look for a wrong column or a double key |

Should he just accept *Many to many*? For each name, the numbers would even be right. But let somebody group by the number of machines. The six dresses from Lake Road would be counted under two machines *and* under three machines.

So he makes a small table *Shop names*. He chooses **Enter data**, and types three rows, one for each name. From there, he draws two simple lines: one to *Shops*, and one to *Dresses*. Now one slicer with the name of the shop filters the sales and the dresses:

| Shop | Dresses |
|---|---|
| Lake Road | 6 |
| Old Market | 11 |
| Station | 8 |

He still can't group the dresses by the number of machines. That's honest: a dress in this table doesn't say if it belongs to the shop with two machines or with three.

> **The opposite mistake is worse.** The program can only see today's values. If a column has no double values *today*, it may suggest the one side. If a double value comes in tomorrow, the whole refresh stops with an error. So ask what a column *means*, and not only what's in it now.

## A week for Pankaj

Half past twelve. Four people are still in front of him. Now the page can answer the question that he really asked. Rohan takes the *Needed calendar* and lists the dresses around the new year:

| needed_on | Dresses |
|---|---|
| Monday, 28 December | 1 |
| Wednesday, 30 December | 1 |
| Saturday, 9 January | 2 |
| Saturday, 16 January | 1 |

Between the last day of December and the eighth of January, there's nothing. Not one bride in nine days.

But he doesn't shout it into the telephone yet. He takes his laptop to the counter. Kavya puts her finger on the paper calendar. The 28th has a star, and the 30th has one. Then she counts the stars on the wall. Rohan reads the nine dates aloud, and she nods nine times.

> **Rohan:** "Pankaj? From the thirty-first of December. And be back on the eighth of January!"
>
> **Pankaj:** "New year with my mother? She'll cook for forty people!"

There's a noise on the line. It's the man at the window. He wants to know if Pankaj is buying a ticket, or if he's only here to talk.

## The same in SQL

Perhaps you come from the SQL track. Then you've seen all this before. Two dates and one calendar simply mean that you join the same table twice, with two names:

```sql
SELECT o.year_month AS ordered_in,
       n.year_month AS needed_in,
       COUNT(*)     AS dresses
FROM dresses d
JOIN calendar o ON o.day = d.ordered
JOIN calendar n ON n.day = d.needed_on
GROUP BY o.year_month, n.year_month
ORDER BY ordered_in, needed_in;
```

The names `o` and `n` are the two roles. In Power BI, the copy of the calendar does the same job. And there's one difference that you should know. In SQL, the word `JOIN` leaves out a dress without a partner. In Power BI, a line from one to many keeps it, and shows it under *(Blank)*. That's why the nine dresses could be found at all.

| In Power BI | In SQL |
|---|---|
| Active line | The normal `JOIN` in your query |
| `USERELATIONSHIP` | Another column after `ON`, for this query only |
| Two calendars | The same table twice, with two names |
| Row *(Blank)* | `LEFT JOIN` without a partner |
| Total with a bridge | `COUNT(DISTINCT page)` |

## Try it with the same tables

You can build the same model: [silai-ghar-weddings.xlsx](files/silai-ghar-weddings.xlsx), with eight sheets. *Dresses* is the clean version of the red book. *Calendar* ends in December 2026, and *Calendar2027* is the second year.

1. Load everything. The program may have drawn some lines by itself. Keep the ones for `page`, `extra` and `garment_key`, and the one between *Calendar* and *Sales*. Delete a line between the two calendars, if there is one. Then draw the two lines from *Calendar* to *Dresses*.
2. Write the two measures, one by one, and put `year_month` from *Calendar* beside them. You should get 12, 11 and 2 for the orders, and 3, 13 and 9 without a month for the weddings.
3. In *Transform data*, append *Calendar2027* to *Calendar*, and switch off *Enable load* for *Calendar2027*. The nine dresses move to January and February.
4. Mark *Calendar* as a date table. Then make the second calendar, and build the table with both months.
5. Connect the extras. First you see 25 three times, and with *Both* you see 13, 13 and 11.

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| The total is right, but the months seem strange | The visual uses the other date | Look which line is solid |
| Every row has the same number | A filter doesn't arrive | Look for a missing line, or an arrow in the wrong direction |
| *(Blank)* in a list of months | Some dates aren't in the calendar | Add full years to the calendar |
| *January* is much too high | Two years stand in one row | Group by year and month together |
| `USERELATIONSHIP` gives an error | This relationship doesn't exist in the model | Draw the line first. It may be dotted |
| The rows add up to more than the total | Many-to-many. Some rows count twice | That's correct. Write it beside the table |
| The program suggests *Many to many* | No column is unique | Look for a double key, or the wrong column |
| The refresh stops because of double values | The one side has a value twice | Repair the dimension, not the line |

Only two of these eight stop you with a message, the fifth and the last. All the others look like a normal page.

## Production checklist: before others use the model

- [ ] For each date on the page, I can say which one it is: ordered, needed, paid.
- [ ] The calendar covers full years, from the first to the last date in *all* tables.
- [ ] The calendar is marked as a date table.
- [ ] Charts group by year and month, and not by the name of the month alone.
- [ ] Each dotted line has a measure that calls it. Otherwise, I delete the line.
- [ ] Fields from a second calendar have their role in the name.
- [ ] I can say for each line with *Both* which question needs it.
- [ ] Each one side has a key that will *always* be unique.

## Interview corner

Questions about relationships are asked in nearly every Power BI interview. The interviewer wants to hear a reason, and not only the name of a function.

**1. A table with orders has an order date and a delivery date. How do you connect them with the calendar?**

<details><summary>Show answer</summary>

Both columns can have a line to the same calendar, but only one can be active. Perhaps only a few numbers need the delivery date. Then the second line stays inactive, and a measure calls it with USERELATIONSHIP. Do people want to filter by both dates at once? Then I make a second calendar for the delivery. Its fields get clear names, and both lines are active.

</details>

**2. What does a filter in both directions do, and when do you use it?**

<details><summary>Show answer</summary>

Normally, a filter travels from the one side to the many side. With both directions, it also travels back. I need that for a bridge table between two dimensions. I don't use it everywhere, because then there can be several ways between two tables. The numbers become hard to explain, and the visuals can get slower.

</details>

**3. A slicer for the month shows an empty entry. What do you check first?**

<details><summary>Show answer</summary>

I check if the calendar has all the days. If the fact table has a date that isn't in the calendar, Power BI puts it under Blank. So I compare the first and the last date of the data with those of the calendar. After that, I look for rows that have no date at all.

</details>

**4. The rows of a table add up to 37, but the total says 25. Is that a mistake?**

<details><summary>Show answer</summary>

Not if there's a many-to-many relationship. A dress with two extras is counted in two rows, but only once in the total. I check it with one example that I can count by hand. Then I write a note beside the table, so that nobody adds up the rows.

</details>

## Check your understanding

**1. Rohan's first table for Pankaj had the right total of 25. Why was it still wrong?**

<details><summary>Show answer</summary>

It counted each dress in the month of its order. Pankaj had asked for the month of the wedding. The total is the same for both dates, so it couldn't show the mistake.

</details>

**2. Why isn't it a good repair to exchange the solid and the dotted line?**

<details><summary>Show answer</summary>

The active line counts for the whole model. All the other charts would change as well, and their titles would still say the old thing.

</details>

**3. Nine dresses stood under Blank. Were their dates wrong?**

<details><summary>Show answer</summary>

No, the dates were right. The calendar ended on 31 December 2026, and these weddings are in 2027. A full second year was missing.

</details>

**4. Sunita wants a slicer for the month of the order and another one for the month of the wedding, on the same page. What do you build?**

<details><summary>Show answer</summary>

Two calendars, one for each role. With only one calendar, both slicers would use the same solid line.

</details>

## Key takeaways

At ten past two, Pankaj comes back. He puts his ticket on the counter, between the beads and the telephone. *31 December*, it says. Kavya looks at it closely. Then she takes a gold star and sticks it on the paper calendar, on the thirty-first of December.

- A solid line works by itself, and a dotted line waits for a call.
- A total can be right while every month is wrong. Ask by which date you're counting.
- `USERELATIONSHIP` uses the dotted line for one calculation.
- To filter by two dates at once, you need two calendars.
- A calendar needs full years, for all the dates in all the tables.
- Many-to-many needs a bridge, and the rows may add up to more than the total.
- *Single* is the normal direction. *Both* needs a reason.

Sunita has one more question before the weekend. "What does a wedding dress bring in, on average?" Rohan takes the averages of the three shops, adds them up and divides by three. It's 19,131 rupees. At the same moment, Ashok looks up from his calculator. He has 19,596. They both add it up again. Nobody has made a mistake. That's a job for chapter 4.

## Next steps

- Go on with the two averages and a contract for forty dresses: [Ch 4 · Forty dresses at the average price](#pbi-measures).
- Practise now, in the browser: [Tickets for the village theatre](#labs/lab-pbi-two-dates). A show has a day on which you buy, and a day on which you go.
- Read again how one line carries a filter: [Ch 1 · From four tables to one page](#pbi-first-report).
- See where the double row for Lake Road comes from: [Ch 10 · The star schema](#sql-star).
- Go back to the messy book that gave you the dates: [Ch 2 · The book that three people typed](#pbi-power-query).

## Sources

- Microsoft Learn: [Model relationships in Power BI Desktop](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-relationships-understand)
- Microsoft Learn: [Active or inactive relationships](https://learn.microsoft.com/en-us/power-bi/guidance/relationships-active-inactive)
- Microsoft Learn: [Many-to-many relationships](https://learn.microsoft.com/en-us/power-bi/guidance/relationships-many-to-many)
- Microsoft Learn: [Relationships in both directions](https://learn.microsoft.com/en-us/power-bi/guidance/relationships-bidirectional-filtering)
- Microsoft Learn: [Design guidance for date tables](https://learn.microsoft.com/en-us/power-bi/guidance/model-date-tables)
- Microsoft Learn: [Set and use date tables](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-date-tables)
- Microsoft Learn: [Auto date/time guidance](https://learn.microsoft.com/en-us/power-bi/guidance/auto-date-time)
- Microsoft Learn: [USERELATIONSHIP](https://learn.microsoft.com/en-us/dax/userelationship-function-dax)
- Microsoft Learn: [Relationship troubleshooting](https://learn.microsoft.com/en-us/power-bi/guidance/relationships-troubleshoot)
- Microsoft Learning: [Course PL-300, labs 3 and 4](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
