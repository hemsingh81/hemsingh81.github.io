---
title: Ch 9 · Sixty rose kulfis
track: Streaming Data from Zero
date: 2026-12-29
summary: A database only knows how things are now. Learn how to make a stream out of each change in it, with change data capture, a first photo, and events that show before and after. Told with a chalk board, a man with four shops, and sixty rose kulfis that weren't there.
---

Most data in a company isn't a stream. It's in tables. A row is changed, and the old value is gone, and nobody hears a sound. This page shows you how to hear it. You'll see why asking again and again isn't enough, where a database writes down each change by itself, and how you carry these changes to somebody who needs them now.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between a table and a stream with a board and a book.
- Say what a program doesn't see if it asks a table every minute.
- Switch on change data capture (CDC) for a table, and read its rows.
- Read a change event: what was there before, and what's there after.
- Start with a photo of the table, without a gap.
- Build a copy that's right, even if a change comes twice.
- Decide which columns may leave the database.

## In short

A table shows how things are now. A stream of changes shows how they became so.

1. **A table forgets.** The new value replaces the old one.
2. **Asking every minute isn't enough.** You don't see a row that's gone, and you don't see what happened in between.
3. **The database has a book already.** It writes each change into its log. *Change data capture* reads this log.
4. **A change has two sides:** before and after. For a row that's gone, there's only a before.
5. **First a photo, then the changes.** The changes alone don't know what was there before you began.
6. **Everything in the row travels, too.** Choose the columns on purpose.
7. **A change says what happened, and not why.**

## Words you need

| Word | Simple meaning |
|---|---|
| Stock | How many pieces of each kind are there now |
| Polling | Asking again and again if there's anything new |
| Transaction log | The book in which a database writes down each change |
| Change data capture (CDC) | Reading the changes of a table from this log |
| Change table | A table with one line for each change |
| Change event | A message about one change, with before and after |
| Snapshot | A photo of the whole table at one moment |
| Debezium | A free program that turns changes into events |
| Connector | A program that connects two systems and carries data |
| Dual write | Writing the same thing to two places, one after the other |

## Monday: "And now?"

It's Monday, 8 June 2026, twenty to eleven in the morning. A man is standing in the kitchen of Thandi Gali Kulfi. He's about forty-five, he's wearing a very clean shirt, and he has four sweet shops in Jaipur. He wants to sell their kulfi there. He wrote a letter, but nobody could read the name under it. It looks like a snake that has seen a mouse. He's been here for half an hour now, and it's too late to ask.

> **The man with four shops:** "I only have one question. How many do you have, right now?"

Rajesh turns around to the big board on the wall. It's black, and it's written on with chalk. A sponge is hanging beside it on a string.

> **Rajesh:** "Cardamom, 120."

At this moment, Geeta comes in and takes forty for her cart. Rajesh wipes the number away with the sponge, and he writes a new one.

> **Rajesh:** "80."
>
> **The man with four shops:** "And now?"

Sonu brings in a new tray.

> **Rajesh:** "120."
>
> **The man with four shops:** "And *now*?"

Kiran has to look out of the window, so that nobody sees her laughing. But the man is serious. Two years ago, he promised a customer something that wasn't there any more. He says that he can still see her face. Since then, he only sells what he can see.

> **The man with four shops:** "I can't phone you three hundred times a day. I want to *see* it. In all four shops."

Rahul has been standing at the door for some time. That's easy, he thinks. He knows where the number is.

> [!NOTE]
> The people, the kitchen and all the numbers on this page are invented.

## A board only knows now

There isn't only the board with the chalk. For two years, the kitchen has also had a tablet on the wall. Whoever takes a tray or brings one taps on it. Behind it, there's a table in the orders database. It's called `stock`:

| flavour | pieces | note | changed_at |
|---|---|---|---|
| cardamom | 120 | ... | 2026-06-08 04:52:07 |
| mango | 40 | ... | 2026-06-08 04:42:55 |
| pistachio | 80 | ... | 2026-06-08 04:00:18 |
| rose | 60 | ... | 2026-06-07 15:34:40 |

`flavour` is the **key** of this table: each kind of kulfi has exactly one row. The times are in world time, five and a half hours behind the clock in Jaipur. And Rajesh sometimes types something into `note`. Nobody has ever read it.

It's the same thing as the board: one line for each kind of kulfi, and the number is always the newest one. When Geeta takes forty, the program doesn't add a line. It wipes and writes:

```sql
UPDATE stock
SET pieces = 80, changed_at = SYSUTCDATETIME()
WHERE flavour = 'cardamom';
```

The 120 is gone. The table doesn't know that it was ever there.

In the last eight chapters, it was the other way round. A reading from a cart was a new line in the log, and nobody ever wiped one away. These are two ways of looking at the same world:

| | A table | A stream |
|---|---|---|
| It shows | How things are | What has happened |
| A new value | Replaces the old one | Is added at the end |
| Good question | "How many are there now?" | "How did it get there?" |
| In the kitchen | The board | A book with one line for each change |

One of them can be made from the other, but only in one direction. If you have all the changes, you can work out the board at any moment. You begin at the first line and follow them one by one. **But from the board, nobody can work out the changes.** Has 120 been there since the morning? Or was it 80 a minute ago? You can't see it.

So Rahul's job is this: he has a board, and he needs the changes.

## The first idea: ask every minute

He writes a small program on Monday afternoon. Once a minute, it asks the table a question: *which rows are newer than my last look?*

```sql
SELECT flavour, pieces, changed_at
FROM stock
WHERE changed_at > @last_look;
```

At the very first look, `@last_look` is a date long ago, so all the rows come once. What comes back is sent to a new event hub. In each of the four shops, a screen reads from it and shows the numbers. This way is called **polling**, and it's a bit like a child in the back of a car. *Are we there yet? Are we there yet?*

It isn't a bad idea. It needs nothing new in the database, everybody understands it, and Rahul is finished at six. For many jobs, that's enough. If a report only has to be right in the evening, and nobody ever deletes a row, then do it like this, and go home.

On Tuesday morning, the four screens are hanging in the four shops. The man with the clean shirt drives from one to the next. In each of them, he stands in front of the screen with his hands behind his back, and he waits until a number changes. Then he nods.

At noon, he calls.

> **The man with four shops:** "Pistachio, 50!"
>
> **Kiran:** "Yes."
>
> **The man with four shops:** "I know! I can *see* it!"

He's never been so happy about a number.

## Thursday: a flavour that isn't there

On Wednesday evening, he sends an e-mail. Kiran reads it on Thursday, 11 June, at half past eight, with her first glass of tea.

> *Dear all, on Saturday I need all 60 rose. I can see that you have them. They're for my parents. It's their golden wedding.*

She reads it again. Then she looks over at the board. Cardamom, mango, pistachio.

> **Kiran:** "Which rose?"

Rajesh looks into his glass. On Tuesday, a new bottle of rose water came, he says. He tasted it. It tasted like soap. So he poured away all sixty, and the whole yard smelled like a wedding. Then he took rose off the tablet. There won't be any rose until he's found better water.

> **Kiran:** "When was that?"
>
> **Rajesh:** "At eleven. Three minutes past."

Two days ago. She opens the page that the four screens show. *Cardamom 160. Mango 80. Pistachio 30. Rose 60.* She compares them with the board. The first three are right.

She has to call him. She does it standing up.

There's a long silence on the phone. And then he tells her about his parents. On the evening of their wedding, fifty years ago, there were four hundred guests and a brass band. His father and his mother had been sitting on two golden chairs for three hours, and they'd hardly been allowed to speak to each other. So they simply went out by the back door. Around the corner, there was a small milk shop. They each ate a kulfi there, standing up, with rose. It took ten minutes. When they came back, nobody had noticed.

> **The man with four shops:** "The shop has been gone for a long time. But my mother still talks about that kulfi. I've already told her."

Kiran has put the phone on speaker. Rajesh has heard everything. He says nothing. He looks up at the old clock over the door, and then he takes his car key off the hook.

> **Kiran:** "Where are you going?"
>
> **Rajesh:** "To buy roses."

## What the question can't see

Rahul has gone pale. His program has been running since Monday without a single error. He looks at the question once more.

*Which rows are newer than my last look?* When Rajesh took rose off the tablet, the row was deleted. A row that isn't there isn't newer. It isn't older, either. **It just doesn't answer.** And if nobody tells the screens that something is gone, they go on showing it, forever.

There are more holes in this question. He writes them on the lid of a cardboard box:

- **What's gone doesn't answer.** A deleted row never comes back in the result.
- **What happens between two looks stays hidden.** On Tuesday, the mango was sold out, and twenty seconds later there was a new tray. The program saw 40, and a minute later 40. So for the screens, nothing had happened at all.
- **It believes a column.** If somebody repairs a number by hand and forgets `changed_at`, the change is invisible.
- **It costs something each time,** also when nothing has changed. With four rows, that's nothing. With forty million rows, and a question every second, the people at the tablets will feel it.

You can close the first hole a little. The kitchen program doesn't delete the row but only marks it, `gone = yes`. That's called a **soft delete**, and it's a good way if the program belongs to you. But then everybody has to remember it forever, in each program and in each query. And one evening, somebody deletes a row by hand.

> **Kiran:** "So your program looks at the board every minute."
>
> **Rahul:** "Yes."
>
> **Kiran:** "And when somebody wipes away a whole line?"
>
> **Rahul:** "Then it doesn't see a hole. It only sees fewer lines."

## Why not write to both places?

He has a second idea at once. The kitchen program knows exactly what it's doing. So it can write into the table, and right after that, it can send a message to the event hub. Two lines of code!

```mermaid
sequenceDiagram
  participant K as Kitchen app
  participant T as Stock table
  participant E as Event Hubs
  K->>T: rose is gone
  T-->>K: saved
  K->>E: rose is gone
  E-->>K: no answer
```

Kiran looks at the drawing. In the last four weeks, she's learned where to look.

> **Kiran:** "And if it stops exactly here? Between the two?"

Then the table knows that rose is gone, and the screens don't. It's the same hole again, only a smaller one. If you turn the order around, it isn't better. Then the screens know about something that never got into the table.

This is called a **dual write**: two places, one after the other, and nothing that keeps the two together. It works for months. Then the network is down for three seconds, and from then on, the two are different. There's no error in any log.

There's a clean way to do it in your own program. You write the change and the message into the *same* database, together, so that either both are there or neither. A second program sends the messages later. This is called an **outbox**, and it has a [chapter of its own](#messaging-outbox). It's a good way if you may change the program. We'll come back to it once more at the end of this page.

But the kitchen program was bought. Nobody here may change it. So Rahul needs somebody else who sees each change.

## First the book, then the board

He goes into the kitchen, to look at the board again. That's when he sees it for the first time. Beside the board, there's a school exercise book hanging on a nail, with a pencil on a string. It's full of small lines:

> *10:41 cardamom 120, Geeta takes 40, 80*
>
> *10:43 cardamom 80, new tray 40, 120*

Rajesh comes in once more. He was already in the car, but he's forgotten his glasses.

> **Rahul:** "What's that for? The number's on the board."
>
> **Rajesh:** "Somebody comes past with a wet sleeve, and the board is empty. So: first the book, then the board. My father hit me on the fingers when I did it the other way round."

And he's gone.

Rahul doesn't move. Because that's exactly how a database works, and he's known it for ten years.

Before a database changes a row in a table, it writes the change into a book: the **transaction log**. *First the book, then the board.* If the power goes off in the middle of it, it reads the last lines of the book when it starts again, and it puts the table in order. That's what the log is for. Nobody thinks about it, because nobody needs to see it.

But everything's in there. Each insert, each update, each delete, in the right order. Also the change that somebody made by hand. Also the row that's gone.

**The stream was there all the time.** You only have to read it. This is called **change data capture**, or CDC.

It has two big advantages. The kitchen program doesn't have to know anything about it, and nobody has to change it. And there's no gap between two places, because there's only one place: what isn't in the book hasn't happened.

## Switch it on

In Azure SQL Database, that's two commands. The first one is for the database, and the second one is for the table. For both, you need the rights of the owner, `db_owner`:

```sql
EXEC sys.sp_cdc_enable_db;

EXEC sys.sp_cdc_enable_table
  @source_schema = N'dbo',
  @source_name   = N'stock',
  @role_name     = NULL;
```

`@role_name` says who may read the changes. With `NULL`, there's no special group for it. Whoever may read these columns in the table may also read their changes.

Rahul gets an error at the first line. Azure sells databases in two ways. In the newer one, you choose processor cores (*vCore*), and CDC runs in every size. In the older one, you choose a level (*DTU*), and CDC only runs from level S3 upwards. His database has level S0. So it has to get bigger, and that costs more every month. Kiran asks how much more. He doesn't know. She waits until he's looked it up.

Then it works. From now on, a small job in the database reads the log every 20 seconds and copies the changes of this table into a second table, the **change table**. Kiran takes the tablet and tries it out. She takes 40 cardamom, she adds a kind of kulfi called *test*, and she deletes it again. She waits half a minute, and then they look into the change table. Its name is made of the schema and the name of the table:

```sql
SELECT __$operation, flavour, pieces
FROM cdc.dbo_stock_CT
ORDER BY __$start_lsn, __$seqval, __$operation;
```

There are four lines in it:

| `__$operation` | flavour | pieces | What it means |
|---|---|---|---|
| 3 | cardamom | 120 | Update, how it was *before* |
| 4 | cardamom | 80 | Update, how it is *after* |
| 2 | test | 1 | Insert, the new row |
| 1 | test | 1 | Delete, the row that's gone |

She puts her finger on the last line.

> **Kiran:** "There. It's gone, and I can still see it."

There are some more columns in this table. The most important one is `__$start_lsn`. The *LSN*, the log sequence number, is the place in the book. You'll need it later, because with it, you can say what came first.

> [!WARNING]
> 20 seconds is fixed in Azure SQL Database, and Microsoft doesn't promise an exact time. If you have to react within a few seconds, CDC in Azure SQL Database is too slow. For our kitchen, half a minute is fine. And the job uses the power of the same database. If a table changes very often, test it first.

## Who carries it out of the house?

Now the changes are in a table, in the same database. They have to get out, to Event Hubs, and from there to the four shops. Somebody has to carry them. In Azure, there are four ways for that:

| | A program of your own | Debezium | Fabric Eventstream | Change event streaming |
|---|---|---|---|---|
| What it is | You read the change table yourself | A free, open program that you run | A ready connector in Microsoft Fabric | The database sends the changes itself |
| Needs CDC | Yes | Yes | Yes | No, and it can't be used together with CDC |
| First photo of the table | You build it | It does it | It can do it | No |
| Remembers its place | You build it | It does it, in a place that you choose | The service does it | The database does it |
| Who keeps it running | You | You | Microsoft | Microsoft |
| State in December 2026 | | In use for many years | Some parts are in preview | Preview |

Rahul likes the last one best. There's nothing to run, and the changes go straight from the database to Event Hubs. But two things speak against it today. It's still in **preview**, so Microsoft may change it. And it only sends what changes from now on. The kulfis that are already in the freezer would never be mentioned.

That's the deciding fact: **who takes the first photo?** He'd have to build this part himself, and it's exactly the part where mistakes happen.

If the company already used Fabric, he'd take the Eventstream. It doesn't, so he takes **Debezium**. It has a version that doesn't need Kafka, *Debezium Server*. It's one program in one container, and it can write into an event hub.

```mermaid
flowchart LR
  A["Kitchen app"] --> D[("Stock table")]
  D --> C[("Change table")]
  C --> B["Debezium"]
  B --> E["Event Hubs"]
  E --> S["Shop screens"]
```

*I'd change it when* change event streaming is out of the preview, and the first photo is solved in another way. Then there's one program less that somebody has to look after on a Sunday.

> [!NOTE]
> Debezium reads the change table, and not the log itself. For other databases, like PostgreSQL and MySQL, it reads the log directly.

## What a change looks like

In the change table, an update has two lines, 3 and 4. Debezium takes both of them and makes one event out of them. This is one about Friday's cardamom, a little shortened. Read it slowly, it isn't difficult:

```json
{
  "op": "u",
  "before": { "flavour": "cardamom", "pieces": 120 },
  "after":  { "flavour": "cardamom", "pieces": 80 },
  "source": {
    "table": "stock",
    "commit_lsn": "0000002b:00000bd0:0003",
    "ts_ms": 1781266212000
  },
  "ts_ms": 1781266231000
}
```

- **`op`** is what happened. There are four letters, and you see them in the table below.
- **`before` and `after`** are the row, how it was and how it is. Not only the number that has changed, but each column.
- **`commit_lsn`** is the place in the book.
- **There are two times**, as in chapter 3. The one in `source` says when the database saved the change. The other one says when Debezium worked on it. Here, there are 19 seconds between them.

| `op` | It means | before | after |
|---|---|---|---|
| `c` | Create: a new row | empty | the new row |
| `u` | Update: a changed row | the old row | the new row |
| `d` | Delete: the row is gone | the old row | empty |
| `r` | Read: it was in the first photo | empty | the row |

If Debezium had already been running on Tuesday at three minutes past eleven, the line about the rose would have looked like this: `op` is `d`, before is *rose, 60*, and after is empty. **An empty *after* is a message, too.** It's exactly the message that was missing.

One special case: what if somebody renames a kind of kulfi? The name is the key of the row. So you get two changes, a `d` for the old name and a `c` for the new one. For the shops, a kulfi disappears, and another one appears.

## First a photo, then the changes

Rahul wants to start Debezium right away, on Thursday evening. Kiran thinks about the four screens.

> **Kiran:** "They're empty in the beginning. When does mango come?"
>
> **Rahul:** "When mango changes."
>
> **Kiran:** "And if nobody buys mango until Saturday?"

Then there's no mango until Saturday, on any screen. The book only began today. What was in the freezer before that isn't in it.

So you need a **snapshot** first, a photo of the whole table. Debezium does that by itself at the first start. Each row of the photo is an event with the letter `r`. After that come the changes.

But when exactly do you take the photo? Between the photo and the first change, there mustn't be a hole. Look at the order:

```mermaid
sequenceDiagram
  participant D as Debezium
  participant S as Stock database
  participant E as Event Hubs
  D->>S: which place in the book?
  S-->>D: place 900
  D->>S: photo of the table
  S-->>D: all the rows
  D->>E: every row, with r
  D->>S: all changes after 900
  S-->>D: 901, 902, 903
  D->>E: every change, in order
```

First it asks for the place in the book, and only then does it take the photo. If somebody takes a tray in between, the change is perhaps already in the photo, and it comes once more afterwards. That doesn't hurt, as you'll see soon. The other way round, a change could fall into the gap between the two, and nobody would ever notice.

**Better twice than never.** You know this rule from the milk book in chapter 2: first the work, then the bookmark.

Debezium has a bookmark, too. It writes down which place in the book it has reached. Rahul puts this file on a disk that's still there when the container is gone. Otherwise, it would begin with a new photo after each restart.

<details><summary>Show the settings</summary>

This is only the shape, for Debezium 3.8. The lines for signing in are left out.

```properties
debezium.source.connector.class=io.debezium.connector.sqlserver.SqlServerConnector
debezium.source.database.names=kulfi
debezium.source.topic.prefix=kitchen
debezium.source.table.include.list=dbo.stock
debezium.source.snapshot.mode=initial
debezium.source.snapshot.isolation.mode=snapshot
debezium.source.include.schema.changes=false
debezium.source.tombstones.on.delete=false
debezium.source.offset.storage.file.filename=/data/place.dat
debezium.source.schema.history.internal=io.debezium.storage.file.history.FileSchemaHistory
debezium.source.schema.history.internal.file.filename=/data/columns.dat
debezium.sink.type=eventhubs
debezium.sink.eventhubs.hubname=stock-changes
debezium.format.key.schemas.enable=false
debezium.format.value.schemas.enable=false
```

- `snapshot.mode=initial` means a photo at the first start, and then the changes.
- With `isolation.mode=snapshot`, the kitchen can go on working during the photo. Without this line, Debezium locks the rows until the photo is finished.
- Debezium can also send a message when the table itself gets a new shape. Our screens don't understand that, so it's switched off.
- After a delete, Debezium normally sends a second, empty message, a *tombstone*. It's only for a log that cleans itself up. Our screens don't need it, so it's switched off.
- The documentation of Debezium names only a connection string for signing in to Event Hubs. So take a key that may only *send*, and only to this one hub. Put it into a store for secrets, and not into this file.

</details>

## Friday: everybody can read it

Friday, 12 June, at twenty to six in the evening. Debezium is running. On all four screens, there are three kinds of kulfi. Kiran takes a tray from the freezer, and she counts. After 26 seconds, the number changes in all the shops. Rahul leans back.

Then her phone rings.

> **The man with four shops:** "Who eats too many samples?"
>
> **Kiran:** "Pardon?"
>
> **The man with four shops:** "It says here: *Cardamom 80. The man with four shops eats too many samples.* I have customers here. They're reading it, too."

The table has a column that's called `note`. For two years, Rajesh has typed into it whatever he was thinking. There was never anybody who read it.

Debezium takes each row as it is, with all its columns. And the screens show what they get. Under pistachio, there's *Sonu always wants the biggest one.* And under mango: *Don't tell anybody that I like it better than cardamom.*

Kiran has to sit down. It takes her a while until she can speak again.

> **Kiran:** "I'm very sorry."
>
> **The man with four shops:** "I ate *five*."

This time, it was only funny. But think of a table with customers. There'd be names in it, phone numbers and addresses, and each change would carry them to every reader, and each reader would keep them. So you choose the columns on purpose, and you choose them *as early as possible*. What isn't in the change table can't leave the house. Rahul switches CDC off for this table and on again, with a list:

```sql
EXEC sys.sp_cdc_disable_table
  @source_schema = N'dbo',
  @source_name = N'stock',
  @capture_instance = N'all';

EXEC sys.sp_cdc_enable_table
  @source_schema = N'dbo',
  @source_name = N'stock',
  @role_name = NULL,
  @captured_column_list = N'flavour, pieces';
```

The key has to be in this list, or the command gives an error. He writes the same two columns into the settings of Debezium, so that they count for the photo, too. The order is important here, because CDC writes nothing down between *off* and *on*:

1. He stops Debezium, and only then does he switch CDC off and on again.
2. He makes a new, empty event hub, and he deletes Debezium's bookmark. So it begins with a new photo, and this photo also closes the short gap.
3. The screens empty their copies and read from the new event hub.
4. He deletes the old event hub. What's in a log stays there until its time is over, and nobody can take out a single line.

There's a second lesson in it, and it's easy to forget. Until last week, `stock` was a table that only the kitchen used. If somebody had called the column `pieces` *count* instead, nobody would have noticed. Now four shops depend on it. **As soon as somebody else reads your changes, your table is a promise.** Write down which columns belong to it, and tell the readers before you change one of them.

## Build the copy

What does a screen do with an event? It has a small table of its own, a copy of the stock, and it saves this copy on its own disk. (A screen that has lost its copy begins at the start of the log again. If the photo isn't in there any more, it needs a new one.) The rule for it has only two lines:

- If there's an `after`, write this row into the copy. It doesn't matter if it was there before.
- If there's no `after`, take the row with this key out of the copy.

`c`, `u` and `r` are all the same for the copy: *write it down*. This is called an **upsert**, an update or an insert.

Two old friends come back here.

**The order.** If *80* and *120* change places, the wrong number stays on the screen. Debezium takes the key of the row as the key of the event, so here it's the kind of kulfi. You know what that does from chapter 2: all the changes with the same key go into the same book, and there they stay in order. Between cardamom and mango, the order isn't certain, and for a screen, that isn't important.

**Twice.** After a crash, Debezium begins at its last bookmark, and some changes come once more. For the copy, that's not a problem. Writing 80 twice is still 80. The number may jump back for a moment, and then it's right again. That works because the event says how it *is*, "80", and not what to do, "take away 40". **Send the new value, and not the difference.** Then twice doesn't hurt.

But be careful as soon as you *count* the changes. If you add up how many pieces went out today, then a change that comes twice counts twice. For that, you need the place in the book: remember the last place for each key, and skip everything that isn't newer. (In a real event, the place has several parts: `commit_lsn`, `change_lsn` and `event_serial_no`. Compare all of them. Two changes that were saved together have the same `commit_lsn`.) It's the small list of times from chapter 6, only that the place is better than a time.

## Try it yourself: ask or read

Here are four minutes from Tuesday, with the photo and seven changes. The program can ask the table every minute, or it can read the book. Save it as `copy.py`. `None` means that the row is gone.

```python
READER = "ask"           # "ask", "read" or "twice"

photo = {"cardamom": 120, "mango": 40, "pistachio": 80, "rose": 60}      # Tuesday, 11:01
changes = [              # place in the book, time, flavour, pieces before, pieces after
    (1, "11:01:10", "cardamom", 120, 80),
    (2, "11:01:40", "cardamom", 80, 120),
    (3, "11:02:20", "pistachio", 80, 50),
    (4, "11:03:05", "rose", 60, None),       # None: the row is gone
    (5, "11:03:30", "mango", 40, 0),
    (6, "11:03:50", "mango", 0, 40),
    (7, "11:04:15", "cardamom", 120, 90),
]

def write(table, flavour, pieces):
    if pieces is None:
        table.pop(flavour, None)
    else:
        table[flavour] = pieces
```

The second part goes right below it, in the same file. It has the kitchen's table and the shop's copy, and it counts how many pieces went out:

```python
kitchen, shop, went_out, last = dict(photo), dict(photo), 0, "11:01"
if READER == "ask":                          # look at the table once a minute
    for minute in ["11:02", "11:03", "11:04", "11:05"]:
        new = [c for c in changes if last < c[1] <= minute]
        for c in new:
            write(kitchen, c[2], c[4])
        for flavour in {c[2] for c in new} & set(kitchen):       # only rows that are still there
            went_out += max(0, shop[flavour] - kitchen[flavour])
            shop[flavour] = kitchen[flavour]
        last = minute
else:                                        # read the book, line by line
    again = changes[4:6] if READER == "twice" else []            # lines 5 and 6 come twice
    for place, time, flavour, before, after in changes[:6] + again + changes[6:]:
        went_out += max(0, before - (after or 0))
        write(shop, flavour, after)
        write(kitchen, flavour, after)

print("kitchen:", dict(sorted(kitchen.items())))
print("shop:   ", dict(sorted(shop.items())))
print("went out:", went_out)
```

Run it with `python3 copy.py`, three times, with another word in the first line each time:

| `READER` | Rose in the shop | The other three | Pieces that went out |
|---|---|---|---|
| `"ask"` | **60, and it's wrong** | right | **60, and it's wrong** |
| `"read"` | gone, right | right | 200 |
| `"twice"` | gone, right | right | **240, and it's wrong** |

With *ask*, three of four numbers are right, and that's why nobody noticed it for two days. The sum is wrong, too, because it only sees the difference between two looks. With *twice*, the copy is right, and only the sum is wrong.

Now repair the last row of this table. You need three short lines. Which ones?

<details><summary>Show answer</summary>

Before the loop, `last_place = 0`. As the first thing in the loop, `if place <= last_place: continue`, and then `last_place = place`. Here, all the lines are in one book, so one number is enough. In a real stream with several partitions, you need one for each key. Then *twice* also gives 200.

</details>

No Python? The [lab for this chapter](#labs/lab-st-cdc) runs in your browser.

## A change doesn't say why

200 pieces went out in these four minutes. The man with four shops would be very happy about that. *200 sold!*

But look at line 4. The sixty rose kulfis weren't sold. Rajesh poured them away, because they tasted like soap. In the book of the database, both of them look nearly the same: before 60, and after that, nothing. And line 5, the forty pieces of mango? Did a cart take them, or did somebody drop the tray?

CDC doesn't know that. It sees *that* a row has changed, and not *why*. **It tells you what the hand did, and not what the head was thinking.**

If somebody needs the reason, the reason has to be written down as well. There are two ways:

| | Change data capture | An event with a meaning |
|---|---|---|
| It says | "pieces was 60, and now the row is gone" | "60 rose thrown away, reason: taste" |
| Who writes it | The database, by itself | The program, on purpose |
| You have to change the program | No | Yes |
| If the table is rebuilt | The readers notice it | The readers don't notice it |
| Good for | Copies, screens, search, a data lake | Other teams that have to act on it |

The deciding question is: **does the reader want to know how it is, or what it means?** The four screens only want to know how it is. So for them, CDC is right.

If you want both, there's a nice way. The program writes a line with the reason into an outbox table, together with the change. And CDC carries exactly this table out, and not the inner ones. Then the readers don't see how your tables are built, and no message gets lost.

## When nobody reads the book

A database throws the old lines of its log away when it doesn't need them any more. With CDC, there's one more who wants to read them first. That's why some new things can go wrong:

| What happens | What you notice | What helps |
|---|---|---|
| The small job in the database can't keep up | The log grows, and in the worst case, nobody can write any more | An alert on the size of the log |
| Debezium stands still for a long weekend | If you don't change it, the change table keeps its lines for 3 days. After that, there's a hole | An alert on the delay. If it was longer, a new photo, by hand or with the setting `snapshot.mode=when_needed` |
| A new column comes into the table | It's missing in the changes, and there's no error | Switch CDC on a second time for this table, with the new list, and then remove the old one. Two at a time are allowed |
| Somebody changes all the rows at once | A flood: two lines in the change table, and one event for each row | Tell the readers before, or do it in small steps |
| Nothing comes | Is it quiet, or is it broken? | A heartbeat: a small row that's changed every minute, and has to arrive |

You know the last line already. Silence can mean two things. In chapter 7, it was a seller who didn't answer. Here, it's a kitchen where nobody takes a tray, or a program that stopped at noon. So Kiran wants one more thing on the four screens, at the bottom, in small letters: *as of 17:41*. This time comes from the last event, and that can also be a heartbeat. So it moves on when nobody takes a tray.

> **Kiran:** "He asked for right now. We don't have that. We have half a minute ago."
>
> **Rahul:** "He won't like it."
>
> **Kiran:** "He'll like it better than a number without an age."

She writes line 6 on the page on the door: *Screens are old? Look at Debezium. Is it off? Start it. It knows its place. Off for more than three days? Call Rahul.*

## Other databases have a book, too

The idea is the same nearly everywhere. Only the book has a different name, and some of them have a trap:

| Database | The book | Watch out |
|---|---|---|
| Azure SQL, SQL Server | Transaction log, read by CDC | The change table has a time limit |
| PostgreSQL | Write-ahead log | It keeps its log until the reader has it, and the disk can get full. And in the normal setting, an update doesn't show the old values |
| MySQL | Binary log | It must be kept long enough |
| Azure Cosmos DB | Change feed | In the usual mode, it doesn't show what was deleted |

Look at the last line. *It doesn't show what was deleted.* That's the rose again! In Cosmos DB, there's a second mode that shows deletes, too. If you take the usual one, you have to mark the rows as gone.

So with each new tool, ask three questions before you believe it: does it show what's **gone**? Does it show **every step**, or only the last one? And does it show what was there **before I came**?

If you want to see all this for large databases, with sizes, settings and code, read [the chapter about connecting databases safely](#de-oltp-ingestion).

The commands on this page were checked with the documentation of Microsoft and Debezium in December 2026. They weren't run in Azure. The program with the four minutes was run, and its results are the ones in the table.

## Production checklist: before others read your changes

- You know what the reader needs: only the newest value, or each step, or the reason.
- Deletes arrive, and you've tried it with a real row.
- The database is big enough for CDC, and you know what that costs.
- Only the columns that somebody needs are captured. No notes, no personal data by accident.
- There was a first photo, and the changes begin before it, and not after it.
- The key of the event is the key of the row.
- The copy can take the same change twice. If you count, you check the place in the book.
- The bookmark of the connector is kept in a safe place.
- An alert goes out if the delay or the log grows. It comes long before the three days are over.
- A heartbeat shows the difference between quiet and broken.
- Each screen says how old its numbers are.
- The readers know which columns are a promise, and who tells them about a change.

## Interview corner

"How do you get data out of a running database in real time?" Many candidates say *Debezium* and stop. Begin with the row that's gone.

**1. What's change data capture, and why not simply ask the table every minute?**

<details><summary>Show answer</summary>

CDC reads the changes of a table from the transaction log. So it sees each insert, update and delete, in the order in which they were saved, and the application doesn't have to be changed. A query with `changed_at > last` doesn't see deleted rows, it misses what happens between two looks, and it depends on a column that everybody must set correctly. For a small table without deletes and a report in the evening, asking is still fine, and it's much simpler.

</details>

**2. What's the problem with writing to the database and then sending a message?**

<details><summary>Show answer</summary>

These are two systems without a common transaction. If the program crashes between them, one knows it and the other one doesn't, and there's no error that would tell me. I'd write a message into an outbox table in the same transaction, or I'd read the changes with CDC. In both cases, there's only one place where it's decided if something has happened.

</details>

**3. How do you start with a table that already has a million rows?**

<details><summary>Show answer</summary>

With a snapshot. The connector first notes its place in the log, then it reads all the rows, and then it sends the changes from that place on. So nothing can fall into a gap. Some changes may come twice, and the reader has to be able to handle that. For a very large table, I'd plan the first photo for a quiet time, because it's a big read on the source. I also check that it doesn't lock the table.

</details>

**4. How does the reader keep a correct copy if events can come twice?**

<details><summary>Show answer</summary>

It writes the *after* values with an upsert by key, and it deletes if there's no *after*. That gives the same result if it's done twice. The order is kept for each key, because the key of the row is the partition key. If I add something up, I also keep the last full log position for each key, and I skip events that aren't newer.

</details>

**5. The CDC connector was off from Friday evening until Tuesday morning. What do you check?**

<details><summary>Show answer</summary>

First, if the change table still has all the lines since the last bookmark. The default is three days, and this was longer. If lines are missing, the connector needs a new snapshot, and I tell the readers that the steps in between are lost. I also look at the size of the log on the source. Then I set an alert on the delay, and I choose how long to keep the changes by the longest break that I expect.

</details>

**6. A team wants to use your CDC stream to send a message to customers when an order is cancelled. Good idea?**

<details><summary>Show answer</summary>

I'd be careful. CDC says that a column went from one value to another. It doesn't say why, and it shows the inner tables of my service. If I rebuild a table, their messages break. For something that others act on, I'd send an event with a meaning, *order cancelled, reason*, by way of an outbox. CDC can carry this outbox table.

</details>

## Check your understanding

**1. A program asks every minute for rows with a newer `changed_at`. Name two things that it never sees.**

<details><summary>Show answer</summary>

It never sees rows that were deleted, because they aren't there to answer. And it doesn't see values that came and went between two looks. It also misses each change where nobody has set `changed_at`.

</details>

**2. An event has a *before* and an empty *after*. What happened, and what does the copy do?**

<details><summary>Show answer</summary>

The row was deleted. The copy takes out the row with this key. If the row isn't there any more, because the event came twice, nothing happens.

</details>

**3. Somebody takes the photo first and writes down the place in the log ten seconds later. What can go wrong?**

<details><summary>Show answer</summary>

A change in these ten seconds isn't in the photo, and it's before the place in the log. So it never comes. The copy is wrong, and it stays wrong until this row is changed again. The other order can only bring a change twice, and that doesn't hurt.

</details>

**4. An event says "take away 40", and another one says "now 80". Which one do you want for a copy?**

<details><summary>Show answer</summary>

"Now 80". If it comes twice, the result is the same. With "take away 40", a second one would make the number wrong. And if one is missing, the next "now" repairs it.

</details>

## Key takeaways

Saturday, 13 June. At twelve minutes past ten in the morning, a new line comes onto all four screens. Nobody has called, and nobody has written a message.

> *Rose 60*

Rajesh hadn't come home until Friday evening. He'd driven to a village where the roses grow, and he'd tasted at nine doors. At night, he stood in the kitchen alone.

In the evening, he brings the box himself. Kiran and Rahul carry the other end. There are coloured lights in the garden, and there's a brass band, a small one. On two golden chairs, there's an old couple. They're both holding a kulfi, and they aren't saying anything. The woman has closed her eyes.

> **The old woman:** "That's the one."

Rajesh has something under his arm. It's a thick book with a brown cover. He's put a peanut shell between two pages, as a bookmark. He opens it there, and he lays it in her lap.

It isn't his writing. It's his father's, very careful, in blue ink. The small milk shop around the corner was his:

> *13 June 1976, 20:40. Milk shop at the school corner.*
>
> *2 kulfi, rose. Not paid. The groom has no pockets.*

She reads it aloud. Then she turns her head, very slowly.

> **The old woman:** "You told me that you'd paid."
>
> **The old man:** "I meant to. The next day."
>
> **The old woman:** "For fifty *years*, you've told me that you treated me."

The band has stopped playing, because the drummer wants to hear it, too. The old man looks at Rajesh for help. Rajesh looks at the lights.

In that shop, there was also a board. It was wiped every evening, and nobody knows what was on it. But the book was written first.

> **The old man:** "What do I owe you?"

Rajesh thinks about it. He looks over at the drummer. And the old man understands. He puts down his kulfi, he stands up, and he holds out his hand to his wife. They haven't danced for a long time, and it isn't a long dance.

Then Rajesh takes the pencil. He doesn't cross out the old line, and he doesn't rub it out. You don't do that in a book. He writes a new one below it:

> *13 June 2026, 21:15. Paid.*

- A table shows how things are. The changes show how they became so. Only one of them can be made from the other.
- What's gone doesn't answer a question. So test a delete first.
- Don't write to two places one after the other. One of them will be missing one day.
- The database writes each change into its book first. Read the book.
- First the place, then the photo, then the changes. Better twice than never.
- Send the new value, and not the difference.
- Choose the columns before somebody else reads them.
- A change says what happened. For the reason, somebody has to write a line.
- A number needs its age.

On Sunday, Rahul makes a list of everything that's running now. Stream Analytics for the alarm. Two programs in Python. Debezium. And yesterday, at the party, the man with four shops introduced him to his cousin, who works with streams as well. "Stream Analytics?" the cousin asked. "Why not Flink? Or Spark?" Rahul talked for ten minutes, and on the way home, he noticed that he hadn't answered. Which tool is right for which job, and how do you decide it without a cousin? That's chapter 10.

## Next steps

- Practise now, in the browser: [The kite in the window](#labs/lab-st-cdc). You build a copy from a photo and a list of changes, and the page checks it.
- Read again how one line can stop everything: [Ch 8 · A kulfi in each hand](#st-stream-analytics).
- See how a program sends a message without losing it: [the outbox](#messaging-outbox).

## Sources

- Microsoft Learn: [Change data capture with Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/change-data-capture-overview)
- Microsoft Learn: [What is change data capture?](https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/about-change-data-capture-sql-server)
- Microsoft Learn: [The columns of a change table](https://learn.microsoft.com/en-us/sql/relational-databases/system-tables/cdc-capture-instance-ct-transact-sql)
- Microsoft Learn: [Switch on CDC for a table](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sys-sp-cdc-enable-table-transact-sql)
- Microsoft Learn: [Change event streaming, in preview](https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/change-event-streaming/overview)
- Microsoft Learn: [Azure SQL Database CDC in Fabric Eventstream](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/event-streams/add-source-azure-sql-database-change-data-capture)
- Microsoft Learn: [The modes of the Cosmos DB change feed](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed-modes)
- Debezium: [The connector for SQL Server](https://debezium.io/documentation/reference/stable/connectors/sqlserver.html)
- Debezium: [Debezium Server and its outputs](https://debezium.io/documentation/reference/stable/operations/debezium-server.html)
