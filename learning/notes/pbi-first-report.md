---
title: Ch 1 · From four tables to one page
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Load a small star into Power BI, build your first charts, and find the missing line that makes three shops sell exactly the same. Told on the first morning of a new junior, with a van at the door that leaves at eleven. Every number on the page comes from a real database, and three real Power BI screens show where to look.
---

"All three shops have sold exactly the same." The chart is clean, there's no message, and it's completely wrong. After this page, you can bring tables into Power BI, connect them, and build a page that somebody else can click. And you'll know the first place to look when a chart lies.

## Learning objectives

After reading this page, you'll be able to:

- Name the four steps from a file to a report page.
- Explain what a semantic model is, and why it isn't only "the data".
- Load tables, and check them with one number before you draw anything.
- See and repair a missing relationship.
- Explain in which direction a filter travels.
- Say when Power BI is the right tool, and when Excel or one query is enough.

## In short

**Power BI** turns tables into pages that people can click. You work in four steps:

1. **Get the data.** Power BI makes a copy of your tables.
2. **Build the model.** You draw a line between the tables that belong together.
3. **Build the visuals.** You choose fields, and Power BI writes the question for you.
4. **Share the page.** Other people open it and ask their own questions.

Beginners hurry to step three. But most wrong charts begin in step two. The tables with their lines are called the **semantic model**. If a line is missing, a chart doesn't stop. It shows you a wrong number, in a nice colour.

You should know what a fact table and a dimension are. If you don't, read [The star schema](#sql-star) first.

## Words you need

| Word | Simple meaning |
|---|---|
| Power BI Desktop | The free Windows program in which you build models and reports |
| Power BI service | The website where reports are kept and shared: app.powerbi.com |
| Semantic model | The tables, the lines between them and the rules for calculating. Its old name is *dataset* |
| Report | One or more pages with charts, made from one semantic model |
| Visual | One chart, table or number on a page |
| Field | A column that you can put into a visual |
| Relationship | The line between two tables. It says which columns belong together |
| Import | Power BI keeps its own copy of the data |
| Refresh | To fetch a new copy |
| Slicer | A filter on the page that everybody can click |
| Cross-highlight | You click in one visual. In the others, the matching part stays bright and the rest gets pale |
| Cross-filter | You click in one visual, and the others show only the matching rows |

## Monday, nine o'clock: a van with twelve rolls

It's Monday, 7 December, nine o'clock. It's Rohan's first day at **Silai Ghar**, a small company with three tailor shops. He has brought three pens, to be safe. He needs none of them.

In front of the shop in Old Market, a van is standing in the way of two buses. It comes from the cotton mill, and it has twelve rolls of cloth for the second half of the wedding season. The driver looks at his watch.

> **The driver:** "How many for which shop? At eleven, I'm gone."

Sunita owns the shops. She has a sheet of paper in her hand. Neha made it for the bank, two weeks ago: each shop, each month, each garment. It was a very good sheet. But it ends on 31 October.

> **Sunita:** "Old Market is the biggest. Then Lake Road, then Station. So five, four and three, as always. Or has something changed in November?"

Nobody knows. In November, everybody was busy with sewing.

Three rolls too few, and a shop sends its customers away in the best weeks of the year. Three too many, and the money lies on a shelf until spring. Everybody looks at Rohan.

> **Rohan:** "I could... make a chart?"

He has two hours.

## Why not just one more query?

A fair question. Nisha looks after the data. She could ask the database in one minute. Rohan says so, too.

Nisha had lost her voice, and it only came back last Wednesday. So she answers quietly.

> **Nisha:** "I can. Then Sunita asks: 'And without the shirts?' Then: 'And only the last two weeks?' She phoned me eleven times in one day in November. How do you think I lost my voice?"

So the number isn't the problem. The problem is the *next* question, and the one after that. One person thinks of the questions, and another one has to type them.

That's the job of Power BI. You prepare the tables once. Then the person with the questions clicks, and gets the answers alone.

Nisha gives Rohan an Excel file, straight from the star that Neha built. It holds all orders until 30 November, on four sheets:

| Sheet | What one row is | Columns |
|---|---|---|
| Sales | One garment that was ordered | `day`, `shop_key`, `garment_key`, `pieces`, `amount` |
| Shops | One shop, or one version of it | `key`, `shop`, `machines` |
| Garments | One kind of garment | `garment_key`, `garment`, `kind` |
| Calendar | One day | `day`, `month`, `month_name`, `is_weekend` |

*Sales* is the fact table in the middle. The other three are dimensions: where, what and when.

Read the column names again, slowly. One of them will cost Rohan half an hour.

## Four steps from a file to a page

Before he clicks anything, Nisha draws the way on the back of the bank sheet:

```mermaid
flowchart TD
  A["Excel file"] --> B["Get data"]
  B --> C["Semantic model"]
  C --> D["Report page"]
  D --> E["Sunita clicks"]
```

The box in the middle is the important one. A **semantic model** holds more than data. It also holds the *meaning*: which tables belong together, how money is added up, which name people should see. "Semantic" just means "about the meaning".

Why is it a part of its own? Because many reports can use the same model. If "sales" is defined once in the model, then the page for Sunita and the page for the bank show the same total. In the last chapter of the SQL track, two people had two totals within ten minutes. That's exactly what a shared model prevents.

> **Report, dashboard, model: what's what?** A *report* has pages with charts, from one model. A *dashboard* is a single page on the website, with small pieces from one or more reports. The *model* is what stands behind them. People often say dashboard for everything. In an interview, use the right word.

## Get the data: tick four sheets

Rohan opens Power BI Desktop and chooses **Get data**, then **Excel workbook**. A window called *Navigator* shows the four sheets. He ticks all of them and chooses **Load**.

There are two buttons at the bottom, and the choice matters:

- **Load** takes the tables as they are.
- **Transform Data** opens an editor first, so that you can clean them. The next chapter is about that one.

These tables come from a star that somebody has already checked. So *Load* is fine today. With a file that people have typed by hand, it almost never is.

What happens now? Power BI makes its own copy of all rows. This is called **import**, and it's the normal way. The charts are fast, because they ask the copy and not the Excel file. But a copy gets old. If somebody adds an order to the Excel file at ten, Rohan's page doesn't know it until he fetches the data again.

And one more thing happens, quietly. While loading, Power BI looks at the names of the columns. If two tables have a column with the same name, and it fits, it draws the line between them by itself. Usually, that's very helpful. Rohan doesn't notice it. Nobody tells him what was *not* found, either.

> **Remember this:** the program connects what it's sure about. It doesn't tell you what it left out.

## The first visual is one number

It's twenty-five past nine. Rohan wants to begin with the big chart. Nisha puts a finger on his screen.

> **Nisha:** "First one number that I already know."

She has put a small yellow slip on the laptop: *377 rows, 304,350 rupees, until 30 November.* So Rohan takes the simplest visual that exists, the **card**. It shows one number. On the right side, he clicks on the picture of the card. Then he drags the field `pieces` onto it, and makes a second card with `amount`.

| Card | It shows | Nisha's slip |
|---|---|---|
| Sum of pieces | 377 | 377 |
| Sum of amount | 304,350 | 304,350 |

Both agree. Now he knows that all rows have arrived.

This takes one minute, and it saves hours. If a number looks wrong later, he can look at the model and the chart first.

Did you see the words *Sum of*? Rohan never said that he wanted a sum. When you put a number into a visual, Power BI adds it up by itself. For pieces and rupees, that's right. For other numbers, it's nonsense. He'll see that in a minute.

## April comes first

Next, the months. Rohan makes a line chart: `month_name` at the bottom, `pieces` as the height. The year begins with April. Then come August, February and January.

The chart isn't broken. The names of the months are text, and text is sorted by the alphabet. You met this in the SQL track, and you solved it with `ORDER BY month`. In Power BI, you say it once, and in the model:

1. Click on the field `month_name`.
2. Choose **Column tools**, then **Sort by column**.
3. Choose `month`, the number from 1 to 12.

If a chart still looks wrong, open its small menu with the three dots, and choose `month_name` under **Sort axis**. From now on, the names know their right order, in every visual. That's the difference to a query. A repair in the model works for all pages, also for those that nobody has built yet.

| Month | Pieces |
|---|---|
| January | 29 |
| … | … |
| July | 21 |
| August | 35 |
| September | 38 |
| October | 41 |
| November | 60 |

Rohan whistles. November is by far the strongest month. "So something *has* changed," he says. "Now I only need the shops."

He tries a table with `shop_key` and `pieces`. It has one single row: 918 and 377. What are 918 shops?

They're nothing. The keys of the shops are the numbers 1, 2, 3 and 4. Each of the 377 rows has one of them, and Power BI has added them all up. A key is a name that looks like a number. So click on the field `shop_key`, go to **Column tools**, and set **Summarization** to **Don't summarize**. Better still, right-click the key and hide it. Nobody needs it in a chart.

## Three shops, one number

It's five past ten. Of course, Rohan needs the *name* of the shop, and not its key. So he takes `shop` from the table Shops, and `pieces` from the table Sales. A bar chart appears, with three bars. They're blue, and they're beautiful. He runs outside with the laptop.

| Shop | Sum of pieces |
|---|---|
| Lake Road | 377 |
| Old Market | 377 |
| Station | 377 |

> **Rohan:** "They've all sold exactly the same!"
>
> **Sunita:** "Really? Then it's easy. Four, four and four."

The driver climbs into the van and begins to push rolls around. Two buses are hooting.

Stop here for a moment. What would you say to Rohan? Nothing is red. There's no message. And he has checked the number 377 himself, half an hour ago.

That's the trap: 377 is a *correct* number. It's just the answer to another question.

## Pankaj has counted

Sunita is already on the phone to Pankaj. He runs the shop at Station, the smallest of the three. She wants to tell him the good news.

> **Sunita:** "Four rolls for you! You've sold as much as Old Market. Three hundred and seventy-seven pieces."
>
> **Pankaj:** "Me? With one machine?"

It's quiet for a moment. Then they hear a drawer. Pankaj sews a small label into each garment, and he counts the labels at the end of the month. Every tailor has a strange hobby.

> **Pankaj:** "November, twenty-five. The whole year, a little over a hundred. If I'd sewn three hundred and seventy-seven, I'd be lying in hospital."

Rohan's ears turn red. He looks at the chart again. Three shops with 377 pieces each: together, that would be 1,131. But the card beside it says 377 for *all* of them. Both visuals are on the same page. They can't both be right.

> **Rule:** Before you show a chart, add up its parts in your head. Do they give the total that you already know? And ask one person who has counted by hand.

"Stop the rolls!" says Sunita to the driver. He puts one down again, very slowly. It's a quarter past ten.

## A line is missing

> **Nisha:** "Don't look at the chart. The chart only does what the model tells it. Open the model."

On the left side of the window, there are small icons. One of them is called **Model view**. It shows every table as a box, and every relationship as a line. Rohan looks at it for the first time.

```mermaid
flowchart TD
  C["Calendar"] --- S["Sales"]
  S --- G["Garments"]
  H["Shops: no line at all"]
```

*Calendar* is connected with *Sales*. *Garments* is connected with *Sales*. And *Shops* stands alone in the corner, like somebody at a party who knows nobody.

Why? Look at the column names again. In Calendar and in Sales, the column is called `day`. In Garments and in Sales, it's called `garment_key`. Same name, so Power BI drew the line by itself. But in Sales, it's called `shop_key`, and in Shops, it's only called `key`. The program wasn't sure. So it did nothing, and it said nothing.

Now you also understand the three equal bars. The chart asks for each shop: "How many pieces?" But no line leads from Shops to Sales. So the name of the shop can't choose any rows. Each bar gets *all* the rows, and each bar shows 377.

> **Rule:** The same number in every row means one thing first: a missing relationship. Open the model view before you touch the chart.

## How a filter travels

What does such a line really do? It carries a filter from one table to the other.

Take the bar for Station. In the table Shops, Station has the key 4. The line carries this 4 over to Sales. There, only the rows with `shop_key` 4 are kept. Then their pieces are added up.

```mermaid
flowchart TD
  A["Shops: Station has key 4"] --> B["Line: keep only key 4"]
  B --> C["Sales: 112 rows are left"]
  C --> D["Bar: 112 pieces"]
```

A line has two ends, and they're not the same:

- The **one side**: each key is there only once. That's the dimension. There's exactly one row with the key 4 in Shops.
- The **many side**: the key can be there many times. That's the fact table. 112 sales have the key 4.

The filter travels from the one side to the many side. Think of water that runs downhill. If you choose a shop, the sales change. If you filter the sales, the list of shops doesn't change.

So where do you put the fields? Take the words by which you group from the dimensions, and the numbers from the fact table. Then each filter runs in the right direction. That's why Power BI likes a star so much.

This is how such a line looks on the real screen. The example is from Microsoft's own course, with products instead of shops:

**Power BI Desktop.** The line between two tables in the model view.

<img src="shots/pbi-model-line.webp" width="1112" height="674" loading="lazy" alt="Power BI Desktop: model view with the tables Sales and Product and one relationship between them.">

- **The 1**: the one side. Each product is in this table only once.
- **The star**: the many side. One product can be sold many times.
- **The arrow**: the direction in which a filter travels, from Product to Sales.
- **ProductKey**: the two columns that belong together. Both have the same name.
- **The sum sign**: Power BI will add this column up, even if it's only a key. That's how Rohan got his 918 shops.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/03-configure-semantic-model_image21.png">source</a>, 2025. The program changes over time.</p>

## Draw the line yourself

It's twenty-five past ten. The repair takes less than a minute. There are two ways, and both do the same:

- **With the mouse:** in the model view, drag `key` from Shops onto `shop_key` in Sales.
- **With a window:** choose **Manage relationships**, then **New relationship**. Choose the two tables, and click on the column in each of them.

**Power BI Desktop.** The window for a new relationship.

<img src="shots/pbi-new-relationship.webp" width="735" height="494" loading="lazy" alt="Power BI Desktop: window New relationship with two tables and one marked column in each.">

- **From table**: the first table, here the dimension Product.
- **To table**: the second one, here the fact table Sales.
- **ProductKey**: click on the matching column in both tables. The chosen column turns grey.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/03-configure-semantic-model-create-relationships.png">source</a>, 2025. The program changes over time.</p>

Below that, there are three settings. For a star, you nearly always want the same ones:

| Setting | Choose | What it means |
|---|---|---|
| Cardinality | One to many | One shop, many sales |
| Cross-filter direction | Single | The filter travels from the shop to the sales only |
| Make this relationship active | Yes | The visuals use this line |

Power BI counts the keys and suggests the first setting by itself. Look at it anyway. If it says *many to many*, then both columns have some values more than once. Don't just say yes. Did you click on the wrong column? If not, look for a key that is there twice.

Rohan saves the relationship. He doesn't touch the chart. It changes by itself:

| Shop | Sum of pieces |
|---|---|
| Lake Road | 125 |
| Old Market | 140 |
| Station | 112 |

Together, that's 377. Pankaj said "a little over a hundred". It fits.

> **Two rows, one bar:** Lake Road has two rows in Shops, because it got a third machine in June. Each version has its own key. But both have the same name, and the chart groups by the name. So it's one bar, and that's what Sunita wants to see.

## Click on November

So the order is Old Market, Lake Road, Station. Just as on the old sheet.

> **Sunita:** "So I was right. Five, four and three."

Rohan opens his mouth, and closes it again. Half an hour ago, he would have run outside. This time, he looks at the months beside it. November had 60 pieces, and October only 41. Where do the 19 more come from?

He clicks on the point for November. He expects nothing special. But the *other* visuals on the page change, too. In the bar chart, one part of each bar stays bright, and the rest gets pale. That's called **cross-highlighting**. The cards don't get pale. They simply show November only, and that's called **cross-filtering**. One click in one visual, and the whole page answers.

Then he adds a **slicer** for the month, so that Sunita can choose as well. A slicer doesn't make anything pale. It leaves only what was chosen. She taps on October, and then on November:

| Shop | October | November |
|---|---|---|
| Lake Road | 14 | 15 |
| Old Market | 16 | 20 |
| Station | 11 | 25 |

Nobody says a word. Station, with its one machine, has the most of all.

The whole year says: five, four, three. The last month says something else. Twelve rolls for 60 pieces means one roll for five pieces. So it's four rolls for Old Market, three for Lake Road, and five for Station.

> **Sunita:** "Did he know that?"
>
> **Nisha:** "He told us. He counted his labels aloud."

It's eight minutes to eleven. The van leaves, and the buses can pass.

But be careful with such a chart. It shows *that* Station has grown, and not *why*. Maybe it's the wedding season. Maybe it's the dry roof. One strong month isn't a rule. Somebody has to ask Pankaj, and look again in December.

## What a visual really asks

Is it magic? No. You already know what happens there. Each visual is a question to the model, like a query in SQL. You've only filled in the parts with the mouse:

| You do this in Power BI | In SQL, it would be |
|---|---|
| Put `shop` on the axis | `GROUP BY shop` |
| Put `pieces` into the values | `SUM(pieces)` |
| Choose November in the slicer | `WHERE month = 11` |
| Draw a relationship | `JOIN ... ON ...`, once for all visuals |

So the repaired chart, with November chosen, asks for the same as this query:

```sql
SELECT s.shop, SUM(f.pieces) AS pieces
FROM sales f
JOIN shops s    ON s.key = f.shop_key
JOIN calendar c ON c.day = f.day
WHERE c.month = 11
GROUP BY s.shop
ORDER BY s.shop;
```

| shop | pieces |
|---|---|
| Lake Road | 15 |
| Old Market | 20 |
| Station | 25 |

And the chart with the three equal bars? That's the question *without* the line. The sum doesn't know which shop it belongs to:

```sql
SELECT s.shop,
       (SELECT SUM(pieces) FROM sales) AS pieces
FROM shops s
GROUP BY s.shop
ORDER BY s.shop;
```

| shop | pieces |
|---|---|
| Lake Road | 377 |
| Old Market | 377 |
| Station | 377 |

In reality, Power BI doesn't write SQL to its own copy. It has a language of its own, called **DAX**. You'll write your first DAX in chapter 4. Until then, SQL is a good way to think: what would I have to type to get this chart?

## Which visual for which question?

Power BI offers you dozens of pictures. In the first weeks, you need five:

| The question | The visual | Example |
|---|---|---|
| How much is it, in one number? | Card | 377 pieces |
| Who has more? | Bar chart | The three shops |
| How does it change over time? | Line chart | January to November |
| What exactly is the value? | Table | The list for the bank |
| Which part do I want to see? | Slicer | Choose a month |

Take the bar chart if you're not sure. People compare lengths very well. They compare the pieces of a round pie badly, above all if two pieces are nearly equal.

This is where you build them:

**Power BI Desktop.** The two panels on the right side.

<img src="shots/pbi-build-visual.webp" width="358" height="523" loading="lazy" alt="Power BI Desktop: the panels Visualizations and Data, with one field dragged into a visual.">

- **Visualizations**: choose the picture here, for example a bar chart or a slicer.
- **Data**: all tables with their fields. Open a table, and you see its columns.
- **Field**: drag a field into this place. Here, it's the year for a slicer.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/08-design-power-bi-reports_image16.png">source</a>, 2025. The program changes over time.</p>

And give the page a title that says something. Not "Pieces by shop", but "Station sold the most in November". Then Sunita knows in one second what she should see.

## Power BI, Excel or one query?

At lunch, Kavya, who stands at the counter, asks if they can now stop using Excel. No, they can't, and they shouldn't. Each tool is good at something:

| | One SQL query | Excel | Power BI |
|---|---|---|---|
| Good for | One exact answer | A plan, a small calculation, a quick look | The same questions, again and again, for many people |
| Who asks the next question? | Somebody who knows SQL | The person with the file | Everybody who opens the page |
| How many versions are there? | One, in the database | Often one for each email | One model for all |
| New data | Run it again | Often copy and paste | Refresh, also by a timetable |
| It's too much when | Ten questions come after it | Three people change it | One person asks once |

> **The fact that decides:** who asks the *next* question? If it's you, a query is enough. If it's somebody who can't write SQL, and they'll ask every week, build a model and a page.

And when is Power BI wrong? When people must *type* something. A report shows data. It isn't a place to write down orders. Orders belong in a system with rules, and that's what the database is for.

## What's in the file, and what isn't

At twelve, Rohan saves his work. The name of the file ends with `.pbix`. With import, it holds the copy of the data, the model and the pages. So if you send this file by email, you also send all the rows. Think of that before you send it to somebody.

What isn't in it: tomorrow. The file knows everything until 30 November, and not one order more. **Refresh** fetches a new copy from the Excel file. On the website, that can happen by a timetable, if the website can reach the file. For that, there's a whole chapter later. Until then, write on each page: "Data until 30 November".

And how do the others get to see the page? In Power BI Desktop, you choose **Publish**. The report goes to the website, and you share it from there. A later chapter shows that step by step.

## Try it with the same file

You can load exactly what Rohan loaded: [silai-ghar.xlsx](files/silai-ghar.xlsx), four sheets with 377 sales. Make the bar chart with the names of the shops. You should see 377 three times. Then draw the line. If your version of the program has already drawn it, delete it once, and look at the chart.

And what do you need for that?

- **Power BI Desktop** is free, and it runs on Windows only.
- **On a Mac or without installing anything**, you can also build models and reports in the browser, in the Power BI service.
- **For the service, you need a work or school account.** A private address, for example from Gmail, isn't accepted. A trial of Microsoft 365 can give you such an account. Read its conditions first: it asks for a payment card.
- **To share** a page with colleagues, you normally need a paid licence called Pro, and they need one, too. Working alone in your own workspace is free.

You don't have any of that? Then do the practice at the end of the page. It runs here on the page, and it trains the important part: what a chart asks, and what happens without the line.

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| The same number in every row | No relationship between the two tables | Open the model view and draw the line |
| A row called *(Blank)* | Some sales have a key that isn't in the dimension | Find these keys, and repair the source |
| April is the first month | The names are sorted by the alphabet | Sort `month_name` by `month` |
| "Sum of shop_key" is 918 | A key was added up | Set it to *Don't summarize*, and hide it |
| Cardinality says *many to many* | Both columns have values more than once | Check the columns, then look for a double key |
| The refresh fails because of double values | A new double key arrived on the one side | The whole refresh stops. Repair the source |
| New orders are missing | The copy is old | Refresh, and write the date on the page |

Look at the first four rows. There's no error message in any of them. Power BI believes that you know what you're doing. So your best tool is one number that you know from somewhere else. For Rohan, it was a drawer full of labels.

## Production checklist: before you show a page

- [ ] One card shows a total that I've compared with the source.
- [ ] Every dimension has a line to the fact table.
- [ ] The parts of each chart add up to the total.
- [ ] Months are sorted by their number.
- [ ] Keys are hidden, and nobody can add them up.
- [ ] The title says what one should see.
- [ ] The page says how fresh its data is.
- [ ] Somebody who knows the work has looked at one number.

## Interview corner

Many interviews about Power BI begin with a broken chart. Don't name functions. Say where you look first, and why.

**1. A chart shows the same total for every shop. What do you check?**

<details><summary>Show answer</summary>

First, the model view. The same number in each row usually means that no active relationship leads from the shop table to the sales. So the shop can't filter the rows, and each bar gets the total of everything. I create the relationship, one to many, from the shop to the sales. Then I check that the parts add up to the known total.

</details>

**2. What's a semantic model, and what's the difference to a report?**

<details><summary>Show answer</summary>

The semantic model holds the tables, the relationships and the calculations. The report is what people see: pages with visuals. One model can feed many reports. So I define a number once, and all reports show the same one. Until a few years ago, it was called a dataset.

</details>

**3. In which direction does a filter travel, and why do you care?**

<details><summary>Show answer</summary>

From the one side to the many side, so from the dimension to the fact table. That's why I group by columns of the dimension and add up columns of the fact table. I could let it travel in both directions. But that can be slower, and it can give more than one way between two tables. So single is my normal choice.

</details>

**4. Your manager says: "Just make it in Excel." When do you agree?**

<details><summary>Show answer</summary>

When one person needs it once, or when somebody plans and changes numbers by hand. I'd use Power BI when the same questions come every week, from people who don't write queries, and when everybody must see the same total. The question is who asks the next question.

</details>

## Check your understanding

**1. The chart shows 377 for each of the three shops, and the card shows 377, too. How do you see without any help that something is wrong?**

<details><summary>Show answer</summary>

Three times 377 is 1,131. The parts must give the total, and here they don't. One of the two visuals must be wrong.

</details>

**2. Why did Power BI connect Garments with Sales, but not Shops with Sales?**

<details><summary>Show answer</summary>

It looks for equal column names. `garment_key` is in both tables. But the shop is called `shop_key` in Sales, and only `key` in Shops. The program wasn't sure, so it left the line out, without a message.

</details>

**3. You want the pieces for each kind of garment. From which table do you take `kind`, and from which one `pieces`?**

<details><summary>Show answer</summary>

`kind` comes from Garments, the dimension. `pieces` comes from Sales, the fact table. The filter then travels from Garments to Sales.

</details>

**4. A new order has been in the Excel file since this morning, but it isn't on the page. Is the model broken?**

<details><summary>Show answer</summary>

No. With import, the page shows a copy. It's as old as the last refresh. Refresh it, and write on the page until when the data goes.

</details>

## Key takeaways

At six in the evening, Rohan's phone rings. It's Station.

> **Pankaj:** "Five rolls! Who has decided that?"
>
> **Rohan:** "You have. With your labels."

For a moment, there's only the sound of one sewing machine. Last week, Pankaj had sewn a button onto Rohan's shirt. Now he wants to know if it still holds. It does.

- Four steps: get the data, build the model, build the visuals, share the page.
- Begin with one number that somebody already knows.
- The program draws only the lines that it's sure about. It doesn't tell you about the others.
- The same number in every row? Look at the model, and not at the chart.
- A filter travels from the one side to the many side. Words come from dimensions, numbers from facts.
- Import is a copy. Say how old it is.
- Look at the last month, too, and not only at the year.

Sunita has kept the laptop the whole afternoon. She's asked it twenty-three questions, and Nisha's phone was quiet. The twenty-fourth question is a short one: "Where are my wedding dresses?" They aren't in there. Those big dresses are in Sunita's own book, and three people have typed it into Excel, each in their own way. That's a job for chapter 2.

## Next steps

- Go on with the story: [Ch 2 · The book that three people typed](#pbi-power-query).
- Practise now, in the browser: [Three equal branches at the toy library](#labs/lab-pbi-first-visuals). You repair a chart without a line, and the page checks your answers.
- Look again at the star that Rohan has loaded: [The star schema](#sql-star).
- Read how a join can count the same row twice: [Ch 2 · Two tables, one question](#sql-joins).
- See all eleven chapters on one map: [Eleven departures and one empty line](#pbi-story).
- See where Power BI stands in a large data platform: [Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown).
- Read how to show numbers to people who have no time: [Power BI dashboards for executives](#ea-exec-communication).

## Sources

- Microsoft Learn: [What is Power BI?](https://learn.microsoft.com/en-us/power-bi/fundamentals/power-bi-overview)
- Microsoft Learn: [Key concepts of the Power BI service](https://learn.microsoft.com/en-us/power-bi/fundamentals/service-basic-concepts)
- Microsoft Learn: [Create and manage relationships](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-create-and-manage-relationships)
- Microsoft Learn: [Model relationships, how filters travel](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-relationships-understand)
- Microsoft Learn: [Star schema and Power BI](https://learn.microsoft.com/en-us/power-bi/guidance/star-schema)
- Microsoft Learn: [Sort one column by another](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-sort-by-column)
- Microsoft Learn: [Filters and highlighting](https://learn.microsoft.com/en-us/power-bi/create-reports/power-bi-reports-filters-and-highlighting)
- Microsoft Learn: [Semantic model modes: import](https://learn.microsoft.com/en-us/power-bi/connect-data/service-dataset-modes-understand)
- Microsoft Learn: [Sign up for Power BI](https://learn.microsoft.com/en-us/power-bi/fundamentals/service-self-service-signup-for-power-bi)
- Microsoft Learn: [Features by licence](https://learn.microsoft.com/en-us/power-bi/fundamentals/service-features-license-type)
- Microsoft Learning: [Course PL-300, labs and screens](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
