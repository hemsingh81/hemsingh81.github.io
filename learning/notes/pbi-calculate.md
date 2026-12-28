---
title: Ch 5 · A hundred sweets for three shops
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Learn what a cell can see, and how CALCULATE changes it. Work out a percent of everything, of a month, of a group and of the shops that somebody has clicked, and find a filter that nobody remembers. Told with a box of sweets that must be shared before one o'clock. The numbers come from a real database.
---

"How much of the money comes from Station?" It's a question with one short number as the answer. But in Power BI, this number needs something new: a cell must look at the other cells. After this page, you'll know what a cell can see, how to change it, and which question you must always ask when somebody says "percent".

## Learning objectives

After reading this page, you'll be able to:

- Explain what the filter context of a cell is, and where it comes from.
- Use `CALCULATE` to take a filter away, or to put one in.
- Work out a percent of everything, of a group, and of the rows that somebody has chosen.
- Say when a new filter replaces an old one, and when both of them count.
- Find a filter that you can't see on the page.
- Put a rule into a measure, and not into a hidden place.

## In short

Each cell on a page has its own **filter context**. That's the list of filters that count for this one cell. They come from the row, the column, the slicers and the Filters pane.

A measure is worked out with the rows that are left after all these filters. With `CALCULATE`, you can change the filters for one calculation:

1. **`REMOVEFILTERS` takes filters away.** Then a cell can see all the shops.
2. **A condition like `= "Station"` puts a filter in.** If there's already a filter on the same column, the new one replaces it.
3. **`ALLSELECTED` keeps what the user has clicked**, and takes away only the filter of the row.

And for every percent, ask one question first: **percent of what?**

## Words you need

| Word | Simple meaning |
|---|---|
| Filter context | All the filters that count for one cell |
| `CALCULATE` | Works something out, but with changed filters |
| `REMOVEFILTERS` | Takes filters away from a table or a column |
| `ALLSELECTED` | Takes away the filter of the row, and keeps the clicks of the user |
| `KEEPFILTERS` | Puts a filter in, but keeps the old one, too |
| Slicer | A list on the page. You click, and the page is filtered |
| Filters pane | A panel at the side of the page, with more filters |
| Matrix | A table with groups in the rows and in the columns |

## Saturday, nine o'clock: a hundred sweets

Do you remember Kavya's question from Friday evening? She had a reason. Five minutes after Raju had signed, his driver came back with a big white box. Now, on Saturday morning, it stands on the counter in Old Market. Sunita opens it.

Laddus. Round, yellow, still soft. There are exactly one hundred of them.

> **Kavya:** "They're from Raju, for the shops. That's why I asked how much comes from Station."

The sweets are made with milk. They're good for one day. At one o'clock, the tailors in Lake Road and at Station go home. So Kavya must be on her scooter soon.

> **Sunita:** "We'll share them fairly. Each shop gets as many as it has earned. If a shop has brought in ten percent of the money, it gets ten sweets."

That's a nice rule. One hundred sweets, one hundred percent. Rohan turns his laptop round, and there's the table from yesterday evening:

| Shop | Dress income | Share |
|---|---|---|
| Lake Road | 113,000 | 100% |
| Old Market | 250,900 | 100% |
| Station | 126,000 | 100% |
| Total | 489,900 | 100% |

Kavya looks at the table, and then into the box.

> **Kavya:** "Then we need three hundred."

## Three times 100 percent

This was the formula from Friday:

```dax
Share = DIVIDE([Dress income], [Dress income])
```

Rohan wanted to divide the income of the shop by the income of *all* the shops. But he has written the same thing twice. And in the cell for Station, both of them are 126,000.

You know the reason from chapter 4. A measure is worked out again for each cell, with the rows that belong to this cell. In the row *Station*, only the eight dresses from Station are left. That's true for the number above the line, and it's true for the number below it. The other 17 dresses aren't there.

So the formula has no mistake that a computer could find. 126,000 divided by 126,000 is 1. The program has answered the question "How much of Station's money comes from Station?" The answer is: all of it.

> **For a share, you need two different views.** Above the line, the cell looks at its own shop. Below the line, it must look at all of them.

## What a cell can see

Before Rohan can change the view of a cell, he must know who decides about it. It's not only the row. Here's everything that can put a filter on a cell:

| Where the filter comes from | Example |
|---|---|
| The row of a table | *Station* |
| The column of a matrix | *2026-12* |
| A slicer on the page | Only the price group *3 Rich* |
| A click on another chart | Somebody has clicked the bar *Lake Road* |
| The Filters pane | `status` is *ready*, for the whole page |

All these filters together are the **filter context** of the cell. They count at the same time. A dress is only used if it passes *every* one of them.

```mermaid
flowchart TD
  A["Row: Station"] --> F["Filter context of one cell"]
  B["Slicer: 2026-12"] --> F
  C["Filters pane: ready"] --> F
  F --> D["Dresses that are left"]
  D --> E["Result of the measure"]
```

Read it from the top to the bottom. First the filters come together. Then the program keeps the dresses that fit. Only then does it work out the measure. This order never changes: **first filter, then calculate.**

You also know how a filter travels. Rohan's rows come from the table *Shop names*. You made this table in chapter 3. Its line carries the filter to *Dresses*. That will be important in a moment, because the filter sits on *Shop names*, and not on *Dresses*.

And the total? Its row has no shop. So there's one filter less, and the cell sees all 25 dresses. Rohan's share needs just this number in each row.

## CALCULATE changes the filters

For this job, DAX has the function `CALCULATE`. You've used it twice already. In chapter 3, it chose the dotted line. In chapter 4, it kept only the ready dresses. Now look at how it's built:

```dax
CALCULATE(
    [Dress income],
    Dresses[status] = "ready"
)
```

In the first place, you say **what** you want to know. That's a measure, or something like `SUM(…)`. After it, you say **with which filters**. There can be one filter, or several, with a comma between them.

What does the program do with it? It takes the filter context of the cell. It changes it in the way that you've written. Then it works out the first part with the new filters. The cell itself doesn't change, and the measures beside it don't change. The new filters count only inside the brackets.

You can change a filter context in two ways: you can take a filter away, or you can put one in. Kavya's sweets need the first way.

## Let one number see all the shops

Rohan writes a measure that forgets the shop:

```dax
Income all shops =
CALCULATE([Dress income], REMOVEFILTERS('Shop names'))
```

`REMOVEFILTERS` takes away every filter on the table *Shop names*. The name stands in single quotes, because there's a space in it. And now he can divide:

```dax
Share of all shops = DIVIDE([Dress income], [Income all shops])
```

He sets the format to percent, with one digit after the point:

| Shop | Dress income | Income all shops | Share of all shops |
|---|---|---|---|
| Lake Road | 113,000 | 489,900 | 23.1% |
| Old Market | 250,900 | 489,900 | 51.2% |
| Station | 126,000 | 489,900 | 25.7% |
| Total | 489,900 | 489,900 | 100.0% |

In each row, the third column shows the same number. That looks strange, but it's exactly what you need below the line. Kavya writes on her hand: 23, 51, 26. Together, that's one hundred.

**Which table do you name?** Take the one that your rows come from. Rohan tries it once with the wrong one, `REMOVEFILTERS(Dresses[shop])`. The page shows 100 percent again, three times. There was no filter on this column. The filter sits on *Shop names*, and nobody has taken it away.

> **Rule:** Look at the field in the rows of your visual. Its table is the one that goes into `REMOVEFILTERS`.

## The same number in every row

Ashok is not only interested in sweets. He wants to compare. "Put the income of Station beside each shop. Then I can see how far the others are away from it."

This time, Rohan puts a filter *in*:

```dax
Income Station =
CALCULATE([Dress income], 'Shop names'[shop] = "Station")
```

What will stand in the row for Lake Road? Think for a moment. This cell has the filter *Lake Road*, and now there's a second one, *Station*. No dress comes from both shops. So the cell should be empty. But look:

| Shop | Dress income | Income Station |
|---|---|---|
| Lake Road | 113,000 | 126,000 |
| Old Market | 250,900 | 126,000 |
| Station | 126,000 | 126,000 |
| Total | 489,900 | 126,000 |

The new filter hasn't come *beside* the old one. It has **replaced** it. That's the rule in `CALCULATE`: a condition on a column removes the filter that was on the same column before. Filters on other columns stay as they are.

For Ashok, that's perfect. For another question, it can be wrong. If you want both filters to count, write `KEEPFILTERS` around the condition:

```dax
Only Station =
CALCULATE([Dress income], KEEPFILTERS('Shop names'[shop] = "Station"))
```

Now the rows for Lake Road and Old Market are empty. In the row Station and in the total, there's 126,000.

| | Condition alone | With `KEEPFILTERS` |
|---|---|---|
| Filter on the same column | Is replaced | Stays, and both must fit |
| Row *Lake Road* | 126,000 | Empty |
| Good for | Comparing each row with one fixed value | A part of what the row shows |

> **The fact that decides:** may the number ignore the row in which it stands? Then take the condition alone. Must it obey the row? Then take `KEEPFILTERS`.

This also explains the measure *Income ready* from chapter 4. If somebody clicks *open* in a slicer for `status`, it still shows the ready dresses. The condition in the measure replaces the click.

## December, with one click

Ten o'clock. The telephone rings. It's Pankaj, and he already knows about the box. In this company, everybody knows everything after one hour.

> **Pankaj:** "You count the whole season? In December, we've sewn until midnight. December should count!"

Sunita likes that. There's a slicer with the months on the page. Rohan clicks on *2026-12*, and he doesn't touch a formula:

| Shop | Dress income | Income all shops | Share of all shops |
|---|---|---|---|
| Lake Road | 55,500 | 248,400 | 22.3% |
| Old Market | 113,400 | 248,400 | 45.7% |
| Station | 79,500 | 248,400 | 32.0% |

Look at the third column. It doesn't show 489,900 any more. It shows the income of all the shops *in December*. Is that right? Yes. `REMOVEFILTERS('Shop names')` takes away only the filters on this one table. The month comes from the table *Needed calendar*. Its filter stays, above the line and below it.

So Station gets 32 sweets and not 26. The same measure has answered a different question, and nobody had to write anything new. That's the strength of a filter context.

> **Take away as little as possible.** If you remove only the filter that's in your way, all the other clicks still work.

What if he had written `REMOVEFILTERS()` with nothing between the brackets? Then *every* filter goes away, also the month. Station would show 79,500 out of 489,900. That's 16.2 percent: the share of Station in December, measured with the money of the whole season. It's also a number. But nobody has asked for it.

## Fifty-one sweets stay in the box

Ashok holds up his hand.

> **Ashok:** "In Old Market, we've had cake all week. Leave us out. Share the box between the other two."

Sunita thinks that's very kind. Rohan removes the choice of December. In the slicer for the shops, he chooses Lake Road and Station. Kavya has the paper bags ready.

| Shop | Dress income | Share of all shops |
|---|---|---|
| Lake Road | 113,000 | 23.1% |
| Station | 126,000 | 25.7% |
| Total | 239,000 | 48.8% |

She puts 23 sweets into one bag and 26 into the other. Then she looks at the box. Fifty-one sweets are still in it.

> **Kavya:** "Two shops share everything, and more than half is left over?"

What has happened? The slicer has put a filter on *Shop names*. And `REMOVEFILTERS` has taken it away again, together with the filter of the row. So below the line, Old Market is still there with all its money.

Rohan wants something in the middle: forget the row, but remember the click. That's what `ALLSELECTED` does:

```dax
Share of chosen shops =
DIVIDE(
    [Dress income],
    CALCULATE([Dress income], ALLSELECTED('Shop names'))
)
```

| Shop | Share of all shops | Share of chosen shops |
|---|---|---|
| Lake Road | 23.1% | 47.3% |
| Station | 25.7% | 52.7% |
| Total | 48.8% | 100.0% |

Forty-seven and fifty-three. The box would be empty. Without a click in the slicer, both measures show the same numbers.

> **The fact that decides:** should the total be 100 percent of *what you see*, or of *what there is*? For what you see, take `ALLSELECTED`. For what there is, take `REMOVEFILTERS`.

Then the door to the workshop opens. Behind it, there are four faces. They've heard the word *cake*. Nobody has given them any. It seems that Ashok has eaten it alone, and his face turns red. So Old Market gets sweets, too.

## One cell, three percents

Eleven o'clock. Pankaj calls again. He's found a new reason.

> **Pankaj:** "Who sews the simple dresses? We do! It must be ninety percent!"

Rohan wants to know it exactly. He makes a matrix. The three price groups from chapter 4 stand in the rows, and the shops stand in the columns:

| price group | Lake Road | Old Market | Station | Total |
|---|---|---|---|---|
| 1 Simple | 16,500 | | 91,500 | 108,000 |
| 2 Middle | 96,500 | 79,400 | 34,500 | 210,400 |
| 3 Rich | | 171,500 | | 171,500 |
| Total | 113,000 | 250,900 | 126,000 | 489,900 |

Take the cell with 91,500. That's the income from simple dresses at Station. What percent is it? Three people answer:

- **Pankaj:** "85 percent!" That's 91,500 of 108,000. So much of the *simple dresses* comes from Station.
- **Ashok:** "73 percent." That's 91,500 of 126,000. So much of *Station's money* comes from simple dresses.
- **Rohan:** "19 percent." That's 91,500 of 489,900. It's the part of *everything*.

All three have calculated correctly. The number above the line is the same. Only the number below it is different. And that's decided by the filter that you take away:

```dax
Share of the group =
DIVIDE([Dress income], CALCULATE([Dress income], REMOVEFILTERS('Shop names')))

Share of the shop =
DIVIDE([Dress income], CALCULATE([Dress income], REMOVEFILTERS(Dresses[price group])))

Share of everything =
DIVIDE([Dress income], CALCULATE([Dress income], REMOVEFILTERS()))
```

The first measure forgets the shop and keeps the group. The second one forgets the group and keeps the shop. The third one forgets everything. So in the brackets of `REMOVEFILTERS`, you can write a whole table, or one column, or nothing.

```mermaid
flowchart TD
  C["One cell: 91,500"] --> A["Forget the shop"]
  C --> B["Forget the group"]
  C --> D["Forget everything"]
  A --> E["of 108,000: 84.7 percent"]
  B --> F["of 126,000: 72.6 percent"]
  D --> G["of 489,900: 18.7 percent"]
```

> **Sunita:** "So a percent without the word *of* tells me nothing."

That's the most important sentence of this chapter. If somebody shows you a percent, ask: of what? And if you write a measure, put the answer into its name.

## A percent without a formula

"There's a menu for this," says Ashok. He's right. You saw it on a picture in chapter 4: in the menu of a field in a visual, there's *Show value as*. For a matrix, it offers the percent of the grand total, of the column total and of the row total.

So why write a measure at all? Compare the two:

| | *Show value as* | Your own measure |
|---|---|---|
| Time | Three clicks | One formula |
| Where it works | Only in this one visual | In every visual, and in other measures |
| Rule | Percent of a total that the visual shows | Any rule that you can write |
| Name | You must write it by hand in each visual | One name for everybody |

> **The fact that decides:** do you need the percent once, for a quick look? Then take the menu. Do you need it a second time, or in another formula? Then write the measure.

## The bags with the wrong numbers

Twenty to twelve. Sunita has decided: all three shops, the whole season, the share of the money. She wants the table on one page together with the hours from yesterday. Rohan copies it onto that page, and goes to fetch some water.

Kavya reads the numbers from the screen, and counts: 19 for Lake Road, 47 for Old Market, 34 for Station. It's exactly one hundred. The box is empty, and the bags are closed.

Ashok has a pencil and a piece of paper. He doesn't trust a machine before he has checked it himself.

> **Ashok:** "126,000 divided by 489,900. That's 26. Why are there 34 in this bag?"

Rohan comes back. It's the same measure, and the same table. An hour ago, it said 25.7. Now it says 34.0. There's no message, and the total is 100 percent. If Ashok hadn't taken his pencil, nobody would have seen it.

Nisha has only one question.

> **Nisha:** "What else does this page filter?"

She moves the mouse over the table and stops at a small sign with three lines. Power BI has an answer for exactly this moment:

**Power BI.** All the filters that work on one visual.

<img src="shots/pbi-filter-icon.webp" width="409" height="209" loading="lazy" alt="Power BI: the filter icon of a visual is open, with the text Filters and slicers affecting this visual, and two filters, Region and Year.">

- **The filter icon**: move the mouse over a visual, and it appears.
- **Region**: a filter with three chosen values.
- **Year**: a second filter. The two filters count at the same time.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/08-design-power-bi-reports_filter-visual.png">source</a>, 2025. The program changes over time.</p>

On Rohan's screen, there's one line in this list: *status is ready*. He'd put this filter on the page yesterday, for the tags. Then he'd closed the panel and forgotten it.

So the table on this page counts only the ten dresses that are ready:

| Shop | Dress income | Share of all shops |
|---|---|---|
| Lake Road | 34,500 | 19.2% |
| Old Market | 84,000 | 46.8% |
| Station | 61,000 | 34.0% |
| Total | 179,500 | 100.0% |

The measure did what it should. It took away the shop, and it left every other filter alone. Also the one that nobody remembered.

This is where such filters live:

**Power BI Desktop.** The Filters pane, with a place for the page and a place for all pages.

<img src="shots/pbi-filters-pane.webp" width="462" height="335" loading="lazy" alt="Power BI Desktop: the Filters pane with Filters on this page and Filters on all pages, and an arrow from a field in the Data pane to the page filters.">

- **Filters on this page**: works on each visual of this one page.
- **Filters on all pages**: works everywhere in the report.
- **Salesperson**: here, a field is dragged into the page filter.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/08-design-power-bi-reports_image999.png">source</a>, 2025. The program changes over time.</p>

If you select a visual, there's a third place, *Filters on this visual*. And be careful with one more thing: the person who builds the report can *hide* a filter. Then the readers don't see it in the panel, and they don't see it behind the icon.

Rohan deletes the filter. 23.1, 51.2, 25.7. Kavya opens the bags again and moves the sweets.

> **Rule:** If a number has changed and the formula hasn't, look for the filter.

## The note at the bottom of the box

Half past twelve. Three bags stand on the counter: 23, 51 and 26. Everybody has agreed. Kavya folds the empty box, to throw it away. A small white note falls out. It was lying under the sweets.

She reads it, and then she reads it aloud:

> *"For the hands that made the finished dresses. When mine are finished, I'll send more. Raju"*

It's very quiet. The *finished* dresses. That's not the whole season. Fifteen of the 25 dresses aren't even sewn yet. Raju saw the paper tag with the seventy hours yesterday. He has understood it better than anybody in this room.

> **Rohan:** "Nineteen, forty-seven, thirty-four. Those are the numbers that came from the filter. And I've deleted it."

So was it right the first time? No. It was the right number for a question that nobody had asked. It came from a filter that nobody could see. If Ashok hadn't found it, everything would have been correct, and nobody would have known why. That isn't good work. That's luck.

This time, Rohan doesn't put a filter on the page. He writes the rule into a measure. *Income ready* is still there from chapter 4:

```dax
Share of ready income =
DIVIDE(
    [Income ready],
    CALCULATE([Income ready], REMOVEFILTERS('Shop names'))
)
```

| Shop | Share of all shops | Share of ready income |
|---|---|---|
| Lake Road | 23.1% | 19.2% |
| Old Market | 51.2% | 46.8% |
| Station | 25.7% | 34.0% |
| Total | 100.0% | 100.0% |

Now both numbers have their own names, and you can use them on every page. The new measure always counts only the ready dresses. Slicers and page filters still work on it, but nobody has to remember one.

| | A filter on the page | A condition in the measure |
|---|---|---|
| Who sees it | Only a person who opens the panel or the icon | Everybody who reads the name |
| Works on | All the visuals of the page | This one number |
| If you copy the visual to another page | The page filter stays behind | The rule comes with it |
| Good for | A page about one topic, with a clear title | A number with a fixed meaning |

> **Rule:** If a rule belongs to the *number*, write it into the measure. If it belongs to the *page*, write it into the title.

## More than one filter

Kavya moves the sweets for the third time. Rohan has a few minutes, and Nisha shows him the rest.

If you write two conditions with a comma, both must be true. This is the income of Station, but only from the ready dresses:

```dax
CALCULATE(
    [Dress income],
    'Shop names'[shop] = "Station",
    Dresses[status] = "ready"
)
```

If one of several values is enough, use `IN` with a list in curly brackets:

```dax
CALCULATE([Dress income], Dresses[price group] IN { "2 Middle", "3 Rich" })
```

These short conditions are fast, and they're easy to read. But they can't do everything. In such a condition, you may use columns of *one* table, and you may not use a measure. This one is refused:

```dax
CALCULATE([Dress income], [Number of dresses] >= 5)
```

*Number of dresses* is a measure. It has no fixed value, so the program doesn't know what it should test. Do you mean the months with five dresses, or the shops? You must say it. For that, there's the function `FILTER`. It goes through a list, line by line, and keeps the lines that fit:

```dax
Income busy months =
CALCULATE(
    [Dress income],
    FILTER(
        VALUES('Needed calendar'[needed_month]),
        [Number of dresses] >= 5
    )
)
```

`VALUES` gives the list of the months. `FILTER` keeps the ones with five dresses or more. That's December with 13 and January with 5. The total is 347,400 rupees. Put this measure beside the months, and not beside the shops. In the row of a shop, the program would count the five dresses for this one shop alone.

> **Don't use `FILTER` when a short condition is enough.** `FILTER(Dresses, Dresses[status] = "ready")` goes through a whole table. `Dresses[status] = "ready"` looks at one column. With 25 dresses, nobody feels it. With 25 million rows, everybody does. And the two can give different results. `FILTER(Dresses, …)` keeps a click on `status`, and the short condition replaces it.

What does it mean to go through a list line by line? That's the topic of chapter 6.

## The words that go into CALCULATE

You've met several words that can stand after the first comma. They don't filter by themselves. They change how the filters work. Most of them are on Microsoft's list of *filter modifiers*. `ALLSELECTED` isn't on that list, but you write it in the same place:

| Word | What it does | Where you've met it |
|---|---|---|
| `REMOVEFILTERS` | Takes filters away from a table, from columns, or everywhere | The share of all shops |
| `ALLSELECTED` | Takes away the filter of the row, and keeps the clicks | The two shops in the slicer |
| `KEEPFILTERS` | Doesn't replace the old filter | The empty rows |
| `USERELATIONSHIP` | Uses the dotted line for this calculation | Chapter 3, the two dates |
| `CROSSFILTER` | Changes the direction of a line for this calculation | – |

In older reports, you'll often read `ALL` in place of `REMOVEFILTERS`:

```dax
CALCULATE([Dress income], ALL('Shop names'))
```

Here, both do the same. But `ALL` has a second job. In other places, it gives back a whole table. `REMOVEFILTERS` can only take filters away. So it says clearly what you want, and Microsoft recommends it for this. If you see `ALL` in an old formula, you don't have to change it.

There's also `ALLEXCEPT`. It takes away all the filters of a table *except* the ones on the columns that you name.

## The same in SQL

Do you come from the SQL track? Then you've done this before, with window functions:

```sql
SELECT shop,
       SUM(price) AS income,
       ROUND(100.0 * SUM(price)
             / SUM(SUM(price)) OVER (), 1) AS share
FROM dresses
GROUP BY shop
ORDER BY shop;
```

`GROUP BY` makes one row for each shop. The window `OVER ()` can see all these rows together. So each row can look at the others. You get 23.1, 51.2 and 25.7.

| In Power BI | In SQL |
|---|---|
| Filter context | `WHERE` and `GROUP BY` together |
| A click in a slicer | One more condition in `WHERE` |
| `ALLSELECTED('Shop names')` | `OVER ()`, because it only sees the rows after `WHERE` |
| `REMOVEFILTERS('Shop names')` | A small query of its own, without the condition on the shop |
| Share inside a price group | `OVER (PARTITION BY price_group)` |

Look at the third row and the fourth row. A window works *after* `WHERE`. If your query says `WHERE shop <> 'Old Market'`, the window doesn't know Old Market at all. So in SQL, the opposite problem can happen. `OVER ()` gives a part of what is left after `WHERE`. For a part of *all* the shops, you need a small query of its own.

## Try it with the same tables

Here are the dresses: [silai-ghar-dress-shares.xlsx](files/silai-ghar-dress-shares.xlsx), with three sheets. The columns `hours`, `status` and `price group` from chapter 4 are already in it.

1. Load the three sheets. Draw two lines: from `shop` in *Shop names* to *Dresses*, and from `day` in *Needed calendar* to `needed_on`. Perhaps the program has drawn the first one by itself.
2. Write *Dress income* with `SUM(Dresses[price])`. Then write *Income all shops* and *Share of all shops*. For each share, choose the format percent with one digit in *Measure tools*. Use `shop` from *Shop names* for the rows. For Station, you should see 25.7 percent.
3. Take `shop` from *Dresses* for the rows. What do you see now, and why? Put the right field back.
4. Make a slicer with `needed_month` and click on *2026-12*. Station goes to 32.0 percent.
5. Take the month away. Make a slicer with `shop` from *Shop names*, and choose Lake Road and Station. Write *Share of chosen shops*, and compare the two measures.
6. Delete the slicer with the shops. Then drag `status` into *Filters on this page*, and choose *ready*. Station goes to 34.0 percent. Find the filter with the icon of the table, and delete it. Now write *Income ready* with `CALCULATE([Dress income], Dresses[status] = "ready")`, and after it *Share of ready income*. You should see 19.2, 46.8 and 34.0 percent, without a filter on the page.
7. One more, for thinking: share the sweets by the *hours* on the tags. Write `Hours worked = SUM(Dresses[hours])`, and then *Share of hours* in the same way as *Share of all shops*. You should get 20.3, 52.9 and 26.9 percent. Which way is the fairest one? DAX can't tell you that.

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| 100 percent in each row | The lower number has the same filters as the upper one | Take away the filter of the table in the rows |
| 100 percent in each row, *with* `REMOVEFILTERS` | You've named a column that isn't in the rows | Name the table that the row field comes from |
| The shares in a slicer don't come to 100 | The lower number ignores the slicer | Use `ALLSELECTED`, if you want 100 percent of what you see |
| The same number in each row | A condition has replaced the filter of the row | Use `KEEPFILTERS`, if the row must count |
| A message about a function "used in a True/False expression that is used as a table filter expression" | There's a measure in a short condition | Use `FILTER` with a list |
| A share is right on one page and different on another | The pages have different filters | Look at the filter icon of both visuals |
| A slicer does nothing to a number | The measure takes this filter away, or it replaces it | Read the filters after the first comma |

Only one of these gives you a message. All the others show a normal number.

## Production checklist: before others trust your percents

- [ ] The name of each percent says *of what*.
- [ ] I've taken away only the filters that were in the way.
- [ ] `REMOVEFILTERS` names the table that my rows come from.
- [ ] I've clicked each slicer once, and looked at the total.
- [ ] I know if the total should be 100 percent of what you see, or of everything.
- [ ] No rule of a number lives only in the Filters pane.
- [ ] A page with a filter says it in the title.
- [ ] I use short conditions, and `FILTER` only where I need it.
- [ ] I've checked one percent with a calculator.

## Interview corner

`CALCULATE` comes up in nearly every Power BI interview. Explain it with a small table, and not with a definition.

**1. What does CALCULATE do?**

<details><summary>Show answer</summary>

It works out a formula with changed filters. Each cell has filters from its row, its column, the slicers and the Filters pane. With CALCULATE, I can take some of them away or put new ones in, only for this one calculation. My example is a share. Above the line stands the income of one shop. Below the line, I remove the filter on the shop, so I get the income of all shops.

</details>

**2. What happens if a cell is already filtered to Lake Road, and your CALCULATE says shop = "Station"?**

<details><summary>Show answer</summary>

The new filter replaces the old one, because both are on the same column. So the row Lake Road shows the number of Station. Filters on other columns stay. If I want both to count, I write KEEPFILTERS around the condition. Then the row Lake Road is empty.

</details>

**3. What's the difference between REMOVEFILTERS and ALLSELECTED in a percent?**

<details><summary>Show answer</summary>

REMOVEFILTERS on the shops takes away the filter of the row and also the choice in the slicer. So the percent is always a part of all the shops. ALLSELECTED takes away only the filter of the row, and keeps the choice in the slicer. So if the shops are in the rows, they always come to 100 percent. I ask the user which of the two they expect.

</details>

**4. When do you need FILTER inside CALCULATE?**

<details><summary>Show answer</summary>

When a short condition can't say it. For example, when I test a measure: only the months with at least five dresses. Then I give FILTER a list of the months, and it tests each one. For a simple condition on a column, I don't use FILTER, because it goes through a whole table and is slower.

</details>

## Check your understanding

**1. Station shows 25.7 percent. Somebody clicks on December, and now it shows 32.0. Is the measure broken?**

<details><summary>Show answer</summary>

No. The measure removes only the filter on the shops. The month still counts, above and below the line. So the first number is the share of the season, and the second one is the share of December.

</details>

**2. In the row *3 Rich*, the cell of Old Market shows 100 percent for the share of the group. What does that mean?**

<details><summary>Show answer</summary>

All the income from rich dresses comes from Old Market. The other two shops haven't sold a rich one. Here, 100 percent isn't a mistake. You know it because the other rows show different numbers.

</details>

**3. Rohan writes `CALCULATE([Dress income], 'Shop names'[shop] <> "Station")` and puts it beside the shops. What stands in the row Station?**

<details><summary>Show answer</summary>

363,900, the same as in every row. The condition replaces the filter of the row, also when it says *not equal*. So each row shows the income of Lake Road and Old Market together. With KEEPFILTERS, the row Station would be empty.

</details>

**4. The bags with 19, 47 and 34 sweets were right in the end. Why was it still a mistake to fill them like that?**

<details><summary>Show answer</summary>

Nobody knew which question the numbers answered. They came from a forgotten filter on the page. A number is only useful if everybody can see its rule. Now the rule stands in the measure and in its name.

</details>

## Key takeaways

At a quarter to one, Kavya's scooter leaves Old Market with two paper bags. At Station, Pankaj counts his sweets twice. Thirty-four. That's a third of the box.

> **Pankaj:** "December! I told you!"
>
> **Kavya:** "It isn't December. It's the finished ones."

He thinks about that for a while, and he likes it even more. Kavya tells him about the pencil, the filter and the note. Then he puts two sweets into an empty bag, for her way back. "One is for you, because you kept the tags. And one is for Rohan. He needs it."

- Each cell has a filter context: the row, the column, the slicers and the Filters pane.
- First the program filters, and then it calculates.
- `CALCULATE` changes the filters for one calculation.
- For a share, take the filter of the row away, but only below the line.
- A new condition replaces the filter on the same column. `KEEPFILTERS` keeps both.
- `REMOVEFILTERS` means a part of everything. `ALLSELECTED` means a part of what you see.
- A percent needs the word *of*. Write it into the name of the measure.

On Saturday evening, Ashok has a new job for Rohan: the tailors' pay. "It's easy. The hours, times the money for one hour. Only the amount is different in each shop." Rohan adds up all the hours. He adds up the three amounts. Then he multiplies the two sums. The result is so large that Ashok has to sit down. This time, *first add up* is the mistake. That's a job for chapter 6.

## Next steps

- Go on with the pay of the tailors: [Ch 6 · Four envelopes before six](#pbi-iterators).
- Practise now, in the browser: [The most wanted song](#labs/lab-pbi-percent-of-what). Three villages send their wishes to a small radio station, and everybody has a different percent.
- Read again how a measure is worked out for each cell: [Ch 4 · Forty dresses at the average price](#pbi-measures).
- See again how a line carries a filter: [Ch 1 · From four tables to one page](#pbi-first-report).
- Look at the windows in SQL, where each row can see the others: [Ch 5 · Window functions](#sql-windows).

## Sources

- Microsoft Learn: [CALCULATE function](https://learn.microsoft.com/en-us/dax/calculate-function-dax)
- Microsoft Learn: [REMOVEFILTERS function](https://learn.microsoft.com/en-us/dax/removefilters-function-dax)
- Microsoft Learn: [ALLSELECTED function](https://learn.microsoft.com/en-us/dax/allselected-function-dax)
- Microsoft Learn: [KEEPFILTERS function](https://learn.microsoft.com/en-us/dax/keepfilters-function-dax)
- Microsoft Learn: [ALL function](https://learn.microsoft.com/en-us/dax/all-function-dax)
- Microsoft Learn: [Avoid using FILTER as a filter argument](https://learn.microsoft.com/en-us/dax/best-practices/dax-avoid-avoid-filter-as-filter-argument)
- Microsoft Learn: [DAX overview, with a part on context](https://learn.microsoft.com/en-us/dax/dax-overview)
- Microsoft Learn: [Show value as](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-show-value-as)
- Microsoft Learn: [Add a filter to a report](https://learn.microsoft.com/en-us/power-bi/create-reports/power-bi-report-add-filter)
- Microsoft Learn: [Format filters, lock them and hide them](https://learn.microsoft.com/en-us/power-bi/create-reports/power-bi-report-filter)
- Microsoft Learn: [How visuals filter each other](https://learn.microsoft.com/en-us/power-bi/create-reports/service-reports-visual-interactions)
- Microsoft Learning: [Course PL-300, labs 5 and 8](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
