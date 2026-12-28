---
title: Ch 2 · The book that three people typed
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Clean a messy Excel file with Power Query, step by step, so that the next file cleans itself. Told with a book of wedding dresses that three people have typed in three ways, and a dress that disappears without a message. The numbers come from a real database, and you can load the same file.
---

"There are only three wedding dresses to finish this week." The page says so, and the owner is glad. But there are five. The program has complained about some dates, and they weren't even the worst ones. After this page, you can clean a file that people have typed by hand. And you'll know which mistakes don't give you a message.

## Learning objectives

After reading this page, you'll be able to:

- Say when to clean data in Power Query, and when to repair it somewhere else.
- Put several sheets under each other, and remove rows that aren't data.
- Turn many spellings into one name, with a small list.
- Convert dates safely, when the day comes before the month.
- Tell a real duplicate from an open question.
- Refresh a page, and notice when something new is wrong.

## In short

**Power Query** is the part of Power BI that cleans data before it goes into the model. You click, and it writes down every click as a **step**. The steps are a recipe. With the next file, the program cooks the whole recipe again.

Three rules carry you through nearly every messy file:

1. **Look first.** Know how many rows you should have before you change anything.
2. **Count after each step that removes rows.** A deleted row gives no message.
3. **An error is a friend.** It shows you the place. The dangerous values are those that the program accepts, but understands in a wrong way.

## Words you need

| Word | Simple meaning |
|---|---|
| Power Query | The tool in Power BI and Excel that fetches and cleans data |
| Query | Here: one table, together with its recipe |
| Step | One change that Power Query remembers and repeats |
| Append | Put tables under each other. You get more rows |
| Merge | Put tables side by side with a common column. You get more columns |
| Data type | What a column holds: text, a whole number, a date |
| Null | An empty cell. Nothing is written there |
| Locale | The rules of a country for writing dates and numbers |
| Column quality | A small display above a column: how much is valid, wrong or empty |
| M | The language in which the steps are written |

## Tuesday, ten o'clock: a book with a red cover

It's Tuesday, 8 December, Rohan's second day at **Silai Ghar**, the company with the three tailor shops. Yesterday, Sunita asked his page twenty-four questions. For the last one, it had no answer: "Where are my wedding dresses?"

Now she puts a book with a red cover on the table. Wedding dresses are big, expensive and slow. So Sunita, the owner, takes these orders herself. Each dress gets one page. She has done it this way for twenty years.

> **Sunita:** "At one o'clock, I phone the workshop. They sew the gold borders by hand, half a day for each dress. How many must be ready this week?"

If it's only a few, the workshop can first sew curtains for a hotel. If it's many, it must begin today.

> **Rohan:** "Is it only on paper?"
>
> **Sunita:** "No, no. It's all in Excel! Three of us have typed it."

Nisha, who looks after the data, closes her eyes for a moment.

Rohan has learned something since yesterday. He asks for one number that somebody already knows.

> **Rohan:** "How many dresses are in the book?"
>
> **Sunita:** "The last page is number twenty-four. One page, one dress."

So the target is 24. He writes it on his hand, because today he has forgotten his pens.

## What three people do with one book

The file has three sheets. Kavya, who stands at the counter, typed the pages 1 to 8. Pankaj, who runs the shop at Station, did 8 to 16. And Ashok, who looks after the money, did 16 to 24. All three worked carefully. Here's one row from each of them:

| | Kavya | Pankaj | Ashok |
|---|---|---|---|
| Page | 6 | 11 | 18 |
| Shop | `old market ` | `Lake Rd` | `LAKE ROAD` |
| Needed on | 11/12/2026 | 12 Dec 2026 | 2027-01-23 |
| Price | 19500 | 18,000 | 18500 |
| Name of the last column | Price | Price | Amount |

Nobody made a mistake here. A person reads all three without any trouble. But a program compares letter by letter, and for a program, this is three languages.

There's more, if you scroll:

- Under her last dress, Kavya has an empty row, and then a row with the word *Total*.
- When the shop is the same as above, Pankaj leaves the cell empty. In a book, everybody understands that.
- Pages 8 and 16 are there twice. Nobody knew where the other one had stopped.

Three sheets, 28 rows. And somewhere in there are 24 dresses.

## Clean it in Excel, or in Power Query?

Rohan's first idea is an honest one. He could repair everything by hand, in Excel. With 28 rows, that takes ten minutes.

> **Nisha:** "And tomorrow, when she's written page twenty-five?"

That's the difference. In Excel, you repair the *cells*. Tomorrow's cells are dirty again. In Power Query, you write down the *repair*. Then the program repeats it with each new file.

| | Repair by hand in Excel | Power Query |
|---|---|---|
| What do you keep? | The clean result | The recipe |
| The next file | You start again | You choose Refresh |
| Can others see what you changed? | No | Yes, step by step |
| Does the original stay as it was? | No, you've changed it | Yes, it isn't touched |
| It's good for | One file, one time | A file that comes again |

> **The fact that decides:** does this file come again? If it does, write a recipe, even for 28 rows.

Power Query isn't only in Power BI. Excel has it as well. So what you learn here, you can use in both.

## Look first, before you change anything

In chapter 1, Rohan chose **Load**. This time, he chooses **Transform Data**. A new window opens, the Power Query Editor. On the left, he sees his three tables. In the middle, there are the rows. On the right, there's a list called **Applied Steps**.

The list isn't empty, although he hasn't done anything yet. The program has already added a step with the name **Changed Type**. For files like Excel, it looks at the first 200 rows and guesses what each column holds.

That's friendly, but it's a guess. In a file with three ways of writing, Rohan wants to decide himself. So he removes this one step in each of the three tables. A click on the small cross beside it is enough.

Then Nisha shows him the **View** tab. There, he can switch on **Column quality** and **Column distribution**. Now each column has a small display on top. This is how it looks in an example from Microsoft's own course:

**Power Query Editor.** The display above the columns.

<img src="shots/pbi-column-quality.webp" width="500" height="221" loading="lazy" alt="Power Query Editor: three columns, each with valid, error and empty in percent and a small bar chart.">

- **Valid, Error, Empty**: how many of the cells are fine, broken or empty, in percent.
- **The bars**: how often each value is there. Bars of equal height mean that each value is there equally often.
- **Distinct and unique**: how many different values there are, and how many of them are there only once.
- **ABC**: the small sign for the data type. Here, it's text.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/02-transform-data-power-bi_image22.png">source</a>, 2025, cut on the left. The program changes over time.</p>

> **Watch out:** with a big file, this display only looks at the first 1,000 rows. At the bottom of the window, you can change that to the entire data set. The mistake is often in row 1,001.

## Put three sheets under each other

Rohan wants one table, not three. For that, there are two buttons with similar names, and people mix them up all the time:

```mermaid
flowchart TD
  A["Append: more rows"] --> C["One table"]
  B["Merge: more columns"] --> C
```

- **Append** puts tables *under* each other. Think of pages in one pile. In SQL, that's `UNION ALL`.
- **Merge** puts tables *side by side*, with a column that both have. In SQL, that's a `JOIN`.

He has three times the same kind of row. So he takes **Append Queries as New**. The new table has 28 rows, as it should. But it has six columns, and not five:

| Page | Shop | Price | Amount |
|---|---|---|---|
| 6 | old market | 19500 | *null* |
| 11 | Lake Rd | 18,000 | *null* |
| 18 | LAKE ROAD | *null* | 18500 |

Append looks at the names of the columns. Ashok wrote *Amount*, so his prices went into a column of their own. There's no message. If you now add up *Price*, the pages 17 to 24 are missing. That's eight dresses.

The repair is easy. He goes back to Ashok's table and renames the column to *Price*. In the big table, the sixth column disappears by itself. That's because it's a recipe: change a step at the front, and everything behind it is cooked again.

## Rows that aren't dresses

Now he has 28 rows with five columns. Two of these rows aren't dresses: the empty one, and Kavya's *Total*.

The row with the total is the worse one. It has a price of 162,500, the sum of her eight dresses. Somebody who adds up the column counts these eight dresses twice.

Rohan opens the filter in the column *Page*, and takes away the tick at *null* and at *Total*. Now there are 26 rows. He counts on his fingers: 24 pages, and two of them are typed twice. That makes 26. It fits.

Next come the empty cells in Pankaj's sheet. For these, there's a button called **Fill Down**, in the tab *Transform*. It puts the last value from above into each empty cell. So the two dresses under *Station* get the word *Station*, too.

> **Think about the order.** Fill Down doesn't understand what a row means. If he had used it first, the row with the total would have got a shop as well. So first take out the rows that don't belong, and then fill the gaps.

And ask one more question before you use it: does *empty* really mean "same as above"? With Pankaj, it does. In another file, it can mean "nobody knows". Then a filled cell is an invented fact.

## Twelve spellings, three shops

How many shops are in the column now? A person says three. Power Query says twelve.

It's very strict. For Power Query, `Old Market` and `old market` are two different words. An invisible space at the end makes another one. So Rohan cleans in small steps, and looks at the number each time:

| Step | Where | Different names |
|---|---|---|
| Before | | 12 |
| Remove spaces at both ends | Transform, Format, **Trim** | 10 |
| One way with capital letters | Transform, Format, **Capitalize Each Word** | 5 |
| Short names into full names | A small list | 3 |

After the second step, five are left: *Old Market*, *Old Mkt*, *Lake Road*, *Lake Rd* and *Station*. No button can know that *Mkt* means *Market*. Somebody has to say it.

He could use **Replace Values**, one time for each short name. But then the knowledge hides in the steps. Nisha shows him a better way. In the tab *Home*, he chooses **Enter Data**, and types a small table, with one row for each spelling:

| Spelling | Shop |
|---|---|
| Old Market | Old Market |
| Old Mkt | Old Market |
| Lake Road | Lake Road |
| Lake Rd | Lake Road |
| Station | Station |

Now he uses **Merge Queries**. It looks up each spelling in the list. Here's the window, again with an example from the course:

**Power Query Editor.** The window for a merge.

<img src="shots/pbi-merge.webp" width="701" height="273" loading="lazy" alt="Power Query Editor: window Merge with a product table, the column Color is marked.">

- **Product**: the table at the top is your own. All its rows stay.
- **Color**: click on the column that you want to look up. It turns grey.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/02-transform-data-power-bi_image72.png">source</a>, 2025. The program changes over time.</p>

After the merge, there's a new column at the end. Three small steps are still needed:

1. Click on the two arrows in the head of the new column, and tick only *Shop*. Now you see the right names.
2. Remove the old column *Shop*. If it stays, the old spellings stay, too.
3. Give the new column the name *Shop*.

The list has a second advantage, and it's the bigger one. If a new spelling comes, it isn't in the list. Then the name of the shop is empty, and you can *see* it. Remember this. It'll save the afternoon.

> **A trap that hides itself:** the model of Power BI is less strict than Power Query. It takes capital and small letters as the same, and it ignores spaces at the end. So in a chart, twelve spellings look like five. But the differences are still there, and Power Query sees them when you merge or remove duplicates.

## The program complains three times

It's twenty to twelve. Only the dates are left. At the moment, they're text. The computer can't say which one is earlier.

So Rohan clicks on the small sign in the head of the column *Needed on*, and chooses **Date**. Most cells turn into proper dates. But three of them show the word **Error**, and all three are from Kavya:

| Page | Kavya typed | The program says |
|---|---|---|
| 1 | 14/11/2026 | Error |
| 2 | 21/11/2026 | Error |
| 7 | 18/12/2026 | Error |

"Kavya must have mistyped something," he thinks. He looks at the clock. There's a command called **Remove Errors**. He clicks on it. The red marks are gone. The column is green from top to bottom.

What has he really done? *Remove Errors* doesn't repair a cell. It throws away the whole row. Three dresses have left the table, and page 7 is one that nobody has finished yet.

> **Rule:** Never remove an error before you know why it's there. And count the rows after each step that can remove some.

He had counted so nicely in the morning. Now, with the clock in front of him, he doesn't.

## Three dresses this week

The single sheets and the small list are only helpers. So he right-clicks on each of them and switches off **Enable load**. Then he chooses **Close & Apply**, and only the clean table goes into the model. He makes a small table of all dresses that are needed between today and Sunday:

| Page | Shop | Needed on |
|---|---|---|
| 19 | Station | Friday, 11 December |
| 5 | Station | Saturday, 12 December |
| 11 | Lake Road | Saturday, 12 December |

> **Sunita:** "Only three? And nothing before Friday? Wonderful! Then they can sew the curtains until Thursday."

She already has the telephone in her hand. It's five to twelve. Rohan leans back. Everything is green.

Stop here. You know that he has thrown away three rows. But that isn't the reason why the list is wrong. None of the three dresses is needed this week. So what else has happened?

## Usha wants to come on Thursday

The door opens. It's Usha, a customer with a bag over her arm. She once had a kurta that was always in the other shop.

> **Usha:** "I'm only here to ask. My niece's dress, on Thursday. Can I come at eleven?"

Sunita looks at the list on the screen. There's nothing for Thursday. Then she opens the red book. She doesn't have to look for long.

> **Sunita:** "Page four. Old Market. Needed on the tenth of December."
>
> **Rohan:** "But page four isn't an error! It was never red!"

He looks for it in the table. Yes, page 4 is there. The program is very sure about its date. It says *12 October 2026*.

It's quiet. Sunita puts the telephone down, very slowly.

## The month comes first, somewhere

Kavya wrote `10/12/2026`. In India, that's the tenth of December. The day comes first, and then the month. In the United States, it's the other way round: the twelfth of October.

Rohan's laptop is new. Nobody has changed its region, so it's still set to *English (United States)*. Normally, Power Query uses the region of the computer. So it read all of Kavya's dates in the American way:

| Page | Kavya typed | She meant | The program understood |
|---|---|---|---|
| 1 | 14/11/2026 | 14 November | Error: there's no month 14 |
| 2 | 21/11/2026 | 21 November | Error |
| 3 | 05/12/2026 | 5 December | 12 May |
| **4** | 10/12/2026 | **10 December** | **12 October** |
| 5 | 12/12/2026 | 12 December | 12 December |
| **6** | 11/12/2026 | **11 December** | **12 November** |
| 7 | 18/12/2026 | 18 December | Error |
| 8 | 09/01/2027 | 9 January | 1 September |

Look at that table for a while. It's the most important one on this page.

The three errors were *good* news. The program said: "I don't understand this." The four wrong dates are the bad news. There, it said: "All clear!" A day up to 12 can also be a month. So nothing breaks, and everything is wrong. And page 5 is right by pure luck.

> **Rule:** If some dates in a column give an error, don't trust the others. The same wrong rule may have read them, too.

Is there a way to notice it without Usha? Yes. Look at the **smallest and the largest** value. Here, the first date was 12 May, long before Sunita took the first order of the season. And the last one was 1 September of the next year. No bride orders that early.

## Tell it how the date was written

The repair takes less than a minute. Rohan deletes the two steps at the end: *Remove Errors*, and the change to a date. The original text comes back, because the file itself was never touched.

Then he clicks on the small sign again. But this time, he chooses the last entry of the menu:

**Power Query Editor.** The menu for the data type of a column.

<img src="shots/pbi-data-types.webp" width="201" height="352" loading="lazy" alt="Power Query Editor: menu with the data types from Decimal Number to Using Locale.">

- **The sign in the head**: click here to open the menu. The sign shows the type that the column has now.
- **Whole Number**: for the pages and the prices. Numbers without a point.
- **Date**: reads the text with the region that's set for this file, normally the one of your computer. That was the mistake.
- **Using Locale**: here, you also say which country's rules the text follows.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/02-transform-data-power-bi_image50.png">source</a>, 2025. The program changes over time.</p>

In **Using Locale**, he chooses the type *Date* and a country that writes the day first, for example *English (United Kingdom)*. All dates are right now, also the ones from Pankaj and Ashok. A date with the name of the month, like *12 Dec 2026*, can't be misread. And neither can `2027-01-23`, with the year at the front.

He does the same with the column *Ordered*. The prices need it, too: in some countries, the comma in *26,000* is a decimal point, and then a dress costs 26 rupees. So he chooses *Using Locale* there as well, with the type *Whole Number*. The pages are simple whole numbers. And he looks at the first and the last date: 14 November 2026 and 20 February 2027. That's a wedding season.

There's one more reason for this step. The page will run on other computers, too. With *Using Locale*, the rule stands in the recipe. For these columns, it no longer matters how the computer is set.

## Two pages, typed twice

It's a quarter past twelve. The table has 26 rows again. Two dresses are still in there twice: page 8 and page 16.

First, a short look: each column has its type, and there's only one column *Shop*. Good. Rohan marks all the columns and chooses **Remove Duplicates**. Now there are 25 rows. Only 25? One of the double pages is still there. He looks at it closely. (The column *Typed by* isn't in his table. It's only here to help you.)

| Page | Typed by | Shop | Needed on | Price |
|---|---|---|---|---|
| 16 | Pankaj | Station | 15 December | 17,500 |
| 16 | Ashok | Station | 15 December | 17,000 |

Page 8 was the same in every column. That's a real duplicate, and one row can go. Page 16 has two prices. That isn't dirt. It's a *question*.

He could now mark only the column *Page* and remove the duplicates there. Then the table would have 24 rows, and everybody would be happy. But which price would stay? Microsoft says clearly that Power Query doesn't promise to keep the first one. So 500 rupees would depend on luck.

> **Rohan:** "Sunita, what does page sixteen cost?"

She opens the book. *17,000* is there, crossed out with a pencil. Beside it, very small: *17,500, longer sleeves*.

> **Ashok:** "I thought that was a telephone number."

So Rohan corrects the one cell in Ashok's sheet, at the source. He saves the file, and chooses **Refresh Preview** in the editor. After that, page 16 is the same twice, and *Remove Duplicates* does its work. 24 rows.

> **Did you notice the order?** Before the cleaning, the two rows of page 8 looked different: *Old Market* and *Old Mkt*, two ways to write a date, two ways to write a price. A computer wouldn't have found them. So first clean, and then remove duplicates.

## Five dresses until Saturday

Twenty to one. Rohan makes the list again. But this time, he checks first:

| Check | The page says | The book says |
|---|---|---|
| Number of dresses | 24 | 24 pages |
| Sum of the prices | 470,400 | 470,400, Ashok has added it up |
| First and last date | 14 Nov to 20 Feb | The same |

Only then does he turn the laptop to Sunita:

| Page | Shop | Needed on |
|---|---|---|
| 4 | Old Market | Thursday, 10 December |
| 6 | Old Market | Friday, 11 December |
| 19 | Station | Friday, 11 December |
| 5 | Station | Saturday, 12 December |
| 11 | Lake Road | Saturday, 12 December |

Five dresses, half a day for each. And the first one is needed on Thursday at eleven. If the workshop began on Thursday, that would be too late.

At one o'clock, Sunita phones.

> **Sunita:** "Leave the curtains. Take page four first. It's for Usha's niece."

## The recipe, written down

What did all those clicks become? Rohan opens the **Advanced Editor**. There, he sees the recipe as text, in a language called **M**. Read it like a list for the kitchen, from top to bottom. This is only the first part, with simple names for the steps. The merge with the list and *Remove Duplicates* come after it. And in the query *Ashok*, the column *Amount* already has the name *Price*:

```powerquery
let
    AllSheets = Table.Combine({Kavya, Pankaj, Ashok}),
    OnlyDresses = Table.SelectRows(AllSheets, each [Page] <> null and [Page] <> "Total"),
    ShopFilled = Table.FillDown(OnlyDresses, {"Shop"}),
    NamesClean = Table.TransformColumns(ShopFilled,
        {"Shop", each Text.Proper(Text.Trim(_)), type text}),
    TypesSet = Table.TransformColumnTypes(NamesClean,
        {{"Page", Int64.Type}, {"Ordered", type date},
         {"Needed on", type date}, {"Price", Int64.Type}}, "en-GB")
in
    TypesSet
```

You don't have to write that yourself. The clicks write it for you. But you should be able to *read* it. Each step has a name, and each step begins with the result of the one before. The last part, `"en-GB"`, is the rule for the dates. It's tiny, and a bride depends on it.

If you know SQL, you already know most of these steps under another name:

| In Power Query | In SQL |
|---|---|
| Append Queries | `UNION ALL` |
| Filter rows | `WHERE` |
| Trim, Capitalize Each Word | `trim()`, `initcap()` |
| Merge Queries | `LEFT JOIN` |
| Remove Duplicates | `SELECT DISTINCT` |
| Group By | `GROUP BY` |

## Page twenty-five comes in the afternoon

At four, a new customer orders a dress. Sunita writes page 25, and Kavya types it in at once. Rohan chooses **Refresh**. The program fetches the file again and runs through all the steps. It takes a few seconds, and nobody has to clean anything.

He makes his checks. The number is 25. Good. But one of the bars has no name:

| Shop | Dresses |
|---|---|
| Lake Road | 6 |
| Old Market | 10 |
| Station | 8 |
| *(Blank)* | 1 |

Kavya was in a hurry. She typed `O. Market`. This spelling isn't in the small list, so the merge found nothing.

Imagine Rohan had used *Replace Values* instead. Then *O. Market* would simply have become a fourth shop. With the list, the gap shows itself. He adds one row to the list, chooses *Refresh*, and Old Market has 11.

> **A recipe knows only the mistakes of yesterday.** So a refresh isn't finished when it's green. Look at three things each time: the number of rows, the empty names, and the first and last date.

## Where should data be cleaned?

In the evening, Kavya asks a good question. "Can't I just choose the shop from a list? Then I can't type it in a wrong way."

She's right. That's the best repair of all. A mistake that nobody can make needs no cleaning. So where do you clean? As early as you can:

```mermaid
flowchart TD
  A["1. Where people type: a list to choose from"] --> B["2. In the database: rules for all"]
  B --> C["3. In Power Query: for this model"]
  C --> D["4. In the chart: too late"]
```

| Place | It's good when | Its price |
|---|---|---|
| At the source | You can change the form or the file | You need the people who own it |
| In the database | Many reports need the same clean data | Somebody must build and look after it |
| In Power Query | You only get a file, and can't change it | Only this model has the clean version |

If the data comes from a real database, there's one more thing. Power Query tries to hand its steps over to the database, so that the database does the work. This is called **query folding**. It's fast, because only the finished rows travel. With an Excel file, that isn't possible. Then your own computer does it all.

And if several models need the same recipe, you can keep it on the website, as a **dataflow**. In Microsoft Fabric, too, you'll meet the same editor with the same buttons.

## Try it with the same file

You can clean the same book: [wedding-book.xlsx](files/wedding-book.xlsx), three sheets with 28 rows. Choose *Transform Data*, and follow the steps of this page. If your computer writes the day before the month, you won't see the wrong dates. Then set the region to *English (United States)* for a try. You find it under *File*, *Options and settings*, *Options*, and there under *Current file*, *Regional settings*.

At the end, you should have 24 dresses with a sum of 470,400. The open question, page 16, is still in the file. You know the answer now: in the sheet *Ashok*, change 17000 to 17500.

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| *Error* in some cells | The text doesn't fit the type | Find out why. Don't trust its neighbours either |
| No error, but dates far away from the season | Day and month have been exchanged | Set the type again, with *Using Locale* |
| Half of a column is empty after Append | The columns had different names | Rename them in the single tables |
| The sum is much too high | A row with a total is among the data | Filter it out |
| *Remove Duplicates* leaves a double row | The two rows differ somewhere | Clean first. If they still differ, ask |
| A step says that a column wasn't found | Somebody has renamed a column in the file | Change the name in the file or in that step |
| *(Blank)* after a refresh | A new spelling isn't in your list | Add it to the list |

Only two of these seven give you an error message, the first and the sixth. For all the others, you need a number that you know.

## Production checklist: before the recipe runs alone

- [ ] I know how many rows the clean table must have.
- [ ] The automatic step *Changed Type* is gone, or I've checked it.
- [ ] Every date column says which country's rules it follows.
- [ ] No step removes errors without a reason that I can explain.
- [ ] Rows with totals are filtered out.
- [ ] Spellings stand in a list, and not in twenty steps.
- [ ] After each refresh, I look at the row count, the empty names, and the first and last date.

## Interview corner

Questions about cleaning sound easy. The interviewer wants to hear that you count, and that you don't delete quickly.

**1. After a conversion to a date, some rows show an error. What do you do?**

<details><summary>Show answer</summary>

I don't remove them. I look at the original text and ask why it doesn't fit. Often, the day and the month are in another order than the computer expects. Then the rows without an error can be wrong, too. I set the type again with the right locale, and I check the smallest and the largest date.

</details>

**2. What's the difference between Append and Merge?**

<details><summary>Show answer</summary>

Append puts tables under each other, so I get more rows. I use it for the same kind of data from several files. The column names must be the same. Merge is a join. It brings columns from another table, with the help of a common column.

</details>

**3. Would you clean the data in Power Query or in the database?**

<details><summary>Show answer</summary>

As early as possible. If many reports need the clean data, it belongs in the database, so everybody gets the same. If I only get a file and can't change the source, I use Power Query. And I tell the owner of the source what I find there again and again.

</details>

**4. You remove duplicates, and one double entry stays. Why?**

<details><summary>Show answer</summary>

The two rows aren't the same in every column that I've marked. It can be a different spelling. Then I clean first. But it can also be a real difference, like two prices. Then I don't choose one myself. I ask the person who knows it, and I repair it at the source.

</details>

## Check your understanding

**1. Kavya typed 12/12/2026. Did the American rule damage this date?**

<details><summary>Show answer</summary>

No, but only by luck. Day and month are both 12, so both rules give the same date.

</details>

**2. The table has 26 rows, and you know that there are 24 dresses. Is that a mistake?**

<details><summary>Show answer</summary>

Not if you can explain the difference. Here, two pages were typed twice. 24 and 2 make 26. A number that you can explain is fine.

</details>

**3. Why does Rohan use a list of spellings, and not Replace Values?**

<details><summary>Show answer</summary>

With the list, a new spelling finds no partner. The name stays empty, and he sees it at once. With Replace Values, the new spelling would quietly become a new shop.

</details>

**4. A refresh ends without any error. Can you trust the page now?**

<details><summary>Show answer</summary>

Not yet. The steps only know the mistakes of the past. Look at the number of rows, at the empty names, and at the first and last date.

</details>

## Key takeaways

On Thursday at eleven, Usha comes with her niece. The dress is ready, and the gold border shines. The niece turns round once in front of the mirror, and nobody says anything for a while.

Rohan has put a small note on his screen. It says *10/12*, with a big question mark.

- Power Query keeps a recipe, and not only a clean result.
- Look first, know your number, and count after each step that removes rows.
- Append gives you more rows, Merge gives you more columns.
- An error is honest. A wrong value without an error is the dangerous one.
- A date like 10/12 means nothing until you say whose rules it follows.
- The same row twice is a duplicate. Two different prices are a question.
- A refresh repeats your steps. It doesn't repeat your thinking.

Before she leaves, Sunita has two more questions for the page. "In which month did I take the most orders? And in which month must the most be ready?" Rohan smiles. There's only one calendar in his model, and each dress has two dates. He draws the first line. Then he draws the second one, and it's only dotted. That's a job for chapter 3.

## Next steps

- Go on with the story: [Ch 3 · Two dates and a train ticket](#pbi-relationships). One calendar, two dates, and a line that is only dotted.
- Practise now, in the browser: [Race numbers and shirts](#labs/lab-pbi-clean-signups). Helpers at three desks, one list, and the page checks your answers.
- Read again how the line between two tables works: [Ch 1 · From four tables to one page](#pbi-first-report).
- See how a database refuses bad values from the beginning: [Ch 6 · Change data safely](#sql-change).
- Read how large data platforms clean in stages: [Data contracts, data quality and governance](#de-quality-governance).

## Sources

- Microsoft Learn: [What is Power Query?](https://learn.microsoft.com/en-us/power-query/power-query-what-is-power-query)
- Microsoft Learn: [Data profiling tools: column quality and distribution](https://learn.microsoft.com/en-us/power-query/data-profiling-tools)
- Microsoft Learn: [Data types and locale in Power Query](https://learn.microsoft.com/en-us/power-query/data-types)
- Microsoft Learn: [Dealing with errors](https://learn.microsoft.com/en-us/power-query/dealing-with-errors)
- Microsoft Learn: [Append queries](https://learn.microsoft.com/en-us/power-query/append-queries)
- Microsoft Learn: [Merge queries](https://learn.microsoft.com/en-us/power-query/merge-queries-overview)
- Microsoft Learn: [Fill values in a column](https://learn.microsoft.com/en-us/power-query/fill-values-column)
- Microsoft Learn: [Working with duplicates](https://learn.microsoft.com/en-us/power-query/working-with-duplicates)
- Microsoft Learn: [Capital letters and spaces in the model](https://learn.microsoft.com/en-us/power-bi/connect-data/desktop-data-types)
- Microsoft Learn: [Query folding](https://learn.microsoft.com/en-us/power-query/query-folding-basics)
- Microsoft Learning: [Course PL-300, lab 2](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
