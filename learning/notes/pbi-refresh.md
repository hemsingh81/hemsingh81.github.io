---
title: Ch 9 · The page that looked perfect
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Let a page fetch its own numbers every night, and let it say when they're old. Learn what a refresh is, when you need a gateway, how to plan the timetable, who gets the bad news, and when to choose Import, DirectQuery or something between them. Told with a train, a wedding, and one word that somebody changed in the evening.
---

A broken page is easy to find. An old page isn't, because it looks perfect. After this page, you'll know how to bring new numbers onto a page every night, also when you're on a train. And you'll build a page that says by itself: "Don't trust me today."

## Learning objectives

After reading this page, you'll be able to:

- Explain why a page can be right and old at the same time.
- Say what a data refresh does, and what the button in the browser does.
- Decide if you need a gateway, and which one.
- Plan the time of a refresh, and choose who hears about a failure.
- Write a measure that warns people about old numbers.
- Choose between Import, DirectQuery, Dual and Direct Lake.
- Explain incremental refresh, and its two traps.

## In short

With **Import**, the page doesn't show your file. It shows a copy of it. The copy is as old as the last refresh.

1. **A refresh fetches a new copy.** The button in your browser doesn't do that.
2. **The website must reach the source, also at night.** If the file is on your laptop, it needs a gateway, and the laptop must be on.
3. **Choose the time by the last person who types**, and not by the clock on the wall.
4. **A failed refresh changes nothing on the page.** That's the dangerous part.
5. **So the page must know its own age**, and say it in large letters.
6. **DirectQuery has no copy.** It asks the source at each click. Take it only if a night is too long to wait.

## Words you need

| Word | Simple meaning |
|---|---|
| Source | The place where the data really lives: a file or a database |
| Import | The model keeps its own copy of the data |
| Data refresh | Throw the old copy away, and fetch a new one |
| Scheduled refresh | A refresh by a timetable |
| Gateway | A program that lets the website reach data inside your company |
| Credentials | The name and the password for the source |
| DirectQuery | No copy: each visual asks the source |
| Storage mode | The setting of a table that says: copy, or ask |
| Partition | One piece of a table, for example one month |

## Wednesday, nine o'clock: Nisha wants to practise

It's Wednesday, 16 December, in the shop at Old Market. Rohan yawns for the third time.

Every evening at ten, he opens Power BI Desktop at his kitchen table. He fetches the new numbers, and he brings the page to the website again. It takes five minutes. Tomorrow evening, he can't do it. He'll be on a train to his cousin's wedding, without a computer.

> **Nisha:** "At my school, the bell rang once a year, and all the children had to go out of the house. There was never a fire. We only practised. Tonight, we practise your wedding."
>
> **Rohan:** "What do I have to do?"
>
> **Nisha:** "Nothing. That's the point. Sleep!"

Sunita hears it, and she wants to play, too. So Nisha gives her a task. "Tomorrow at seven, something on your page will be wrong. Find it."

## Thursday, seven o'clock: the page looks perfect

Thursday, 17 December. Sunita stands in her kitchen, and this time she takes her glasses. She looks at every number, and she looks twice. The bars are straight. The colours are right. The title says: *Phone Lake Road first.*

She finds nothing. So she does what the page says. She phones Geeta.

> **Geeta:** "Madam, please, not now! There are eleven people in front of me."
>
> **Sunita:** "Eleven? But my page says that you've got a problem."
>
> **Geeta:** "Then come here, and tell it to them!"

At half past eight, Sunita puts her phone on the counter in Old Market. "I give up. Every number is in the right place."

Rohan points at the small grey line under the title. *Data until 15 December, compared with the same days last year.* And today is the 17th. Nobody has loaded Wednesday.

Here's what the page said, and what was true, for December until the evening before:

| Shop | On the page | In truth |
|---|---|---|
| Lake Road | -500 | 600 |
| Station | 550 | 1,200 |
| Old Market | 6,900 | 6,250 |
| **The title** | Phone Lake Road first | All shops are at least as good as last year |

Since Tuesday, people can walk over the new bridge again. Many of them had waited for days, and on Wednesday they all came at once.

> **Nisha:** "If the page had been broken, you'd have seen it in one second. But it was only old."

## The page shows a copy

Why does this happen? In chapter 1, Rohan chose **Import**. That means: the model makes its own copy of the data. The page asks this copy, and never the Excel file.

```mermaid
flowchart TD
  A["Cash book in Excel"] -->|"Tuesday at ten"| B["Copy on the website"]
  B -->|"Thursday at seven"| C["Phone in the kitchen"]
```

The copy has big advantages. It lies in memory, pressed together very tightly, so the page answers in a moment. And the Excel file can be closed, or somebody can work in it.

It has one disadvantage. The copy doesn't know what happens after it's made. Rohan types a new sale into the file, and the page knows nothing about it.

> **Rule:** With Import, two times are important for each page. When did the copy come? And until which day do its numbers go?

## Three things are called refresh

> **Sunita:** "But I pressed the round arrow! Three times!"

She did. In the browser, and also in the app, there's an arrow that means *refresh*. It only draws the page again, from the same old copy. So one word has three meanings:

| What's refreshed | What it does | How it starts |
|---|---|---|
| The visuals | They ask the copy again | The arrow in the browser, or a click |
| The data | A new copy comes from the source | By hand, or by a timetable |
| The structure | The model learns about new or changed columns | In Power BI Desktop, and then you publish again |

In Power BI Desktop, you can choose. Click with the right mouse button on a table, and then on **Refresh**:

![A menu with Refresh, and a second menu beside it with Schema and data, Schema, and Data](shots/pbi-refresh-menu.webp)

- **Schema and data**: first the structure, then the rows.
- **Schema**: only the structure, for example a new column.
- **Data**: only the rows.
- **Refresh**: this opens the small menu on the left.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/12-create-power-bi-dashboard_image47.png">source</a>, 2025. The program changes over time.</p>

The website is stricter. A refresh there only fetches the rows. It doesn't learn a new structure. Keep that in mind until Friday night. It'll be important at two o'clock.

## Can the website reach your file?

At ten in the morning, Rohan starts to build. On the website, he opens the settings of the semantic model. He wants to turn on the timetable. But first, the website has a question: how do I get to your file?

It's a good question. The cash book is on Rohan's laptop. In the evening, the shops send him their sales, and he types them in. The website runs far away, in a data centre. It can't look into his laptop. And that's good, because nobody else should be able to do it either.

So Rohan installs a small program on his laptop. It's called an **on-premises data gateway**. *On-premises* means: in your own house. The program makes a connection from the inside to the outside, and the website can use it as a bridge. He presses *Refresh now*. It works!

> **Rohan:** "Ready! And it's only half past ten."

Nisha doesn't say a word. She closes the lid of his laptop.

> **Nisha:** "It's night now, and you're on the train. Try it again."

He takes her laptop, and he presses *Refresh now* once more. This time, there's an error. The bridge is still there. But the laptop at its end is asleep.

> **Rule:** A refresh needs the source, the way to it, and the password. All three must work at two o'clock at night.

## Which way to the data?

Ask one thing: where does the file live?

```mermaid
flowchart TD
  Q["Where does the file live?"] --> A["In the cloud"]
  Q --> B["On your own laptop"]
  Q --> C["On a server at work"]
  A --> D["No gateway"]
  B --> E["Personal gateway"]
  C --> F["Standard gateway"]
```

There are two kinds of this bridge, and one way without it:

| | No gateway | Personal gateway | Standard gateway |
|---|---|---|---|
| Where the data is | In the cloud, for example in SharePoint or OneDrive for work | On your computer, or where only you can reach it | On servers inside the company |
| Which computer must be on | None of yours | Yours, and you must be signed in | A server that never sleeps |
| Who can use it | Everybody with a right to the source | Only you | Many people, with rights |
| Import by a timetable | Yes | Yes | Yes |
| DirectQuery | If the source can do it | No | Yes |

> **The fact that decides:** which computer is awake at two o'clock at night? If the answer is "my laptop", you don't have a plan yet.

Microsoft also recommends the standard gateway for companies, and the personal one only if you work alone.

Silai Ghar has no server for its files. So Rohan moves the cash book into the shared folder of the company in **SharePoint**. That's Microsoft's place for shared files at work. It isn't his own folder, because one day he may work somewhere else. And now the shops can type their rows themselves.

In Excel, he copies the path of the file: **File > Info > Copy path**. If it ends with `?web=1`, he deletes this end. In Power BI Desktop, *Web* is now the way to the file, and he signs in with his account at work.

Then he publishes the page again. On the website, he signs in to the file once more, in the settings of the semantic model. Only now does he delete the gateway.

One small thing is easy to miss. In *Transform data*, each table has a query. That's the list of steps from chapter 2. The first step is called *Source*, and it says where the file is. As long as a single query still says `C:\Users\Rohan\Desktop`, the website looks for his laptop.

## What's the right time?

Now the timetable opens. On the website, it's in the menu of the semantic model: **Refresh > Schedule refresh**. Rohan wants to write 20:00. Then he can still look at it before he goes to bed.

> **Kavya:** "Pankaj closes at nine. Sometimes he only types his sales at half past nine."

At eight in the evening, the copy would come, and everything would look fine. But the sales of Station would be missing, only for the last day. That's worse than a whole day too late, because nobody would see it.

So he looks for the time between two people. The last one types at half past nine in the evening. The first one reads at seven in the morning. He takes 2:00, and 5:00 as a second chance.

There are some limits, and they depend on the plan that your company pays for. A **workspace** is a shared folder on the website for pages and models:

| What | In a workspace with Power BI Pro | With Premium per user, Premium or Fabric |
|---|---|---|
| Refreshes by timetable | Up to 8 each day | Up to 48 each day |
| Longest time for one refresh | 2 hours | 5 hours |

- **The time isn't exact.** Power BI tries to start within 15 minutes. It can be up to an hour late. So 6:30 is too late for seven o'clock.
- **Choose the time zone.** It's in the same window. If it's wrong, two o'clock at night can be the middle of the day.
- **Refresh now** doesn't count as one of the eight.

> **Rule:** The refresh comes after the last person who types, and long before the first person who reads.

## Who gets the bad news?

At noon, Nisha asks the next question. "If it fails tonight, who hears about it?"

Power BI sends an email. And it sends it to the owner of the semantic model. That's Rohan. He'll sit in a train, in a tunnel, with a box of sweets on his knees.

In the settings of the timetable, there's a field for more people: **Email these contacts when the refresh fails**. Rohan adds Nisha. She may also change things in this workspace, so she can press *Refresh now* for him. Then he looks around the shop.

> **Rohan:** "Who's awake before six?"
>
> **Kavya:** "I am. The milk comes at half past five."

So Kavya's name goes into the field. Both need an account in the company. And only a refresh from the timetable sends this email. If you press *Refresh now*, you must look at the result yourself.

A timetable can also stop by itself:

- **After four failures in a row**, Power BI turns the timetable off.
- **After two months without a reader**, it stops the timetable, too. One visit to a report is enough to prevent that.
- **When a password changes**, the old one is still in the settings. Then the refresh fails, and Power BI may turn the timetable off at once.

In the settings, you also find the **Refresh history**. It lists each refresh with its time and its result. Look at it once a week.

## A page that knows its age

> **Sunita:** "I don't read small grey lines. Not before my tea."

She's right. The date was on the page, and it didn't help. So if the numbers are old, the *title* must say it. For that, the page must know which day it should have.

At seven in the morning, that's yesterday. Only on Monday, it's Saturday, because the shops are closed on Sunday:

```dax
Expected day =
VAR HomeTime = UTCNOW() + TIME(5, 30, 0)
VAR Yesterday =
    DATE(YEAR(HomeTime), MONTH(HomeTime), DAY(HomeTime)) - 1
RETURN
    IF(WEEKDAY(Yesterday) = 1, Yesterday - 1, Yesterday)
```

`UTCNOW` gives the world time. The clock in India is five and a half hours ahead of it, so he adds them. Why not simply `TODAY`? On the website, `TODAY` follows the world time, too. At four in the morning in India, it still says yesterday.

`WEEKDAY` gives a number for the day of the week, and 1 is Sunday.

Then the title from chapter 8 gets a new beginning:

```dax
Title of the day =
VAR LastDay = MAX('Cash book'[day])
RETURN
    IF(
        LastDay < [Expected day],
        "Old numbers! The last day is " & FORMAT(LastDay, "dddd, d MMMM"),
        IF(
            MINX('Shop names', [Difference]) < 0,
            "Phone " & [Shop to phone] & " first",
            "All shops are at least as good as last year"
        )
    )
```

Now an old page can't give advice any more. It says that it's old, and nothing else.

One thing here is very important. The alarm is a **measure**, and not a calculated column. You know the difference from chapter 4. A column is worked out when the data is refreshed. So if the refresh fails, the column stands still as well. It would say forever: "All is fresh." A measure is worked out when somebody opens the page.

> **Rule:** An alarm for old data must never be a part of the old data.

## A zero is news, too

There's still a hole in the plan. For Tuesday, the cash book has no row for Station. Was it a quiet day? Or did Pankaj only forget to type?

You can't know it. An empty place looks the same in both cases. So the three shops get a new rule: every evening, each shop types one row, also when it sold nothing. Then it's a row with a 0.

- **A zero** means: we sold nothing.
- **No row** means: nobody has told us yet.

Now the page can count the shops of the last day:

```dax
Shops on the last day =
VAR LastDay = MAX('Cash book'[day])
RETURN
    CALCULATE(
        DISTINCTCOUNT('Cash book'[shop]),
        'Cash book'[day] = LastDay
    )
```

He puts it into the subtitle:

```dax
Days on the page =
"Data until " & FORMAT(MAX('Cash book'[day]), "dddd, d MMMM")
    & ", from " & [Shops on the last day]
    & " of " & COUNTROWS('Shop names')
    & " shops, compared with last year"
```

Now it says: *Data until Wednesday, 16 December, from 3 of 3 shops, compared with last year*. If it says *2 of 3*, somebody is still missing.

At two in the afternoon, Rohan publishes the page again, and he tries *Refresh now*. Everything is ready. Then Ashok comes in, with a question that changes the whole plan.

## Why not ask the database at each click?

> **Ashok:** "Why do you copy anything at all? Neha has built us a database. Let the page ask it directly. Then nothing is ever old."

That's possible, and it has a name: **DirectQuery**. The model keeps no rows. It only knows the tables, the columns and the lines between them. When somebody opens the page, each visual sends a query to the database. After each click on a filter, they all ask again.

It sounds perfect. So Nisha takes a pencil. "Imagine that eight people use such a page every morning," she says, and she counts:

| | Number |
|---|---|
| People who look at the page | 8 |
| Visuals on Ashok's page | 6 |
| Clicks of each person | 10 |
| Queries to the database | 8 × 6 × 10 = **480** |

That's an example, and Power BI keeps some answers for a short time. But you see the idea. With Import, a refresh asks once each night, and all the clicks ask the copy.

> **Nisha:** "At nine in the morning, the same database takes the orders from three shops. Shall it answer 480 more questions at the same time?"

With DirectQuery, the page is only as fast as the source. If the source is slow or switched off, the page is, too. And not every source can do it. An Excel file can't. A database like PostgreSQL can.

Then Nisha asks the question that decides:

> **Nisha:** "Sunita, when do you use the numbers?"
>
> **Sunita:** "At seven. Once."
>
> **Nisha:** "Then a copy from two o'clock is fresh enough."

> **The fact that decides:** how old may a number be when somebody uses it? If it's one night, take Import. If it's one minute, think about DirectQuery.

Microsoft says the same: take Import, unless you've got a clear reason against it.

## The storage modes side by side

The setting is called **storage mode**, and each table has its own. In the *Model view*, click on a table. In the pane *Properties*, open **Advanced**. There it is.

| Mode | Where the rows are | Good for | Its price |
|---|---|---|---|
| Import | A copy in the model | Nearly everything | It's as old as the last refresh |
| DirectQuery | Only in the source | Numbers that change every minute, or far too many rows | Slower pages, and more work for the source |
| Dual | Both: a copy, and it can also ask | Small tables like shops and calendar, beside a big DirectQuery table | The copy still needs a refresh |
| Direct Lake | In OneLake, the storage of Microsoft Fabric | Very big tables that already live in Fabric | You need Fabric |

A model with more than one mode is called a **composite model**. A typical one is a star. The huge table in the middle asks the source, and the small tables around it are *Dual*. If a slicer only needs the names of the shops, they come from the copy. If a query needs sales by shop, the source can do both in one step.

```mermaid
flowchart TD
  Q["How old may the number be?"] --> A["One night"]
  Q --> B["One minute"]
  Q --> C["Some tables this, some that"]
  A --> D["Import"]
  B --> E["DirectQuery"]
  C --> F["Composite model"]
```

And be careful with this switch: you can change a table from DirectQuery to Import. In Power BI Desktop, you usually can't change it back. So save a copy of the file before you try it.

## Only the last days: incremental refresh

> **Ashok:** "One more thing. Every night, you load two years again. Has something changed in March?"

No, it hasn't. The cash book has 622 rows on Thursday night, and that takes seconds. So here, it isn't important. But imagine a railway with a hundred million tickets. Nobody can load all of them every night.

For this, there's **incremental refresh**. You cut the big table into pieces by time, for example into months. Such a piece is called a **partition**. Each night, only the newest pieces are loaded again. The old ones stay as they are. If Silai Ghar loaded only the last ten days, it would be 16 rows, and not 622.

In Power Query, you create two parameters. A parameter is a value with a name, and you can use it in the steps. Both have the type *Date/Time*, and their names must be exactly `RangeStart` and `RangeEnd`. Then you filter the table with them. For the railway, with a column `sold_at` for date and time, it looks like this:

```powerquery
= Table.SelectRows(Source,
    each [sold_at] >= RangeStart and [sold_at] < RangeEnd)
```

After that, you open the menu of the table, and choose **Incremental refresh**. You say how many years to keep, and how many days to refresh. The website does the rest. It works with Power BI Pro, too.

It has two traps, and both are silent.

**The day that's counted twice.** Look at the two signs in the filter: `>=` and `<`. Only one of them has the *equal* sign. Imagine that both had it, and you cut our cash book of 2026 into months. It has only days, and no times, so each sale counts as a sale at midnight. A sale from 1 December would be in the piece for November *and* in the piece for December. In our cash book, that happens to ten rows. The income of the year grows from 333,200 to 345,400, and no message appears.

**The correction that never arrives.** Imagine that Ashok repairs a wrong number from 3 November. The refresh only looks at the last ten days. So the page keeps the wrong number. There are two ways out. Somebody loads everything again, on purpose. With Premium, one old month is enough. Or nobody ever changes an old row, and a correction is a *new* row with the date of today. Accountants like the second way, because then everybody can see what happened.

> **Rule:** Take incremental refresh when a full refresh takes too long. It isn't better, it's only shorter.

## Friday, two o'clock at night

On Thursday, at twenty to seven in the evening, Rohan's train leaves. He runs past Pankaj's shop with his bag. He sees people at the counter, and he hears loud voices. But the train doesn't wait.

At nine, Kavya sits at her desk in Old Market. Her row for today is ready. She looks at the top of the sheet. *day, shop, amount.* Amount of what? Of dresses? Kavya likes tidy things. She writes a better word: *rupees*. She's content, and she goes home.

At two o'clock at night, the website opens the cash book. It looks for the column `amount`. There isn't one.

It tries a few more times. Then it gives up, and it sends an email to three people. One of them sleeps in a train. Two of them sleep at home. At five, the second refresh fails, too, and a second email goes out.

At half past five, the milk comes. Kavya stands in the kitchen, and she looks at her phone:

> **Email:** "Refresh failed. The column 'amount' of the table wasn't found."

She reads the word *amount*, and she sits down. She opens the page. For the first time, the title looks different: *Old numbers! The last day is Wednesday, 16 December.*

> **Kavya:** "That was me."

She opens the cash book on her phone, and she writes `amount` over the column again. Then she phones Nisha, again and again. At half past six, Nisha sits on her bed with her laptop. She presses **Refresh now**. A small circle turns, and turns. At 6:31, it's done.

At seven, Sunita takes out her phone. *Phone Station first.*

## The calm sentence was the dangerous one

What had happened at Station? On Thursday evening, a family came to fetch two dresses for a wedding on Saturday. They weren't ready. His old machine had stood still since noon. The family was angry, and Pankaj gave them their money back. He typed it honestly: -1,900.

Now look at three pages for the same Friday morning. The only difference is the time of the copy. This is the old title, without the alarm:

| The copy is from | Last day on the page | Station | The title says |
|---|---|---|---|
| Thursday, 14:00 | 16 December | 1,200 | All shops are at least as good as last year |
| Thursday, 20:00 | 17 December | 1,200 | All shops are at least as good as last year |
| Friday, 6:31 | 17 December | -700 | Phone Station first |

The first row is what a failed refresh leaves behind. The second row is Rohan's first plan, before Pankaj had typed. In both, Sunita would have read a calm sentence, and she'd have drunk her tea.

Instead, she phones Pankaj at one minute past seven.

> **Sunita:** "What happened yesterday?"
>
> **Pankaj:** "Two dresses weren't ready. I gave the money back. But the family still needs them, for tomorrow!"
>
> **Sunita:** "And how long do you need?"
>
> **Pankaj:** "With this machine? Until summer."
>
> **Sunita:** "Then take the cloth, and get on the next train to Lake Road. Geeta has three machines. And now she's got a bridge."

## The same in SQL

A refresh isn't magic. For the last ten days, you can write it with two commands. Here, `page_copy` is a table with the same columns as `cash_book`:

```sql
BEGIN;

DELETE FROM page_copy
WHERE day >= DATE '2026-12-08'
  AND day <  DATE '2026-12-18';

INSERT INTO page_copy
SELECT * FROM cash_book
WHERE day >= DATE '2026-12-08'
  AND day <  DATE '2026-12-18';

COMMIT;
```

First, throw the last ten days away. Then fetch them again. `BEGIN` and `COMMIT` hold the two together. If the second command fails, the first one is taken back, too. So the page never shows a hole. It keeps the old copy.

And that's just what you saw on Friday night. A failed refresh breaks nothing, and so it also shows nothing.

## Try it with the same tables

Here are two files. They're the same cash book on two evenings: [silai-ghar-wednesday.xlsx](files/silai-ghar-wednesday.xlsx) with 619 rows, and [silai-ghar-thursday.xlsx](files/silai-ghar-thursday.xlsx) with 622 rows. Both have the sheets *Cash book*, *Calendar* and *Shop names*.

1. Make a new folder. Copy the Wednesday file into it, and call the copy `cash-book.xlsx`.
2. Open the page that you built in [chapter 8](#pbi-page). Under **Home**, click on the small arrow of *Transform data*, and choose **Data source settings > Change Source**. Take `cash-book.xlsx`, and close the window. If a yellow bar appears, choose *Apply changes*. If you don't have this page any more, build it again with the steps of chapter 8, from the new file.
3. The card should show 28,650, and the title says: *All shops are at least as good as last year*.
4. Now the evening of Thursday comes. Copy the Thursday file into the same folder, and call it `cash-book.xlsx`, too. Let it replace the old one. Look at the page. Nothing has changed!
5. Choose **Home > Refresh**. The card shows 28,850, and the title says: *Phone Station first*.
6. Create the measures *Expected day* and *Shops on the last day*, and change *Title of the day* and *Days on the page*. Now the title says *Old numbers!*, because your real calendar is later than 17 December 2026.
7. For the test, stop the clock. In *Expected day*, replace the line that begins with `VAR HomeTime` by this one:

```dax
VAR HomeTime = DATE(2026, 12, 18) + TIME(7, 0, 0)
```

8. The title says *Phone Station first* again. Take the Wednesday file once more as `cash-book.xlsx`, and refresh. Now it warns you: *Old numbers! The last day is Wednesday, 16 December*.
9. Now do what Kavya did. Open `cash-book.xlsx` in Excel, and write *rupees* in the place of *amount*. Save it, close it, and refresh. Read the message. Close it, and look at the page. It still has all its old numbers.
10. Write *amount* again, and refresh. Then put the line with `UTCNOW` back into *Expected day*.

For the timetable on the website, you need an account at work or at school. You don't need it for these ten steps.

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| "The column 'amount' of the table wasn't found" | Somebody changed the name of a column | Give it the old name again. Or change the step in Power Query, and publish |
| The gateway is offline | The computer is off, or nobody is signed in | Move the file to the cloud, or use a server |
| An error about credentials | The password has changed | Type the new one in the settings of the semantic model |
| The timetable is off, and nobody did it | Four failures in a row, or two months without a reader | Repair the cause, then turn it on again |
| You press the arrow, and the numbers stay old | It only draws the visuals again | Refresh the data |
| The refresh is green, but the last day is too low | The source was old, or not complete | Refresh later, and count the shops |
| The total is too high after incremental refresh | Both signs in the filter have *equal* | Use `>=` for the start, and `<` for the end |

The last three give no message at all.

## Production checklist: before you go on a journey

- [ ] No source is on my own laptop.
- [ ] I've opened the first step of each query, and I've seen where the file is.
- [ ] The refresh runs after the last person types, and long before the first one reads.
- [ ] The time zone is right.
- [ ] At least one more person gets the email, and is awake at that time.
- [ ] This person knows what to do.
- [ ] The title warns people if the numbers are old, and it does that with a measure.
- [ ] A quiet day has a row with a 0.
- [ ] The people who type into the file know which words they mustn't change.
- [ ] We've practised it once, while I was still there.

## Interview corner

These questions show if somebody has kept a report alive for longer than one day.

**1. What's the difference between Import and DirectQuery?**

<details><summary>Show answer</summary>

With Import, the model keeps a copy of the rows. It's fast, and it's as old as the last refresh. With DirectQuery, the model keeps no rows. Each visual sends a query to the source, so the numbers are new, but the page is only as fast as the source. I begin with Import. I ask how old a number may be when somebody uses it. Only if a night or a few hours are too long, I think about DirectQuery.

</details>

**2. When do you need a gateway?**

<details><summary>Show answer</summary>

When the website can't reach the source directly, for example a server inside the company, or a file on a computer. For a source in the cloud, I normally don't need one. In a company, I take the standard gateway on a server that's always on. The personal one only works for one person, and only for Import.

</details>

**3. A manager says: "The report is wrong." You find out that the refresh has failed for three days. What do you change?**

<details><summary>Show answer</summary>

First I repair the cause, and I load the data. Then I ask why nobody noticed. I add more people to the failure email. I put the last day of the data into the title, with a measure that warns when it's too old. And I look at the refresh history every week.

</details>

**4. What's incremental refresh, and what can go wrong?**

<details><summary>Show answer</summary>

The table is cut into pieces by time, and only the newest pieces are loaded again. I need the parameters RangeStart and RangeEnd. Two things go wrong silently. If both borders include the *equal* sign, rows on the border are counted twice. And a correction in an old period never arrives, because this period isn't loaded any more.

</details>

## Check your understanding

**1. The refresh failed last night. What does the page show in the morning?**

<details><summary>Show answer</summary>

The old copy, without any sign of a problem. That's why the page needs its own warning.

</details>

**2. Why must the warning be a measure, and not a calculated column?**

<details><summary>Show answer</summary>

A calculated column is worked out during the refresh. If the refresh fails, the column stays old, too. A measure is worked out when somebody opens the page.

</details>

**3. The shops type until 22:30, and the first reader comes at 6:00. Which time do you choose: 22:00, 1:00 or 5:30?**

<details><summary>Show answer</summary>

1:00. At 22:00, some rows are still missing. At 5:30, there isn't enough time, because the start can be up to an hour late. A second refresh at 4:00 is a good idea.

</details>

**4. The last day on the page is yesterday, but the subtitle says "from 2 of 3 shops". May you trust the total?**

<details><summary>Show answer</summary>

No. One shop hasn't typed its row yet. The date is new, but the day isn't complete.

</details>

## Key takeaways

On Friday at eight, Rohan stands on a platform, far away from everything. Someone puts a flower on his jacket. Then his phone has a signal again. *Refresh failed*, says the first message, and he stops smiling. *Refresh failed*, says the second one. He looks around. Where's a computer? Who has a computer here?

Then he reads the last message. It's from Sunita.

> **Sunita:** "The page is right. The dresses are at Lake Road. Nobody needed you today. Dance!"

He reads it twice. It's the nicest thing that anybody has said about his work. And it hurts a little.

At noon, two dresses leave the shop at Lake Road. The family pays again, and the bride's sister leaves a box of sweets for the man with the bad machine.

- With Import, the page shows a copy. It's as old as the last refresh.
- A failed refresh leaves the old copy, and the page looks perfect.
- No source belongs on a laptop that sleeps at night.
- The right time lies between the last person who types and the first who reads.
- The bad news must go to somebody who's awake.
- The warning about old data is a measure, and never a column.
- Ask how old a number may be. Then choose the storage mode.
- Practise the bad night while everybody is still there.

On Friday evening, Geeta phones Sunita. She's heard about the page, and she wants it on her phone, too. "But only my shop, please. And I don't want Pankaj to look into my till!" Pankaj asks for the same, in other words. One page, three people, and each may see something different. That's a job for chapter 10.

## Next steps

- Go on with the question who may see what: [Ch 10 · Not into my till](#pbi-sharing).
- Practise now, in the browser: [Only the last seven days](#labs/lab-pbi-last-seven-days). Three huts in the mountains report their guests, and some of them report late.
- Read again why the title says the answer: [Ch 8 · Before the tea is ready](#pbi-page).
- See again when a column is worked out, and when a measure: [Ch 4 · Forty dresses at the average price](#pbi-measures).

## Sources

- Microsoft Learn: [Data refresh in Power BI](https://learn.microsoft.com/en-us/power-bi/connect-data/refresh-data)
- Microsoft Learn: [Configure scheduled refresh](https://learn.microsoft.com/en-us/power-bi/connect-data/refresh-scheduled-refresh)
- Microsoft Learn: [Troubleshoot refresh scenarios](https://learn.microsoft.com/en-us/power-bi/connect-data/refresh-troubleshooting-refresh-scenarios)
- Microsoft Learn: [On-premises data gateway](https://learn.microsoft.com/en-us/power-bi/connect-data/service-gateway-onprem)
- Microsoft Learn: [Personal gateway](https://learn.microsoft.com/en-us/power-bi/connect-data/service-gateway-personal-mode)
- Microsoft Learn: [Links to files in OneDrive for work](https://learn.microsoft.com/en-us/power-bi/connect-data/desktop-use-onedrive-business-links)
- Microsoft Learn: [DirectQuery in Power BI](https://learn.microsoft.com/en-us/power-bi/connect-data/desktop-directquery-about)
- Microsoft Learn: [Semantic model modes](https://learn.microsoft.com/en-us/power-bi/connect-data/service-dataset-modes-understand)
- Microsoft Learn: [Storage mode](https://learn.microsoft.com/en-us/power-bi/transform-model/desktop-storage-mode)
- Microsoft Learn: [Direct Lake overview](https://learn.microsoft.com/en-us/fabric/fundamentals/direct-lake-overview)
- Microsoft Learn: [Incremental refresh](https://learn.microsoft.com/en-us/power-bi/connect-data/incremental-refresh-overview)
- Microsoft Learn: [Configure incremental refresh](https://learn.microsoft.com/en-us/power-bi/connect-data/incremental-refresh-configure)
- Microsoft Learn: [NOW function](https://learn.microsoft.com/en-us/dax/now-function-dax)
- Microsoft Learn: [WEEKDAY function](https://learn.microsoft.com/en-us/dax/weekday-function-dax)
- Microsoft Learning: [Course PL-300, lab 12](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
