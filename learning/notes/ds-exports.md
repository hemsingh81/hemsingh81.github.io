---
title: Ch 9 · Who's Radha?
track: Who May See What, from Zero
date: 2026-12-30
summary: Learn what travels with a chart, an Excel file, a report and a data lake. A friendly voice from the bank clicks on a green bar, a letter is missing in the alphabet, and one sentence on the telephone sounds a bit strange. The PostgreSQL commands and the Python program on the page ran for real.
---

You've locked the database. But people don't work in the database. They want a chart, an Excel file, a report or a folder in the lake. After this page, you know what comes with such a file, although nobody can see it. You can give away a number without the people behind it. And you know which locks count in Power BI and in a lake, and which ones stay behind.

## Learning objectives

After reading this page, you'll be able to:

- Say what's inside a file, and not only what you see on it.
- Look into an Office file before you send it.
- Find out what somebody really needs, and give them only that.
- Explain why the same export contains other rows for another person.
- Choose what readers of a Power BI report may take with them.
- Explain why the rights of a table don't count for its files in a lake.
- Describe how roles in OneLake work, and who isn't stopped by them.
- Decide which way fits which reader.

## In short

Rights live in a system. When data leaves the system, it leaves the rights behind.

So there are three questions for everything that goes out:

1. **What do you see on it?** Everybody checks that.
2. **What's behind it?** A copy of the table, a hidden column, a whole model. Hardly anybody checks that.
3. **What can somebody calculate from it?** A total and a price can tell more than you want.

The safest file is one in which the secret has never been. You can't lose what you haven't packed.

## Words you need

| Word | Simple meaning |
|---|---|
| Export | Data leaves its system as a file |
| Embedded file | A file that's inside another file, for example an Excel file in a letter |
| Semantic model | The tables and calculations behind a Power BI report |
| Underlying data | The single rows behind a number in a chart |
| Data lake | One large store for files of all kinds. Many programs read from it |
| OneLake | The data lake of Microsoft Fabric |
| Sensitivity label | A mark such as *Confidential* on a file. It can also encrypt the file |

## Monday, 16 November, 15:00: the tall green bar

> **The woman from the bank:** "Who's Radha? And why does she only pay half?"

Sunita has the telephone at her ear, and she doesn't say anything. Kavya is sitting opposite. She can't hear the question. She only sees Sunita's face.

> **Sunita:** "Which list is that, please?"
>
> **The woman from the bank:** "The one behind your picture. I wanted to know the exact number, so I clicked on *Edit data*. Now there's an Excel sheet with nine names."

Sunita does three things now, and they're the right ones. She doesn't explain anything about Radha. She asks the woman to close the letter, not to pass it on, and to delete it. And she asks who else at the bank has got it.

> **The woman from the bank:** "It came to me, and I haven't sent it to anybody," she says. "You'd better have a good look at it yourself. At all of it."

Then she hangs up. Sunita looks at the telephone for a moment. But there's no time to think now.

> **Kavya:** "It's a chart!" she says. "I checked it. You checked it. There are three bars!"

She opens the letter. Three bars, blue, green, orange. No names. Then she clicks on the green one, and on *Edit data*.

She becomes quite pale.

## A picture with a whole workbook behind it

Shweta comes at four. She isn't angry, she only asks how the chart got into the letter.

> **Kavya:** "Copy and paste. At first, I couldn't change the chart on my other computer. So I clicked on the small button and took *Embed Workbook*. Then it worked at once."

That's how many charts get into letters and slides. When you paste a chart from Excel into Word or PowerPoint, you've got several choices. The small button at the corner shows them. If you only press the two keys for pasting, Word normally links the chart:

| How you paste it | What travels with it | Good for |
|---|---|---|
| Embed the workbook | A copy of the **whole** workbook, with all its sheets | Colleagues who may see everything anyway |
| Link the data | The numbers of the chart, and the way to your file. The rest is only for people who can open it there | People in your own company |
| Picture | Only the picture | Everybody else |

Microsoft writes it clearly: with *Embed Workbook*, the chart keeps a copy of the whole workbook. Not only the three numbers. Also the second sheet, with the nine names.

It's the same with a slide, and it's similar with a pivot table. It normally carries its source rows with it, and all their columns, also those that the table doesn't show. Somebody double-clicks on a sum, and the single rows come out.

> **Kavya:** "So I didn't send three bars," she says slowly. "I sent a cupboard, and I painted three bars on the door."

> **Rule:** If somebody only has to look at it, send a picture or a PDF. Not the thing that made the picture. And cut a picture before you put it in, not afterwards. Otherwise, the rest can still be in the file.

## A, B, C, D, F

Now they're all looking at the second sheet. It's Sunita's own rent list, an Excel file on her computer. Her program fills it again each month. She gave it to Kavya on Sunday, for the chart. There's the number, the name, the house, the rent, and since when somebody has lived here.

> **Raju:** "Why is there no E?"

They all look at the top line. *A, B, C, D, F.*

> **Kavya:** "I didn't see that. I'd have asked you!"

Sunita has gone red. She didn't want anybody to read this column over her shoulder. So in September, she pushed it together with the mouse, until it was very narrow.

> **Shweta:** "How narrow?"
>
> **Sunita:** "Zero," she says.

Shweta takes the mouse and pulls it open. It's the column with the notes. In the row of Radha, there's one sentence: *Father's shop burnt down. Half the rent until it opens again. Please keep it to yourself.*

Asha pays half, too. But there's no note in her row. She told everybody herself, in October.

In the database, the notes have had their own lock since September. Not even Radha's own page shows them. In the file, it only needed a mouse. A hidden column is like a sock under the bed. The room looks tidy.

> **Shweta:** "And the rents? Kavya's role can't read those, either. This file was already wrong when it came to her desk."

At half past six, Sunita goes to the kitchen. Radha is taking a tray out of the oven.

> **Sunita:** "Radha, a file went to the bank today. It had your name in it, and your rent, and the reason. It was my file. I'm sorry."

Radha puts the tray down. She thinks for a long time.

> **Radha:** "If she's got the reason, too," she says, "why does she ask?"

Nobody has an answer to that. After that, Sunita goes to the other eight, one after the other.

## Look into the file before you send it

A modern Office file is really a ZIP file. There's a whole folder in it: the text, the pictures, and sometimes another file. So you can look for a name that mustn't be in it. This small program does that, and it also looks into files that are inside the file:

```python
import io, sys, zipfile

def look(data, path, words):
    with zipfile.ZipFile(io.BytesIO(data)) as box:
        for name in box.namelist():
            content = box.read(name)
            if name.endswith((".xlsx", ".docx", ".pptx")):
                print("A FILE IN THE FILE:", path + name)
                look(content, path + name + " > ", words)
            for word in words:
                if word.encode() in content:
                    print("FOUND", word, "in", path + name)

file, *words = sys.argv[1:]
look(open(file, "rb").read(), "", words)
```

Raju tries it on a letter that he has built in the same way as Kavya's:

```bash
python3 look_inside.py letter.docx Radha burnt
```

It answers with three lines. There's a file in the file. *Radha* is in there, and *burnt* is in there, too, although the column is hidden. (In a file from Excel, the place is usually called `sharedStrings.xml`. There, the texts of all the sheets are together.)

The program is simple. It finds a word only if it's written in exactly the same way. It doesn't read pictures, PDFs, old files such as `.xls`, or files with a password. If it finds something, that's sure. If it finds nothing, that isn't proof.

Office has a check of its own, too. It's called **Document Inspector**, and you find it under *File*, *Info*, *Check for Issues*. It looks for comments, names of authors, and hidden rows, columns and sheets. Use it on a copy, because it can remove things for ever. And check the workbook in Excel **before** you paste the chart. In Word, it doesn't look into the Excel file inside the letter.

> **Watch out!** Both checks are like a net under somebody who walks on a rope. It's good to have one. But it's better if you don't need it: make a file that never had the names in it.

## Tuesday: what does the bank really need?

On Tuesday morning, Kavya has already made a new file, without names. Shweta doesn't open it.

> **Shweta:** "What does the bank want to know?"
>
> **Kavya:** "How much rent comes in. And how many rooms are rented."
>
> **Shweta:** "And for that, you send three houses?"

Kavya calls the bank. The woman from yesterday is out, and a colleague answers. It takes two minutes, and then she knows it: the bank needs two numbers. How many rooms are rented, and how much rent comes in each month. Nobody had asked for the houses. She'd only thought that it would look nicer.

And the bars tell more than she wanted, even without the list behind them. A room costs 6,000 rupees, and that's on the sign at the gate:

| House | People | Rent | What everybody can calculate |
|---|---|---|---|
| Neem | 4 | 21,000 | 3,000 are missing for four people |
| Peepal | 3 | 15,000 | 3,000 are missing for three people |
| Mango | 2 | 12,000 | Both of them pay the full price |

You know that from chapter 4: small groups talk. So now there's only one line for the bank:

```sql
CREATE VIEW bank_sheet AS
  SELECT count(*) AS rooms_rented, sum(rent) AS rent_a_month
  FROM agreements;

SELECT * FROM bank_sheet;
```

Nine rooms, 48,000 rupees. Somebody can still calculate that 6,000 are missing. But among nine people, it's not clear who it is, or if it's one or two. That's as little as the bank can work with.

> **Rule:** Don't ask: "What do I have to take out?" Ask: "What do they need?" Then begin with an empty sheet.

## The same line, two files

How do numbers get out of a database? In PostgreSQL, there's `COPY`. It writes the answer to a question as a file. (Type this in `psql`. Then the answer comes to your screen.)

```sql
SET ROLE kavya;
COPY (SELECT name, house, room FROM residents)
  TO STDOUT WITH (FORMAT csv, HEADER);
RESET ROLE;
```

There are four people in it, all from Neem House. The policy from chapter 2 counts for `COPY`, too. Now the same line without the first one, as the superuser:

```sql
COPY (SELECT name, house, room FROM residents)
  TO STDOUT WITH (FORMAT csv, HEADER);
```

Nine people. It's the same question, but another person has asked it.

So a file is a photo of the rights that somebody had at this moment. That has two consequences:

- **If a strong user exports, everything is in it.** That's how it happened on Sunday. Sunita may see all the notes, so all the notes were in her file. The person who gets it doesn't have to sign in anywhere.
- **The file doesn't forget.** If Kavya only looks after Mango House from tomorrow on, the database knows it at once. Her file from yesterday still has Neem in it.

So an export shouldn't run with the rights of the person who's just sitting there. It gets its own small key, and this key only fits one view:

```sql
CREATE ROLE bank_report LOGIN;
GRANT SELECT ON bank_sheet TO bank_report;

SET ROLE bank_report;
SELECT * FROM bank_sheet;
SELECT name FROM residents;
RESET ROLE;
```

The first question gives two numbers. The second one gives an error: *permission denied for table residents*. So as long as the export uses this key, there can't be a name in it. This is the whole export:

```sql
SET ROLE bank_report;
COPY (SELECT * FROM bank_sheet)
  TO STDOUT WITH (FORMAT csv, HEADER);
RESET ROLE;
```

## An export needs a name and a last day

On Tuesday evening, Shweta takes out the sheet with the copies, from last week. There are only two lines on it. Raju was so proud of that. Now she writes a third one: *Sunita's rent list, with all the notes.* And a fourth one: *Kavya's mailbox, in the folder Sent.* Kavya had deleted the letter itself, but she'd nearly forgotten that place.

> **Shweta:** "How many files went out of this house in the last three months?"

Nobody knows. Not the number, and not where they went. A backup stays in the house. An export goes away, and nobody takes it back.

So from now on, each export gets five short answers, **before** it goes out:

| Question | The answer for the bank |
|---|---|
| Who gets it? | One person at the bank, with her name |
| What for? | The loan for the fourth house |
| What's in it? | Two numbers, from `bank_sheet` |
| How does it get there? | Over the bank's own upload page, not by email |
| When does it end? | The bank deletes it if there's no loan. Kavya asks on 1 December |

And which kind of file? A CSV file only has text. There are no hidden sheets and no pivot table in it. That's good. (Only watch out for a cell that begins with `=`. Excel can take it for a formula.) But a CSV file can't carry a password or a label, either. Whoever finds it can read it.

In companies, there are **sensitivity labels** for that, from Microsoft Purview. A file gets a mark, such as *Confidential*. The label can also encrypt it, and then only certain people can open it, no matter where the file is. If you export from Power BI to Excel, PDF or PowerPoint, the label goes with it. If you export to CSV, it doesn't. Microsoft says so in its documentation.

> **Watch out!** A label tells people what they may do, and encryption decides who can open the file. But neither of them helps against the right person who sends it on as a photo. For that, there's only one thing: less in the file.

## A report with a door at the back

> **Raju:** "Then we don't send files any more! We'll build a report. In Power BI. The bank can look at it, and nothing goes out."

It's a good idea, and it's only half true. A report isn't a picture, either. Behind it, there's the **semantic model**, with all the tables that somebody has loaded into it. The report only shows a small part.

You've seen in [Who sees what: roles and sharing](#pbi-sharing) that a hidden page isn't a lock, and that a rule in the model removes rows. Here, it's about what readers can **take with them**.

At each chart, there's a menu with *Export data*. The builder of the report decides what's possible there:

| Setting for the report | What readers can take |
|---|---|
| Summarized data only | The numbers of the chart, also of the levels below that you haven't opened yet |
| Summarized and underlying data | Also the single rows behind it, if they have the right to build on the model (*Build*) |
| No export | Nothing with this menu. They can still take a photo |

An Excel file from there can have up to 150,000 rows, and a CSV file up to 30,000. That's a lot of residents. And whoever has the right *Build* doesn't even need this menu. They can ask the model directly, for example from Excel.

The rules for rows also count for an export. But they only count for people who only **read**: with the role *Viewer*, with the app, or with a link. Admins, members and contributors of the workspace see everything, and they can export everything. It's the same with rules for columns and tables, which are called *object-level security*.

And there's one switch that you should know by its name: **Publish to web**. It makes a report public, without a sign-in. Microsoft warns that anybody on the internet can also get at the detailed data in the model, even if the report doesn't show it. It's for things that you'd also print in a newspaper.

So there's the same rule for a report as for a letter. In the model for the bank, there's `bank_sheet`, and nothing else. Then no menu can give away more.

## Three thousand houses and a lake

On Wednesday, it rains, and the washing doesn't dry. Shweta and Raju are sitting in the office. He asks how the big companies do that.

> **Shweta:** "Imagine that we had three thousand houses. The rent program, the lunches, the repairs, the page. And a report needs something from all of them. Where do you put it?"

She takes the old washing plan, turns it round, and draws a lake.

Every night, the programs put their data into one large store. Not as tables in a database, but as files in folders. That's a **data lake**. It's cheap, there's space for everything, and many programs can read from it: the reports, the people who calculate forecasts, a notebook in Python.

```mermaid
flowchart LR
  A[(House database)] --> N[Night copy]
  N --> R[Raw files]
  R --> C[Clean tables]
  C --> S[Sums for reports]
  S --> P[Reports]
  R --> X[Notebook]
```

Raju looks at the drawing for a while. Then he puts his finger on the arrow on the left.

> **Raju:** "The night copy reads all nine of us. It has to. We gave it that right in September."
>
> **Shweta:** "And then?"
>
> **Raju:** "Then it puts us into a folder." He stops. "And in the folder, there's no policy."

That's the point. In the database, the database reads the rows **for** you, and it looks at your name first. In the lake, each program reads the files itself. Whoever may open a file sees everything in it, with all its rows and columns.

In Azure Data Lake Storage, you give rights for a container, a folder or a file. There isn't anything smaller. And there's a trap with the order. A role for the whole store, such as *Storage Blob Data Reader*, is checked first. If it says yes, the finer lists of the folders (ACLs) aren't asked any more. So you can't take away with a list what a role has already given.

And there's a master key, too: the *account key* of the store. Whoever uses it isn't asked for a name at all. So switch off this way in, if you can.

> **Shweta:** "And look at the arrow at the bottom. The notebook doesn't go to the sums. It goes to the raw files. There, everything is still in it."

So a lake gets several rooms. Only the night copy and very few people get into the first one. The names and the telephone numbers go no further than that. In the last room, there are the sums, and most people only need those.

## Rights in the lake

But what if somebody does need the rows, only not all of them? Then a fence around the folder isn't enough. You need something that looks into the table.

In Microsoft Fabric, the lake is called **OneLake**, and it has its own roles for that. A role in OneLake says four things: which tables, which people, if they may read or also write, and, if you want, which rows and which columns. The idea is good: you write the rule **once**, at the data. But each door really has to ask there.

There are six things that surprise people:

1. **Roles only add.** There's no role that says no. If somebody is in two roles, they normally get what either of them allows. So put the rule for the rows and the rule for the columns into the same role.
2. **There may already be a role.** It's called `DefaultReader`, and everybody who has the right to read all the files (*ReadAll*) is in it. As long as it's there, your new and narrow role doesn't take anything away from them.
3. **It doesn't stop the builders.** Admins, members and contributors of the workspace can still read nearly everything. It's the same as with Power BI. So give people who only read the role *Viewer*.
4. **A program that can't follow the rule gets nothing.** If a table has rules for rows or columns, and a program isn't able to use them, OneLake refuses the whole table. That's annoying, and it's right.
5. **There are two places for rules.** There's also a door for SQL queries, the *SQL endpoint*. There, you can write `GRANT` and policies in SQL. They only count for people who come in through SQL. Somebody with a notebook goes past them.
6. **A report can have its own copy.** If a Power BI model has imported the rows, the rules of the lake don't come with them. The model needs its own rule.

Number five needs a decision. A new SQL endpoint first works with the identity of its owner, and then the rules in SQL count. You can change it, so that it works with the identity of the **user**. Then the roles in OneLake count, and `GRANT` for tables is ignored. Both are possible. What's dangerous is not to know which one you've got.

Raju thinks of September. He'd written a `WHERE` into each query of his page. It should have been at the table.

> **What decides it?** Do all readers come in through one door? Then the rule can be at this door. Are there several? Then it has to be at the data.

Other systems have similar rules at the data, for example Unity Catalog in Databricks. Microsoft adds to OneLake security often, and in December 2026, some parts were still a preview. So look at the page of the product before you build on it.

## What's deleted is still in the lake

> **Raju:** "And if Shyam moves out one day, and we have to delete him?"
>
> **Shweta:** "In the house database, it's a few lines, one for each table. How is it in the lake?"

Many lakes keep their tables in the format **Delta**. It never changes a file. If you delete a row, it writes a new file without this row, and it remembers that the old one doesn't count any more. But the old one is still lying there. That's practical, because you can look back at how the table was yesterday. This is called **time travel**.

The next lines are for a Delta table, for example in Databricks or Fabric. Don't type them into PostgreSQL. (I haven't run them. I've only compared them with the documentation.)

```sql
DELETE FROM lake.residents WHERE id = 9;
REORG TABLE lake.residents APPLY (PURGE);
VACUUM lake.residents;
```

- After `DELETE`, nobody sees Shyam in the table any more. But he's still in an old file. Some tables don't even write a new file. They only put a mark on the row.
- `REORG` writes the files again, without the marked rows.
- `VACUUM` removes old files, but only those that have been out of use for a certain time. If you don't change it, that's seven days. So it has to run **again** next week. Today, it doesn't remove Shyam yet.

So think of the whole way of a person: the raw file, the clean table, the sums, the report, the export. In each room, somebody has to delete them, or there has to be a last day. It's the list of copies from the last chapter, only longer.

And it has to run in the right order. If the raw file from last week is still there, and the clean table is built again tonight, Shyam is back tomorrow morning.

## Which way for which reader?

At the end of Thursday, there's a new table on the wall of the office:

| Who wants something? | Give them this | Why |
|---|---|---|
| Somebody outside who needs a number | A PDF or a picture, with only this number | There's no table behind it |
| Somebody outside who has to calculate with it | A new, empty file, with only the columns that they need | You know each cell in it |
| Many people inside who look at it each week | A report, with them as *Viewers* | The rights stay where the data is, and you can take them away again |
| A colleague who builds their own reports | The right to build on a clean model | They calculate themselves, but only with what's in there |
| A program in another department | Its own role, for one table or one view | It has a name, and you can switch it off |
| Somebody who says "just send me everything" | A question: what for? | Nobody needs everything |

> **What decides it?** Do you have to be able to take it back? A report, a role and a link can be switched off. A file can't. And what somebody has exported from a report is a file, too.

## Friday, 20 November: red glasses

On Friday at four, there's a knock. The woman from the bank wants to see the houses before she decides. She has red glasses and a thin folder. Kavya opens the door, and she doesn't know where to look.

> **Kavya:** "I'm the one with the green bar."
>
> **The woman from the bank:** "I thought so," she says. "I've deleted it. On Monday, right after we talked."

She stands in the corridor for a moment, and she lowers her voice.

> **The woman from the bank:** "I did open column E. I'm sorry. I open them all, it's my job. And when I'd read it, I knew that you didn't know about it. Nobody sends such a thing if they know."
>
> **Kavya:** "Then why did you ask?"
>
> **The woman from the bank:** "There are six of us in the room. If I say *There's a hidden column*, all of them want to know what's in it. A first name doesn't tell them anything. Two of your people pay half. So I asked about the one with the sentence. I thought: then they'll look."

It takes a while. Then Sunita begins to laugh, and she has to sit down on the stairs. For four days, she'd thought that the woman was only too curious.

Radha comes out of the kitchen with a tray. She has flour on her nose. She looks at the red glasses, and she knows at once.

> **Radha:** "You asked about me."
>
> **The woman from the bank:** "Yes."
>
> **Radha:** "It opens again in a week. The shop. There's a new door, and everything's been painted. And from December on, I'll pay the whole rent." She thinks for a moment. "You can come, if you like."
>
> **The woman from the bank:** "I'd like that. What does your father sell?"

Radha looks at the tray.

> **Radha:** "Candles," she says.

It's completely silent in the corridor. Then Radha starts to laugh first, and after that, the others are allowed to.

## Eleven minutes

They have tea in the kitchen. On the table, there's a sheet of paper from the bank's upload page, with two numbers on it. That's enough for the loan, says the woman. It always has been.

Then she opens her thin folder and takes out another sheet.

> **The woman from the bank:** "You asked me on Monday who else had it. I told you: nobody. But I wasn't sure, so I looked it up." She holds it up, and she puts her thumb on the names. There are three lines, each one with a day and a time. "Your letter was in our system for eleven minutes. One of the lines is me. The other two are colleagues. I've talked to both of them."

Sunita looks at the three lines for a long time.

> **The woman from the bank:** "You can do that here, too, can't you?" She takes a piece of cake. "If I ask you who has looked at Radha's row in the last three months, then you can tell me?"

Nobody answers. Raju looks at Shweta. Shweta looks at the cake.

## Production checklist

Before something leaves the system, go through this list:

- [ ] We've asked what the other side needs. There's nothing else in it.
- [ ] The file began empty. It isn't a large file from which something was removed.
- [ ] Charts for people outside are pictures or PDFs, not embedded workbooks.
- [ ] We've looked for hidden columns, rows, sheets, comments and files in the file.
- [ ] We've thought about what somebody can calculate from it, for example with the price on the sign.
- [ ] Exports run with their own role, and it can only read one view.
- [ ] Each export has a receiver, a purpose and a last day.
- [ ] In Power BI, the setting for export is chosen on purpose. *Publish to web* is off for normal users.
- [ ] People who only read are *Viewers*, and not members or contributors.
- [ ] In the lake, only very few people get into the raw files.
- [ ] We know if the rules count for all doors, or only for SQL. We've tried it with a notebook.
- [ ] We've checked which people are in the default role.
- [ ] Nobody uses the account key of the store in daily work.
- [ ] Models that import the rows have their own rule.
- [ ] If somebody has to be deleted, we know all the rooms in which they are. The old files go, too, and somebody checks it a week later.
- [ ] After a mistake, we also delete our own copies, for example in the folder *Sent*.

## Interview corner

**"We've got row-level security in the warehouse. Now the data scientists want to read the same tables with Spark. Is that okay?"**

A weak answer: "Yes, the tables are protected."

A strong answer: "First I'd ask where the rule is. If it's written in SQL, it counts for people who come through the SQL engine. Spark reads the files, so it goes past it. Then I've got two choices. I put the rule at the data, for example with roles in OneLake or with Unity Catalog, and I test it with a normal user in a notebook. Or I give them their own table, in which the sensitive rows and columns don't exist. Often, the second one is simpler. And I'd check their role in the workspace, because contributors aren't stopped by these rules."

**"A customer has got a file from us with other people's data in it. What do you do?"**

"I stay calm, and I'm quick. I ask the customer not to open it any more, not to pass it on, and to delete it. I write down when it was, what was in it, and who's in it. On the same day, I tell the person in our company who's responsible for data protection. They decide who has to be informed, because there are often deadlines. In the EU, for example, it can be 72 hours. Then I look for the reason: why could this file contain that at all? I'd change the way it's made, and not only tell people to be more careful."

**"How do you stop people from exporting data out of a report?"**

"Not completely. I can switch the export off, or allow only the summarized numbers. But whoever can see something can also take a photo of it. So I decide what's in the model. If the single rows aren't needed, I don't load them."

## Check your understanding

Think about your own answer first. Then open the box.

1. You paste an Excel chart into a slide and send it to a customer. In the workbook, there's a second sheet with the salaries. Can the customer read them?

<details><summary>Answer</summary>

Yes, if the workbook was embedded. Then a copy of the whole workbook is in the slide, with all its sheets. If you paste it as a picture, only the picture travels.

</details>

2. Kavya and Sunita start the same export on the same day. Why are there different rows in the two files?

<details><summary>Answer</summary>

The database looks at who's asking. Kavya's policy only allows Neem House, and Sunita sees more. So a file is a photo of the rights of the person who made it. After that, no right counts for the file any more.

</details>

3. In the lake, somebody has got the role *Storage Blob Data Reader* for the whole store. You write a list (ACL) that closes one folder for them. Does it help?

<details><summary>Answer</summary>

No. The role is checked first, and it already says yes. The list isn't asked any more. So take away the wide role, and give only the folders that they need.

</details>

4. You delete a customer from a Delta table. The next morning, they're back. What could have happened?

<details><summary>Answer</summary>

The table was built again from the raw files at night, and the customer was still in there. You have to delete along the whole way, from the first file on. And the old files only disappear later, when `VACUUM` runs after the waiting time.

</details>

## Key takeaways

- Rights live in a system. A file that leaves it has none.
- Look at what's behind the chart, and not only at the chart.
- A hidden column isn't a lock. It's a sock under the bed.
- Ask what they need, and begin with an empty sheet.
- A file shows what the person who made it was allowed to see.
- A report can only give away what's in its model.
- In a lake, programs read the files themselves. So the rule has to be at the data.
- Builders aren't stopped by the rules for readers.
- If somebody asks a kind question about your file, open the file.

## Next steps

- **Practise it:** in the lab [The suitcase with a false bottom](#labs/lab-ds-exports), you build an export that packs only what's needed, and an inspector looks under the bottom.
- **Before this page:** [Ch 8 · Good evening, Geeta!](#ds-test-copy) makes a copy for testing in which nobody is real.
- **More about Power BI:** [Who sees what: roles and sharing](#pbi-sharing).
- **Next chapter:** [Ch 10 · Reason: the goat](#ds-who-looked) Who has looked? How do you find out who read Radha's row, and how do you keep that list without making a new secret?

## Sources

- Microsoft Support: Insert a chart from an Excel spreadsheet into Word: https://support.microsoft.com/en-us/office/insert-a-chart-from-an-excel-spreadsheet-into-word-0b4d40a5-3544-4dcd-b28f-ba82a9b9f1e1
- Microsoft Support: Remove hidden data by inspecting documents: https://support.microsoft.com/en-us/office/collab-files/remove-hidden-data-and-personal-information-by-inspecting-documents-presentations-or-workbooks
- PostgreSQL: COPY: https://www.postgresql.org/docs/current/sql-copy.html
- Microsoft Learn: Export data from a Power BI visual: https://learn.microsoft.com/en-us/power-bi/visuals/power-bi-visualization-export-data
- Microsoft Learn: Row-level security with Power BI: https://learn.microsoft.com/en-us/fabric/security/service-admin-row-level-security
- Microsoft Learn: Object-level security: https://learn.microsoft.com/en-us/fabric/security/service-admin-object-level-security
- Microsoft Learn: Publish to web: https://learn.microsoft.com/en-us/power-bi/collaborate-share/service-publish-to-web
- Microsoft Learn: Sensitivity labels in Power BI: https://learn.microsoft.com/en-us/fabric/enterprise/powerbi/service-security-sensitivity-label-overview
- Microsoft Learn: Access control model in Azure Data Lake Storage: https://learn.microsoft.com/en-us/azure/storage/blobs/data-lake-storage-access-control-model
- Microsoft Learn: OneLake security, access control model: https://learn.microsoft.com/en-us/fabric/onelake/security/data-access-control-model
- Microsoft Learn: OneLake security for SQL analytics endpoints: https://learn.microsoft.com/en-us/fabric/onelake/security/sql-analytics-endpoint-onelake-security
- Microsoft Learn: Remove unused data files with VACUUM: https://learn.microsoft.com/en-us/azure/databricks/tables/operations/vacuum
