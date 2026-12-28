---
title: Ch 7 · December is twelve days old
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Add up the money until today, and compare a month with the month before and with last year. Learn TOTALYTD, PREVIOUSMONTH, DATEADD and SAMEPERIODLASTYEAR, what a good calendar table needs, and why an unfinished month always looks bad. Told with a signature that must be on paper by noon. The numbers come from a real database.
---

"This month is seventy percent worse than the last one." The formula is right. The number is right. But the sentence is nonsense. Because of it, a man nearly doesn't get his second sewing machine. After this page, you'll know how to compare two pieces of time. You'll also know the two questions that make such a comparison fair.

## Learning objectives

After reading this page, you'll be able to:

- Add up a number from the first day of the year until today.
- Compare a month with the month before, and with the same month last year.
- Say what a calendar table needs, so that these functions work.
- Compare an unfinished month fairly.
- Notice when a festival has moved from one month to another.
- Start a year in April, and not in January.

## In short

A question about time is a question about a list of days. All the functions on this page do only one thing: they make another list of days. Then `CALCULATE` works out your measure for these days.

1. **`TOTALYTD`** takes all the days from 1 January until the end of the row that you're in.
2. **`PREVIOUSMONTH`** takes the whole month before.
3. **`DATEADD` and `SAMEPERIODLASTYEAR`** move the days back by a month or a year.
4. **None of them knows what "today" is.** An unfinished month is compared with a full one, if you don't stop it.

Two questions make a comparison fair: **"Are there equally many days?"** and **"Is it the same season?"**

## Words you need

| Word | Simple meaning |
|---|---|
| Time intelligence | Functions that make lists of days, for example "the same days last year" |
| Year to date | From the first day of the year until now |
| Calendar table | A table with one row for each day, with no gaps |
| To mark a date table | To tell the program: this table is my calendar |
| Fiscal year | The year of the bookkeeper. In India, it begins on 1 April |

## Monday, nine o'clock: one signature is missing

It's Monday, 14 December. The roof at Station is dry now, and the bank has kept its promise. There's money for a second sewing machine. Pankaj, who runs that shop, has worked with one machine for eleven years. Last week, his small lamp burned until midnight again.

Only one thing is missing. A sheet of paper lies on the counter in Old Market. It needs Sunita's name, and it must be at the bank by noon.

> **Sunita:** "I have to pay this back, month after month. So I want to know one thing first. Was it a good year?"

On Saturday evening, she already said what she wants to see. How much money do we have until today? And is this month better than the last one?

For the first question, Rohan needs the money of each day. The star from chapter 1 has it, until yesterday's refresh. But he also wants to know what's *normal*. For this, he needs an older year. And the computer has no older year.

> **Sunita:** "I have one. It's in my kitchen."

Last year, she wrote three numbers into her diary every evening: one for each shop. On Sunday, Kavya sat at her kitchen table and typed the whole book. There was a lot of tea. Rohan puts her rows under this year's rows from the star. Now he has one new table, the *Cash book*. It has one row for each day and shop with money:

| day | shop | amount |
|---|---|---|
| 2026-12-11 | Old Market | 800 |
| 2026-12-12 | Station | 1,600 |

The table has 246 rows from 2025, and 366 rows from 2026. The last day is Saturday, 12 December. On Sundays, the shops are closed. The wedding dresses aren't in it. They have their own red book.

He starts a small new file with three tables: the *Cash book*, *Shop names*, and the *Calendar* for 2026. He marks the calendar as a date table, as in chapter 3. Then he draws the lines, and he writes the first measure:

```dax
Income = SUM('Cash book'[amount])
```

## How much until today?

Nobody wants to add up twelve months in their head. There's a function for that:

```dax
Income this year =
TOTALYTD([Income], 'Calendar'[day])
```

*YTD* means *year to date*: from the first day of the year until now. Rohan chooses 2026 in a slicer, and he puts `year_month` into the rows. Here are the last four rows:

| year_month | Income | Income this year |
|---|---|---|
| 2026-09 | 29,550 | 214,450 |
| 2026-10 | 35,200 | 249,650 |
| 2026-11 | 54,700 | 304,350 |
| 2026-12 | 16,300 | 320,650 |

Read one row from left to right. In October, the shops took 35,200 rupees. And from January to the end of October, they took 249,650.

> **Sunita:** "Three hundred and twenty thousand. Is that a lot?"

Nobody answers. That's the problem with one number. You can only say if it's a lot when a second number stands beside it.

## What the function really does

Before you compare anything, look inside. The name *time intelligence* sounds like something very clever. It isn't. The program only makes a list of days:

```mermaid
flowchart TD
  A["Row: October 2026"] --> B["Find its last day: 31 October"]
  B --> C["Take all days since 1 January"]
  C --> D["Work out Income for these days"]
```

You know the last step from chapter 5. A list of days is a filter, and `CALCULATE` puts it in. So you can also write the measure like this. It gives the same numbers:

```dax
Income this year, long form =
CALCULATE([Income], DATESYTD('Calendar'[day]))
```

`DATESYTD` makes the list. `CALCULATE` replaces the old filter with it. The row says October, but the measure sees ten months.

> **For each question about time, ask: which days do I want?** Then look for the function that makes this list.

One thing surprises many people. Put the *days* into the rows, and not the months. From 13 December on, the shops haven't sold anything yet. But the program still shows 320,650 for each day until the end of the month. In a line chart, it looks as if nobody buys anything any more. You'll see soon how to stop this.

## Is this month better than the last one?

It's a quarter to ten. The second question sounds easy, too:

```dax
Income last month =
CALCULATE([Income], PREVIOUSMONTH('Calendar'[day]))

Change to last month =
DIVIDE([Income] - [Income last month], [Income last month])
```

`PREVIOUSMONTH` looks at the first day in the row. Then it takes *all* the days of the month before. Rohan formats the change as a percent, and shows Sunita the page:

| year_month | Income | Income last month | Change to last month |
|---|---|---|---|
| 2026-10 | 35,200 | 29,550 | 19.1 percent |
| 2026-11 | 54,700 | 35,200 | 55.4 percent |
| 2026-12 | 16,300 | 54,700 | -70.2 percent |

She reads the last row twice. Then she puts the cap back on her pen.

> **Sunita:** "Seventy percent less. In December! I can't sign this. Kavya, call Pankaj. Tell him: next year, perhaps."

Kavya takes the telephone. She looks at it for a long time.

> **Kavya:** "The line is busy."

She hasn't dialled yet.

## December is twelve days old

Ashok has said nothing so far. He's peeling an orange.

> **Ashok:** "How old is December?"
>
> **Rohan:** "What do you mean? It's… twelve days old."
>
> **Ashok:** "And how old was November?"

That's it. The page compares twelve days with thirty days. Of course there's less money in twelve days. The formula did exactly what its name says: it took the *whole* month before. It doesn't know that December isn't finished.

> **Rule:** Never compare an unfinished month with a full one. Take equally many days from each.

So Rohan needs to tell the program which days have already happened. He adds a calculated column to the *Calendar*:

```dax
has happened = 'Calendar'[day] <= MAX('Cash book'[day])
```

For each day, the column says `True` or `False`. The last day with money is 12 December. So all the days until then are `True`, and the rest of December is `False`.

Do you remember chapter 6? Here, that rule helps us. A calculated column has a row context, and a row context doesn't filter. So `MAX` isn't limited to the day of this row. It sees the whole *Cash book*.

Now he makes a list of days again, but only from the days that have happened:

```dax
Same days last month =
CALCULATE(
    [Income],
    CALCULATETABLE(
        DATEADD('Calendar'[day], -1, MONTH),
        'Calendar'[has happened] = TRUE
    )
)
```

Read it from the inside to the outside. `CALCULATETABLE` is like `CALCULATE`, but it gives back a table. Here, it leaves only the days that have happened: 1 to 12 December. `DATEADD` moves these days back by one month: 1 to 12 November. Then the outer `CALCULATE` works out the income for them.

The answer is 19,450 rupees. December has 16,300. That's 16.2 percent less, and not 70.

This column also repairs the chart from before. Put `has happened` into the filters of the visual, and choose `True`. Then the line ends on 12 December.

## The question was wrong, too

Sixteen percent less. That's better than seventy. But Sunita doesn't take the cap off her pen.

> **Sunita:** "It's still less."

It's Kavya who finds the next thing. She stands at the counter every day, and there's one week that she won't forget.

> **Kavya:** "But 8 November was Diwali! In the week before, people stood in the street in front of our door. In December, nobody needs a new kurta for tomorrow."

She's right. Now the *number* of days is fair, but the *kind* of days isn't. The first twelve days of November had the biggest festival of the year in them. After such a festival, a shop with clothes often looks weak.

So the question "Is this month better than the last one?" doesn't help here. It isn't Rohan's fault, and it isn't the formula. Many businesses have seasons: ice cream, school bags, heating. For them, there's a better question: how was it at the same time *last year*?

> **Two questions for a fair comparison:** Are there equally many days? And is it the same season?

## The same month last year

Half past ten. The function has a long name, but it says exactly what it does:

```dax
Income last year =
CALCULATE([Income], SAMEPERIODLASTYEAR('Calendar'[day]))
```

Rohan presses Enter. The column is there, and it's empty. In all twelve rows, there's nothing.

> **Rohan:** "But Kavya has typed it! I can see her rows!"

The rows are there. But the function doesn't look into the *Cash book*. It makes a list of days, and it can only take days that exist in the *Calendar*. His calendar begins on 1 January 2026. For the program, there was no last year.

It's the same mistake as in chapter 3, only in the other direction. There, 2027 was missing. So he loads the calendar for 2025, and he appends it with **Append Queries**.

A calendar for these functions needs five things:

| The calendar must … | Because … |
|---|---|
| Have one row for each day, and no day twice | The program checks this when you mark the table |
| Have no gaps, also on Sundays and holidays | Otherwise, a function can stop with an error |
| Begin on 1 January of the first year | "Last year" must exist |
| Go until 31 December of the last year | Full years are the rule |
| Be marked as a date table | Then a filter on the day also takes away the filter on the month |

> **Never use the day from the *Cash book* in these functions.** It has gaps. On Sundays, nobody writes anything into it.

## Minus forty-eight percent, again

The calendar is complete, and the column is full. Rohan compares the two years. He looks at the last row first:

| year_month | Income | Income last year | Change |
|---|---|---|---|
| 2026-12 | 16,300 | 31,600 | -48.4 percent |

Kavya's hand moves to the telephone again. But this time, Rohan laughs.

> **Rohan:** "No, no. I know this one. How old is December?"

It's the first mistake once more. `SAMEPERIODLASTYEAR` takes all the days of the row, and moves them back by a year. In the row for December, there are 31 days. So it takes 31 days of last year. Then the page compares them with twelve days of this year.

He knows the repair already:

```dax
Same days last year =
CALCULATE(
    [Income],
    CALCULATETABLE(
        SAMEPERIODLASTYEAR('Calendar'[day]),
        'Calendar'[has happened] = TRUE
    )
)

Change to last year =
DIVIDE([Income] - [Same days last year], [Same days last year])
```

Here's the way of the days, step by step:

```mermaid
flowchart TD
  A["Row: December 2026, 31 days"] --> B["Keep the days that have happened"]
  B --> C["Twelve days are left"]
  C --> D["Go back one year"]
  D --> E["The same dates in 2025"]
```

In these twelve days of last year, the shops took 12,900 rupees. This year, they took 16,300. That's 26.4 percent *more*.

So here are four answers to one simple question, and none of them is a calculation mistake:

| December is compared with … | Change | Is it fair? |
|---|---|---|
| The whole of November | -70.2 percent | No: 12 days and 30 days |
| 1 to 12 November | -16.2 percent | No: Diwali is in it |
| The whole of last December | -48.4 percent | No: 12 days and 31 days |
| 1 to 12 December last year | 26.4 percent | Yes: equally many days, the same season |

## The festival that moved

Eleven o'clock. Sunita has pulled her chair closer. Now she wants to see all the months, and she finds two strange ones herself:

| year_month | Income | Same days last year | Change to last year |
|---|---|---|---|
| 2026-07 | 15,450 | 20,300 | -23.9 percent |
| 2026-09 | 29,550 | 26,300 | 12.4 percent |
| 2026-10 | 35,200 | 47,800 | -26.4 percent |
| 2026-11 | 54,700 | 27,900 | 96.1 percent |
| 2026-12 | 16,300 | 12,900 | 26.4 percent |

> **Sunita:** "In July, there was the rain. Pankaj's shop was closed for four weeks. But what happened in October?"

Nothing happened. Something *moved*. In 2025, Diwali was on 20 October. In 2026, it was on 8 November. So last year, the people bought their clothes in October. This year, many of them came in November. October looks terrible, November looks wonderful, and it's the same festival.

What can you do? Put the two months together. In 2025, October and November brought 75,700 rupees. In 2026, they brought 89,900. That's 18.8 percent more, and this comparison is fair.

Not only Diwali moves. Eid and Easter move, too. And in one year, a month has four Sundays, and in the next year, it has five. No function knows that. The people in the shop know it.

> **A strange number is a question for a person.** Ask what was different on these days, before you explain it with the business.

## Was it a good year?

Twenty past eleven. Rohan now has everything that he needs for the real question. He doesn't even need a new measure. He removes the months from the table, and he puts the shops into the rows. The slicer still says 2026.

What do the measures see now? No row says *December* any more. So all the days of 2026 are there. `has happened` keeps the days from 1 January to 12 December, and the function moves them back by one year. The same measure now compares the two years until the same day:

| Shop | Income | Same days last year | Change to last year |
|---|---|---|---|
| Lake Road | 93,300 | 79,400 | 17.5 percent |
| Old Market | 132,250 | 139,200 | -5.0 percent |
| Station | 95,100 | 65,100 | 46.1 percent |
| Total | 320,650 | 283,700 | 13.0 percent |

It was a good year: 36,950 rupees more than last year, on the same day. And there's more. In the *whole* of 2025, the three shops took 302,400 rupees. They've already passed this number, and nineteen days are still to come.

But Sunita isn't looking at the total. Her finger is on the row above it.

> **Sunita:** "Forty-six percent. With *one* machine. And in July, he was closed."

She takes the cap off her pen.

## Ashok's year begins in April

While she's looking for her glasses, Ashok has a question of his own.

> **Ashok:** "Very nice. But my year doesn't begin in January."

In India, the year of the bookkeeper goes from 1 April to 31 March. It's called the *fiscal year*. In other countries, it begins in July or October. For this, `TOTALYTD` has another place in the brackets. There, you write the *last* day of the year:

```dax
Income since April =
TOTALYTD([Income], 'Calendar'[day], "3/31")
```

In March 2026, the measure still counts the old year. In April, it starts again from zero. For December, Ashok sees 255,500 rupees. The money of January, February and March isn't in it: 65,150.

Write the month first, and then the day. It's a text, so be careful with it. Microsoft recommends this order, because the program then surely understands it as a date.

> **Before you show a number "for this year", ask: whose year?**

## The other functions for time

You now know the pattern. One function makes the list of days, and `CALCULATE` uses it. Here are the ones that you'll meet most often:

| Function | Which days it takes |
|---|---|
| `DATESMTD`, `DATESQTD`, `DATESYTD` | From the start of the month, the quarter or the year |
| `PREVIOUSMONTH`, `PREVIOUSYEAR` | The whole month or the whole year before |
| `DATEADD` | The same days, moved by some days, months, quarters or years |
| `SAMEPERIODLASTYEAR` | The same as `DATEADD` with minus one year |
| `PARALLELPERIOD` | Moved like `DATEADD`, but always full months, quarters or years |
| `DATESINPERIOD` | A number of days, months or years, counted from one day |
| `DATESBETWEEN` | All the days between two dates |

`DATESINPERIOD` is useful if there's no good month to compare with. It can take the last thirty days, for example, on every day of the year:

```dax
Income of 30 days =
CALCULATE(
    [Income],
    DATESINPERIOD('Calendar'[day], MAX('Cash book'[day]), -30, DAY)
)
```

For 12 December, that's the time from 13 November on, and it gives 51,550 rupees. Such a number has no "unfinished month" at all.

## The hidden calendar

Rohan made his own calendar. But perhaps you've seen something else in Power BI. You drag a date into a chart, and there are suddenly a year, a quarter, a month and a day.

**Power BI Desktop, Data pane.** A date column, opened. Below it, the program has added four parts.

<img src="shots/pbi-date-hierarchy.webp" width="215" height="220" loading="lazy" alt="Power BI Desktop: the table Sales in the Data pane. Under OrderDate, there's a Date Hierarchy with Year, Quarter, Month and Day.">

- **OrderDate**: a normal column with a date. It has a small calendar beside it.
- **Date Hierarchy**: Year, Quarter, Month and Day. Nobody has made them by hand.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/03-configure-semantic-model_image40.png">source</a>, 2025. The program changes over time.</p>

This is **Auto date/time**. For a date column without a calendar of its own, the program makes a small hidden one. That's useful for a quick look. But compare it with your own calendar:

| | Auto date/time | Your own calendar |
|---|---|---|
| Work for you | None | One table, once |
| One slicer for sales *and* dresses | No, each date has its own calendar | Yes |
| A year that begins in April | No | Yes |
| Your own columns, like `has happened` or the festivals | No | Yes |
| Size of the model | Grows with each date column | One small table |

> **The fact that decides:** do you want to filter two tables with one date, or do you have a year of your own? Then make your own calendar, and switch the hidden one off.

Open **File > Options and settings > Options**. Under **Current File**, choose **Data Load**. There's the switch.

**Power BI Desktop, Options.** One small box, and no hidden calendars any more.

<img src="shots/pbi-auto-date.webp" width="299" height="74" loading="lazy" alt="Power BI Desktop, options: under the heading Time intelligence, the box Auto date/time is empty.">

- **Time intelligence**: the name of this part of the page.
- **Auto date/time**: take the tick away here.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/03-configure-semantic-model_image43.png">source</a>, 2025. The program changes over time.</p>

There's also a third, newer way. In **Calendar options**, you tell the program which column is the year, the month or the week. Then the functions take the name of this calendar, and they can also work with weeks. Microsoft recommends it, but its page still calls it a *preview*. So learn the way with the marked table first. You'll find it in nearly every model today.

## The same in SQL

In SQL, there's no list of ready functions. You choose the days yourself. Here are the same days of both years:

```sql
SELECT SUM(amount) FILTER (WHERE day BETWEEN DATE '2026-12-01'
                                         AND DATE '2026-12-12') AS this_year,
       SUM(amount) FILTER (WHERE day BETWEEN DATE '2025-12-01'
                                         AND DATE '2025-12-12') AS last_year
FROM cash_book;
```

You get 16,300 and 12,900. And the money until today is a window that grows from month to month:

```sql
SELECT date_trunc('month', day)::date AS month,
       SUM(amount) AS income,
       SUM(SUM(amount)) OVER (PARTITION BY EXTRACT(YEAR FROM date_trunc('month', day))
                              ORDER BY date_trunc('month', day)) AS until_now
FROM cash_book
GROUP BY date_trunc('month', day)
ORDER BY month;
```

Here's what belongs together:

| In Power BI | In SQL |
|---|---|
| `TOTALYTD` | `SUM(…) OVER (PARTITION BY year ORDER BY month)` |
| `PREVIOUSMONTH` | `LAG(…) OVER (ORDER BY month)`, if no month is missing |
| `SAMEPERIODLASTYEAR` | The same day, minus `INTERVAL '1 year'` |
| `has happened` | `WHERE day <= (SELECT MAX(day) FROM cash_book)` |
| The marked calendar | A calendar table, joined with `LEFT JOIN` |

The two traps are the same. An unfinished month is unfinished in SQL, too.

## Try it with the same tables

Here are both years: [silai-ghar-two-years.xlsx](files/silai-ghar-two-years.xlsx). It has four sheets: *Cash book*, *Calendar*, *Calendar2025* and *Shop names*. *Calendar* only has the year 2026, so you can see the empty column yourself.

1. Load all four sheets. Draw two lines: from `day` in *Calendar* to `day` in *Cash book*, and from `shop` in *Shop names* to `shop`. Delete other lines, if the program has drawn some. Then mark *Calendar* as a date table, with the column `day`. If the program has turned `year_month` into a date, set its type to **Text** in *Transform data*, in both calendars.
2. Write *Income* with `SUM('Cash book'[amount])`, and *Income this year*. Add a slicer with `year`. In its settings, choose the style **Dropdown**, because a number gets a slider at first. Then choose 2026. (The slicer also has an empty choice. Those are the rows from 2025, because the calendar doesn't know them yet.) Put `year_month` into the rows. In December, you should see 320,650.
3. Write *Income last month* and *Change to last month*. Format the change as a percent. December says -70.2 percent.
4. Write *Income last year*. The column is empty. Now open *Transform data*, choose *Calendar*, and append *Calendar2025*. Take away the tick at *Enable load* for *Calendar2025*, then choose **Close & Apply**. December now says 31,600.
5. Add the column *has happened* to *Calendar*. Then write *Same days last month* and *Same days last year*. December should say 19,450 and 12,900.
6. Write *Change to last year*, and find the two months that a festival has changed.
7. Take the months out, and put `shop` from *Shop names* into the rows. Show *Income*, *Same days last year* and *Change to last year*. In the total, you should see 320,650, 283,700 and 13.0 percent.
8. One more, for thinking: put `year_month` back into the rows. What does *Income last month* show in the *total* row, when 2026 is chosen? You should see 31,600, the whole of December 2025. Would you show this number to anybody?

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| The newest month always looks terrible | An unfinished month is compared with a full one | Only take the days that have happened |
| *Last year* is empty in all the rows | The calendar doesn't have last year | Make the calendar longer, from 1 January on |
| An error speaks of *contiguous* dates, which means days without a gap | There are gaps in the chosen days | Use the column from the calendar, and don't filter on weekdays |
| A line chart runs flat into the future | Year to date goes on after the last sale | Filter the visual with `has happened` |
| One month is much too good, and the month beside it is much too bad | A festival has moved | Put the two months together |
| The number for the year doesn't fit the one from finance | Two different years, January and April | Ask whose year it is |
| "Last month" shows a strange number in the total row | It takes the month before the first day of the year | Keep the total empty with `HASONEVALUE`, as in chapter 6 |

Only one of these gives you a message. And the first one comes back on the first day of every month.

## Production checklist: before you compare two times

- [ ] There's one calendar table, it's marked, and it has full years without gaps.
- [ ] The calendar begins at least one year before the first year that I show.
- [ ] All the functions use the day from the calendar, and not from the sales.
- [ ] An unfinished month is compared with equally many days.
- [ ] I know the seasons and the festivals of this business.
- [ ] The title says what's compared, for example *1 to 12 December, 2026 and 2025*.
- [ ] I've asked if the year begins in January or in April.
- [ ] Auto date/time is switched off.
- [ ] I've checked one month with a small calculation of my own.

## Interview corner

These questions come up in nearly every Power BI interview.

**1. How do you work out the sales from the start of the year until now?**

<details><summary>Show answer</summary>

With TOTALYTD, my measure, and the day column of a marked calendar table. Inside, DATESYTD makes a list of the days since the first of January, and CALCULATE uses it as a filter. For a fiscal year, I also give it the last day of the year, for example the 31st of March.

</details>

**2. What must a date table have?**

<details><summary>Show answer</summary>

One row for each day, no day twice, no empty rows and no gaps. It covers full years, also the year before, if I want to compare. And I mark it as a date table. Then a filter on the day also takes away the filters on month and year.

</details>

**3. On the third of the month, your manager sees minus ninety percent. What has happened?**

<details><summary>Show answer</summary>

The report compares three days with a full month. I add a column to the calendar that says if a day has happened already. Then I only move these days back by a month or a year. I also write the days into the title, so everybody knows what's compared.

</details>

**4. What's the difference between DATEADD and PARALLELPERIOD?**

<details><summary>Show answer</summary>

DATEADD moves the days that I have. Ten days in the middle of March become ten days in February. Only at the end of a month, it can add days, up to the end of the new month. PARALLELPERIOD always gives full periods. So the same ten days become the whole of February.

</details>

## Check your understanding

**1. In the row of March 2026, which days does *Income this year* count?**

<details><summary>Show answer</summary>

All the days from 1 January to 31 March 2026. The income is 65,150 rupees. The filter on March is replaced by this list of days.

</details>

**2. *Income last year* is empty, but the rows from 2025 are in the table with the sales. What's missing?**

<details><summary>Show answer</summary>

The year 2025 in the calendar. The functions can only give back days that exist in the calendar table.

</details>

**3. An ice cream shop compares September with August, day by day, and it's 40 percent down. Is the shop in trouble?**

<details><summary>Show answer</summary>

Nobody can say that from this number. The days are equally many, but the season is different. The shop should compare September with September of last year.

</details>

**4. A table has one row for each day. In the row of 5 May, how many days does *Income since April* add up, with "3/31" as the end of the year?**

<details><summary>Show answer</summary>

35 days: all 30 days of April, and five days of May. The new year began on 1 April.

</details>

## Key takeaways

At ten to twelve, Sunita writes her name on the paper. Rohan takes his jacket. The bank is six minutes away, and he runs.

Kavya picks up the telephone.

> **Sunita:** "I thought the line was busy?"
>
> **Kavya:** "It's free now."

At the other end, there's the noise of a train. Then Pankaj says nothing for so long that Kavya checks the telephone.

> **Pankaj:** "Two machines? Then somebody must sit at the second one!"

- A question about time is a question about a list of days.
- `TOTALYTD` adds up from the start of the year. `DATEADD` and `SAMEPERIODLASTYEAR` move the days.
- On this page, the functions work with a marked calendar, with full years and without gaps.
- Compare equally many days, and the same season.
- No function knows what "today" is, and none knows Diwali.
- Ask whose year it is: January or April?

In the afternoon, Sunita calls from her kitchen. "The page is wonderful. But there were five tables on it, and I had to look for my one number. Tomorrow at seven, I want to open my phone, and I want to understand it before my tea is ready." That's a new kind of question. Rohan's numbers are right now. But a page with right numbers isn't yet a page that people understand. That's a job for chapter 8.

## Next steps

- Go on with a page that people understand: [Ch 8 · Before the tea is ready](#pbi-page).
- Practise now, in the browser: [Ten days of June at the lake](#labs/lab-pbi-same-days). A boat festival has moved, and the month isn't finished.
- Read again how a table goes through its rows: [Ch 6 · Four envelopes before six](#pbi-iterators).
- See how the calendar came into the model: [Ch 3 · Two dates and a train ticket](#pbi-relationships).
- Look at `LAG` and growing sums in SQL again: [windows in SQL](#sql-windows).

## Sources

- Microsoft Learn: [Time intelligence functions](https://learn.microsoft.com/en-us/dax/time-intelligence-functions-dax)
- Microsoft Learn: [TOTALYTD function](https://learn.microsoft.com/en-us/dax/totalytd-function-dax)
- Microsoft Learn: [PREVIOUSMONTH function](https://learn.microsoft.com/en-us/dax/previousmonth-function-dax)
- Microsoft Learn: [DATEADD function](https://learn.microsoft.com/en-us/dax/dateadd-function-dax)
- Microsoft Learn: [SAMEPERIODLASTYEAR function](https://learn.microsoft.com/en-us/dax/sameperiodlastyear-function-dax)
- Microsoft Learn: [DATESINPERIOD function](https://learn.microsoft.com/en-us/dax/datesinperiod-function-dax)
- Microsoft Learn: [PARALLELPERIOD function](https://learn.microsoft.com/en-us/dax/parallelperiod-function-dax)
- Microsoft Learn: [Create date tables](https://learn.microsoft.com/en-us/power-bi/guidance/model-date-tables)
- Microsoft Learn: [Set and use date tables](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-date-tables)
- Microsoft Learn: [Auto date/time guidance](https://learn.microsoft.com/en-us/power-bi/guidance/auto-date-time)
- Microsoft Learn: [Time-based calculations, with the new calendars](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-time-intelligence)
- timeanddate.com: [Holidays in India 2026](https://www.timeanddate.com/holidays/india/2026)
- Microsoft Learning: [Course PL-300, lab 3](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
