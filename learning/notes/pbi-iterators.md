---
title: Ch 6 · Four envelopes before six
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Learn how a formula goes through a table row by row, with SUMX, AVERAGEX and RANKX. See why three right rows can have a wrong total, what RELATED brings from another table, and why a measure inside such a formula works when a simple SUM doesn't. Told with the pay of four tailors who want to go home. The numbers come from a real database.
---

"The hours, times the money for one hour." It's the easiest formula of the week. Three shops, three right numbers. And below them, there's a total that's nearly three times too high. After this page, you'll know why this happens. You'll also know how a formula goes through a table row by row, and how to choose the right table.

## Learning objectives

After reading this page, you'll be able to:

- Explain why the rows of a table can be right and the total wrong.
- Use `SUMX` and `AVERAGEX` to calculate row by row.
- Get a value from another table with `RELATED`.
- Say what's different between a row context and a filter context.
- Explain why a measure inside `SUMX` sees one row, and a `SUM` doesn't.
- Choose the right list for a formula, and choose between a measure and a column.

## In short

Some calculations must happen in each row first. Hours times money per hour is one of them, because the money is different in each shop.

1. **`SUMX` goes through a table row by row.** In each row, it works out a small formula. At the end, it adds up the results.
2. **While it stands in a row, there's a row context.** The formula knows the values of this one row. But a row context doesn't filter anything.
3. **`RELATED` brings a value from another table**, along the line between the two tables.
4. **A measure inside `SUMX` turns the row into a filter.** A simple `SUM` doesn't do that.

And before you write such a formula, finish this sentence: **"for each …"** The word after it is the list that you need.

## Words you need

| Word | Simple meaning |
|---|---|
| Iterator | A function that goes through a table row by row, like `SUMX` |
| Row context | "I'm in this row now." The formula knows the values of one row |
| `RELATED` | Brings one value from the table on the other side of a line |
| Context transition | A row becomes a filter, because a measure is used inside it |
| Rank | A place in a list: first, second, third |

## Saturday, five o'clock: four envelopes

The sweets are gone, and it's getting dark in Old Market. Ashok sits at the counter with a small cash box. In front of him, there are four empty envelopes, one for each tailor in this shop. It's the pay for the wedding dresses that are ready.

> **Ashok:** "At six, the four of them go home. The other two shops get their money on Monday. The box has 60,000 rupees in it. That should be enough."

The rule is simple: the hours on the tags, times the money for one hour. Only this amount isn't the same everywhere. In Old Market, they sew beads by hand, so they get more:

| Shop | Money per hour |
|---|---|
| Lake Road | 100 rupees |
| Old Market | 130 rupees |
| Station | 110 rupees |

Rohan needs these three numbers in his model. The table *Shop names* already has one row for each shop. He typed it himself in chapter 3, with **Enter data**. So he opens Power Query again.

**Power BI Desktop, Power Query.** The list of the steps, with a gear at the end of each row.

<img src="shots/pbi-source-gear.webp" width="265" height="124" loading="lazy" alt="Power Query: the list Applied Steps with Source, Navigation and Filtered Rows. Each step has a small gear on the right side.">

- **Source**: the first step. It says where the table comes from.
- **The gear**: it opens the settings of a step again. For a table that you've typed, you see your small table, and you can add a column.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/02-transform-data-power-bi_image17.png">source</a>, 2025. The program changes over time.</p>

He adds the column `money per hour`, and types three numbers. Then he clicks the small sign beside the name of the new column, and chooses **Whole number**. A sum needs numbers, and not text. He made *Hours worked* yesterday. So he only needs one more measure. All week, he has learned one sentence: first add up. So he adds up the hours, he adds up the money, and he multiplies:

```dax
Pay first try =
SUM(Dresses[hours]) * SUM('Shop names'[money per hour])
```

Ashok bends over the screen.

| Shop | Hours worked | Pay first try |
|---|---|---|
| Lake Road | 92 | 9,200 |
| Old Market | 240 | 31,200 |
| Station | 122 | 13,420 |
| Total | 454 | 154,360 |

He looks at the total. Then he looks into his cash box. Then he sits down.

> **Ashok:** "A hundred and fifty-four thousand? For ten dresses? Then we've sewn for the tailors, and not for Sunita."

## Three right rows and a wrong total

Rohan checks the first row with his phone. 92 hours, times 100 rupees: 9,200. Right. 240 times 130 is 31,200. Right. 122 times 110 is 13,420. Also right. So he adds up the three numbers. It's 53,820. But the page says 154,360.

You know the reason, if you remember chapter 4. The total isn't the sum of the rows above it. The total is a cell of its own, and it works out the whole formula again. In this cell, there's no filter for a shop. So the program does this:

| | In the row *Station* | In the total |
|---|---|---|
| `SUM(Dresses[hours])` | 122 | 454 |
| `SUM('Shop names'[money per hour])` | 110 | 100 + 130 + 110 = 340 |
| Result | 13,420 | 154,360 |

340 rupees for one hour! Nobody in the company gets that. It's the money of three people for one hour of work. In the row of one shop, the sum has only one value, so nobody notices the mistake.

Yesterday, *first add up, then divide* was right. What's different today?

> **Rule:** For an average or a rate, first add up, and divide at the end. For *amount times price*, first multiply in each row, and add up at the end.

A second test makes it even clearer. If Rohan puts the months into the rows, every number is wrong. For December, the page says 105,740. The right number is 35,810. The month doesn't choose a shop, so each month uses 340 rupees.

## A quick repair that's worse

It's a quarter past five. Behind the door, somebody laughs, and a sewing machine stops. Rohan has an idea that sounds good:

> **Rohan:** "Of course! I can't *add up* the money per hour. I need the average."

He changes one word:

```dax
Pay second try =
SUM(Dresses[hours]) * AVERAGE('Shop names'[money per hour])
```

The three rows are still right. And now, the total is 51,453. Ashok stands up again. This number fits into his box. It looks like a normal amount for ten dresses.

But 9,200 and 31,200 and 13,420 make 53,820. So 2,367 rupees are missing. Where are they?

The average of 100, 130 and 110 is 113.33. In this average, each shop counts the same. But more than half of the hours come from Old Market, and there, one hour costs 130. It's the same mistake as the *average of averages* in chapter 4. It only looks different.

Look at the two mistakes side by side:

| | First try | Second try |
|---|---|---|
| Total | 154,360 | 51,453 |
| How far away from 53,820 | Nearly three times too high | 4 percent too low |
| Who notices it | Everybody, immediately | Nobody, until an envelope is too thin |

> **The bigger mistake is the smaller danger.** A number that looks possible is the one that you must check.

## What Ashok does with his pencil

Ashok doesn't wait for the third try. He takes the ten tags from Kavya's biscuit tin, and a sheet of paper. For each tag, he writes one row:

| page | Shop | Hours | Money per hour | Pay |
|---|---|---|---|---|
| 1 | Old Market | 52 | 130 | 6,760 |
| 2 | Old Market | 62 | 130 | 8,060 |
| 3 | Lake Road | 44 | 100 | 4,400 |
| 4 | Old Market | 70 | 130 | 9,100 |
| 5 | Station | 30 | 110 | 3,300 |
| 6 | Old Market | 56 | 130 | 7,280 |
| 9 | Station | 29 | 110 | 3,190 |
| 11 | Lake Road | 48 | 100 | 4,800 |
| 16 | Station | 36 | 110 | 3,960 |
| 19 | Station | 27 | 110 | 2,970 |

Then he adds up the last column: 53,820.

Watch what he does, because it's exactly what the computer must do. He puts his finger on one tag. He reads the hours. He looks at the shop, and finds the money per hour in the small table. He multiplies. Only then does his finger go to the next tag. The adding up comes at the very end.

While his finger is on a tag, he knows everything about this one dress. In DAX, that's called a **row context**: "I'm in this row now."

> **Rohan:** "That's all? Then the page can do it, too. I only have to show it where the finger goes."

## SUMX goes row by row

The finger has a name. It's `SUMX`:

```dax
Pay =
SUMX(
    Dresses,
    Dresses[hours] * RELATED('Shop names'[money per hour])
)
```

There are two things in the brackets. In the first place stands the **table** that the function goes through. In the second place stands the **small formula** that it works out in each row.

```mermaid
flowchart TD
  A["Take the next dress"] --> B["Read its hours"]
  B --> C["Get the money per hour of its shop"]
  C --> D["Multiply"]
  D -->|"more dresses"| A
  D -->|"no more"| E["Add up all the results"]
```

`SUMX` goes through 25 dresses. Fifteen of them have no hours yet, so their result is empty. An empty result adds nothing. The other ten give the numbers from Ashok's sheet:

| Shop | Pay first try | Pay |
|---|---|---|
| Lake Road | 9,200 | 9,200 |
| Old Market | 31,200 | 31,200 |
| Station | 13,420 | 13,420 |
| Total | 154,360 | 53,820 |

Now the total is right, too. In the total cell, there's no filter for a shop. But that doesn't matter any more. `SUMX` goes through all the dresses, and each dress brings its own money per hour.

And what happened to the filter context? It's still there, and it still comes first. In the row *Station*, the filter leaves eight dresses. Then `SUMX` goes through these eight.

> **First filter, then go through the rows that are left.** So one formula works for a shop, for a month and for the total.

A function that goes through a table like this is called an **iterator**. In DAX, many of them have an X at the end of the name.

## How RELATED walks along the line

One word in the formula is still new. Why can't Rohan simply write `Dresses[hours] * 'Shop names'[money per hour]`? He tries it, and the program refuses. It says that *a single value for the column can't be determined*.

It's right. The finger is on a row of *Dresses*. In this row, there are hours, a price and the name of a shop. The money per hour isn't there. It's in another table, and that one has three rows. Which of them should the program take?

`RELATED` gives the answer: follow the line, and take the row on the other side. The dress on page 5 belongs to Station. The line leads to the row *Station* in *Shop names*. There, the program finds 110.

That works because of the direction. Many dresses belong to *one* shop. So from the dress, there's always exactly one row on the other side.

| You're in a row of … | You want … | You write |
|---|---|---|
| *Dresses* (the many side) | One value of its shop | `RELATED('Shop names'[money per hour])` |
| *Shop names* (the one side) | All the dresses of this shop | `RELATEDTABLE(Dresses)` |

In the second direction, you get a whole table, and not one value. So you must do something with it, for example count its rows: `COUNTROWS(RELATEDTABLE(Dresses))`.

If you know Excel, `RELATED` is like a lookup from one sheet to another. But you don't say *how* the two rows belong together. The line in the model has said it already.

> **No line, no `RELATED`.** If the program says that the column doesn't have a relationship, look at the model first, and not at the formula.

## A row isn't a filter

Twenty-five past five. The number is right, and there's still time. He wants to understand it better, so he plays with the formula. "Hours are always a `SUM`," he thinks. "In every measure of this week, there was a `SUM` around them." So he puts one in:

```dax
Pay with SUM inside =
SUMX(
    Dresses,
    SUM(Dresses[hours]) * RELATED('Shop names'[money per hour])
)
```

The total says 1,321,140. More than a million.

> **Ashok:** "Now I have to sell the shops, too."

What has happened? The finger is on the first dress. The row context knows this row. But `SUM` doesn't ask for the finger. `SUM` always adds up a whole column, with all the rows that the *filter context* leaves. In the total, that's 454 hours. So for each of the 25 dresses, the program multiplies 454 hours by the money per hour. Then it adds up these 25 huge numbers.

This is the point that's hard for most people, so read it slowly. There are two kinds of context, and they do different jobs:

| | Filter context | Row context |
|---|---|---|
| Question | Which rows are left? | In which row am I now? |
| Where it comes from | Rows, columns, slicers, Filters pane, `CALCULATE` | `SUMX` and its friends, and calculated columns |
| Who listens to it | `SUM`, `COUNTROWS`, and each measure | A column that stands alone, like `Dresses[hours]`, and `RELATED` |
| Does it filter? | Yes | No |

> **Rule:** Inside an iterator, a column alone gives the value of the row. A `SUM` around it forgets the row.

## Why a measure works and SUM doesn't

He tries one more thing. There's already a measure for the hours. It's called *Hours worked*, and there's nothing in it except `SUM(Dresses[hours])`. So it should give the same huge number:

```dax
Pay with a measure inside =
SUMX(
    Dresses,
    [Hours worked] * RELATED('Shop names'[money per hour])
)
```

The total says 53,820. That's the right number.

Rohan looks at the two formulas for a long time. In the first one, there's `SUM(Dresses[hours])`. In the second one, there's a measure, and inside it, there's exactly the same thing. How can they be different? He calls Nisha. She's standing in a queue in front of a cinema.

> **Nisha:** "Each measure brings its own `CALCULATE`. You don't see it, but it's always there."

So the program reads `[Hours worked]` as `CALCULATE(SUM(Dresses[hours]))`. And you know from chapter 5 what `CALCULATE` does: it changes the filter context. If it stands inside a row, it takes the values of this row, and makes filters from them. *Page is 1, shop is Old Market, hours is 52*, and so on. After that, only this one dress is left. Its sum is 52.

This change has a name: **context transition**. A row becomes a filter. Here are the two ways side by side:

```mermaid
flowchart TD
  R["Row of page 1"] --> M["Hours worked, a measure"]
  R --> S["SUM of the hours"]
  M --> F["The row becomes a filter"]
  S --> N["The row is forgotten"]
  F --> X["52 hours"]
  N --> Y["454 hours"]
```

The table shows all four ways to ask for the hours:

| Inside `SUMX(Dresses, …)` | What the program sees for page 1 | Total |
|---|---|---|
| `Dresses[hours]` | The value in the row: 52 | 53,820 |
| `SUM(Dresses[hours])` | All the hours: 454 | 1,321,140 |
| `[Hours worked]` | The row as a filter, so 52 | 53,820 |
| `CALCULATE(SUM(Dresses[hours]))` | The same as the measure: 52 | 53,820 |

> **Rohan:** "So which one should I take?"
>
> **Nisha:** "The first one. If the value is in the row, just read it. I must go, the film begins."

There are two reasons for her answer. With a measure, the program must build a new filter for each row. With millions of rows, that can be slow. And there's a trap. Sometimes, two rows of a table are exactly the same in all their columns. Then the filter fits both of them. Then each of the two gets the sum of both, and your total is too high. *Dresses* has a page number, so no two rows are the same. Not every table has something like that.

When *do* you need a measure inside? When you go through a list that doesn't have the value in it. That's the next step.

## For each what?

The program doesn't have to go through the dresses. There's also a shorter way. In one shop, each hour costs the same. So it's enough to go through the three shops:

```dax
Pay by shop =
SUMX(
    'Shop names',
    [Hours worked] * 'Shop names'[money per hour]
)
```

Three steps, and not 25. The result is 53,820 again. Now the finger is on a shop. The money per hour is in this row, so there's no `RELATED`. But the hours aren't there. So here, Rohan needs the measure. It turns the shop into a filter, and the filter travels along the line to the dresses.

The same idea helps with averages. `AVERAGEX` goes through a list, too, but at the end, it takes the average. Look at these two:

```dax
Pay for one dress =
AVERAGEX(Dresses, Dresses[hours] * RELATED('Shop names'[money per hour]))

Income for one month =
AVERAGEX(VALUES('Needed calendar'[needed_month]), [Dress income])
```

The first one says 5,382 rupees. That's 53,820 divided by ten dresses. The other 15 have an empty result, and `AVERAGEX` leaves empty results out.

The second one says 122,475 rupees. `VALUES` makes a list with each month once. In four of them, a dress is needed. The income of 489,900, divided by four months, is 122,475.

So the same table can give very different averages. It depends on the list:

| For each … | The list | Average income |
|---|---|---|
| Dress | `Dresses` | 19,596 |
| Shop | `'Shop names'` | 163,300 |
| Month | `VALUES('Needed calendar'[needed_month])` | 122,475 |

> **The fact that decides:** say the rule aloud, and listen for "for each". For each dress? Then go through *Dresses*. For each shop? Then go through *Shop names*.

It sounds simple. Twenty minutes later, Rohan forgets it.

## Ten to six: an envelope comes back

There's one more thing in the pay. Last Monday, Sunita made a promise in the workshop: "Your eyes hurt after so many beads. For each dress with fifty hours or more, there's an extra 500 rupees." In the workshop, they call them *the heavy dresses*.

Rohan knows that. He writes it quickly, and he's proud, because now he can do it without help. The last formula went through the shops. So he takes the shops again:

```dax
Extra first try =
SUMX('Shop names', IF([Hours worked] >= 50, 500))
```

The page says 500 for each shop, and 1,500 for all of them. The program shows no error. Ashok adds 500 rupees to the 31,200 for Old Market. He divides it by four, and puts 7,925 rupees into each envelope. At ten to six, the four tailors come to the counter.

The oldest one counts the money. Then he puts his envelope back on the counter, very politely.

> "Madam promised something for each heavy dress. I sat four evenings on the one with the mirrors. We had four of them."

Rohan opens the biscuit tin. The tags of Old Market say 52, 62, 70 and 56. All four have fifty hours or more. In Lake Road and at Station, there isn't a single one. So Old Market should get 2,000 rupees, and the other two shops should get nothing.

What did his formula ask? It went through the *shops*. For each shop, it asked: "Are there fifty hours or more?" With 92, 240 and 122 hours, the answer was always yes. But Sunita had said: for each *dress*.

```dax
Extra =
SUMX(Dresses, IF(Dresses[hours] >= 50, 500))
```

Here are the two answers side by side:

| Shop | Extra first try | Extra |
|---|---|---|
| Lake Road | 500 | |
| Old Market | 500 | 2,000 |
| Station | 500 | |
| Total | 1,500 | 2,000 |

For the pay, both lists were fine. For the extra, only one is. Why? In one shop, each hour costs the same, so you may put the hours together first. But a limit like "fifty hours or more" belongs to a single dress. If you put the dresses together before you test it, the limit has no meaning any more.

> **Rule:** If there's an *if* in the rule, go through the things that the *if* talks about.

31,200 and 2,000 make 33,200. Divided by four, that's 8,300 rupees in each envelope. The oldest tailor counts again. He nods, and he puts on his coat. It's two minutes to six.

## Everybody is first

The door has just closed when the telephone rings. It's Pankaj.

> **Pankaj:** "I've heard that you have a list. How much money each shop makes in one hour. Which place am I in?"

Ashok smiles. For a place in a list, there's `RANKX`. It also goes through a table. In each row, it works out a number. Then it looks at which place the number of this cell has. Rohan writes:

```dax
Place first try = RANKX('Shop names', [Rupees per hour])
```

*Rupees per hour* is the measure from chapter 4. The page says:

| Shop | Rupees per hour | Place first try |
|---|---|---|
| Lake Road | 375 | 1 |
| Old Market | 350 | 1 |
| Station | 500 | 1 |
| Total | 395 | 2 |

> **Pankaj:** "First! I knew it!"
>
> **Rohan:** "Yes. But the others are first, too."

You can explain this one yourself, with chapter 5. In the row *Station*, there's a filter on *Shop names*. So the list that `RANKX` goes through has only one shop. If you run alone, you always win. The list needs all the shops that are on the page:

```dax
Place =
IF(
    HASONEVALUE('Shop names'[shop]),
    RANKX(ALLSELECTED('Shop names'), [Rupees per hour])
)
```

`ALLSELECTED` takes away the filter of the row, and it keeps the choice in the slicer. Now the page says 2 for Lake Road, 3 for Old Market and 1 for Station. The function starts with the highest number. For the opposite, there's a setting in the brackets.

And the `IF`? Without it, the total row still shows a place: 2. Its value is 395 rupees, and that's between 500 and 375. But a total isn't a shop. `HASONEVALUE` asks if there's exactly one shop in this cell. If not, the cell stays empty.

> **Sunita:** "Tell him that he's first. And tell him that Old Market has sewn eleven thousand beads. It isn't a race."

## Column or measure, one more time

"Couldn't you do that with a column?" asks Ashok. Yes, he could. In a calculated column, there's a row context, too. The program goes through the table by itself, so you don't need `SUMX`:

```dax
dress pay = Dresses[hours] * RELATED('Shop names'[money per hour])
```

Then `SUM(Dresses[dress pay])` also gives 53,820. The column needs a name of its own, because there's already a measure *Pay*. In the list of the fields, you can see which of the two you have.

**Power BI Desktop, Data pane.** Columns and a measure have different signs.

<img src="shots/pbi-field-signs.webp" width="275" height="170" loading="lazy" alt="Power BI Desktop: the table Sales in the Data pane. Cost, Quantity, Sales and Unit Price have a sum sign. The measure Sum of Sales minus Sum of Cost has a small calculator.">

- **Quantity**: a column with numbers. The sum sign says that the program will add it up.
- **Sum of Sales minus Sum of Cost**: a measure. It has a small calculator.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/03-configure-semantic-model_image50.png">source</a>, 2025. The program changes over time.</p>

So which way is better? Compare them:

| | Calculated column | Measure with `SUMX` |
|---|---|---|
| When it's worked out | At refresh, once for each row | When a visual needs it |
| Where the result is | Stored in the model, and it needs memory | Nowhere |
| You see the pay of one dress | Yes, in the table | Only if you put the page into the rows |
| You can use it in a slicer or as a group | Yes | No |
| Good for | A value that you want to filter or group by | A sum that you only want to show |

> **The fact that decides:** do you want to click on it, or put it into groups? Then make a column. Do you only want to see the result? Then write the measure.

One warning is for both ways. If Ashok changes 110 to 120 next year, *all* the dresses of Station get the new amount, also the old ones. The table *Shop names* only knows the money of today. If you must keep the old amounts, you need a table with history, as in [Ch 9 · Keep the history](#sql-history).

## The other functions that go row by row

You now know the idea, so the rest is easy. All of these get a table first, and then a small formula:

| Function | What it does at the end | Example |
|---|---|---|
| `SUMX` | Adds up the results | The pay of all the dresses |
| `AVERAGEX` | Takes the average, without empty results | The pay for one dress |
| `MAXX`, `MINX` | Takes the highest or the lowest result | The highest pay for one dress: 9,100 |
| `COUNTX` | Counts the results that aren't empty | How many dresses have a pay: 10 |
| `RANKX` | Finds the place of a value | Which shop is first |
| `CONCATENATEX` | Puts the results together as one text | "Lake Road, Station" |
| `FILTER` | Keeps the rows for which the test is true | The busy months in chapter 5 |

`FILTER` doesn't give one number. It gives back a shorter table. That's why you can put it into the first place of `SUMX`:

```dax
Pay for heavy dresses =
SUMX(
    FILTER(Dresses, Dresses[hours] >= 50),
    Dresses[hours] * RELATED('Shop names'[money per hour])
)
```

That's 31,200 rupees: the four heavy dresses, and they all come from Old Market.

And `SUM`? `SUM(Dresses[price])` is only a short way to write `SUMX(Dresses, Dresses[price])`. If you add up one column, take `SUM`. It's easier to read. You need the X when there's a small formula in each row.

## The same in SQL

In SQL, you've done this many times. The multiplication stands *inside* the sum:

```sql
SELECT s.shop,
       SUM(d.hours * s.money_per_hour) AS pay,
       SUM(CASE WHEN d.hours >= 50 THEN 500 END) AS extra
FROM dresses AS d
JOIN shop_names AS s ON s.shop = d.shop
GROUP BY s.shop
ORDER BY s.shop;
```

You get 9,200, 31,200 and 13,420 for the pay, and 2,000 for the extra in Old Market. Here's what belongs together:

| In Power BI | In SQL |
|---|---|
| `SUMX(Dresses, hours * …)` | `SUM(hours * …)` |
| `SUM(hours) * SUM(money)` | After a `JOIN`, it's even worse. The money is counted once for each dress, and the total is 1,321,140 |
| `RELATED` | `JOIN` |
| `SUMX('Shop names', …)` | First `GROUP BY shop`, then a sum over the result |
| `RANKX` | `RANK() OVER (ORDER BY … DESC)` |

In SQL, the join brings the money per hour into each row. So you see it in the query. In Power BI, the line does the same work, and only the word `RELATED` tells you about it.

## Try it with the same tables

Here are the dresses: [silai-ghar-dress-pay.xlsx](files/silai-ghar-dress-pay.xlsx), with three sheets. The sheet *Shop names* already has the column `money per hour`.

1. Load the three sheets. Draw two lines: from `shop` in *Shop names* to *Dresses*, and from `day` in *Needed calendar* to `needed_on`. Perhaps the program has drawn the first one by itself.
2. Write *Hours worked* with `SUM(Dresses[hours])`. Then write *Pay first try*, and put it beside `shop` from *Shop names*. Do you see 154,360 in the total?
3. Write *Pay*. The total should be 53,820.
4. Take `needed_month` for the rows. For December, *Pay first try* says 105,740, and *Pay* says 35,810. Put the shops back.
5. Write *Pay with SUM inside*, and *Pay with a measure inside*. Before you look, say which one will be right.
6. Write *Extra first try* and *Extra*. The totals should be 1,500 and 2,000.
7. Write *Rupees per hour* with `DIVIDE(CALCULATE(SUM(Dresses[price]), Dresses[status] = "ready"), [Hours worked])`. Then write *Place first try* and *Place*.
8. One more, for thinking: Sunita wants to change the rule. "For each *shop* with more than 200 hours, 1,000 rupees extra." Which table do you go through now? You should get 1,000 in total, all of it for Old Market.

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| The rows are right, and the total is much too high | Two sums are multiplied | Multiply in each row, with `SUMX` |
| The rows are right, and the total is a little wrong | Something is multiplied by an average | The same: `SUMX`, and check the total by adding up the rows |
| A huge number, much more than all the data | There's a `SUM` inside an iterator | Take the column alone, or a measure |
| "A single value for column … cannot be determined" | The formula has no row for this column. Perhaps there's no row context, or the column is in another table | For another table, use `RELATED`. Without an iterator, use `SUMX` or `SUM` |
| The column "doesn't have a relationship to any table available in the current context" | `RELATED` finds no line | Check the line in the model, and its direction |
| Each shop has the first place | `RANKX` goes through a list with one shop | Use `ALLSELECTED` for the list |
| An extra or a discount is the same for each group | You go through the groups, and the rule is for single things | Go through the table that the rule talks about |

Only two of these give you a message. All the others show a normal number.

## Production checklist: before somebody gets paid

- [ ] I've said the rule aloud, and I know what comes after "for each".
- [ ] I go through the table that the rule talks about.
- [ ] I've added up the rows by hand, and compared the sum with the total.
- [ ] I've looked at the measure by shop *and* by month.
- [ ] There's no `SUM` around a column inside an iterator.
- [ ] A measure inside an iterator is there because I need it, and not by accident.
- [ ] No two rows of this table are exactly the same.
- [ ] In a big table, I go through a short list if the result is the same.
- [ ] Somebody has checked three rows with a pencil.

## Interview corner

These questions come up often, because many people use `SUMX` without knowing what happens inside.

**1. What's the difference between SUM and SUMX?**

<details><summary>Show answer</summary>

SUM adds up one column. SUMX goes through a table row by row, works out a small formula in each row, and adds up the results. I need it for things like amount times price. If I multiply two sums, each row of my report can be right, but the total is far too high.

</details>

**2. What's a row context, and what's a filter context?**

<details><summary>Show answer</summary>

The filter context says which rows are left. It comes from the page and from CALCULATE. The row context says in which row the formula is at the moment. It comes from an iterator like SUMX, or from a calculated column. The row context doesn't filter. That's why a SUM inside SUMX still adds up the whole column.

</details>

**3. What's context transition?**

<details><summary>Show answer</summary>

CALCULATE takes the current row and makes filters from its values. Each measure has a hidden CALCULATE, so it happens each time when I use a measure inside an iterator. It's useful when I go through a list of shops or months. On a very big table it can be slow, and rows that are exactly the same are counted too often.

</details>

**4. Your RANKX gives 1 for every shop. Why?**

<details><summary>Show answer</summary>

Because in the row of a shop, the table is already filtered to this shop. So the list has only one member. I give RANKX the list with ALLSELECTED or ALL. Then it compares the shop with the others.

</details>

## Check your understanding

**1. The three shops are right: 9,200, 31,200 and 13,420. The total says 154,360. Where does this number come from?**

<details><summary>Show answer</summary>

The total cell works out the formula again, for all the dresses. It multiplies 454 hours by 340 rupees, and 340 is the sum of the three amounts. Nobody gets 340 rupees for an hour.

</details>

**2. Somebody clicks on the price group *2 Middle*. What does Pay show?**

<details><summary>Show answer</summary>

22,800 rupees. First, the filter leaves the eleven dresses of this group. Then SUMX goes through them. Four of them have hours: page 1, 6, 11 and 16. Their pay is 6,760, 7,280, 4,800 and 3,960.

</details>

**3. What does `SUMX(Dresses, 1)` give you in the total?**

<details><summary>Show answer</summary>

25. In each row, the small formula gives 1, and SUMX adds them up. So it counts the rows. It's a nice way to see that the function really goes through all of them.

</details>

**4. Why was going through the shops right for the pay, and wrong for the extra?**

<details><summary>Show answer</summary>

In one shop, each hour costs the same. So it makes no difference if you multiply for each dress, or once for the whole shop. The extra has a limit of fifty hours for each dress. If you add up the hours of a shop first, every shop is above the limit.

</details>

## Key takeaways

It's six o'clock, and the lamp in the workshop is off. Ashok closes the cash box. 4,180 rupees will be left when all three shops have their money. Then he opens the box again. He takes out a fifth envelope that nobody has seen until now. He gives it to Kavya.

> **Kavya:** "For me? I haven't sewn anything."
>
> **Ashok:** "You kept ten tags in a biscuit tin. Without them, I could only have guessed. There's an extra of 500 rupees for each tin. And I only know one tin."

- A total is a cell of its own. It works out the whole formula again.
- For *amount times price*, multiply in each row, and add up at the end. That's `SUMX`.
- A row context knows the values of one row. It doesn't filter.
- In a row on the many side, `RELATED` brings one value from the one side.
- A measure inside an iterator turns the row into a filter. A `SUM` doesn't.
- Listen for "for each" in the rule. That's the list to go through.
- A small mistake in a total is more dangerous than a big one.

Sunita has watched all of this from the door. She holds her diary in her hand, and it's nearly full. "One more question. Was this a good year?" Rohan shows her the income of all the months. She shakes her head. "I don't want to see a list of months. I want to know: how much do we have *until today*? And is this month better than the last one?" That's a job for chapter 7.

## Next steps

- Go on with Sunita's question about the year: [Ch 7 · December is twelve days old](#pbi-time).
- Practise now, in the browser: [The market with four stalls](#labs/lab-pbi-row-by-row). Four market stalls, a price that's different everywhere, and a prize that goes to the wrong stall.
- Read again what a cell can see: [Ch 5 · A hundred sweets for three shops](#pbi-calculate).
- See again why an average of averages is wrong: [Ch 4 · Forty dresses at the average price](#pbi-measures).
- Learn how to keep old amounts when something changes: [Ch 9 · Keep the history](#sql-history).

## Sources

- Microsoft Learn: [SUMX function](https://learn.microsoft.com/en-us/dax/sumx-function-dax)
- Microsoft Learn: [AVERAGEX function](https://learn.microsoft.com/en-us/dax/averagex-function-dax)
- Microsoft Learn: [RELATED function](https://learn.microsoft.com/en-us/dax/related-function-dax)
- Microsoft Learn: [RELATEDTABLE function](https://learn.microsoft.com/en-us/dax/relatedtable-function-dax)
- Microsoft Learn: [RANKX function](https://learn.microsoft.com/en-us/dax/rankx-function-dax)
- Microsoft Learn: [HASONEVALUE function](https://learn.microsoft.com/en-us/dax/hasonevalue-function-dax)
- Microsoft Learn: [CALCULATE function, with a part on context transition](https://learn.microsoft.com/en-us/dax/calculate-function-dax)
- Microsoft Learn: [DAX overview, with a part on row context](https://learn.microsoft.com/en-us/dax/dax-overview)
- Microsoft Learn: [Create calculated columns](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-tutorial-create-calculated-columns)
- Microsoft Learn: [Enter data directly into Power BI Desktop](https://learn.microsoft.com/en-us/power-bi/connect-data/desktop-enter-data-directly-into-desktop)
- Microsoft Learning: [Course PL-300, labs 2 and 3](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
