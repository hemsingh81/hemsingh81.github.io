---
title: Power BI cheat sheet · Sixty yellow notes
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: The eleven chapters on one page. Look for what you see or what somebody wants, and find the right formula beside it. You see one cell with six answers, and the empty cell in ten places. SQL and DAX stand side by side. You also find the menus, the messages, and the mistakes that make no noise.
---

Rohan knows exactly where everything is written. It's on a yellow note, on the edge of his screen. There are sixty of them. In the middle, there's a hole, as large as a slice of bread. Through this hole, he looks at Power BI.

Then Sunita comes in, and she leaves the door open.

This page is what was left when the wind had finished.

## Learning objectives

After reading this page, you'll be able to:

- Find the right kind of formula in less than a minute.
- Say what `CALCULATE` changes in one cell, with six examples.
- Name ten places where an empty cell surprises people.
- Move an idea from SQL to DAX.
- Find the reason for a wrong number, also when there's no message.

## In short

Use this page in three situations:

- **At work:** you know what you want, and you've forgotten how it's written.
- **When a number looks strange:** go to the ten mistakes without a message.
- **Before an interview:** read only the headings, and say aloud what you'd answer. Then look.

The chapters explain. This page only reminds you. Most topics have a link to the place where the story and the reasons are.

If Power BI is new for you, don't begin here. Begin with [the departure board and its map](#pbi-story).

## Thursday, three in the afternoon: sixty yellow notes

It's the last day of the year. At half past seven, the shop in Old Market closes. Now the notes are everywhere. One is on the sleeve of a wedding dress. One swims in Kavya's tea. Kavya reads them aloud while she picks them up:

> **Kavya:** "*KEEPFILTERS!* With three lines under it. What does it keep?"
>
> **Rohan:** "The filters. No, wait. Only the old one."
>
> **Kavya:** "And *Blank isn't zero, but it is!* Which one is it?"
>
> **Nisha:** "One sheet, Rohan. All the rest goes into the bin. It's a good day for that."

He begins to sort the notes by the alphabet. ALL, AVERAGEX, BLANK. Kavya watches him for a while.

> **Kavya:** "When you need one of them, do you know its name?"
>
> **Rohan:** "If I knew the name, I wouldn't need the note."

So they make other piles on the counter. Each pile gets a sentence that somebody has really said in this shop. At six, there's only one note left. It fits into no pile, and its upper edge is torn. It says *NOT AT SEVEN!*, and nobody knows why. Not even Rohan, and it's his own writing.

## The tables behind the examples

All examples on this page come from the files of the chapters. You can load them and try everything:

| Table | One row is | Rows | Columns that we use |
|---|---|---|---|
| `Dresses` | One wedding dress | 25 | shop, price, hours, status, price group |
| `Shop names` | One shop | 3 | shop, money per hour |
| `Needed calendar` | One day | 730 | day, needed_month |
| `Cash book` | The money of one shop on one day | 627 | day, shop, amount |
| `Calendar` | One day | 730 | day |
| `Access` | One person who may see one shop | 9 | shop, email |

The first three are in the [dress file](files/silai-ghar-dress-pay.xlsx) of [chapter 6](#pbi-iterators). The last three are in the [cash book file](files/silai-ghar-monday.xlsx) of [chapter 10](#pbi-sharing), and it ends on 19 December 2026. Make a Power BI file of its own for each of them. Both have a table *Shop names*, but only the first one has the money per hour.

Keep one thing in mind: only 10 of the 25 dresses are ready. The other 15 have no hours yet. These 15 empty cells cause half of the trouble on this page.

## What have you just heard?

Look for the sentence. Beside it stands the tool:

| Somebody says | You need | Chapter |
|---|---|---|
| "Every shop has the same number!" | A line between two tables | [1](#pbi-first-report/h-a-line-is-missing) |
| "April stands before January." | *Sort by column* | [1](#pbi-first-report/h-april-comes-first) |
| "The dates are nonsense." | *Using Locale* | [2](#pbi-power-query/h-tell-it-how-the-date-was-written) |
| "Ordered in October, needed in December." | A second calendar. For a single number by the other date, `USERELATIONSHIP` is enough | [3](#pbi-relationships/h-one-dotted-line-or-two-calendars) |
| "What's the average for each shop?" | `DIVIDE` of two sums | [4](#pbi-measures/h-your-first-own-measures) |
| "Only the ones that are ready." | `CALCULATE` with a condition | [5](#pbi-calculate/h-calculate-changes-the-filters) |
| "How many percent is that?" | `REMOVEFILTERS` or `ALLSELECTED` | [5](#pbi-calculate/h-one-cell-three-percents) |
| "Hours times money, for each one." | `SUMX` | [6](#pbi-iterators/h-sumx-goes-row-by-row) |
| "Who's the best?" | `RANKX` | [6](#pbi-iterators/h-everybody-is-first) |
| "How much until today?" | `TOTALYTD` | [7](#pbi-time/h-how-much-until-today) |
| "Better than last year?" | `SAMEPERIODLASTYEAR`, only for days that have happened | [7](#pbi-time/h-the-same-month-last-year) |
| "And what should I do now?" | A title that says the answer | [8](#pbi-page/h-the-title-can-say-the-answer) |
| "Is that from today?" | The last day, written on the page | [9](#pbi-refresh/h-a-page-that-knows-its-age) |
| "But only my shop, please." | A role with a rule | [10](#pbi-sharing/h-one-rule-for-everybody) |
| "It turns, and turns, and turns." | *Performance analyzer* | [11](#pbi-slow/h-measure-each-visual) |

## Which formula do I need?

Three questions are enough. Ask them from the top, and stop at the first *yes*:

```mermaid
flowchart TB
  A{"Should people<br/>choose by it?"} -->|"yes"| B["A column"]
  A -->|"no"| C{"Calculate in<br/>each row first?"}
  C -->|"yes"| D["SUMX"]
  C -->|"no"| E{"Other filters<br/>than the cell?"}
  E -->|"yes"| F["CALCULATE"]
  E -->|"no"| G["SUM or DIVIDE"]
```

- **A column** is worked out once for each row, and it's stored. You can put it into a slicer. Example: *price group*.
- **A measure** is worked out again in each cell. You can't put it into a slicer. `SUMX`, `CALCULATE`, `SUM` and `DIVIDE` on this page are all used in measures.
- **Often, you need two of them together.** *Only the ready dresses, hours times money* is a `SUMX` inside a `CALCULATE`.

More: [Column or measure?](#pbi-measures/h-column-or-measure)

## Power Query on one card

Clean the data before it comes into the model. First count the rows, and count them again after each step that removes some.

| You want | You choose | Take care |
|---|---|---|
| Put tables under each other | *Append Queries* | The columns need the same names |
| Put columns beside each other | *Merge Queries* | A double key makes double rows |
| Fill the gaps from above | *Fill Down* | Take out the total rows first |
| Remove double rows | *Remove Duplicates* | Clean the spelling first |
| Read a date from another country | *Using Locale* | 10/12 gives no message, only a wrong day |
| Make one row for each group | *Group By* | What's finer than the group is gone |

The program writes down each click as a step. With the next file, it does all the steps again. So never repair a value by hand in the file, if the same mistake can come back next week.

More: [Where should data be cleaned?](#pbi-power-query/h-where-should-data-be-cleaned)

## Lines and the calendar

A filter travels along a line, from the one side to the many side:

```mermaid
flowchart TB
  A["Shop names"] --> C["Dresses"]
  B["Needed calendar"] --> C
```

- **Words from the outside, numbers from the middle.** Take the shop from *Shop names*, and the price from *Dresses*.
- **Only one line between two tables works by itself.** The second one is dotted. `USERELATIONSHIP` calls it.
- **The one side needs a value only once.** If a shop is in *Shop names* twice, the refresh stops.
- **Single is the normal direction.** *Both* is for one bridge, and for one question that you can say in a sentence.
- **The calendar has every day of every year**, from the first to the last. Mark it as a date table.

This measure counts the dresses by the other date. It belongs to the file of [chapter 3](#pbi-relationships). There, one calendar has two lines to *Dresses*:

```dax
Dresses needed =
CALCULATE(
    COUNTROWS(Dresses),
    USERELATIONSHIP('Calendar'[day], Dresses[needed_on])
)
```

It only works if the dotted line is already in the model. And the calendar must go on until the last wedding.

More: [What a good calendar needs](#pbi-relationships/h-what-a-good-calendar-needs).

## Formulas that you can copy

These six come first, because the others need them. Each line is a measure of its own:

```dax
Dress income = SUM(Dresses[price])
Number of dresses = COUNTROWS(Dresses)
Hours worked = SUM(Dresses[hours])
Rupees per hour = DIVIDE(CALCULATE([Dress income], Dresses[status] = "ready"), [Hours worked])
Income = SUM('Cash book'[amount])
Last day = MAX('Cash book'[day])
```

Look at the fourth one. The hours only come from the ready dresses, so the money must come from the same ones.

And these small ones do most of the daily work:

| You want | You write |
|---|---|
| Count different values | `DISTINCTCOUNT('Cash book'[shop])` |
| Divide without an accident | `DIVIDE([Dress income], [Number of dresses])` |
| Make groups, as a column | `SWITCH(TRUE(), Dresses[price] < 17000, "1 Simple", Dresses[price] < 22000, "2 Middle", "3 Rich")` |
| The one name that's chosen | `SELECTEDVALUE('Shop names'[shop], "Several shops")` |
| The place, but not in the total row | `IF(HASONEVALUE('Shop names'[shop]), RANKX(ALLSELECTED('Shop names'), [Rupees per hour]))` |
| A number inside a sentence | `"Until " & FORMAT([Last day], "d MMMM")` |

And if a formula gets long, give names to its parts:

```dax
Share of all shops =
VAR ThisShop = [Dress income]
VAR AllShops =
    CALCULATE([Dress income], REMOVEFILTERS('Shop names'))
RETURN
    DIVIDE(ThisShop, AllShops)
```

A `VAR` is worked out once, at the place where it stands. After that, it doesn't change any more, not even inside a `CALCULATE`.

More: [A formula that people can read](#pbi-measures/h-a-formula-that-people-can-read).

## One cell, six answers

This was the pile with the most notes. Rohan covers all of it with one example. Look at one single cell, the one in the row *Station*. What does it show?

| You write | The cell sees | Result |
|---|---|---|
| `[Dress income]` | Station | 126,000 |
| `CALCULATE([Dress income], Dresses[status] = "ready")` | Station, and only what's ready | 61,000 |
| `CALCULATE([Dress income], 'Shop names'[shop] = "Old Market")` | Old Market. The new filter has replaced the row | 250,900 |
| The same condition inside `KEEPFILTERS( )` | Station *and* Old Market at once. No dress is both | empty |
| `CALCULATE([Dress income], REMOVEFILTERS('Shop names'))` | All shops | 489,900 |
| `CALCULATE([Dress income], ALLSELECTED('Shop names'))` | The shops in the slicer, here Lake Road and Station | 239,000 |

Learn it as one rule: **a condition on the same column replaces the old filter. A condition on another column is added to it.**

If there's a measure in your condition, the short form doesn't work. Then you need `FILTER` with a list:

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

Put this one beside the months, and not beside the shops. In the row of a shop, it only counts the dresses of this shop. Then other months are "busy".

> **Kavya:** "So KEEPFILTERS keeps the old one, and the new one comes as well?"
>
> **Rohan:** "Yes! Why didn't I write *that* on the note?"

More: [The words that go into CALCULATE](#pbi-calculate/h-the-words-that-go-into-calculate).

## Percent of what?

The upper number is nearly always the same. The lower one decides. Here's the cell *Station* in the group *1 Simple*, with 91,500 rupees:

| Percent of | The lower number | Result |
|---|---|---|
| This price group, all shops | `REMOVEFILTERS('Shop names')` | 84.7 |
| This shop, all price groups | `REMOVEFILTERS(Dresses[price group])` | 72.6 |
| Everything | `REMOVEFILTERS()` | 18.7 |
| This price group, only the chosen shops | `ALLSELECTED('Shop names')` | It depends on the slicer |

Each of them stands inside `CALCULATE([Dress income], ...)`. All of these percents are right. So write the "of what" into the name: *Share of the group*, and not only *Share*.

Do you see 100 percent in each row? Then you've taken away the filter of the wrong table. Name the table from which the field in the rows comes.

More: [One cell, three percents](#pbi-calculate/h-one-cell-three-percents).

## For each what?

Finish this sentence before you write: "for each ...". The word after it is the first thing in the brackets of `SUMX`.

```dax
Pay =
SUMX(
    Dresses,
    Dresses[hours] * RELATED('Shop names'[money per hour])
)
```

The right answer is 53,820 rupees. Here's what happens with small changes:

| You write | You get | Why |
|---|---|---|
| `SUMX` over *Dresses* | 53,820 | Each dress has its own shop and its own money |
| `SUM(hours) * SUM(money per hour)` | 154,360 | All hours, times the money of all three shops together |
| `SUM(hours)` inside the `SUMX` | 1,321,140 | All the hours again, for each single dress |

- `RELATED` brings one value from the one side. It needs a line.
- A row doesn't filter anything by itself. A **measure** inside `SUMX` turns the row into a filter. A plain `SUM` doesn't do that.
- `RANKX` needs a list with everybody in it: `RANKX(ALLSELECTED('Shop names'), [Rupees per hour])`. Without it, everybody is first.
- If it's only one column, take `SUM`. It's easier to read.

More: [Why a measure works and SUM doesn't](#pbi-iterators/h-why-a-measure-works-and-sum-doesn-t).

## Which days do you want?

All functions for time make a list of days. This is one row, *December 2026*. The cash book ends on 19 December:

| You write | Which days | Result |
|---|---|---|
| `[Income]` | 1 to 19 December | 34,450 |
| `TOTALYTD([Income], 'Calendar'[day])` | Since 1 January | 338,800 |
| `CALCULATE([Income], PREVIOUSMONTH('Calendar'[day]))` | All of November | 54,700 |
| `CALCULATE([Income], SAMEPERIODLASTYEAR('Calendar'[day]))` | All of December 2025 | 31,600 |
| `[Same days last month]` | 1 to 19 November | 36,500 |
| `[Same days last year]` | 1 to 19 December 2025 | 22,200 |

Compare 34,450 with three of these numbers. Beside the whole of November, it looks very weak. Beside the same days of November, it's a little lower. Beside the same days of last year, it's much higher. Nobody has lied. These are three different questions.

For a fair comparison, *Calendar* first needs a column that says which days have happened:

```dax
has happened = 'Calendar'[day] <= MAX('Cash book'[day])
```

Then the measure only takes these days:

```dax
Same days last year =
CALCULATE(
    [Income],
    CALCULATETABLE(
        SAMEPERIODLASTYEAR('Calendar'[day]),
        'Calendar'[has happened] = TRUE
    )
)
```

For *Same days last month*, write `DATEADD('Calendar'[day], -1, MONTH)` in place of `SAMEPERIODLASTYEAR('Calendar'[day])`. And this is the change in percent:

```dax
Change to last year =
DIVIDE([Income] - [Same days last year], [Same days last year])
```

For December, that's plus 55.2 percent.

Then ask one more question that no function can answer: is it the same season? A festival can move from October to November.

More: [December is twelve days old](#pbi-time/h-december-is-twelve-days-old).

## The empty cell, in ten places

*Blank isn't zero, but it is!* The note was right. An empty cell is called `BLANK`. In SQL, an empty field means "we don't know", and it matches nothing. In DAX, it often behaves like a zero:

| Where | What happens |
|---|---|
| `Dresses[hours] = 0` | True for an empty cell, too. `== 0` finds only the real zeros |
| `Dresses[hours] < 30` | 17 dresses. Only two are really under 30. The other 15 are empty |
| `BLANK() + 5` | 5 |
| `BLANK() * 5` | Empty |
| `5 / BLANK()` | *Infinity*. With `DIVIDE`, it stays empty |
| `COUNTROWS(Dresses)` and `COUNT(Dresses[hours])` | 25 and 10 |
| `AVERAGE(Dresses[hours])` | 45.4. It divides by 10, and not by 25 |
| `DISTINCTCOUNT(Dresses[hours])` | 11. *Empty* counts as a value of its own |
| No rows at all | Most sums and counts are empty, and not 0 |
| A visual | A row in which all results are empty disappears |

The second line is the dangerous one. "Show me the quick dresses, under 30 hours." Most of them aren't even ready. So write both conditions: under 30, *and* not empty.

```dax
Quick dresses =
CALCULATE(
    [Number of dresses],
    Dresses[hours] < 30,
    NOT ISBLANK(Dresses[hours])
)
```

Now it's 2.

Should you write a zero into the gaps? Microsoft's advice is: leave them empty, unless a zero really means something. With a zero, the page shows hundreds of rows in which nothing has happened.

More: [Empty is better than zero](#pbi-measures/h-empty-is-better-than-zero).

## A page on one card

Three questions first: who reads it, when, and what do they do after it? Then choose the picture:

| The question | The picture |
|---|---|
| How much is it? | A card |
| Which one is bigger? | Bars, sorted by size |
| How did it change? | A line, with the time from left to right |
| What part of the whole? | Bars again, or a pie with two or three parts |
| What's the exact number? | A table |

- The most important thing stands at the top left.
- Bars begin at zero.
- One colour means "look here". All the rest is grey.
- The title says the answer: *Phone Lake Road first*.
- The last day of the data stands on the page.
- Somebody who doesn't know the page looks at it for five seconds. Then ask what they've understood.

> **Rohan:** "I've got it! *Not at seven!* An axis must not begin at seven thousand!"
>
> **Nisha:** "Then you'd have written it with three zeros."

More: [What can go?](#pbi-page/h-what-can-go)

## How old is this number?

First ask how old it may be. Then choose:

| Mode | Where the rows are | Its price |
|---|---|---|
| Import | A copy in the model | As old as the last refresh |
| DirectQuery | Only in the source | Slower pages, more work for the source |
| Dual | Both | The copy still needs a refresh |
| Direct Lake | In OneLake, part of Microsoft Fabric | You need Fabric |

For most companies, *Import* with a refresh at night is enough.

- The arrow in the browser only draws the visuals again. It doesn't fetch new data.
- A file on a laptop needs a gateway, and the laptop must be on. A file in SharePoint doesn't.
- Choose a time for the refresh after the last person has typed, and long before the first one reads.
- If a refresh fails, the page looks the same as before. So send the email to more than one person.
- For large tables, *incremental refresh* only loads the newest days. It needs two parameters. Write `>= RangeStart` and `< RangeEnd`, so that no day is loaded twice.
- With incremental refresh, a correction in an old month doesn't arrive.

> **Rohan:** "The refresh! It must not run at seven, because Sunita reads the page at seven!"
>
> **Sunita:** "Did I ever say anything about that?"
>
> **Rohan:** "No."

More: [The storage modes side by side](#pbi-refresh/h-the-storage-modes-side-by-side).

## Who may see what?

Hiding a page protects nothing. Row-level security, in short RLS, removes rows before a visual counts them. This is the rule for the table *Shop names*, for all people at once:

```dax
'Shop names'[shop] IN
    CALCULATETABLE(
        VALUES('Access'[shop]),
        'Access'[email] = USERPRINCIPALNAME()
    )
```

| This person | Gets | Does RLS count? |
|---|---|---|
| Only reads | The app, or the role *Viewer* | Yes |
| Builds own reports from the finished model | *Viewer*, with the permission *Build* | Yes |
| Changes reports or the model in the workspace | *Contributor* | No, sees all rows |
| Also adds people | *Member* | No, sees all rows |
| Looks after everything | *Admin* | No, sees all rows |

- The list needs a rule, too, in the same role: `'Access'[email] = USERPRINCIPALNAME()`. Without it, every reader can see who may see what.
- Two lists must be right: the table *Access* in the data, and the page *Security* on the website.
- No role, no rows. That's annoying, but it's safe.
- Look after the source, too. If everybody can open the Excel file, the rule helps nobody.
- *Publish to web* is for the whole world. There's no sign-in.
- Change things in a second workspace, not in the one that people are reading.
- To share, people normally need a paid licence: [who needs which one](#pbi-sharing/h-who-needs-which-licence).

The last test is always a real person, with their own phone. More: [The wrong word: Contributor](#pbi-sharing/h-the-wrong-word-contributor).

## When a page is slow

Don't guess. Open the *Performance analyzer*, record, and sort by duration. Then look at the kind of time:

| What's long | It means | Try this |
|---|---|---|
| DAX query | The model works hard | Look at the measure, and then at the size of the table |
| Visual display | The visual draws too much | Fewer points, or another visual |
| Other | It mostly waits for the others | Repair the neighbour |
| Direct query | The database is slow | Go there |

- Measure three times, change **one** thing, and measure again.
- Each visual asks for itself. Fewer visuals, fewer questions.
- Replace `SUMX(table, [Measure])` with `SUM(column)`, if that's enough.
- Put a short condition into `CALCULATE`, and not a `FILTER` over the whole table. If people can also filter this column, write `KEEPFILTERS` around it. Otherwise, the number can change.
- Before you group a table, write down which questions it must still answer.

And check that the number is still the same. More: [Three kinds of time](#pbi-slow/h-three-kinds-of-time).

## The same idea in SQL and in DAX

Do you come from the SQL track? Then you know most of this already:

| The idea | In SQL | In Power BI |
|---|---|---|
| Groups | `GROUP BY shop` | The field in the rows of the visual |
| A second table | `LEFT JOIN`, because the line also keeps rows without a partner | The line, and `RELATED` in a row |
| Count the rows | `COUNT(*)` | `COUNTROWS(Dresses)` |
| Only some rows | `SUM(CASE WHEN ... THEN price END)` | `CALCULATE([Dress income], ...)` |
| Hours times money | `SUM(hours * money)` | `SUMX(Dresses, ...)` |
| No zero below the line | `a / NULLIF(b, 0)` | `DIVIDE(a, b)` |
| Several cases | `CASE WHEN ... END` | `SWITCH(TRUE(), ...)` |
| The first value that isn't empty | `COALESCE(a, b)` | `COALESCE(a, b)` |
| The total beside each row | `SUM(SUM(price)) OVER ()` | `CALCULATE(..., ALLSELECTED(...))` |
| The place in the list | `RANK() OVER (ORDER BY ... DESC)` | `RANKX(ALLSELECTED(...), ...)` |
| Under each other | `UNION ALL` | *Append Queries* |

There's one big difference. In SQL, the groups stand inside the query. A measure doesn't know its groups. The visual gives them. So one measure can do the work of a hundred queries.

More: [The same in SQL](#pbi-calculate/h-the-same-in-sql).

## Where do I click?

For these, Rohan had eleven notes. Menus move from time to time, but the words mostly stay:

| You want | Where it is |
|---|---|
| Clean the data | *Transform data*. At the end, *Close & Apply* |
| Say how a date was written | The small sign in the head of the column, *Using Locale* |
| Draw or change a line | The model view, *Manage relationships* |
| Mark the calendar | *Table tools*, *Mark as date table* |
| Put the months in order | *Column tools*, *Sort by column* |
| Stop adding up a key | *Column tools*, *Summarization*, *Don't summarize* |
| Switch off the hidden calendars | *File*, *Options and settings*, *Options*, *Data Load* |
| Make a layout for the phone | *View*, *Mobile layout* |
| Find a slow visual | *Optimize*, *Performance analyzer* |
| Write the rule for the rows | *Modeling*, *Manage roles* |
| Look with other eyes | *Modeling*, *View as* |
| Put people into the role | On the website: the menu of the semantic model, *Security* |
| Refresh at night | On the website: the settings of the semantic model |

## Eight messages, and what they mean

A message is good news. The program has noticed something. The exact words can be a little different on your screen:

| It says something like | It usually means |
|---|---|
| "A single value for column ... cannot be determined" | A column stands alone in a measure. Say what to do with its many values, for example with `SUM` |
| "... used in a True/False expression that is used as a table filter expression" | There's a measure in a short condition. Use `FILTER` with a list |
| "... doesn't have a relationship to any table available in the current context" | `RELATED` finds no line |
| "... contiguous date selections" | The chosen days have gaps. Use the marked calendar |
| "... contains a duplicate value" | The one side of a line has a key twice |
| "The column 'amount' of the table wasn't found" | Somebody has given this column a new name in the file |
| Something about credentials | The password for the source has changed |
| "Visual has exceeded the available resources" | The question is too heavy. Repair the measure, or show fewer rows |

## Ten mistakes without a message

These are the dangerous ones. The page has fine colours, and the number is wrong:

| You see | Probably | Do this |
|---|---|---|
| The same number in each row | A line is missing, or a condition in `CALCULATE` has replaced the filter of the row | Look at the model view, and then at the formula |
| *(Blank)* in a list of names | A key without a partner | Compare the two columns |
| The rows are right, the total is much too high | Two sums are multiplied | `SUMX` |
| A rate is too high, but looks normal | Different rows above and below the line | Count both sides |
| 100 percent everywhere | Both numbers see the same rows | Take away the right filter |
| A percent changes from page to page | A filter that nobody remembers | Look at the filter icon of the visual |
| The newest month is always terrible | An unfinished month beside a full one | Only days that have happened |
| Too many "quick" dresses | Empty cells count as zero | Add "not empty" |
| A small difference looks huge | The axis doesn't begin at zero | Delete the minimum |
| Everything looks perfect | The copy may be old | Look at the last day |

What helps against all ten? One number that somebody knows from another place. Pankaj had his labels, and Ashok has his pencil.

## Six questions before you show it

They stand at the very bottom of the sheet. Nisha has written them herself, because Rohan's hand hurts:

1. Which number do I know already, and does it agree?
2. What is one row of my table?
3. Which filters count for this cell?
4. How old is it?
5. Who can see it, and who shouldn't?
6. What will somebody do because of it?

None of them needs a formula. If you can answer all six, you can show your page to anybody.

## Check your understanding

**1. In the row *Station*, a measure has the condition `'Shop names'[shop] = "Old Market"`. Which shop does the cell show?**

<details><summary>Show answer</summary>

Old Market. The new filter is on the same column, so it replaces the filter of the row. With `KEEPFILTERS`, both would count, and the cell would be empty.

</details>

**2. You ask for dresses with fewer than 30 hours. You get 17, and you know that only two were so quick. What has happened?**

<details><summary>Show answer</summary>

Fifteen dresses have no hours yet. In a comparison, DAX treats the empty cell as zero, and zero is less than 30. Add a second condition: the hours must not be empty.

</details>

**3. The rows of a table are right, but the total is much too high. What do you look for first?**

<details><summary>Show answer</summary>

For two sums that are multiplied. In a row with one shop, that's no problem. In the total, all the shops are multiplied with each other. Take `SUMX`, and multiply in each row.

</details>

**4. The app shows a reader all the shops in the test, but only one shop would be right. The rule is correct. What do you check?**

<details><summary>Show answer</summary>

The role in the workspace. A Contributor, a Member and an Admin see all rows, whatever the rule says. Only readers are stopped by it.

</details>

## Key takeaways

It's just after seven. The sheet hangs on the wall, and the screen is free again. Rohan didn't know that it was so large. He takes his phone.

> **Rohan:** "I'll quickly phone my mother. It's New Year's Eve."

It rings. Kavya sits down to put on her other shoes. Something yellow sticks to the bottom of the left one. It's the upper half of a note.

> **Kavya:** "Rohan? *Phone Mother on Thursday.* And then it's torn off."

Nisha takes the note that fits into no pile, and she holds the two halves together.

> **Nisha:** "*Phone Mother on Thursday. Not at seven!*"

> **His mother:** "Rohan! Not now! The king is just opening the letter!"

And then there's only a long tone. At seven, her favourite story is on television. For eleven years, nobody in the family has phoned her at seven.

> **Nisha:** "You see? The note was all right. Only one half was missing: *what is it for?*"

At eight, he tries again. She tells him everything about the letter.

- Look for the situation, not for the name of the function.
- A condition on the same column replaces the filter. On another column, it's added.
- For a percent, the lower number decides.
- "For each what?" gives you the first word in `SUMX`.
- In DAX, an empty cell often behaves like a zero.
- The page always looks finished. Know one number before you look.

## Next steps

- Write your own sheet, without looking. Then compare it with this page. What's missing is your next chapter.
- Not sure where to begin? [The map of the eleven chapters](#pbi-story/h-the-map-of-the-eleven-chapters) shows what comes before what.
- Practise the two hardest topics: [percent of what](#labs/lab-pbi-percent-of-what) and [row by row](#labs/lab-pbi-row-by-row).
- Say it aloud: [eighteen interview questions](#pbi-interview-tier1) about the model and the formulas, and [eighteen more](#pbi-interview-tier2) about time, pages, sharing and speed.
- Do you need the other language, too? [The SQL cheat sheet](#sql-cheatsheet) has the same shape.

## Sources

- Microsoft Learn: [DAX function reference](https://learn.microsoft.com/en-us/dax/dax-function-reference)
- Microsoft Learn: [CALCULATE](https://learn.microsoft.com/en-us/dax/calculate-function-dax)
- Microsoft Learn: [DAX operators, and how they compare a blank](https://learn.microsoft.com/en-us/dax/dax-operator-reference)
- Microsoft Learn: [Data types, and how blanks are handled](https://learn.microsoft.com/en-us/power-bi/connect-data/desktop-data-types)
- Microsoft Learn: [Avoid converting blanks to values](https://learn.microsoft.com/en-us/dax/best-practices/dax-avoid-converting-blank)
- Microsoft Learn: [Row-level security](https://learn.microsoft.com/en-us/fabric/security/service-admin-row-level-security)
