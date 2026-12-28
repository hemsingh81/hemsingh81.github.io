---
title: Ch 10 · Not into my till
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Give one page to many people, and let each of them see only their own rows. Learn what workspaces, roles, apps and licences do, why hiding isn't protecting, how row-level security works, and why you need a second workspace for tests. Told with a friendly joke, an empty row in a cash book, and a tailor who stops writing.
---

It takes ten seconds to share a page. It can take a whole day to share it well. After this page, you can give one report to many people. Each of them sees only their own numbers.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a workspace, an app and a sharing link are, and choose between them.
- Say why a hidden page or a filter protects nothing.
- Write a rule for row-level security that works for every person.
- Test the page with the eyes of somebody else.
- Choose the right role in a workspace, and say who isn't stopped by the rule.
- Say which licence each person needs.
- Change a page without disturbing the people who are reading it.

## In short

When you share a report, you also share the data behind it. So the protection must be in the model, and not on the page.

1. **Hiding isn't protecting.** A hidden page and a filter only make the page tidy.
2. **Row-level security removes rows** before a visual counts them. One rule is enough for all people, if a table says who may see what.
3. **No role, no rows.** Somebody that you forget sees nothing. That's annoying, but it's safe.
4. **The rule only stops people who may read.** Admins, members and contributors of the workspace see everything.
5. **Protect the source, too.** The best rule is useless if everybody can open the Excel file.
6. **Test in a second workspace.** People are reading the first one.

## Words you need

| Word | Simple meaning |
|---|---|
| Till | The drawer for the money in a shop. Here, it means what a shop has earned |
| Workspace | A shared room on the website, where reports and models are built |
| Workspace role | What a person may do in this room: Admin, Member, Contributor or Viewer |
| App | The finished reports of a workspace, packed for readers |
| Audience | A group of readers in an app |
| Row-level security (RLS) | A rule in the model that removes rows, depending on who's looking |
| Role in the model | A name for one or more such rules |
| Licence | The right to use the program. Each person has one |
| Capacity | A part of Microsoft's computers that a company rents |
| Deployment | To bring a new version to the people who use it |

## Friday, half past seven: Sunita presses Share

It's Friday, 18 December. Rohan is dancing at a wedding, far away. Sunita is still in Old Market, and Geeta is on the phone. Geeta wants to have the page, too. "But only my shop, please. And I don't want Pankaj to look into my till!"

Sunita likes to help people quickly. She opens the page on her phone. In a corner, there's a button: **Share**. She types two names, *Geeta* and *Pankaj*, and she presses *Send*. It takes ten seconds.

In two shops, two phones ring at the same moment.

Geeta opens the page first. There are three bars, and not one. *Phone Station first*, says the title. Station is 700 rupees below last year. She laughs, and she phones Pankaj. That noon, they had finished two dresses together, his cloth and her machine.

> **Geeta:** "Minus seven hundred! Shall I sew all the others for you as well?"

She only wants to be nice. But Pankaj doesn't laugh. He says good night, and he looks at the page for a long time.

On Saturday morning, he looks again. Lake Road has 2,650 rupees more than the evening before. Of these, 1,900 came from *his* customers, for the two dresses that he had begun.

> **Rule:** Sharing a page is easy. Taking back what somebody has seen is impossible.

## Monday, ten to nine: one shop is missing

On Monday, 21 December, Rohan is back. He puts a box of sweets on the counter in Old Market. There's still a petal on his jacket.

> **Rohan:** "Did anything happen?"

Nisha turns her laptop around. The small line under the title is quite right. *Data until Saturday, 19 December, from 2 of 3 shops.*

> **Rohan:** "Pankaj has forgotten his row."
>
> **Nisha:** "He didn't forget it."

At twenty to ten, Rohan stands in the shop at Station. The machine has worked again since Saturday. There were customers, so there must be numbers. Pankaj doesn't look up from his needle.

> **Pankaj:** "I write my numbers for Sunita. I don't write them for the whole market. Tonight at half past nine, I count my till. If other people can still look into it, I won't write anything. Not today, and not tomorrow."

That's the most expensive kind of mistake. Nothing is broken. The refresh works, the title works, and the colours are right. But a person has stopped trusting the page, and now the page has a hole.

Rohan looks at the clock. He's got twelve hours.

## Where does a page live?

Back in Old Market, he thinks. He's published this page many times. But he's never asked who can go into the room where it lives.

On the website, a report and its model live in a **workspace**. It's a room for a team. When you choose **Publish** in Power BI Desktop, it asks you which room you mean. There are two kinds:

| | My workspace | A shared workspace |
|---|---|---|
| Who's in it | Only you | A team |
| Good for | Trying things out | Everything that other people need |
| If you leave the company | Your account is closed, and the readers lose the page | The room and the page stay |

So a page for others never belongs in *My workspace*. Nisha did it right. She made a workspace with the name *Silai Ghar*. She's in it, and Rohan, Sunita, Ashok and Kavya.

And there's one thing that Sunita couldn't know on Friday. Behind the report, there's the model, with all its rows. **Whoever gets the report also gets the way to the model.** The page is only a window to it.

## A hidden page isn't a locked page

Rohan has a quick idea. He copies the page twice. On each copy, he sets a filter for one shop, and he hides the pages from the menu. Geeta gets a link to hers, and Pankaj to his. It takes twenty minutes.

> **Nisha:** "Good. I'm Geeta now."

She opens the page for Lake Road. On the right, she opens the filters, and she takes the tick away from *Lake Road*. All three bars are back. It took four seconds.

> **Rohan:** "I can lock the filter!"
>
> **Nisha:** "You can, and you can hide it. Then I look for another way. The rows are still in the model, and I've got the right to ask it."

She's right, and Microsoft says it in its documentation, too. If you hide a table, a column, a measure or a page, a reader may still get to it. Hiding is there to keep a page tidy. It isn't a security measure.

| What you do | What it's good for | Does it protect the numbers? |
|---|---|---|
| Hide a page | Fewer pages in the menu | No |
| Hide a column or a table | A short list of fields | No |
| Lock or hide a filter | Nobody changes it by accident | No |
| Remove the visual | Less on the page | No, the rows are still in the model |
| A rule in the model | Each person gets their own rows | **Yes** |

> **Rule:** A curtain isn't a wall. If the rows may not be seen, they mustn't leave the model.

## Three shops, three copies?

His second idea is honest work. He'd make three files, one for each shop, and each has only its own rows. Then nobody can find anything, because there's nothing to find.

It's a real solution. Microsoft describes it for simple cases, where a few groups never change. But Rohan counts what comes after it:

| | Three copies | One model with a rule and a list |
|---|---|---|
| Models to refresh each night | 3, and one more for Sunita | 1 |
| Places to repair a wrong measure | 4 | 1 |
| When a fourth shop opens | Build and publish again | A few new rows in two small tables |
| A person who may see everything | Needs an extra model | Gets more rows in the list |
| What can go wrong | One copy is forgotten | The rule is wrong, for everybody |

> **The fact that decides:** will the list of people change? At Silai Ghar, it will. So he wants one model, and one rule.

## A rule that removes rows

The rule has a long name: **row-level security**, or RLS. You write it in Power BI Desktop. For each row of a table, the rule says *true* or *false*. If it's *false*, the row isn't there for this person. It isn't grey, and it isn't hidden. For the visuals, it doesn't exist.

Under **Modeling > Manage roles**, Rohan makes a new role and calls it `One shop`. In the course from Microsoft, the window looks like this:

![The window Manage security roles, with a list of roles, a list of tables, and an empty place for the rules](shots/pbi-manage-roles.webp)

- **New**: here you make a role, and you give it a name.
- **Tables**: here you choose the table that gets the rule.
- **Switch to DAX editor**: here you can write the rule as a formula.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/11-secure-data-access_image24.png">source</a>, 2025. The program changes over time.</p>

Which table should get the rule? Not the big one. *Cash book* has 627 rows, and *Shop names* has three. From chapter 3, you know that a filter travels along the line, from *Shop names* to *Cash book*. The rule uses the same way. So he puts it on the small table:

```dax
'Shop names'[shop] = "Lake Road"
```

Now only one shop is left, and the line carries that on to the cash book. Of the 627 rows, 206 are left. It's also quicker, because the program checks three rows, and not 627.

RLS only knows rows. If a person may see a row, they see all its columns. For a column like *wage*, there's another lock, **object-level security**. It belongs to the same roles, but there's no button for it. You write it in the *TMDL view*, or with an extra tool.

## One rule for everybody

> **Nisha:** "And for Pankaj?"
>
> **Rohan:** "A second role. And a third one for Old Market."
>
> **Nisha:** "And when Sunita opens a fourth shop?"

A rule with a name in it is called *static*. You need a new one for each shop. It's better if the rule asks: *who's looking?* That's called **dynamic**.

For that, Rohan makes a small list, *Access*. It says who may see which shop:

| email | shop |
|---|---|
| geeta@silaighar.example | Lake Road |
| pankaj@silaighar.example | Station |
| kavya@silaighar.example | Old Market |
| ashok@silaighar.example | Lake Road |
| ashok@silaighar.example | Old Market |
| ashok@silaighar.example | Station |

Sunita also gets three rows, so there are nine. Whoever may see more simply has more rows.

And how does the page know who's looking? There's a function for it: `USERPRINCIPALNAME`. It gives the name that a person signs in with. Mostly, that's the email address, but not always. So take the name for signing in, and not the one on the business card.

Now one rule on *Shop names* is enough for everybody:

```dax
'Shop names'[shop] IN
    CALCULATETABLE(
        VALUES('Access'[shop]),
        'Access'[email] = USERPRINCIPALNAME()
    )
```

You can read it from the inside to the outside. Take the rows of *Access* that belong to the person who's looking. Take the shops from them. Then keep a row of *Shop names* only if its shop is one of these.

This is what happens when Geeta opens the page:

```mermaid
flowchart TD
  A["Geeta opens the page"] --> B["Her address in Access"]
  B --> C["Lake Road in Shop names"]
  C --> D["206 rows of the cash book"]
```

> **Nisha:** "And who may read the list itself?"

Rohan stops. *Access* is a table in the same model. So the table gets a rule as well, in the same role:

```dax
'Access'[email] = USERPRINCIPALNAME()
```

Everybody sees only their own line of the list. Between *Access* and *Shop names*, there's no line in the model. The rule does the work. If Power BI Desktop draws one by itself, he deletes it.

## Look with the eyes of somebody else

It's one o'clock. Before anything goes to the website, he wants to see it. In Power BI Desktop, there's **Modeling > View as**. You choose the role, and with *Other user* you can type any address:

![The window View as roles, with ticks at Other user and Salespeople, and a field for the address](shots/pbi-view-as.webp)

- **Other user**: type the address of the person here.
- **Salespeople**: this is the role. You need both ticks.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/11-secure-data-access_image28.png">source</a>, 2025. The program changes over time.</p>

He tries five people. For December, the page now shows:

| Who's looking | Income in December | The title |
|---|---|---|
| Geeta | 14,050 | All shops are at least as good as last year |
| Kavya | 12,700 | All shops are at least as good as last year |
| Pankaj | 7,700 | Old numbers! The last day is Friday, 18 December |
| Ashok | 34,450 | Phone Station first |
| Sonu, who isn't in the list | Nothing | Old numbers! The last day is |

Look at Pankaj's title. Station has no row for Saturday, so for *him*, the data ends on Friday. The page tells him what he hasn't told the page.

Sonu's title stops in the middle, because for him there's no last day. That's fine. Always try a person who isn't in the list. If Sonu saw a number, something would be wrong with the rule.

> **Rule:** Test three kinds of people: one who may see a part, one who may see all, and one who may see nothing.

## No role, no rows

At three, he publishes. At twenty past three, Ashok stands in the door, and he's quite pale.

> **Ashok:** "Since January, we've earned nothing. Not one rupee!"

He holds out his phone. There isn't a single number on the page. Rohan looks at his list. Ashok is in it, with three rows.

But there are *two* lists. The table *Access* says which rows a person gets. And the website has to know for whom the role is there at all. In the workspace, you open the menu of the semantic model, and then **Security**. There you see the role *One shop*, and you add people to it. Rohan forgot this step. So nobody was in the role.

| | The table *Access* | The page *Security* on the website |
|---|---|---|
| The question | Which rows does this person get? | Does the role count for this person? |
| Where it is | In the data | In the settings of the model |
| When a change arrives | After the next refresh | When you save it |

What did Ashok do wrong? Nothing. As soon as a model has a role, a reader without a role sees nothing. That's a bad moment for Ashok, but it's the safer mistake. If Rohan forgets somebody, that person sees too little, and phones him. If it were the opposite, they'd see too much, and nobody would phone.

He now adds one *group* to the role, with all readers of the company in it. In a company, somebody looks after such groups anyway. From now on, he only has to change *Access*. For RLS, it must be a security group or a mail group. A Microsoft 365 group doesn't work here.

One more thing is important. If somebody is in two roles, the rows are added together. One role never takes away what another one gives.

## The wrong word: Contributor

Ten past four. Rohan deletes the two links that Sunita sent on Friday. Geeta and Pankaj should come into the workspace, like the others. The website asks him for their role there. He reads the four words, and he thinks for a moment. Every evening, the two *contribute* their numbers. So he chooses **Contributor**.

He phones Geeta. "Could you open the page for me?"

> **Geeta:** "It's lovely! Shall I read you Station? Seven thousand, seven hundred."

Rohan feels cold. He tested it. Five people, all right. He tries *View as* again, with Geeta's address: one shop. But on Geeta's phone, there are three.

Nisha looks over his shoulder. She reads only one word, and she puts her finger on it.

> **Nisha:** "A contributor may change the model. And a person who may change the rule isn't stopped by the rule."

These are the four roles of a workspace, and what they mean for your rows:

| Workspace role | May look | May change reports and the model | May add people | Does RLS count? |
|---|---|---|---|---|
| Viewer | Yes | No | No | **Yes** |
| Contributor | Yes | Yes | No | No, sees everything |
| Member | Yes | Yes | Yes, up to Member | No, sees everything |
| Admin | Yes | Yes | Yes, everybody | No, sees everything |

Nisha is an Admin here. Rohan is a Member, and so is Sunita. That's why she could press *Share* on Friday. Ashok and Kavya are Viewers.

The drawing shows the only question that you need:

```mermaid
flowchart TD
  Q["What must this person do?"] --> A["Only read"]
  Q --> B["Build and repair"]
  A --> C["Viewer, or an app"]
  B --> D["Contributor or higher"]
  C --> E["Sees own rows"]
  D --> F["Sees everything"]
```

And why was the test right, and the page wrong? *View as* only tests the rule. It doesn't test the door through which a person comes in. So the last test is always the same: a real person, with their own phone.

Rohan changes two words. Now Geeta and Pankaj are *Viewers*.

> **Geeta:** "Oh. Now there's only me."

> **Rule:** Give each person the smallest role that's enough for their work.

## The back door is an Excel file

It's five o'clock, and Rohan reaches for his jacket. He wants to go to Pankaj and show him his phone. But Nisha doesn't get up.

> **Nisha:** "Where does Geeta type her numbers?"

He sits down again. Since Thursday, the cash book has been in a shared folder. Each shop opens it and types its row. All shops, in *one* file. Geeta doesn't need the page at all. She only has to look up, to the line above her own.

He's worked on the front door all day, and the back door was open.

RLS protects the model. It protects nothing before it. So the source needs its own rights:

- He makes three folders, and in each one a small file with the same three columns.
- Geeta may open only the folder *Lake Road*. Pankaj may open only *Station*.
- He takes the old file with all the shops out of the shared folder. This step is easy to forget.
- Power Query puts the three files under each other. That's *Append*, from chapter 2.
- The list *Access* is in a fourth folder. Only Nisha and Rohan may open it. Whoever can write into this list can give themselves every shop.
- He publishes again, and he signs in to the new files on the website. Then he tries *Refresh now*. If he forgot that, the refresh at two o'clock would fail.

And there's one more door. The file of Power BI Desktop has all the rows in it, and no role stops anybody there. So never send this file to a reader.

> **Rule:** Follow the numbers back to the place where they're typed. Each stop on the way needs its own lock.

## Everybody has a hundred percent

Half past six. The phone rings again. It's Geeta, and she's in a very good mood.

> **Geeta:** "On the second page, it says that I've got a hundred percent of the income! Am I the whole company?"

It's the share of all shops. You know it from chapter 5, and here it counts the income:

```dax
Share of all shops =
DIVIDE(
    [Income],
    CALCULATE([Income], REMOVEFILTERS('Shop names'))
)
```

For Sunita, it says 40.8 percent for Lake Road. `REMOVEFILTERS` takes the filter of the visual away, and so it gets the income of all shops. But a filter from RLS can't be taken away by any formula. For Geeta, *all shops* means: all shops that she may see. That's one. Pankaj has a hundred percent, too.

There's a way to solve this. You make a small extra table with only the total for each day, without the names of the shops. This table gets no rule. Then the share is right again. Microsoft shows that in its guidance, and it adds a warning. Rohan does the sum on paper. The total is 34,450. Geeta knows her own 14,050. If Kavya tells her the number of Old Market, she knows Pankaj's, too.

> **Rohan:** "Shall I build it?"
>
> **Nisha:** "That isn't your question. It isn't mine either."

So he asks Sunita. She thinks about it. "No," she says. "Put it into a report of its own, only for Ashok and me." It's done in five minutes. Technically, both ways were possible. But who may know what is a decision for the owner, and not for the person at the keyboard.

And while he's there, he sees Geeta's title: *All shops are at least as good as last year*. That isn't even true! Station isn't. Geeta's page can only talk about one shop, so the sentence must fit:

```dax
Title of the day =
VAR LastDay = MAX('Cash book'[day])
RETURN
    SWITCH(
        TRUE(),
        LastDay < [Expected day],
            "Old numbers! The last day is " & FORMAT(LastDay, "dddd, d MMMM"),
        COUNTROWS('Shop names') = 1,
            SELECTEDVALUE('Shop names'[shop]) & ": "
                & FORMAT([Difference], "+#,0;-#,0;0") & " against last year",
        MINX('Shop names', [Difference]) < 0,
            "Phone " & [Shop to phone] & " first",
        "All shops are at least as good as last year"
    )
```

`SWITCH(TRUE(), …)` goes through the conditions from the top. The first one that's true wins. Now Geeta reads: *Lake Road: +4,900 against last year*.

> **Rule:** After you add RLS, read each sentence and each percentage again, as a person who sees only a part.

## An app is the shop window

There's one more thing that Nisha doesn't like. Everybody is now in the workspace, also the people who only read. They see half-finished reports. They see each change at once.

> **Nisha:** "Customers don't stand in our workroom either. They stand in front of the window."

This window is called an **app**. You choose the finished reports of a workspace, and you publish them together. The readers get one tidy place, on the website and on the phone. If you change a report in the workspace, they still see the old version. They get the new one when you press **Update app**.

In an app, you can make several **audiences**. Sunita and Ashok find two reports there, also the one with the shares. The shops find only one.

Be careful with the difference. An audience decides which *reports* a person finds. It doesn't decide which *rows* are in them. You need RLS for that.

For readers of an app, the rule counts, because they may only read. But if you add a reader to the workspace as a Contributor as well, the rule is gone again. So Rohan takes the readers out of the workspace. At ten past seven, the app is on five phones.

## Four ways to share, side by side

On Friday, Sunita used a link. Rohan used the workspace, and then the app. There's also a fourth way, and Ashok finds it at once.

> **Ashok:** "Here's a public link! Then we don't have to count accounts at all."
>
> **Nisha:** "Read the word again. *Public*. Everybody on the internet can open it. They don't even sign in."

Here are the four ways:

| Way | What it's for | Does RLS count? | Be careful |
|---|---|---|---|
| Workspace role | People who build together | Only for Viewers | Too many people get too much |
| App | Many readers, finished pages | Yes | A changed report needs *Update app* |
| Sharing link | One report for a few people | Yes | By default, they may pass it on |
| Publish to web | Numbers that the whole world may see | Doesn't work with RLS | No sign-in, and the rows behind it are open, too |

> **The fact that decides:** is this person building or reading? Builders go into the workspace, and readers get the app. A link is for exceptions. *Publish to web* is only for things that you'd also print in a newspaper.

## Who needs which licence?

Now Ashok gets to his favourite question. "Who has to pay for this?"

It depends on two things: what the person does, and where the workspace is. In a normal workspace, everybody needs a paid licence, also people who only read. If the workspace is in a large rented capacity, readers don't need one.

| The workspace is in | Who builds needs | Who only reads needs |
|---|---|---|
| A normal shared workspace | Power BI Pro | Power BI Pro, or Premium per user |
| A workspace for *Premium per user* | Premium per user | Premium per user |
| Fabric capacity smaller than F64 | Power BI Pro | Power BI Pro, or Premium per user |
| Fabric capacity from F64, or Premium | Power BI Pro | The free licence is enough |

F64 is a size. The larger the number behind the F, the more computer you rent.

> **The fact that decides:** how many people only read? Silai Ghar has seven people, and each one already has Pro. A company with two thousand readers would count again. There, a large capacity can be cheaper.

Prices and rules change. So look at Microsoft's page before you promise anything to an Ashok.

## Don't rebuild the shop while customers are in it

Twenty past seven. Everything's ready, and Rohan is a little too happy. *Difference* isn't a nice name for a measure, he thinks. He calls it *Against last year*, and he publishes the model directly into the workspace.

One minute later, his phone rings.

> **Sunita:** "On Friday, the page said too much. Now it says nothing at all! There's a grey box with a cross."

The app still shows the *old* report, because he hasn't pressed *Update app*. But a change in the **model** counts at once, for everybody. The old report asks for *Difference*, and there isn't one any more.

So he needs a second room. Nisha draws it for him:

```mermaid
flowchart TD
  A["Power BI Desktop"] --> B["Test workspace"]
  B --> C["Live workspace"]
  C --> D["App on five phones"]
```

- **The test workspace** is for Nisha and Rohan. Here, things may break.
- **The live workspace** only gets what they've both looked at.
- **The app** is made from the live workspace.

You can do it by hand. Publish the same file into the test workspace, look at it, and publish it into the live one. In larger companies, there are **deployment pipelines**. You see the stages side by side, and you compare them. One button brings a version to the next stage. For that, the workspaces need Fabric, Premium, or *Premium per user*.

A pipeline copies the reports and the structure of the model. Some things it doesn't copy. You have to look after them yourself in the live workspace:

- the data, so you refresh after it
- the people in the RLS roles
- the timetable and the passwords for the source
- the settings of the app

Look at the second line. The first time, and after each new role, you add the people in the live workspace. If you forget it, the readers see nothing. You know this from Ashok.

At ten to eight, the old name is back, and the page works again. And Rohan has a new workspace: *Silai Ghar (test)*.

## Half past nine at night

He's promised Sunita to test everything once more, so he can't go to Station. He only writes a message: "Please open the page. Then decide."

There's no answer. At nine, he sits alone in Old Market, in front of the folder *Station*. In a folder, you see when a file was changed last. *Today, 17:52, Rohan.* He eats one of his own sweets. Twenty past nine. *Today, 17:52, Rohan.*

Then the line jumps. *Today, 21:28, Pankaj.*

He opens the file. There are three new rows, and not one:

| day | shop | amount |
|---|---|---|
| 19 December | Station | 650 |
| 21 December | Station | 700 |
| 21 December | Station | 950 |

The first one is the missing Saturday. The second one is today. But where do the 950 come from? Pankaj never sells two things on a Monday evening.

Then another file changes, in the folder *Lake Road*. There's a new row in it, too: *21 December, Lake Road, -950.*

## The same in SQL

Row-level security isn't an invention of Power BI. Many databases have it. In PostgreSQL, the same rule looks like this:

```sql
CREATE ROLE reader;
GRANT SELECT ON cash_book, access TO reader;

ALTER TABLE cash_book ENABLE ROW LEVEL SECURITY;

CREATE POLICY only_my_shops ON cash_book
FOR SELECT TO reader
USING (shop IN (
  SELECT shop FROM access
  WHERE email = current_setting('app.email', true)
));

ALTER TABLE access ENABLE ROW LEVEL SECURITY;

CREATE POLICY only_my_lines ON access
FOR SELECT TO reader
USING (email = current_setting('app.email', true));
```

The second rule protects the list itself, just like in Power BI.

The program that sits in front of the database says who's looking:

```sql
SET ROLE reader;
SET app.email = 'geeta@silaighar.example';

SELECT shop, SUM(amount) AS income
FROM cash_book
WHERE day >= DATE '2026-12-01'
GROUP BY shop;
```

It gives one row: Lake Road, 14,050. With an unknown address, it gives no row at all. And without the line `SET ROLE reader`, the owner of the table sees all three shops. So the owner isn't stopped by the rule here either. It's the same trap as the word *Contributor*.

This is only safe if the reader can't write SQL here. Otherwise, they could simply type another address.

This also answers a question from interviews. An import reads the database with one account. All the readers get the same copy, with all the rows that this account may see. So the model needs its own rule.

## Try it with the same tables

Here's the file: [silai-ghar-monday.xlsx](files/silai-ghar-monday.xlsx). It's the cash book of Monday morning, with 627 rows and without Pankaj's Saturday. There's a new sheet, *Access*. You need neither an account nor a licence for this. It all works in Power BI Desktop.

1. Open the page that you built in [chapter 9](#pbi-refresh). Under **Transform data > Data source settings > Change Source**, take the new file. If a yellow bar appears, choose *Apply changes*. If you don't have this page any more, build it again with the steps of [chapter 8](#pbi-page), from the new file. Then do step 6 of chapter 9.
2. Load the sheet *Access* as well, with **Get data > Excel workbook**. Look at its columns in *Transform data*. If they're called *Column1* and *Column2*, choose **Use First Row as Headers**.
3. In *Expected day*, stop the clock on this Monday: `VAR HomeTime = DATE(2026, 12, 21) + TIME(7, 0, 0)`. The card shows 34,450, and the title says *Phone Station first*.
4. In the *Model view*, look for a line between *Access* and *Shop names*. If there is one, delete it.
5. Under **Modeling > Manage roles**, make the role `One shop`. Choose *Shop names*, then **Switch to DAX editor**, and write the rule with `USERPRINCIPALNAME`. Give *Access* its own rule. Save.
6. Under **Modeling > View as**, set two ticks: *Other user* and *One shop*. Type `geeta@silaighar.example`. The card shows 14,050.
7. Try the others in the same way: Pankaj 7,700, Kavya 12,700, Ashok 34,450. Then try `sonu@silaighar.example`, who isn't in the list.
8. Read Geeta's title. Then choose **Stop viewing**, and change *Title of the day* as above.
9. Look again with Geeta's eyes: *Lake Road: +4,900 against last year*.
10. In Excel, add one row to *Access*: Geeta, Station. Save, close, and refresh. Now she sees 21,750. A single row in a list has opened a till.
11. Delete the row again. And think about who may write into this list where you work.

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| A reader sees no numbers at all, or an error in each visual | The model has a role, and this person isn't in it | Add the person, or better the group, under *Security* |
| The person is in the role, but the page is empty | The address in *Access* is different from the name for signing in | Put `USERPRINCIPALNAME()` on a card, and compare |
| Grey boxes in the app, after you've published a model | A measure or a column has a new name | Give the old name back, then test in the other workspace |
| Somebody can't open the app | The licence is missing, or the person isn't in the audience | Look at both |
| A reader sees all shops | The person is a Contributor, Member or Admin | Make them a Viewer, or give them only the app |
| Each shop has 100 percent | No formula can take away a filter from RLS | Remove the visual, or build a table with totals |
| The rule works, but people still know the numbers | They can open the source, or somebody sent them the file | Give the source its own rights |

The last three come without any message. Nobody will phone you about them.

## Production checklist: before you press Share

- [ ] The page is in a shared workspace, and not in *My workspace*.
- [ ] I know who may see which rows, and the owner of the numbers has decided it.
- [ ] The rule is in the model. I don't rely on hidden pages or filters.
- [ ] The table with the names has a rule of its own.
- [ ] Readers have the app, or they're Viewers. Nobody has more rights than they need.
- [ ] I've tested somebody who sees a part, somebody who sees all, and a stranger.
- [ ] A real person has opened it on their own phone.
- [ ] I've read each title and each percentage as a person who sees only a part.
- [ ] The source has its own rights.
- [ ] There's a workspace for tests, and I never change the live one directly.

## Interview corner

These questions show if somebody has ever given a report to people who mustn't see everything.

**1. How does row-level security work, and what's the difference between static and dynamic?**

<details><summary>Show answer</summary>

I write a rule for a table, inside a role. For each row, it's true or false, and a reader only gets the rows with *true*. The relationships carry that to the other tables, so I put the rule on a small table like *Shop names*. Static means that the value is written in the rule, for example one shop. Dynamic means that the rule asks who's looking, with USERPRINCIPALNAME, and finds the rows in a table. I prefer dynamic, because then a new person is only a new row.

</details>

**2. You've tested RLS, and a manager still sees all regions. What do you check first?**

<details><summary>Show answer</summary>

Their role in the workspace. Admins, Members and Contributors may change the model, so RLS doesn't count for them. It only counts for people who may only read. I make the manager a Viewer, or I give them the app. Then I look if they're in two model roles, because the rows of two roles are added together.

</details>

**3. When do you give people a workspace role, and when an app?**

<details><summary>Show answer</summary>

The workspace is for people who build. The app is for people who read. In an app, a changed report only appears when I update the app, and I can make audiences. But a change in the semantic model counts at once, so I test it in another workspace first.

</details>

**4. A colleague hides a page with wages, and says that it's safe now. What do you answer?**

<details><summary>Show answer</summary>

Hiding only makes the menu shorter. The data is still in the model, and a reader may get to it in another way. For rows, I use row-level security. For a whole column like wages, I use object-level security, or I don't load the column into this model at all.

</details>

**5. How do you bring a change to a report that two hundred people use every day?**

<details><summary>Show answer</summary>

I have a workspace for tests and a live one. I publish into the test workspace, and I check numbers, roles and speed there. Then I bring the same version into the live workspace, by hand or with a deployment pipeline, and I update the app. A pipeline doesn't copy the data, the people in the roles, or the timetable, so I check these three.

</details>

## Check your understanding

**1. Geeta is in the role *One shop*, and she's a Contributor in the workspace. Which shops does she see?**

<details><summary>Show answer</summary>

All three. A Contributor may change the model, so the rule doesn't count for her. As a Viewer, or in the app, she'd only see Lake Road.

</details>

**2. A new person works in the shop at Station. The role holds a group with all readers, and the person is already in that group. What's still missing?**

<details><summary>Show answer</summary>

A row in *Access*, with the name for signing in and the shop. It arrives with the next refresh. Until then, the person sees no numbers.

</details>

**3. Pankaj is in two roles. One shows him Station, the other shows him Old Market. What does he see?**

<details><summary>Show answer</summary>

Both shops. The rows of all roles are added together. One role never takes away what another one gives.

</details>

**4. You change the name of a measure, and publish the model into the live workspace. You don't update the app. Does anything change for the readers?**

<details><summary>Show answer</summary>

Yes. The app keeps the old report, but it uses the new model at once. Visuals that ask for the old name break.

</details>

## Key takeaways

On Tuesday at seven, the title says: *All shops are at least as good as last year.* At eight, Pankaj and Geeta come into Old Market together. That has never happened before.

> **Rohan:** "I made it so that you can't see each other's numbers any more."
>
> **Geeta:** "I know. So I went to Station yesterday evening, and I put my phone on his counter. *Look into my till*, I said. *Here.*"

There were the 1,900 rupees from Friday. His cloth and his customers, her thread and her machine. Pankaj took a pencil. "Half for you, half for me," he said. Then they both typed.

Rohan looks at Nisha. "I've built a wall all day long. And in the evening, they simply open it?"

> **Nisha:** "On Friday, somebody else opened it. Yesterday, they did it themselves."

Pankaj takes a sweet out of the box. Then he takes a second one, and he puts it in front of Geeta.

- Whoever gets the report also gets the way to the model. So the protection must be in the model.
- Hiding makes a page tidy. It doesn't make it safe.
- One rule and one list are enough for all people: `USERPRINCIPALNAME` and *Access*.
- RLS only counts for readers. A Contributor sees everything.
- Somebody without a role sees nothing. That's the safer mistake.
- The source needs its own lock.
- Builders go into the workspace, and readers get the app.
- A change in the model counts at once. So test it in another room.

On Tuesday evening, Ashok shows a new page that he has built himself. It has fourteen visuals, and he's very proud. He clicks. A small circle turns. "Count with me," he says, and he smiles. At nineteen, he stops smiling. That's a job for chapter 11.

## Next steps

- Go on: [Ch 11 · Count to nineteen](#pbi-slow). Ashok is still counting.
- Practise now, in the browser: [Who may read which diary?](#labs/lab-pbi-own-rows). In a riding stable, each family may only read the diary of its own horse, and a stranger may read nothing.
- See again how a filter travels along a line: [Ch 3 · Two dates and a train ticket](#pbi-relationships).
- See again how a share works, and what it's a share of: [Ch 5 · A hundred sweets for three shops](#pbi-calculate).

## Sources

- Microsoft Learn: [Row-level security with Power BI](https://learn.microsoft.com/en-us/fabric/security/service-admin-row-level-security)
- Microsoft Learn: [Row-level security guidance](https://learn.microsoft.com/en-us/power-bi/guidance/rls-guidance)
- Microsoft Learn: [Report consumer security planning](https://learn.microsoft.com/en-us/power-bi/guidance/powerbi-implementation-planning-security-report-consumer-planning)
- Microsoft Learn: [Roles in workspaces](https://learn.microsoft.com/en-us/power-bi/collaborate-share/service-roles-new-workspaces)
- Microsoft Learn: [Share reports and dashboards](https://learn.microsoft.com/en-us/power-bi/collaborate-share/service-share-dashboards)
- Microsoft Learn: [Publish an app](https://learn.microsoft.com/en-us/power-bi/collaborate-share/service-create-distribute-apps)
- Microsoft Learn: [Publish to web](https://learn.microsoft.com/en-us/power-bi/collaborate-share/service-publish-to-web)
- Microsoft Learn: [Features by licence](https://learn.microsoft.com/en-us/power-bi/fundamentals/service-features-license-type)
- Microsoft Learn: [Deployment pipelines](https://learn.microsoft.com/en-us/fabric/cicd/deployment-pipelines/intro-to-deployment-pipelines)
- Microsoft Learn: [What a deployment copies](https://learn.microsoft.com/en-us/fabric/cicd/deployment-pipelines/understand-the-deployment-process)
- Microsoft Learn: [Object-level security](https://learn.microsoft.com/en-us/fabric/security/service-admin-object-level-security)
- Microsoft Learn: [USERPRINCIPALNAME function](https://learn.microsoft.com/en-us/dax/userprincipalname-function-dax)
- PostgreSQL: [Row security policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- Microsoft Learning: [Course PL-300, lab 11](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
