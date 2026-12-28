---
title: Ch 4 · Forty dresses at the average price
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Write your first measures and calculated columns, and know which of the two you need. Learn why two right averages can be different, what DIVIDE does with an empty number, and how a ratio can count the wrong rows. Told with a contract that must be signed at six. The numbers come from a real database.
---

"Forty dresses, and I pay your average price for each one." That sounds fair. But in the company, two people have worked out the average, and they have two different numbers. At six o'clock, somebody must sign. After this page, you'll know how to build such a number yourself, and you'll know when an average is the wrong number for a contract.

## Learning objectives

After reading this page, you'll be able to:

- Explain why the average of three averages isn't the average of everything.
- Write a measure, and build a second one from it.
- Say when you need a calculated column, and when you need a measure.
- Divide safely with `DIVIDE`, and leave an empty result empty.
- Check that a ratio uses the same rows above and below.
- Give your measures a name, a format and a place.

## In short

A **measure** is a formula that the program works out again for each place where you use it. A **calculated column** is worked out once for each row, and then it's stored.

Three rules help you with nearly every number on a page:

1. **First add up, then divide.** Don't take an average of averages.
2. **For groups and slicers, use a column. For a result, use a measure.** You can put a column into a slicer. You can't do that with a measure.
3. **Above and below the line, the same rows must count.** Otherwise, the result looks normal, and it's wrong.

## Words you need

| Word | Simple meaning |
|---|---|
| Measure | A formula with a name. It's worked out when a visual needs it |
| Calculated column | A new column with a formula. It has one value for each row |
| Implicit measure | A sum or an average that the program makes when you drag in a column |
| DAX | The language for formulas in Power BI |
| Ratio | One number divided by another, like rupees per hour |
| Numerator | The number above the line |
| Denominator | The number below the line |
| `BLANK` | Nothing. Not zero, but really empty |
| Display folder | A folder for measures in the list of fields |

## Friday, three o'clock: two averages

It's still Friday, 11 December. Pankaj's ticket lies on the counter, and it's nearly quiet at **Silai Ghar**. Then a man comes in with wet shoes and a big folder. It's Raju. He runs the new wedding hall at the river.

> **Raju:** "Next year, I'll sell whole weddings. The hall, the food, the music, the dress. I need forty dresses from you."

Forty! In this whole season, Sunita has taken orders for twenty-five.

> **Raju:** "I don't want to talk about each dress. One price for all of them. I pay your average. At six, I'll come back and sign."

And he's gone. Sunita asks her question: "What does a wedding dress bring in, on average?" Two people answer at the same time.

> **Rohan:** "19,131 rupees."
>
> **Ashok:** "19,596."

It's a difference of 465 rupees. That's not much for one dress. But for forty dresses, it's 18,600 rupees. That's the price of a whole dress.

> **Sunita:** "So one of you is giving Raju a dress for nothing. Which one?"

## Why both are right

Rohan shows how he did it. He took the average price of each shop, added the three numbers up, and divided by three:

| Shop | Dresses | Income | Average price |
|---|---|---|---|
| Lake Road | 6 | 113,000 | 18,833 |
| Old Market | 11 | 250,900 | 22,809 |
| Station | 8 | 126,000 | 15,750 |

Ashok did something else. He added up the income of all the dresses. That's 489,900 rupees. Then he divided it once, by 25.

Nobody has made a mistake with the calculator. But look at Lake Road. It has six dresses, and in Rohan's way, it counts as much as Old Market with eleven. So each dress from Old Market has less weight. And those are the expensive ones.

These are two answers to two questions:

- **19,596** is the price of the average *dress*. Each dress counts the same.
- **19,131** is the average of the three *shops*. Each shop counts the same.

Raju buys dresses, and not shops. So Ashok's number fits his question.

> **Rule:** First add up, then divide. If you divide first and then take the average, small groups count too much.

## The number that you didn't write

"But I don't want to do this with a calculator each time," says Rohan. He opens his report and drags `price` from *Dresses* onto the page. At once, there's a number: 489,900.

He hasn't written a formula. So where does the sum come from? For a column with numbers, the program makes a calculation by itself. Normally, it's a sum. In the list of fields, such a column has the sign ∑. This is called an **implicit measure**.

You can change it. In the menu of the field, you choose *Average* in place of *Sum*. Now the page shows 19,596. That's Ashok's number, and it took two clicks.

So why should anybody write formulas? Rohan drags in one more column, only to try it: `page`, the number of the page in the red book. The program says 325. It has added up the page numbers, 1 and 2 and 3, up to 25. Nobody in the world needs that number.

> **The program can add up everything. It doesn't know what makes sense.**

There are three more reasons to write a formula:

- **A name.** *Average of price* tells you little. *Average price* can be explained, and everybody uses the same one.
- **One place.** If the rule changes, you change it once. Twenty charts follow.
- **More than one column.** Income divided by hours can't be made with a menu.

For a column like `page`, there's a simple repair. Select it, and in the tab *Column tools*, set the *Summarization* to **Don't summarize**.

## Your first own measures

Rohan goes to the tab *Modeling*. Here are the buttons, on a picture from Microsoft's own course:

**Power BI Desktop.** The place where new formulas begin.

<img src="shots/pbi-new-measure.webp" width="451" height="132" loading="lazy" alt="Power BI Desktop: the tab Modeling with the buttons New measure, Quick measure, New column and New table.">

- **New measure**: opens the line where you type the formula.
- **Quick measure**: a form with ready calculations. You can read the formula that it writes, and learn from it.
- **New column**: a formula for each row of a table. You'll need it in a moment.

In this picture, there's a red box around *New table*. The course needs that one. You need the first button, *New measure*.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/04-create-dax-calculations_image9.png">source</a>, 2025. The program changes over time.</p>

He selects the table *Dresses* and chooses *New measure*. Below, you see three measures. The second one is there since this morning. So he only writes the first and the third:

```dax
Dress income = SUM(Dresses[price])

Number of dresses = COUNTROWS(Dresses)

Average price = DIVIDE([Dress income], [Number of dresses])
```

Read the first one from left to right. There's a name, then an equals sign, then what to do. `SUM` adds up. And `Dresses[price]` says where: the table, and the column in square brackets.

The third measure is made of the other two. It says exactly what Ashok did: add up, count, and divide at the end. `DIVIDE` is a safe way to divide in DAX. Soon, you'll see what can happen with the sign `/`.

> **Rule for reading:** write a column with its table, `Dresses[price]`. Write a measure without a table, `[Dress income]`. Then everybody can see at once which is which.

## One formula, many numbers

There's one formula *Average price* now. Rohan puts it into a table, beside the shops:

| Shop | Number of dresses | Average price |
|---|---|---|
| Lake Road | 6 | 18,833 |
| Old Market | 11 | 22,809 |
| Station | 8 | 15,750 |
| Total | 25 | 19,596 |

Four numbers come out of one formula. How does that work?

```mermaid
flowchart TD
  F["Formula: Average price"] --> A["Cell for Station"]
  F --> B["Cell for the total"]
  A --> C["8 dresses: 15,750"]
  B --> D["25 dresses: 19,596"]
```

The program works the formula out again for *each cell*. For the cell *Station*, it first keeps only the eight dresses from Station. Then it adds up, counts and divides. For the total, it keeps all 25 dresses, and does the same again.

So the total isn't made from the three rows above it. It doesn't add them up, and it doesn't take their average. That's why Ashok's number stands there, and Rohan's number doesn't.

> **Ashok:** "The machine agrees with me."
>
> **Rohan:** "The machine has read your formula."

This is the most important idea of the whole chapter. A measure has no fixed value. It's like a recipe. Each cell uses the same recipe, but with its own dresses. In chapter 5, you'll learn how to change what a cell may use.

## The tin with the tags

It's half past three. 19,596 rupees. Sunita could be happy, but she's looking at the ceiling.

> **Sunita:** "Is that a *good* price? Forty dresses are a lot of work. What does one hour of sewing bring in?"

Nobody knows. In the red book, there are prices, but no hours. Then Kavya bends down behind the counter and pulls out an old biscuit tin. It rattles.

When a dress is finished, the tailor pins a paper tag on it, with the page number and the hours. Before a dress is packed, Kavya takes the tag off. She has never thrown one away. "They have pretty pins," she says.

Ten tags are in the tin. Rohan types them into a small sheet with the name *Hours*:

| page | hours |
|---|---|
| 1 | 52 |
| 2 | 62 |
| 9 | 29 |
| 16 | 36 |

In the Power Query Editor, he connects the two tables with **Merge Queries**, as in chapter 2. *Dresses* is the first table, `page` is the key, and the kind is *Left Outer*. He takes only the column `hours`, without a prefix in its name. All 25 dresses stay. Ten of them get their hours, and the other fifteen get nothing. They aren't sewn yet.

## A formula for each row

The first idea is simple. For each finished dress, Rohan divides the price by the hours. He selects *Dresses*, and this time he chooses **New column**:

```dax
rate = DIVIDE(Dresses[price], Dresses[hours])
```

There's no `SUM` in it. A **calculated column** goes through the table row by row, and in each row, there's only one price and one number of hours. The result is a new column in the table:

| page | shop | price | hours | rate |
|---|---|---|---|---|
| 1 | Old Market | 18,500 | 52 | 355.8 |
| 3 | Lake Road | 16,500 | 44 | 375.0 |
| 9 | Station | 14,500 | 29 | 500.0 |
| 19 | Station | 14,000 | 27 | 518.5 |

For one dress, that's a good number. Now he drags `rate` onto the page, beside the shops. And there it is:

| Shop | Sum of rate |
|---|---|
| Lake Road | 750 |
| Old Market | 1,402 |
| Station | 2,005 |

Two thousand rupees for one hour at Station? Pankaj sees it from the door.

> **Pankaj:** "Then I'll sew all night, and buy the whole train!"

The program has added up the four rates of Station. It does that with every column of numbers. But if you add up rates, you get nothing useful. And if you take their average, you're back at Rohan's mistake: a dress with 27 hours counts as much as a dress with 70.

> **Rule:** Never store a ratio in a column, if you want to see it for a group. Store the two parts, and divide in a measure.

He deletes the column.

## Infinity in January

So it must be a measure. Rohan writes two new ones, and he takes the division sign that he knows from school. The first one can't be called *Hours*. A measure may not have the same name as a column in its table:

```dax
Hours worked = SUM(Dresses[hours])

Rupees per hour = [Dress income] / [Hours worked]
```

He puts it beside the month in which the dress is needed. Four rows appear:

| Needed in | Dress income | Hours worked | Rupees per hour |
|---|---|---|---|
| 2026-11 | 55,000 | 143 | 385 |
| 2026-12 | 248,400 | 311 | 799 |
| 2027-01 | 99,000 | | Infinity |
| 2027-02 | 87,500 | | Infinity |

> **Sunita:** "In January, we earn *infinity*? Then why do I work in December at all?"

In January and February, no dress is finished, so there are no hours. The program divides 99,000 by nothing, and the answer in DAX is *Infinity*. It doesn't stop with an error. It writes the word on your page.

The function `DIVIDE` was made for this case. It looks at the lower number first. If it's zero or empty, the result is empty, too:

```dax
Rupees per hour = DIVIDE([Dress income], [Hours worked])
```

Now the two cells are empty. *Infinity* is gone.

When do you take which? If the lower number is a fixed number, like 12 or 100, the sign `/` is fine. It can't be zero, and there's nothing to check. If it comes from your data, take `DIVIDE`.

## Empty is better than zero

`DIVIDE` can take a third value. It's used when the division isn't possible. Ashok doesn't like empty cells in his tables:

> **Ashok:** "Write a zero there. An empty cell looks as if you've forgotten something."

Rohan tries it: `DIVIDE([Dress income], [Hours worked], 0)`. Now January says 0. And that's a new mistake. Zero rupees per hour means that the tailors have worked for nothing. The truth is different. They haven't started yet.

There's a second reason, and you only see it in a larger model. A visual leaves out the rows in which *every* measure is empty. If there's always a zero, nothing is empty any more, and every row must be shown. Microsoft has an example with more than 18,000 customers. With the zero, the table tries to show all of them, also those who haven't bought anything. That's hard to read, and it's slow.

| | Empty | Zero |
|---|---|---|
| Meaning | We don't know it, or it doesn't exist | We've counted, and it's nothing |
| Example | No dress is finished yet | A shop was open and sold nothing |
| Rows in a visual | Left out, if all the measures are empty | Always there |
| An average of it | Isn't counted | Is counted, and makes it smaller |

> **Rule:** Leave out the third value. Write a zero only if zero is really the answer.

## Pankaj at the end of the list

Ten to five. Now the shops. Rohan takes the measure with `DIVIDE`, and no *Infinity* can come:

| Shop | Rupees per hour |
|---|---|
| Lake Road | 1,228 |
| Old Market | 1,045 |
| Station | 1,033 |
| Total | 1,079 |

It gets quiet at the counter. Station is the last one. Pankaj looks at his ticket. At the end of the month, he wants to be away for a whole week.

> **Sunita:** "Pankaj, does your work take longer than the others'?"
>
> **Pankaj:** "I don't know. I sew until it's finished."

The table looks good. There's no error, no empty cell and no strange total. And the order of the three shops is quite clear.

Stop here for a moment. Look at the months again: 385 rupees for one hour in November, and 799 in December. Do the tailors work twice as fast when it's cold?

## The same dresses above and below

Nisha has been listening. She asks only one thing.

> **Nisha:** "How many dresses are above the line, and how many are below it?"

Rohan counts. The income comes from *all* the dresses. That's 25. The hours come from the dresses with a tag. That's ten. So he's dividing the money of 25 dresses by the work for ten.

```mermaid
flowchart TD
  A["Above: income of 25 dresses"] --> R["1,079 rupees per hour"]
  B["Below: hours of 10 dresses"] --> R
  R --> X["Too high: 15 dresses have no hours"]
```

`DIVIDE` can't help here. The two numbers are there, and neither of them is zero. So he needs the income of the *ready* dresses only. First, he makes a column that says which ones are ready:

```dax
status = IF(ISBLANK(Dresses[hours]), "open", "ready")
```

And then he changes the measure:

```dax
Income ready = CALCULATE([Dress income], Dresses[status] = "ready")

Rupees per hour = DIVIDE([Income ready], [Hours worked])
```

You've met `CALCULATE` in chapter 3. Here it says: "Work out the income, but only with the dresses that are ready." In chapter 5, you'll look at it closely. And now the table is a different one:

| Shop | Ready | Income ready | Hours worked | Rupees per hour |
|---|---|---|---|---|
| Lake Road | 2 | 34,500 | 92 | 375 |
| Old Market | 4 | 84,000 | 240 | 350 |
| Station | 4 | 61,000 | 122 | 500 |
| Total | 10 | 179,500 | 454 | 395 |

Station isn't the last one. It's the first.

Sunita turns round to Pankaj. But he doesn't want to be praised for something that isn't true.

> **Pankaj:** "There are no small mirrors on my dresses. Those take a whole evening. Give me mirrors, and I'm as slow as everybody."

He's right, and that's a good lesson about numbers. This table shows what an hour brings in. It doesn't show who sews better. The dresses are different, and there are only ten tags.

> **Rule:** Before you believe a ratio, count the rows above and the rows below. They must be the same ones.

## Quarter to six: the photo

19,596 for one dress, and 395 for one hour. Sunita has decided. She'll take the average. She writes the number on a sheet of paper, and puts the pen beside it.

The door opens. Raju is fifteen minutes early, and he's in a very good mood. He puts a photo on the counter.

> **Raju:** "My wife has chosen the dress. All forty will look like this one."

Kavya looks at the photo and takes a deep breath. Beads. Small mirrors. Long sleeves. She knows this dress. It's page 4 of the red book, from Old Market. It cost 24,000 rupees, and there were seventy hours on the tag.

Nobody says anything. Sunita slowly puts her hand on the sheet of paper.

An average is made of simple dresses and rich ones *together*. It's a good number for a person who buys the same mix. Raju doesn't buy the mix. He only wants the rich ones.

> **Sunita:** "Raju, would you like a cup of tea? With a lot of sugar. It takes ten minutes."

She looks at Rohan. He's already typing.

## A column for the groups

What does a dress *like this one* cost? For that, each dress needs a group. In the red book, there's no such word. But the price tells you a lot. Rohan needs a calculated column again, and this time it's the right tool:

```dax
price group =
SWITCH(
    TRUE(),
    Dresses[price] < 17000, "1 Simple",
    Dresses[price] < 22000, "2 Middle",
    "3 Rich"
)
```

`SWITCH(TRUE(), …)` goes from top to bottom, and takes the first line that's true. A dress for 16,000 is simple. A dress for 20,000 isn't below 17,000, but it's below 22,000, so it's in the middle. All the others are rich. The digits at the front are only there so that the groups stand in a good order.

Then he takes the column for the rows, and his old measures for the numbers:

| price group | Number of dresses | Average price |
|---|---|---|
| 1 Simple | 7 | 15,429 |
| 2 Middle | 11 | 19,127 |
| 3 Rich | 7 | 24,500 |
| Total | 25 | 19,596 |

There's the number: 24,500 rupees. For each dress, that's 4,904 more than the average. For forty dresses, it's 196,160 rupees.

He hasn't written a new measure for this. The formula *Average price* is the one from three o'clock. Only the column is new. That's how the two work together: **the column makes the groups, and the measure gives each group its number.**

## Column or measure?

A column and a measure begin in the same way, with a name and an equals sign. The language is DAX for both of them. That's why so many people mix them up. Here's the difference:

| | Calculated column | Measure |
|---|---|---|
| Worked out | For each row, when the data is refreshed | For each cell, when a visual needs it |
| Stored in the file | Yes, each value | No, only the formula |
| Changes when somebody clicks a slicer | No | Yes |
| Can be used in rows, columns and slicers | Yes | No |
| Sees | The values of its own row | All the rows that are left after the filters |
| Example | `status`, `price group` | *Average price*, *Rupees per hour* |

If you know Excel, it helps to think of two places. A calculated column is like a formula that you copy down beside your list. A measure is like the number in a pivot table.

> **The fact that decides:** do you want to *make groups* with it, or put it into a slicer? Then it must be a column. Do you want to *see a result* for a group? Then it's a measure.

And there's a third place. You know the Power Query Editor from chapter 2. In its tab *Add Column*, you can make a **custom column**. `status` and `price group` could be made there as well. Microsoft even recommends it for simple things. Such columns can be stored in less space, and the refresh is faster. A calculated column in DAX is the better choice if the formula needs a measure, or something that only DAX can do. For 25 dresses, you won't feel any difference. For 25 million rows, you will.

## Names, formats and folders

Rohan has six measures now. Next month, there will be sixty. While Raju is stirring his tea, Nisha shows him how to keep them tidy.

**The format.** Without a format, the page may show 19596.00. He selects the measure, and in the tab *Measure tools*, he sets a whole number with a comma for the thousands. This changes only what you see. The program still calculates with the exact number. There's also a function with the name `FORMAT`. Be careful with it: it makes a *text* out of the number, and a chart can't draw a text.

**The folder.** In the model view, each measure has the field *Display folder*. Write the same word for several measures, and they stand together:

**Power BI Desktop.** Four measures in one folder.

<img src="shots/pbi-measure-folder.webp" width="195" height="124" loading="lazy" alt="Power BI Desktop: the folder Pricing with four measures, each with a small calculator as its sign.">

- **Pricing**: the display folder. You choose the name.
- **The calculator**: the sign of a measure. A column with a sum has the sign ∑ in its place.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/04-create-dax-calculations_image40.png">source</a>, 2025. The program changes over time.</p>

**The hidden column.** When *Dress income* and *Average price* are there, nobody needs the column `price` in a chart any more. So he hides it. The measures still work, and nobody adds up something strange by accident.

This is the difference that the people who build pages will notice:

**Power BI Desktop.** A column and a measure in the same visual.

<img src="shots/pbi-implicit-explicit.webp" width="349" height="297" loading="lazy" alt="Power BI Desktop: the fields Average of Unit Price and Avg Price, and the open menu of Avg Price.">

- **Average of Unit Price**: an implicit measure. In its menu, anybody can choose the sum in place of the average.
- **Avg Price**: a measure that somebody has written.
- **The menu**: it belongs to the written measure. There's no *Sum* and no *Average* in it. The rule can't be changed here.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/04-create-dax-calculations_image39.png">source</a>, 2025. The program changes over time.</p>

## A formula that people can read

The measure *Rupees per hour* needs a helper, *Income ready*. If you use the helper only once, you can put it inside. For that, there's the word `VAR`:

```dax
Rupees per hour =
VAR IncomeReady =
    CALCULATE([Dress income], Dresses[status] = "ready")
VAR HoursSewn = [Hours worked]
RETURN
    DIVIDE(IncomeReady, HoursSewn)
```

`VAR` gives a name to a part of the calculation. After `RETURN` stands the result. The last line can now be read like a sentence: income of the ready dresses, divided by their hours.

It has three advantages:

- **You can read it.** In three months, you'll be happy about that.
- **You can test it.** Write `RETURN IncomeReady` for a moment, and you see this one part on the page.
- **It can be faster.** If you need the same part twice, the program works it out only once.

When do you take a measure of its own, and when `VAR`? If other formulas need the part as well, make a measure. If it's only a step on the way, take `VAR`.

## The same in SQL

Do you come from the SQL track? Then you can check a measure with a query. Here's *Rupees per hour* for each shop:

```sql
SELECT d.shop,
       SUM(d.price) FILTER (WHERE h.hours IS NOT NULL)
         * 1.0 / NULLIF(SUM(h.hours), 0) AS rupees_per_hour
FROM dresses d
LEFT JOIN hours h ON h.page = d.page
GROUP BY d.shop
ORDER BY d.shop;
```

You see the same three ideas. The sum stands above, and the sum stands below. `FILTER` keeps only the dresses with a tag. And `NULLIF` turns a zero into an empty value, so that the division gives *empty* and not an error.

| In Power BI | In SQL |
|---|---|
| Measure | `SUM`, `COUNT` and so on, with `GROUP BY` |
| Calculated column | A new expression in `SELECT`, without `GROUP BY` |
| `DIVIDE(a, b)` | `a / NULLIF(b, 0)` |
| `CALCULATE` with one filter | `SUM(…) FILTER (WHERE …)` |
| `SWITCH(TRUE(), …)` | `CASE WHEN … THEN … END` |
| `BLANK` | Similar to `NULL`, but `BLANK + 5` is 5 |

There's one big difference. In SQL, the groups stand *inside* the query. If you want months in place of shops, you write a new query. A measure doesn't know its groups. The visual gives them. So one measure can do the work of a hundred queries.

## Try it with the same tables

Here are the dresses and the tags: [silai-ghar-dress-prices.xlsx](files/silai-ghar-dress-prices.xlsx), with four sheets. The *Needed calendar* already has two full years.

1. In *Transform data*, merge *Hours* into *Dresses* with `page` and *Left Outer*. Click the two arrows in the head of the new column. Tick only `hours`, and take away the tick at **Use original column name as prefix**. The new column must have the name `hours`. Then load everything.
2. You need two lines: from `shop` in *Shop names* to *Dresses*, and from `day` in *Needed calendar* to `needed_on`. The program may have drawn the first one by itself. If it has drawn a line between *Hours* and *Dresses*, delete it. You don't need it any more.
3. Write *Dress income*, *Number of dresses* and *Average price*. In the total, you should get 19,596.
4. Write *Hours worked*, and then *Rupees per hour* with `/`. Put `needed_month` into a table, and *Dress income*, *Hours worked* and *Rupees per hour* beside it. Find *Infinity*, and repair it with `DIVIDE`.
5. Now do it by shop. First, you'll see 1,033 for Station. Make the column `status`, change the measure, and you'll see 500.
6. Make the column `price group`, and put it into a slicer. Click on *3 Rich*, and look at the average.

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| *Infinity* in a cell | A number is divided by zero or by nothing | Use `DIVIDE` |
| *NaN* in a cell | Zero is divided by zero or by nothing | Use `DIVIDE` |
| A rate is much too high in a group | A column with a ratio is added up | Store the parts, and divide in a measure |
| The total isn't the average of the rows | The total is worked out from all the rows | That's correct. Don't repair it |
| A ratio is too high, but looks normal | There are more rows above than below | Count both sides, and filter the upper one |
| "A single value for column … cannot be determined" | You've used a column in a measure without `SUM` or something like it | Say what to do with the many values |
| A measure can't be dragged into a slicer | It has no fixed values | Make a column for the groups |
| A chart doesn't accept a measure | It gives a text, perhaps from `FORMAT` | Set the format in *Measure tools* |

The two in the middle of the list are the dangerous ones: the rate that's added up, and the ratio with too many rows above. Nobody gets a message.

## Production checklist: before others use the numbers

- [ ] Each important number is a measure with a clear name.
- [ ] Averages and rates first add up, and then divide.
- [ ] I use `DIVIDE` if the lower number comes from the data.
- [ ] Above and below the line, the same rows count. I've counted them once.
- [ ] No ratio is stored in a column that somebody could add up.
- [ ] Keys and page numbers are set to *Don't summarize*, or they're hidden.
- [ ] Empty results stay empty, if zero isn't the real answer.
- [ ] Each measure has a format and a folder.
- [ ] I've checked each measure once with a calculator or with SQL.

## Interview corner

These questions come early in nearly every Power BI interview. Give the rule in one sentence, and then a small example.

**1. What's the difference between a calculated column and a measure?**

<details><summary>Show answer</summary>

A calculated column is worked out for each row when the data is refreshed, and it's stored in the model. I can use it for rows, columns and slicers. A measure is worked out when a visual needs it, with the filters of that moment. It isn't stored. So a price group is a column, and the average price is a measure.

</details>

**2. Why do you use DIVIDE and not the division sign?**

<details><summary>Show answer</summary>

If the lower number is zero or empty, the sign can give Infinity or NaN on the page. DIVIDE gives an empty result, or another value if I want one. Normally, I leave it empty. Then visuals can leave out rows without data. If I divide by a fixed number, the sign is fine.

</details>

**3. The total in your table isn't the sum of the rows. Your manager thinks it's an error. What do you say?**

<details><summary>Show answer</summary>

A measure is worked out again for the total, with all the rows. For a sum, that's the same as adding up the rows. For an average or a rate, it isn't. I show it with two shops. One has one dress, and the other has ten. The average of all the dresses is closer to the shop with ten.

</details>

**4. Would you use implicit measures?**

<details><summary>Show answer</summary>

For a quick look, yes. For a model that other people use, I write the measures myself. Then each number has one name and one rule, and nobody can change the average into a sum by accident. I hide the columns behind them. Some tools also need written measures, for example Analyze in Excel.

</details>

## Check your understanding

**1. Rohan had 19,131 and Ashok had 19,596. Which one fits a contract for dresses, and why?**

<details><summary>Show answer</summary>

19,596. It adds up the price of all the dresses and divides by their number, so each dress counts the same. In the other number, each shop counts the same, also the one with only six dresses.

</details>

**2. Station had 1,033 rupees per hour first, and then 500. What was wrong?**

<details><summary>Show answer</summary>

The income came from all eight dresses, but the hours came only from the four that were ready. The measure must use the income of the ready dresses, too.

</details>

**3. Sunita wants a slicer with the price groups. Can a measure do that?**

<details><summary>Show answer</summary>

No. A slicer needs fixed values, one for each row. That's a job for a calculated column, or for a column from Power Query.

</details>

**4. In March, no dress was finished. Should the page show 0 rupees per hour?**

<details><summary>Show answer</summary>

No. There were no hours, so there's no rate. The cell should be empty. Zero would mean that somebody worked and nothing came in.

</details>

## Key takeaways

At six o'clock, there's a new sheet of paper on the counter. Sunita has written *24,500* on it. Raju looks at the number, and at the photo, and at the number again.

> **Raju:** "You said *average* price."
>
> **Sunita:** "It is the average. Of dresses like the one in your photo."

She turns the laptop round and shows him the seven rich dresses. Then she shows him the tag from page 4. Seventy hours. He counts something on his fingers. Forty times seventy. He stops, and picks up the pen. Behind the counter, Kavya puts the tag back into the tin, with its pretty pin.

- First add up, then divide. The average of averages gives small groups too much weight.
- A measure is worked out again for each cell, also for the total.
- A calculated column is stored for each row. Use it for groups and slicers.
- Never add up a ratio. Store the two parts.
- `DIVIDE` gives an empty result where `/` gives *Infinity*.
- Count the rows above and below the line. They must be the same ones.
- An average is only a fair price for a person who buys the whole mix.

Before she goes home, Kavya has a small question. "How much of the money comes from Station?" That's easy, thinks Rohan: the income of the shop, divided by the income of all. He writes `DIVIDE([Dress income], [Dress income])` and puts it beside the shops. Lake Road: 100 percent. Old Market: 100 percent. Station: 100 percent. In his table, no cell can see the other shops. That's a job for chapter 5.

## Next steps

- Go on with Kavya's question, and with a box from Raju: [Ch 5 · A hundred sweets for three shops](#pbi-calculate).
- Practise now, in the browser: [How full are the boats?](#labs/lab-pbi-full-boats). Some passengers haven't been counted yet, and one boat has no seats at all.
- Read again how a line carries a filter: [Ch 1 · From four tables to one page](#pbi-first-report).
- Look once more at merging two tables: [Ch 2 · The book that three people typed](#pbi-power-query).
- See the two calendars and the first `CALCULATE`: [Ch 3 · Two dates and a train ticket](#pbi-relationships).

## Sources

- Microsoft Learn: [Measures in Power BI Desktop](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-measures)
- Microsoft Learn: [Calculated columns in Power BI Desktop](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-calculated-columns)
- Microsoft Learn: [The options for calculations, compared](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-calculations-options)
- Microsoft Learn: [Star schema, with explicit and implicit measures](https://learn.microsoft.com/en-us/power-bi/guidance/star-schema)
- Microsoft Learn: [DIVIDE function or the sign /](https://learn.microsoft.com/en-us/dax/best-practices/dax-divide-function-operator)
- Microsoft Learn: [Avoid converting BLANKs to values](https://learn.microsoft.com/en-us/dax/best-practices/dax-avoid-converting-blank)
- Microsoft Learn: [Data types in Power BI Desktop, with the rules for BLANK](https://learn.microsoft.com/en-us/power-bi/connect-data/desktop-data-types)
- Microsoft Learn: [Column and measure references](https://learn.microsoft.com/en-us/dax/best-practices/dax-column-measure-references)
- Microsoft Learn: [Variables in DAX formulas](https://learn.microsoft.com/en-us/dax/best-practices/dax-variables)
- Microsoft Learn: [Making a model smaller, with a part on calculated columns](https://learn.microsoft.com/en-us/power-bi/guidance/import-modeling-data-reduction)
- Microsoft Learn: [FORMAT function](https://learn.microsoft.com/en-us/dax/format-function-dax)
- Microsoft Learning: [Course PL-300, lab 4](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
