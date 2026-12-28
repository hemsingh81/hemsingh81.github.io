---
title: Interview bank · Tier 1, model, measures and filters
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Eighteen Power BI questions for your first job with reports. Months in the wrong order, a merge that doubles rows, lines that don't filter, columns that never move, percents, and sums that are quietly too high. Each one has a good answer, a weak answer and a follow-up. The numbers come from the two Excel files of the track.
---

Rohan has written 18 questions for today, and an answer for each of them. One of his answers is wrong. He doesn't know it yet. And the same mistake is in a letter that leaves at a quarter past twelve.

After this page, you know 18 questions that a beginner with Power BI is often asked. You also know what you can say when the *interviewer* is wrong.

## Learning objectives

After reading this page, you'll be able to:

- Answer 18 common Power BI questions aloud, in about one minute each.
- Explain a wrong number step by step, and not only name a function.
- Say how you'd check your own answer.
- Disagree politely, and help the other person to see it.

## In short

This is part 1 of the Power BI interview bank: **Q1 to Q18**. It covers chapters 1 to 6: get the data, clean it, connect it, and calculate. The questions about time, pages, refresh, sharing and speed are in [part 2](#pbi-interview-tier2).

Many candidates can say what `CALCULATE` does. Fewer can say why a number on a page is too high. But that's the daily work. So most questions here begin with a number that somebody doesn't believe.

The examples use two small files. In the first one are the sales of three tailor shops: 377 rows and 304,350 rupees, from January to November. In the second one are 25 wedding dresses for 489,900 rupees. It helps if you've read chapters 1 to 6.

Power BI doesn't run on this website. So we calculated each number with a program of our own, from the same rows. We checked the rules in Microsoft's documentation.

## Monday, ten to ten: a borrowed tie

Rohan is wearing a tie. It belongs to Ashok, and it's too short.

> **Kavya:** "Who's getting married?"

Nobody. But at ten, a woman called Radha is coming, and Rohan must ask the questions. Four weeks ago, he sat on the other chair himself. So he has prepared everything. There are 18 yellow slips on the table. On the front, there's a question. On the back, there's his answer.

> **Nisha:** "I'm not here."

She sits down at the window, and opens a very large newspaper.

On the counter lies an envelope. The bank wants to know how much came in each month, from January to November. Ashok is at the tax office until two. So Rohan made a small page last night, and copied the eleven numbers into the letter. At a quarter past twelve, the bus takes it to the bank in the next town.

At ten, Radha comes in. Rohan has expected somebody of his own age. But her hair is grey. She has sold tickets at the bus station in the next town for 26 years. In the evenings, she has learned Power BI. She has no laptop with her. She has a small notebook, and between the pages there are old bus tickets.

Rohan's tie slips into his tea.

## What a good answer sounds like

Rohan has made a plan for the talk. He doesn't want to hear names of functions. He listens for four things:

| Step | What it sounds like |
|---|---|
| *What is one row?* | "Here, one row is one sale." |
| *Which filters are on it?* | "In this cell, I see only November, and only Station." |
| *What does the formula do?* | "It adds up first, and divides once." |
| *How do I check it?* | "The three shops must give 304,350 together." |

You can use the same four steps for your answers:

```mermaid
flowchart TB
  A["What is one row?"] --> B["Which filters<br/>are on it?"]
  B --> C["What does<br/>the formula do?"]
  C --> D["How do I<br/>check it?"]
```

They work for nearly every question about a strange number. If you don't know the name of a function, you can still say these four things. That's often enough.

> **Practise it like this:** read a question, and close your eyes. Answer aloud. Then look. The good answers on this page are right. But once, you'll see the back of one of Rohan's slips. Stop there, and think before you read on.

## Group 1: The first page

These questions belong to chapter 1, [From four tables to one page](#pbi-first-report).

### Q1. Somebody gives you a finished report page. You have five minutes. How do you find out if you can trust it?

> **The idea:** Begin with one number that you know from another place.

**A good answer:** "I ask for one number that somebody knows for sure. For example, the cash book says 304,350 rupees until the end of November. If the card on the page says the same, that's a good start. Then I look at the parts. The three shops must give the total together. If each shop shows the same number, a line in the model is missing. Then I open the Filters pane and look for a filter that nobody told me about. And I ask how old the data is. After that, I'd use the page. I still wouldn't promise that everything on it is right."

**Weak answer:** "I'd check if the charts look normal." (A wrong chart looks as clean as a right one.)

**Interviewer follow-up:** *The total is right. Can the months still be wrong?*

**Answer:** "Yes. Perhaps the page counts by the wrong date. Each sale is still there once, so the total is right, but it's in another month. So I also check one single month."

### Q2. You get one large Excel table: day, shop, garment, kind, machines, amount. It has everything. Why don't you just load it and start?

> **The idea:** One table is fine for one question. A star is better for many questions.

**A good answer:** "For a quick look, I'd do exactly that. But for a model that lasts, I split it. The sales go into one table: day, shop, garment, amount. That's the fact table. What describes a shop goes into a table for shops, and the same for garments and for days. These are the dimensions. Then the name of a shop stands in one place. If it changes, I change it once. Then I add a calendar. It also has the days without a sale, and one big table doesn't have those. Perhaps I get a second table later, for example with costs. Then both can use the same shops and the same calendar. This form is called a star: the facts in the middle, the dimensions around them."

**Weak answer:** "One table is always slower." (Not always. The better reasons are clear names, one place for each thing, and a second fact table.)

**Interviewer follow-up:** *What's a dimension, in one sentence, for somebody who doesn't know the word?*

**Answer:** "It's a list of things that you want to group or filter by, like shops, garments or days. Each thing is in the list once."

### Q3. Your chart with the months begins with April. What has happened, and where do you repair it?

> **The idea:** The names of months are text. Repair the order in the model, not in one chart.

**A good answer:** "The names are sorted by the alphabet: April, August, December. The program can't know that January is the first one. My calendar also has the number of the month, from 1 to 12. So I click on the column with the names and use *Sort by column* with the number. I do it in the model, and not in the chart. Then each new chart has the right order. If one chart is still wrong, I look at its own setting under *Sort axis*."

**Weak answer:** "I'd call them 01 January, 02 February." (It works. But now everybody must read these numbers for ever.)

**Interviewer follow-up:** *Next year, the calendar has two years. What changes in this chart?*

**Answer:** "Then *November* means both Novembers together, and the bar is suddenly much taller. So I need the year, too. I take a column like `2026-11` for the axis, or I choose one year with a slicer."

## Group 2: Clean the data

> **Radha:** "May I look at the table for a moment?"

Rohan turns the laptop round. She doesn't look at the chart. She looks at the rows. He writes that down.

These questions belong to chapter 2, [The book that three people typed](#pbi-power-query).

### Q4. You have a table with 25 dresses. You merge it with a small list, only to get the right names of the shops. Now there are 36 rows. What has happened?

> **The idea:** A merge brings one row for each partner. Two partners, two rows.

> **Scenario:** The list says for each spelling how the shop is really called. "Old Mkt" means Old Market, and so on. In your table, the eleven dresses from Old Market all have the same spelling. After the merge, the sum of the prices has gone from 489,900 to 740,800.

**A good answer:** "A merge is a join: it brings columns from another table. So I look for a spelling that's in the list twice. Eleven rows have been added, and Old Market has exactly eleven dresses. So I think that `Old Market` is in the small list twice. Then each of these dresses finds two partners, and it comes out two times. I remove the double row from the list, not from the dresses. After that, I count again. A merge that only repairs names must never change the number of rows. I write down the number before and after."

**Weak answer:** "I'd remove the duplicates at the end." (That hides the cause. And two real rows that look the same would lose one, too.)

**Interviewer follow-up:** *And what does it mean if a name is empty after the merge?*

**Answer:** "This spelling isn't in the list. The row is still there, because I've used a *Left outer* join. That's good, because I can see the gap. I add the spelling to the list, and refresh."

### Q5. A new file will come every month, with the same columns. How much work is the second month?

> **The idea:** Power Query keeps the steps, and not only the result.

**A good answer:** "Nearly none, if I prepare it. I put all the files into one folder and load the folder. Power Query puts them under each other, and it runs all my steps again with each refresh. But the steps only know the mistakes that I've seen. In the new file, there can be a new spelling, a new column name, or a date in another format. So after each refresh, I check three things: the number of rows, the empty names, and the first and the last date. If I find something, I repair the step, and it's repaired for all the months after it."

**Weak answer:** "I copy the new rows under the old ones in Excel, and clean them." (Then you do the same work each month, and nobody can see what you did.)

**Interviewer follow-up:** *The refresh was green. Is the new month all right?*

**Answer:** "Green means that no step has failed. It doesn't mean that the numbers are right. A shop with a new spelling gives no error."

### Q6. A colleague marks one column, the page number, and removes the duplicates. The table goes from 26 rows to 24. What do you want to know?

> **The idea:** Which rows have gone? The program doesn't ask you.

**A good answer:** "I want to know if the lost rows were really the same as the ones that stayed. If you mark only one column, the program looks only at this column. Two rows with page 16 are duplicates for it, even if the prices are different. It keeps one of them. Microsoft says clearly that it doesn't promise to keep the first one. So I mark *all* the columns first, and remove the duplicates there. Then only the rows go that are the same everywhere. If a page is still there twice, I have a question for the person who wrote it. That's better than a price that was chosen by luck."

**Weak answer:** "24 is right, because there are 24 pages." (The number of rows is right. The prices can still be wrong.)

**Interviewer follow-up:** *How do you find all the pages with two prices, if there are thousands?*

**Answer:** "I group by the page number, and count the rows. After the exact duplicates are gone, each page should have one row. Every page with two or more is a question for somebody."

## Group 3: Lines between tables

Radha has asked for a pencil. For each question, she draws small boxes and lines on the back of a bus ticket.

These questions belong to chapter 3, [Two dates and a train ticket](#pbi-relationships). In Power BI, the lines are called *relationships*. Use this word in the interview.

### Q7. You connect the shops with the dresses by the name of the shop. Power BI suggests many to many. Do you press Save?

> **The idea:** A line that surprises you is a message about your data.

> **Scenario:** In the table *Shops*, Lake Road has two rows: one with two machines, and one with three machines since June.

**A good answer:** "Not yet. I expected one shop with many dresses. If the program suggests many to many, the name isn't unique on either side. So a shop must be in the list twice. I look, and it's Lake Road. If I just save, the count for each name may still be right. But if I group by the number of machines, its six dresses are counted twice. So I make a small table with each name once, and I connect both tables to it."

**Weak answer:** "Yes, the program knows my data best." (It only knows the values of today. It doesn't know what they mean.)

**Interviewer follow-up:** *And if it suggests one to many, are you sure then?*

**Answer:** "Not completely. It only sees that there are no double values today. If one comes tomorrow, the refresh can fail. So I ask what the column means. A key must be unique for ever, and not only this week."

### Q8. How many different garments does each shop sell? Your table says 5, 5 and 5. You know that Station has never sold a waistcoat. Why is it wrong?

> **The idea:** A filter travels along the line, and it stops at the sales.

> **Scenario:** The measure counts the rows of the table with the garments: `COUNTROWS(Garments)`.

**A good answer:** "The formula counts the rows in *Garments*. A filter on the shop travels from *Shops* to *Sales*, from the one side to the many side. There it stops. It doesn't go back up to *Garments*. So each shop sees all five garments. But the answer is in the sales. If a shop has sold a garment, its key is there. So I count the different keys in *Sales*."

```dax
Garments sold = DISTINCTCOUNT(Sales[garment_key])
```

| shop | COUNTROWS(Garments) | Garments sold |
|---|---|---|
| Lake Road | 5 | 3 |
| Old Market | 5 | 5 |
| Station | 5 | 4 |

**Weak answer:** "I'd set the line to *Both*, then it works." (It works for this one number. But now filters travel in two directions in the whole model, and other numbers can change.)

**Interviewer follow-up:** *What does the total row show, 12 or 5?*

**Answer:** "Five. The total is worked out again, with all the shops. A shirt is sold in three shops, but it's still one garment on the list."

### Q9. A table with the shops has a line without a name, and 59,550 rupees beside it. A colleague hides it with a filter. What do you say?

> **The idea:** An empty name is money without an owner. Don't hide it, find it.

> **Scenario:** The page shows Old Market 125,050, Station 87,750, Lake Road 32,000, and *(Blank)* 59,550. Since June, Lake Road has a new key, because it got a third machine.

**A good answer:** "Please don't hide it. These are real sales. If we hide them, the parts don't give 304,350 any more. The empty line means that some sales have a shop key that isn't in the table with the shops. So the sales are fine, and a shop is missing. I'd make a list of the keys in the sales, and look for the one without a partner. Lake Road looks too small, and it has a new key since June. Perhaps nobody has added this row to *Shops*. I add it, refresh, and the empty line is gone. Lake Road then has 91,550."

**Weak answer:** "I'd write *Other* instead of *Blank*." (It looks nicer, and the problem is still there.)

**Interviewer follow-up:** *How would you find such keys before the page is published?*

**Answer:** "In Power Query, I'd merge the sales with the shops, and choose *Left anti*. This join keeps only the sales that find no partner. The list should be empty. I look at it after each refresh."

## Group 4: Columns and measures

It's ten past eleven. Rohan has turned over nine slips. All of Radha's answers fit his own. He takes a biscuit, and feels quite safe.

These questions belong to chapter 4, [Forty dresses at the average price](#pbi-measures).

### Q10. A colleague has made a column with the money per hour for each dress. The page shows the average of this column: 416 rupees. Ashok's calculator says 395. Who's right?

> **The idea:** First add up, then divide. The average of ratios is another number.

> **Scenario:** Ten dresses are finished. Together they brought in 179,500 rupees, and they took 454 hours.

**A good answer:** "Both have calculated correctly, but they answer different questions. In the average of the column, each dress counts the same. A dress with 27 hours has as much weight as one with 70 hours. Ashok adds up all the money and divides it by all the hours. That's 179,500 divided by 454, so about 395. If the question is 'what does an hour of our work bring in?', his number is right. I'd write a measure for it. Then it's worked out again for each shop and for the total."

```dax
Rupees per hour = DIVIDE([Income ready], [Hours worked])
```

*Income ready* is the income of the finished dresses. *Hours worked* is the sum of their hours.

**Weak answer:** "The difference is only 21 rupees, so it doesn't matter." (With other dresses, it can be large. And now the page has a number that nobody can explain.)

**Interviewer follow-up:** *When is the average of the column the right one?*

**Answer:** "When each dress should count the same. For example: 'What does a typical dress bring in for one hour?' It's rare. Then I'd write that into the title."

### Q11. A column shows for each dress its share of the whole income. The shares of all the dresses give 100 percent. You choose the dresses for December, and now they only give 50.7. What's wrong?

> **The idea:** A calculated column is worked out at the refresh. It doesn't see your click.

> **Scenario:** The column is `Dresses[price] / SUM(Dresses[price])`.

**A good answer:** "Nothing is broken. The column was worked out when the data was loaded. At that moment, nobody had clicked on anything. So each price was divided by all 489,900 rupees, and the result was stored. I choose the 13 dresses that are needed in December. The page shows fewer dresses, but their shares stay as they were. Together, they give 50.7. If the percent should follow the click, I need a measure. Below the line, it takes the income of the dresses that are chosen now."

```dax
Share of chosen =
DIVIDE(
    [Dress income],
    CALCULATE([Dress income], ALLSELECTED())
)
```

**Weak answer:** "I'd refresh the data after the click." (A click never changes a stored column, and a refresh doesn't know about the click.)

**Interviewer follow-up:** *And if the owner always wants the share of all 25 dresses, also after a click?*

**Answer:** "Then I'd still write a measure, with `REMOVEFILTERS` below the line. And I'd call it *Share of all dresses*. Then nobody is surprised that the rows don't give 100."

### Q12. Somebody in finance doesn't like empty cells. They want to see a zero everywhere. Do you do it?

> **The idea:** Empty and zero say different things, and a zero makes the table long.

**A good answer:** "First I ask what the zero should say. Zero means: we've counted, and there was nothing. Empty means: we don't know it, or it doesn't exist yet. If I add a zero to the measure for the dresses, something else happens, too. The calendar for the dresses has two full years. Dresses are needed in only four months, so the table has four rows. A visual leaves out the rows where every measure is empty. With a zero, nothing is empty any more. Then I get 24 months, and 20 of them say 0. In a big model, this can be slow, too. So normally, I leave it empty. If a real zero is important, for one shop on one day, I put it there on purpose."

**Weak answer:** "Of course, I write `+ 0` behind each measure." (Then every shop, month and customer appears in every table.)

**Interviewer follow-up:** *What does an average do with empty results, and what does it do with zeros?*

**Answer:** "It leaves out the empty ones. A zero is counted, and it makes the average smaller. So this little zero can also change other numbers."

## Group 5: Filters and percents

> **Rohan:** "The next one is hard. I needed a whole Saturday for it."
>
> **Radha:** "Then please ask it slowly."

These questions belong to chapter 5, [A hundred sweets for three shops](#pbi-calculate).

### Q13. The card says 179,500 rupees. The book says 489,900. All 25 dresses are in the table. Where do you look?

> **The idea:** A number that's too low often has a filter that you can't see.

**A good answer:** "All rows are loaded, so I look for a filter. I start with the Filters pane, because it has three levels: this visual, this page, and all pages. Then I look at the slicers, and at a bar that somebody has clicked. If I find nothing there, I read the measure. Perhaps a filter stands inside it. A filter can also be hidden from the readers. And I ask if there's a rule that lets me see only some of the rows. The number itself also tells me something. I calculate which dresses give 179,500. It's the ten that are ready. So somebody has filtered the page by the status, and forgotten it."

**Weak answer:** "I'd load the data again." (Same rows, same filter, same number.)

**Interviewer follow-up:** *How do you stop this from happening again?*

**Answer:** "If the filter is wanted, I write it into the title: 'Income of the finished dresses'. If a measure needs it, I put it into the measure and into its name. Then everybody can see it."

### Q14. Explain to the owner of the shop why one formula shows four different numbers. You may not use a word from Power BI.

> **The idea:** If you've understood it, you can say it with a box of bills.

**A good answer:** "Imagine that all your bills are in one box. You ask me: what did we take in? For the row *Station*, I take out only the bills from Station and add them up. For *Old Market*, I put them all back, take out the bills from Old Market, and add those up. I do the same work each time. Only the pile is different. For the last row, I take the whole box. So the last number doesn't come from the numbers above it. I've counted all the bills once more. That's also why an average in the last row can surprise you."

**Weak answer:** "It's the filter context." (That's right. But the owner still doesn't understand it.)

**Interviewer follow-up:** *And now the same for me, in the words of Power BI.*

**Answer:** "Each cell has its own filter context: the row, the column, the slicers and the Filters pane. First the program filters, then it works out the measure. The total is a cell with fewer filters."

### Q15. Sunita wants to see "the dresses from Station and the ready ones". Your measure has two conditions with a comma between them, and it says 61,000. She says that's far too low. What has gone wrong?

> **The idea:** When people say "and", they sometimes mean "or".

> **Scenario:** Station has eight dresses for 126,000 rupees. Ten dresses are ready, for 179,500 rupees. Four dresses are both.

**A good answer:** "In `CALCULATE`, a comma means that both conditions must be true. So I only got the four dresses that are from Station *and* ready. But she wants two piles together: all from Station, and also all the ready ones. That's an *or*. I'd say it back to her, with a small example: 'Do you also want a dress from Station that isn't ready yet?' She says yes. So I need the other formula. I can check it with a pencil: 126,000 plus 179,500, minus the 61,000 that are in both. That's 244,500."

```dax
Station or ready =
CALCULATE(
    [Dress income],
    Dresses[shop] = "Station" || Dresses[status] = "ready"
)
```

**Weak answer:** "The formula is right, because she said *and*." (The formula does what you wrote. It doesn't do what she wanted.)

**Interviewer follow-up:** *What do the two vertical lines mean?*

**Answer:** "They mean *or*. Both columns are in the same table here. If they were in two different tables, this short form wouldn't work. Then I'd calculate it like my pencil: the first sum, plus the second one, minus both. That's fine for a sum. It wouldn't work for an average."

## Group 6: Row by row

These questions belong to chapter 6, [Four envelopes before six](#pbi-iterators).

### Q16. How much do we sell on an average day? One page says 1,312 rupees, another one says 911. Both use the same sales. How is that possible?

> **The idea:** Ask what the average is for: each day, or each day with a sale?

**A good answer:** "The sum is the same, 304,350. So they divide by a different number of days. I calculate backwards. 304,350 divided by 1,312 gives about 232. Divided by 911, it gives about 334. From 1 January to 30 November, there are 334 days. So the second page counts every day. The first page counts only the days with a sale. That happens with `AVERAGEX` over the days. A day without a sale has an empty result, and empty results are left out. Which one is right? I'd ask what it's for. If somebody plans the money for a whole month, every day belongs to it, so 911. And I'd ask about the Sundays. The shops are closed then. Without them, it's 1,064."

```dax
Average per day with a sale =
AVERAGEX(VALUES('Calendar'[day]), [Income])
```

**Weak answer:** "One of them must have a mistake in the data." (The data is the same. The question is different.)

**Interviewer follow-up:** *Can you get the 911 by dividing by all the days in the calendar?*

**Answer:** "Careful. The calendar in this file has the whole year, so 365 days. But the sales end on 30 November. I'd count only the days until the last sale."

### Q17. SUM of the amounts gives 304,350. What do you get if SUMX goes through the sales and calls a measure in each row?

> **The idea:** Before you answer, ask what one row is.

> **Scenario:** The measure is `Income = SUM(Sales[amount])`. The question is what `SUMX(Sales, [Income])` shows.

Rohan has turned the slip over already. On the back, it says: *The same. 304,350.*

Stop here for a moment. Is he right?

> **Radha:** "That depends. Does each sale have its own number? A number of the bill, or something like that?"
>
> **Rohan:** "No. Why? The day, the shop, the garment, the pieces and the amount. That's all."
>
> **Radha:** "Then I think it's too high."

She takes two tickets out of her notebook. The same bus, the same day, the same price. "They look the same," she says. "But two people sat down."

**A good answer:** "Normally, you get the same. `SUMX` goes through the rows. In each row, the measure takes all the values and makes a filter out of them. Then it adds up what fits. This is called *context transition*. If each row is different, exactly one row fits. But two customers can buy the same shirt in the same shop on the same day. Then there are two rows with the same values. The filter fits both, so each of the two rows gets the sum of both. The money is counted twice. So I'd read the amount directly from the row, or simply use `SUM`."

Here are two such rows. On 18 November, two people bought a shirt at Lake Road, for 800 rupees each:

```mermaid
flowchart TD
  A["First shirt, 800"] --> F["The filter finds<br/>both shirts"]
  B["Second shirt, 800"] --> F
  F --> X["1,600 for the first"]
  F --> Y["1,600 for the second"]
  X --> Z["3,200 instead of 1,600"]
  Y --> Z
```

Rohan smiles politely, and types it in, just to show her. Then he stops smiling.

| Formula | Result |
|---|---|
| `SUM(Sales[amount])` | 304,350 |
| `SUMX(Sales, Sales[amount])` | 304,350 |
| `SUMX(Sales, [Income])` | 319,050 |

There are nine such pairs, and all of them are in November, the busiest month. So ten months are right. November says 69,400, and not 54,700. It's 14,700 too high.

**Weak answer:** "It's the same, only slower." (Many people say that. Rohan's slip said nearly the same.)

**Interviewer follow-up:** *How would you find such rows in a big table?*

**Answer:** "I group by all the columns and count. Each group with more than one row is a pair like that. And I'd compare the sum with the simple `SUM`, for each month. A total alone doesn't show where the problem is."

> **Try it, if you have Power BI Desktop:** load only the sheet *Sales* from [silai-ghar.xlsx](files/silai-ghar.xlsx). Write `Income = SUM(Sales[amount])`. Then write `Income row by row = SUMX(Sales, [Income])`. Put both into a table, and not on a card, because a card shortens the numbers. You should see 304,350 and 319,050. You need no lines and no calendar.

## The last question

### Q18. You find a mistake in a number. Everybody has used it already. What do you do?

> **The idea:** Say it early, say how much, and say who must do something now.

Rohan reads the question aloud. He wrote it himself, last night. Then he looks at the envelope on the counter, and becomes quiet.

For the bank's page, he used `SUMX` with a measure inside. He knew that it can be slow. But with 377 rows, he thought, that doesn't matter.

**A good answer:** "First I make sure that it's really wrong, and how wrong. For example: 14,700 too high, only in November. Then I tell the people who have used it, before I've repaired everything. I say three things: which number, how big the mistake is, and what they should stop doing until I'm back. Then I repair the cause, and compare the new number with one from another place, like the cash book. At the end, I check whether I've used the same formula anywhere else. I don't look for the person who did it. Often, it's me."

**Weak answer:** "I repair it quietly. Perhaps nobody has noticed." (If they find it later, they won't believe your other numbers, either.)

**Interviewer follow-up:** *And if your boss says: leave it, it's only five percent?*

**Answer:** "Then I'd ask who decides something with this number. For our own small chart, we can perhaps repair it tomorrow. If it's in a letter, the person who gets it must know. I'd offer to write the correction myself."

> **Rohan:** "Would you excuse me for two minutes?"

It's five to twelve. He takes the envelope and the laptop, and runs to the printer in the back room.

## When the other side is wrong

Radha did something difficult. She disagreed with the person who decides about her job. Look at how she did it:

1. **She asked first.** "Does each sale have its own number?" Perhaps she had missed something. A question leaves room for that.
2. **She gave a small example.** Two tickets, the same bus. Everybody can see it, and nobody has to feel stupid.
3. **She said how sure she was.** "I *think* it's too high." It wasn't a fight. It was something that they could try.

And then she let him type. She didn't say a word when the number came.

What should you not do? Don't say yes to an answer that you think is wrong. The interviewer may have written a wrong answer on purpose, to see what you do. Or perhaps they really don't know it. Then you've shown how you'd work with a colleague.

> **Limit:** say it once, with your example. If the other person doesn't want to try it, go on with the next question. You can look it up in the evening. Perhaps you were wrong. Then a short, friendly message is a very good last impression.

There was also a question that Radha couldn't answer at first. At Q15, she didn't know how to write *or*. So she said: "I don't know the sign. But I can calculate it: both sums, minus the ones that are in both." How to say "I don't know" well is explained [on the SQL page](#sql-interview-tier1/h-when-you-don-t-know-the-answer).

## Rapid-fire round

You know most of these from the chapters. Cover the right column with your hand, and answer each one in one short sentence. But be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| Report or semantic model? | The model has tables, lines and measures. The report shows them |
| Fact or dimension? | Numbers come from facts, words from dimensions |
| Import means? | A copy in the model. It's as old as the last refresh |
| Append or merge? | Append gives more rows. Merge gives more columns, and more rows only if a key is there twice |
| *Replace Values* or a list of spellings? | The list. A new spelling shows itself as an empty name |
| Solid or dotted line? | Solid works by itself. Dotted waits for `USERELATIONSHIP` |
| Which way does a filter travel? | From the one side to the many side |
| Two dates, and people filter by both? | Two calendars, both with a solid line |
| Column or measure for a slicer? | A column. It needs a fixed value for each row |
| `DIVIDE` or `/`? | `DIVIDE`, if the lower number can be zero or empty |
| Why isn't the total the sum of the rows? | It's a cell of its own. The formula runs again |
| What does `CALCULATE` do? | It changes the filters for one calculation |
| Percent of everything? | `REMOVEFILTERS` below the line |
| Percent of what I've chosen? | `ALLSELECTED` below the line |
| `SUM` or `SUMX`? | `SUM` for one column. `SUMX` for a small formula in each row |
| `RANKX` gives 1 for everybody? | The list has only one member. Give it all of them |

## Key takeaways

At five past twelve, Rohan is back at the counter. The old envelope lies in the bin, in four pieces. In the new one, November has 54,700 rupees. Beside the cash box, there's a yellow slip for Ashok: *The first letter was wrong. Radha found it.*

> **Kavya:** "I can't take it to the bus. I've got a customer."

Radha is already in her coat. Her bus is the same bus. She holds out her hand, and puts the letter into her notebook, between the two tickets.

> **Radha:** "I'm going there anyway."

When the door is closed, Rohan takes off the tie. He turns to the window.

> **Rohan:** "My slip was wrong. And you saw it, didn't you?"
>
> **Nisha:** "I'm not here."

She turns a page. Only now does Rohan see that the newspaper is upside down.

- Ask what one row is, which filters are on it, what the formula does, and how you check it.
- Count the rows before and after each merge.
- An empty name is a message. Don't hide it.
- A column is worked out at the refresh. A measure is worked out for each cell.
- When people say "and", ask with an example.
- Inside `SUMX`, read the value from the row. A measure there can count the same rows twice.
- If a number is wrong, say it before the bus leaves.

There's one more letter on Nisha's table. Tomorrow at ten, somebody called Sonu is coming. In his letter, there's only one sentence: "I know everything about Power BI."

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. Then take the next three.
- Do it with your hands: [the line that's missing](#labs/lab-pbi-first-visuals), [percent of what?](#labs/lab-pbi-percent-of-what) and [add up row by row](#labs/lab-pbi-row-by-row).
- Go on with [part 2](#pbi-interview-tier2): time, pages, refresh, sharing and speed. Sonu has an answer for everything.
- One hour before the interview, read only the headings of [the cheat sheet](#pbi-cheatsheet), and say aloud what you'd answer.
- Which chapter felt weak? Read its *Messages and silent mistakes* once more. Many interview questions come from there.
- Many Power BI jobs also ask for SQL: [queries, joins, groups and windows](#sql-interview-tier1).

## Sources

- Microsoft Learn: [Star schema and Power BI](https://learn.microsoft.com/en-us/power-bi/guidance/star-schema)
- Microsoft Learn: [Sort one column by another](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-sort-by-column)
- Microsoft Learn: [Merge queries](https://learn.microsoft.com/en-us/power-query/merge-queries-overview)
- Microsoft Learn: [Working with duplicate values](https://learn.microsoft.com/en-us/power-query/working-with-duplicates)
- Microsoft Learn: [Model relationships](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-relationships-understand)
- Microsoft Learn: [Avoid converting BLANKs to values](https://learn.microsoft.com/en-us/dax/best-practices/dax-avoid-converting-blank)
- Microsoft Learn: [CALCULATE](https://learn.microsoft.com/en-us/dax/calculate-function-dax)
- Microsoft Learn: [SUMX](https://learn.microsoft.com/en-us/dax/sumx-function-dax)
- Microsoft Learn: [AVERAGEX](https://learn.microsoft.com/en-us/dax/averagex-function-dax)
