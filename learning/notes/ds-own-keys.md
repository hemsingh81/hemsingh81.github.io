---
title: Ch 1 · The list on the fridge
track: Who May See What, from Zero
date: 2026-12-29
summary: Learn who may see what in a database, with logins, roles and GRANT, and why everybody needs a key of their own. A washing plan hangs on a fridge, and it tells eight people a secret. Then a new password stops seven lunches. Every PostgreSQL query on the page ran on a real database.
---

On Monday evening, Pankaj prints a plan for the washing machine. On Tuesday morning, a key lies on the kitchen table, and room 4 is empty. After this page, you can give every person and every program their own key to the data. And you know how to check that it opens nothing else.

## Learning objectives

After reading this page, you'll be able to:

- Say why one shared login is a problem, even when everybody is honest.
- Write down who needs which data, and for what, before you touch the database.
- Create users and roles, and give rights with `GRANT`.
- Put private data into its own table, so that a `SELECT *` can't show it.
- Test your rights as somebody else, and see the word "denied" with your own eyes.
- Take an old login away without stopping the work.

## In short

A database can do more than answer. It can also ask: **who are you, and may you see this?** But it can only do that if everybody has their own name.

It works in three steps:

1. Every person and every program gets their own **user**.
2. For each kind of work, there's a **role**. A role is like a ring of keys.
3. With `GRANT`, you hang keys on the ring. Then you give the ring to the user.

The most important rule is called **least privilege**: each one gets what the work needs, and nothing more. That isn't because you don't trust people. It's because honest people make mistakes, too. If a query can't reach a secret, it can't print it by accident.

You need a little SQL for this page: [Ch 1 · Ask one table a question](#sql-select) is enough. If you want to try the changes yourself, [Ch 6 · Change data safely](#sql-change) helps.

## Words you need

| Word | Simple meaning |
|---|---|
| User, login | The name with which somebody signs in |
| Role | A group of rights for one kind of work, like a ring of keys |
| Right, permission | One thing that you may do with one table, for example read it |
| `GRANT` | Give a right |
| `REVOKE` | Take a right back that was given before |
| `DENY` | Forbid something. SQL Server has it, PostgreSQL doesn't |
| Least privilege | Only what the work needs, and nothing more |
| Owner | The one the table belongs to. In PostgreSQL, that's whoever made it. Rights don't stop the owner |
| Microsoft Entra ID | A company's list of its people, groups and programs, kept in Microsoft's cloud |

## Tuesday, 7:10: a key on the kitchen table

Chaabi Ghar has three houses in Jaipur: Neem, Peepal and Mango. *Chaabi* means key. Nine young people live there, each in a small room. Some study, some have their first job.

Sunita founded it. On her belt, she wears a ring with 31 keys. You always hear her before you see her.

Kavya looks after Neem House. On this Tuesday, 8 September 2026, she comes into the kitchen at ten past seven. She wants to make tea. On the table lies a key with a blue ribbon. It's the key to room 4.

She goes up the stairs and knocks. Nobody answers. The bed is made. The bag is gone. Only a folded blanket is still there.

Room 4 is Radha's room.

Kavya goes back to the kitchen. And now she sees what's hanging on the fridge, under a magnet that looks like a mango. It's the new plan for the washing machine. There's only one machine for all three houses, so all nine names are on it.

But a washing plan needs only three columns from the database: name, house and room. This one has eight.

## A list with eight columns

Pankaj looks after Peepal and Mango. Yesterday at 18:40, he needed the names, houses and rooms for the plan. He isn't a programmer. Somebody once wrote a line on a piece of paper for him, and it always works:

```sql
SELECT * FROM residents ORDER BY id;
```

The star means: **all columns**. He printed the result, wrote a day beside each name, and hung it up. He was in a hurry, because the bus was coming.

These are four of the nine lines, and only five of the eight columns:

| name | house | room | rent | note |
|---|---|---|---|---|
| Geeta | Neem | 1 | 6000 | |
| Raju | Neem | 2 | 6000 | |
| Sonu | Neem | 3 | 6000 | |
| Radha | Neem | 4 | 3000 | Father's shop burnt down. Half the rent until it opens again. Please keep it to yourself. |

Phone numbers and birthdays were on it, too. Eight people pay 6,000 rupees a month. One pays 3,000. And beside it stands why.

Sunita had promised Radha in June that nobody would ever know.

> **Pankaj:** "I only wanted names and rooms! I didn't even look at the rest."
>
> **Kavya:** "I know. But everybody else did."

Nobody broke in, nobody lied, and nobody wanted to hurt Radha. Pankaj asked for a towel, and the database gave him the whole cupboard.

> **Rule:** Don't write `SELECT *` for a list that other people will see. Name the columns: `SELECT name, house, room FROM residents`. Then a new column can't slip in, either.

That rule is good. But it's only a promise. On the next busy evening, somebody will forget it. So let's look for something that doesn't depend on a good memory.

## Who was it? The database can't say

At nine, Sunita comes into the kitchen. The 31 keys are quiet, because she holds them in her hand. She reads the list from top to bottom. Then she takes it off the fridge, folds it, and folds it again.

> **Sunita:** "Who can open this table?"

Kavya looks into the log of the database, the book in which it writes down who signed in. (Somebody has to switch on such a log. Here, luckily, somebody had.) Between 18:30 and 18:45 yesterday, there are three lines. All three have the same name: `office`.

`office` is Kavya. `office` is also Pankaj, and Sunita herself. It's the little screen at Gopal's tea stall that shows how many lunches he has to bring. It's Sunita's program for the rent. They all sign in with the same name and the same password. It's written on a yellow note under the keyboard.

```mermaid
flowchart LR
  A["Kavya"] --> E["Login office"]
  B["Pankaj"] --> E
  S["Sunita"] --> E
  C["Lunch screen"] --> E
  D["Rent program"] --> E
  E --> F["All tables"]
```

With one login for everybody, two things are impossible:

- **You can't tell who it was.** Here, Pankaj said it himself. On another day, nobody will.
- **You can't give different rights.** The database sees only one person. Either `office` may read the rent, or it may not. There's no "Sunita yes, Pankaj no".

You can ask the database who it thinks you are:

```sql
SELECT current_user;
```

Whoever asks in this office gets the same answer: `office`.

## The quick answer: a new password

Sunita does what many people would do. At half past nine, she changes the password and tells nobody.

> **Sunita:** "So. Now only I can get in. Now it's safe."

And it is safe. For a little more than two hours.

- **11:45.** At the tea stall, Gopal looks at his screen. Every day, it says how many lunches to bring. Today it's empty. So he brings none.
- **12:30.** Six people sit in front of seven empty plates. The seventh one is Radha's. Geeta has an exam at two.
- **12:50.** A man wants to repair the tap in Peepal House. Pankaj can't look up which room it is. He knocks at the doors of all three rooms.
- **13:10.** Sunita's phone rings for the fourteenth time. She gives Kavya the new password, and then Pankaj, and then the man who looks after Gopal's screen. Kavya types it into the settings file that all the programs of the office share.

At two o'clock, four people know the new password. Pankaj has written it on his hand.

> **Kavya:** "Now we're exactly where we were this morning. Only hungry."

There are two ways to get this wrong. You can give too much, and a secret hangs on the fridge. Or you give too little, and nobody can work. Then people look for a way around the lock, and they always find one: a paper, a photo, a hand.

> **Rule:** A lock that stops the work doesn't stay closed. Before you take a right away, find out who needs it.

## Three questions before any lock

At three, Shweta comes. She looks after security for several small companies in the city, and there's always a small open padlock in her bag. She puts it on the table. Then she looks at Sunita's belt.

> **Shweta:** "31 keys. Does Pankaj have a ring like that?"
>
> **Sunita:** "Of course not! He gets the keys to the two front doors and the cellar. What would he do with the key to a room?"
>
> **Shweta:** "And why does your computer have only one key, and it opens everything?"

Sunita opens her mouth. Then she closes it again.

They don't start with the computer. They start with a sheet of paper and three questions:

1. **Who** is working here? People and programs.
2. **What** do they need for it? Which table?
3. **What do they do** with it? Only read, or also add, change, delete?

This is their sheet:

| Who | Names, houses, rooms | Rent and the reason | Lunches |
|---|---|---|---|
| Kavya and Pankaj, they run the houses | read, add, change | nothing | read, add, delete |
| Sunita and her rent program | read | read, add, change | nothing |
| The screen at the tea stall | nothing | nothing | read |

Look at the last line. Since the summer, a screen on a tea stall could have read why Radha pays half. It only needs one number a day.

And look at the word *nothing* for Sunita. She founded Chaabi Ghar. But she never counts lunches. Rights follow the work, and not how important somebody is.

> **What decides it?** Ask: "What stops tomorrow morning, if they don't have this right?" If the answer is "nothing", they don't need it.

## What's private gets a table of its own

On the sheet, "names and rooms" and "rent and the reason" are two columns. In the database, they're one table. That's the real problem. A right for a table opens the **whole** table.

So they first make two tables out of one. What different people may see goes into different tables:

```sql
BEGIN;

CREATE TABLE agreements (
  resident_id int PRIMARY KEY REFERENCES residents,
  rent        int NOT NULL,
  note        text
);

INSERT INTO agreements (resident_id, rent, note)
SELECT id, rent, note FROM residents;

ALTER TABLE residents
  DROP COLUMN rent,
  DROP COLUMN note;

COMMIT;
```

- The new table `agreements` gets the number of the person, the rent and the note.
- `INSERT ... SELECT` carries the nine lines over.
- Only then do the two columns disappear from `residents`.
- `BEGIN` and `COMMIT` hold it together. If one step fails, nothing has happened.

Now Pankaj's old line, `SELECT * FROM residents`, shows six columns. No rent, and no note. The star is still a bad habit, but it can't reach the secret any more.

It's like the letters in an office. The post lies on the desk, where everybody can find theirs. The contracts are in a drawer with a lock. Nobody has to remember not to read them.

> **Watch out!** Sunita's rent program looks for the rent in the old place. It has to learn the new place, and it needs a new name and a new right, too. They come in the next sections. So they first try everything on a copy of the database, and then do all of it in one go, this afternoon. More about such changes: [Ch 6 · Change data safely](#sql-change).

There are other ways to hide columns: a right for single columns, a view, or a mask that shows only stars. They're good when you can't change the table. We'll meet them later in this track. If you can still choose, a table of its own is the simplest one, because everybody understands it.

## Everybody gets their own name

Now each person and each program gets a user of their own. Shweta types these lines with the administrator's account. It owns the tables, and from now on nobody uses it for daily work:

```sql
CREATE ROLE kavya        LOGIN;
CREATE ROLE pankaj       LOGIN;
CREATE ROLE sunita       LOGIN;
CREATE ROLE lunch_screen LOGIN;
CREATE ROLE rent_program LOGIN;
```

In PostgreSQL, users and groups are both called *role*. The word `LOGIN` makes the difference: this one may sign in. How they prove who they are, with a password or with a company account, is a second step. In Azure, you need no password for it at all. More about that below.

From this evening on, the log no longer says `office`. It says `pankaj`, `kavya`, `lunch_screen`. But this log only tells you who came in. What they read is a second log, for example with the extension pgAudit.

> **Pankaj:** "So that you know it was me?"
>
> **Shweta:** "So that we know it when it *wasn't* you."

He thinks about that for a moment. Then he washes the password off his hand.

Programs need this as much as people. If the lunch screen and the rent program share a name, a mistake in one of them can touch the data of the other. And if you want to switch one of them off, you switch off both.

> **Rule:** One name for each person, one for each program. A name that two people share belongs to nobody.

## A role is a ring of keys

You could now give each user their rights, one after the other. With five users, that works. But in October, Kavya goes on holiday, and somebody has to do her work. What did she have, exactly? And who remembers to take it all back?

Loose keys get lost, so you put them on a ring. And you make one ring for each kind of work. In a database, that ring is a **role**:

```sql
CREATE ROLE house_manager;
CREATE ROLE rent_office;

GRANT house_manager TO kavya, pankaj;
GRANT rent_office   TO sunita, rent_program;
```

The two new roles have no `LOGIN`. Nobody can sign in as `house_manager`. It's only a ring, and rings don't open doors by themselves. Somebody has to hold them.

```mermaid
flowchart LR
  A["Kavya"] --> C["House manager"]
  B["Pankaj"] --> C
  D["Sunita"] --> E["Rent office"]
  H["Rent program"] --> E
  C --> F["Residents"]
  E --> F
  E --> G["Agreements"]
```

Read the drawing from right to left. Who can reach *Agreements*? Only one line leads there. With loose rights for each person, you would have to look at every single user to answer that question.

Give the role the name of the **work**, not the name of a person. Pankaj will leave one day. The work will still be there.

## GRANT: exactly these keys

Now they hang the keys on the rings. For a table, `GRANT` always has three parts: **what** you may do, on **which table**, and **who**.

```sql
GRANT SELECT, INSERT, UPDATE ON residents  TO house_manager;
GRANT SELECT, INSERT, DELETE ON lunches    TO house_manager;

GRANT SELECT                 ON residents  TO rent_office;
GRANT SELECT, INSERT, UPDATE ON agreements TO rent_office;

GRANT SELECT                 ON lunches    TO lunch_screen;
```

It's the sheet of paper from three o'clock, only in another language. Lay them side by side and compare each line. The lunch screen gets its key directly, because it's one program with one key. As soon as a second one needs the same, make a role.

Four words are enough for most tables:

| Right | What it allows |
|---|---|
| `SELECT` | Read rows |
| `INSERT` | Add new rows |
| `UPDATE` | Change values in rows that are there |
| `DELETE` | Take rows away |

Look at what is **not** there. The house managers may not delete a resident. If somebody moves out, that's a change, and the line stays. Nobody forbade it. Nobody has allowed it, and that's enough.

> **Watch out!** You'll see lines such as `GRANT ALL` in many examples. It's quick, and it works at once. But *all* contains rights that nobody thinks of, for example emptying the whole table with one command. The old `office` had exactly that.

Three red messages come up often at the beginning, and each has a simple reason:

- **The table is in its own schema**, a kind of folder for tables. Then the role also needs `GRANT USAGE ON SCHEMA`.
- **An `UPDATE` with a `WHERE` is denied.** To find the row, the role must also be allowed to read: `SELECT`.
- **An `INSERT` is denied, although it's allowed.** Perhaps the number comes from a counter, a `serial` column. The counter needs a right of its own: `USAGE` on the sequence.

And one word to be careful with: a right for `PUBLIC` is a right for everybody.

## Test it as somebody else

It's twenty to six. Everything is typed in, and no error has come.

> **Kavya:** "So we're finished?"
>
> **Shweta:** "How do you know that a door is locked?"

Kavya looks at the small padlock on the table. She takes it, presses it shut, and pulls.

You have to pull at a right, too. As the owner of the tables, you can see everything, always. So your own test says nothing. In PostgreSQL, an administrator can work under somebody else's name for a moment:

```sql
SET ROLE pankaj;

SELECT name, house, room FROM residents ORDER BY id;

SELECT * FROM agreements;

RESET ROLE;
```

The first question brings nine names with their houses and rooms. The second one brings one line:

`ERROR: permission denied for table agreements`

Kavya reads it aloud. It's the first red message in her life that she likes.

> **Watch out!** Some tools stop at a red message, and then the last line never runs. Check with `SELECT current_user;` that you're yourself again. And since version 16, an administrator who isn't a superuser needs one more line before the test: `GRANT pankaj TO` and their own name.

Always test both directions:

| As | Try this | It should |
|---|---|---|
| Pankaj | Read names and rooms | work |
| Pankaj | Read the agreements | be denied |
| Pankaj | Delete a resident | be denied |
| Sunita | Read names and rent together | work |
| Lunch screen | Count today's lunches | work: 7 |
| Lunch screen | Read the residents | be denied |

The lines with "work" are just as important as the others. If you only test what must be closed, you find out about the rest at 12:30, from six hungry people.

> **Rule:** A right that nobody has tested is only a wish. Test each role once with something that must work, and once with something that must not.

## A new table begins closed

A week later, somebody will make a new table, for the visitors perhaps. Who can read it then?

In PostgreSQL: nobody but the owner. Shweta shows it with an empty table:

```sql
CREATE TABLE visitors (id int PRIMARY KEY, name text);

SET ROLE pankaj;
SELECT * FROM visitors;
RESET ROLE;
```

`ERROR: permission denied for table visitors`

That's the safer way. If somebody forgets to think about rights, the table is closed. A person complains, and you open it. If it were open, nobody would complain, and you would never hear of it.

But you can lose this protection with one wide key. SQL Server has ready-made roles, and one of them is called `db_datareader`. It may read **every** table of the database. That's a right for the whole house, so rooms that are built later are included. On the day when somebody makes the table `agreements`, all readers can read it at once.

PostgreSQL has the same thing. There, the role is called `pg_read_all_data`.

A smaller key is `GRANT SELECT ON ALL TABLES IN SCHEMA ...`. It opens the tables that exist today, and not the new ones. With `ALTER DEFAULT PRIVILEGES`, you can open future tables, too, but only those that the same role creates. Do that only in a place where nothing private will ever land.

> **What decides it?** Ask: "What happens with a table that nobody has thought of?" If the answer is "everybody can read it", the key is too wide.

## Who wins: GRANT, REVOKE and DENY

Pankaj will also help Sunita with the letters in December. Then he'll hold two rings.

> **Pankaj:** "And if one ring says yes, and the other one doesn't say anything?"
>
> **Shweta:** "Then the door opens."

Rights add up. If one of your rings has the key, the door opens. It doesn't matter that the other ring doesn't have it.

There are three commands for it, and two of them are easy to mix up:

| Command | What it does | A picture |
|---|---|---|
| `GRANT` | Gives a right | Hang a key on the ring |
| `REVOKE` | Takes back something that was given | Take the key off this ring |
| `DENY` (SQL Server) | Forbids it, even if another role allows it | A guard at the door who knows your face |

The difference matters. After a `REVOKE`, somebody can still get in with a key from another ring. After a `DENY`, they normally can't.

PostgreSQL has no `DENY`. There, only what's on one of your rings counts.

> **Watch out!** In SQL Server, `DENY` sounds strong, but it doesn't stop everybody. There are three exceptions:
>
> - The owner of the table and the administrators of the server still get in.
> - If a single column was allowed with `GRANT`, a `DENY` on the whole table doesn't close that column.
> - A view that belongs to the same owner as the table still shows the data.
>
> Use `DENY` for rare cases. If you need it every week, your roles don't fit the work.

## Wednesday, 5:15: flour on a sleeve

Radha doesn't answer her phone. On Tuesday evening, Kavya brings Monday's empty lunch boxes back to the tea stall, and she asks Gopal if he has seen her.

> **Gopal:** "The one with the white sleeves? She's here every morning, at five. One tea, no sugar. Then she goes across the street."
>
> **Kavya:** "White sleeves?"
>
> **Gopal:** "Flour."

Across the street is a bakery. On Wednesday at a quarter past five, Kavya stands at the back door. It's warm there, and it smells of bread. Radha is carrying a tray, and she stops when she sees her.

> **Radha:** "I've got something for Sunita. But it isn't finished yet."

She takes an envelope from her apron. There are 2,400 rupees in it. Since the end of June, she has worked here before college, every day. She wanted to bring Sunita the other half of the rent one day, for all three months at once. 9,000 rupees. Before anybody knew that it was missing.

> **Kavya:** "Nobody's angry with you! Everybody is so sorry about it."
>
> **Radha:** "That's exactly the problem. On Monday evening, I came into the kitchen, and it went quiet. Then Raju washed my plate."
>
> **Kavya:** "He wanted to be kind."
>
> **Radha:** "He's never washed a plate in his life."

She slept at her aunt's last night. She doesn't know yet if she's coming back.

Kavya walks home slowly. A right on a table is a small thing, eight or nine words long. She had never thought about what stands on the other side of it.

## Somebody comes, somebody goes

Now you can see what the rings are good for. In October, Raju takes Kavya's place for two weeks. He gets a name, and he gets the ring:

```sql
CREATE ROLE raju LOGIN;
GRANT house_manager TO raju;
```

And when Kavya is back, it goes just as quickly:

```sql
REVOKE house_manager FROM raju;
ALTER ROLE raju NOLOGIN;
```

The first line takes the ring back. The second one closes the front door. Do both on the last day, and not in the following week.

> **Watch out!** A closed front door doesn't send anybody out. If Raju is still signed in, his connection stays open until it ends. But without the ring, it can't read the residents any more. That's why you need both lines.

People who change their job inside the company are forgotten most often. They get the new ring, and they keep the old one. After five years, they have a belt like Sunita's, and nobody planned it.

So make a date with yourself, twice a year. Print one list: who holds which ring? Show it to the person who is responsible for the work, and ask for each name: "Still true?"

> **Rule:** Give rights to roles, and roles to people. Then coming and going is one line, and the answer to "who can read this?" is one list.

## Take the old key away slowly

The new rings work. But the old key, `office`, still exists. It opens the residents and the lunches. And who knows which paper its password is on?

> **Kavya:** "So we delete it."
>
> **Shweta:** "First we turn it off. Then we wait and see who complains."

If you delete a login, it's gone, with all its rights. If something still needs it, you have to build it up again from memory. So first take away only the right to sign in:

```sql
ALTER ROLE office NOLOGIN;
```

That's done in a second, and it can be undone in a second. But programs often keep one connection open for days, and such a program doesn't notice the closed door. So end the open connections, too:

```sql
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE usename = 'office';
```

They do it on Wednesday at half past six in the evening. Then they wait. On Thursday morning, the lunch screen shows a number. The rent program runs. Nobody complains.

Only when it has been quiet for long enough, they'll take the rest away:

```sql
REVOKE ALL ON residents, lunches FROM office;
DROP ROLE office;
```

The order matters. If you begin with `DROP ROLE`, PostgreSQL refuses, because `office` still has rights on two tables. An old login often **owns** tables, too. Then you first give them to somebody else, with `REASSIGN OWNED BY office TO ...`.

How long is long enough? Longer than the slowest job. A program that runs once a month needs more than a month.

And don't only wait for people to complain. Read the log each morning. When something still tries the old key, PostgreSQL writes a line like this:

`FATAL: role "office" is not permitted to log in`

> **Watch out!** Quiet doesn't always mean that nobody is missing anything. Sometimes it only means that nobody has noticed yet. Remember this sentence until Thursday evening.

## The same thing in Azure SQL

In Azure SQL, the ideas are the same, and most of the words, too. But people don't need a password for the database. They use their company account from **Microsoft Entra ID**:

```sql
CREATE ROLE house_manager;

GRANT SELECT, INSERT, UPDATE ON dbo.residents TO house_manager;
GRANT SELECT, INSERT, DELETE ON dbo.lunches   TO house_manager;

CREATE USER [Chaabi House Managers] FROM EXTERNAL PROVIDER;
ALTER ROLE house_manager ADD MEMBER [Chaabi House Managers];
```

- `FROM EXTERNAL PROVIDER` means: this name comes from Entra ID, and Entra checks who it is.
- `Chaabi House Managers` is a **group** there, and not a person. If somebody new comes, the office puts them into the group. Nobody has to touch the database.
- A program gets a user in the same way, with its [managed identity](#sec-managed-identity). Then there's no password that could stand on a yellow note.

Why a group, and not each person? When somebody leaves the company, their account is closed, and they can't sign in any more, with or without a group. But when somebody only changes their job, the account stays. With single persons, somebody must then remember the database. With a group, the office takes the name out of the group, and that's all. And a group isn't a shared login: each one still signs in with their own account.

For the `CREATE USER` line, sign in as the Entra administrator of the server.

To test it, SQL Server has its own way to work under another name. In SQL Server, a **login** opens the server, and a **user** opens one database. A user without a login can't sign in, so it's good for tests:

```sql
CREATE USER test_manager WITHOUT LOGIN;
ALTER ROLE house_manager ADD MEMBER test_manager;

EXECUTE AS USER = 'test_manager';
SELECT * FROM dbo.agreements;
REVERT;
```

The `SELECT` in the second part should bring a red message. If it brings nine rows, look for a key that's too wide. And check with `SELECT USER_NAME();` that you're yourself again.

I checked these lines with Microsoft's documentation in December 2026. I haven't run them in Azure. All the PostgreSQL lines on this page ran on a real database, version 17.

## What these locks can't do

`GRANT` is the first lock, and it's a good one. But the way we've used it here, it only knows whole tables. Here is what it can't do, and what helps there:

| It doesn't help | Because | What helps |
|---|---|---|
| Pankaj also sees the rooms in Neem House | A right for a table opens all rows | Row security: chapter 2 |
| The app signs in with one name for a thousand users | The database sees only the app | The app says who's asking: chapter 3 |
| Somebody needs the table, but not the phone number | A right opens all columns | Rights for columns, views, masks |
| The owner and the administrators | They're above the rights | Few owners, a log, encryption |
| A list that has been printed | The paper has left the database | Print less |

The last line is the one that people forget. The rights end where the data leaves the database: on paper, in an Excel file, in an email. After that, only one thing helps: it shouldn't have been in there from the beginning.

## Thursday, 19:30: a cake from the bakery

On Thursday evening, the kitchen of Neem House is full. Kavya has asked everybody to come, from all three houses. She wants to say sorry for the list, together with Pankaj. Shweta is there, too. A new washing plan hangs on the fridge. It has a name, a house, a room and a day. Nothing else.

Babu is very quiet. Around half past seven, he gets up and rinses his cup.

> **Babu:** "Well. Good night, then."

The front door opens. It's Radha. She only wants to fetch her blanket. But there's a white box in her hands, and flour on the lid.

> **Radha:** "Why is nobody singing?"

Everybody looks at her. Then everybody looks at Babu. He turns red.

It's the tenth of September. It's his birthday. Each morning at six, a small program sends a message to all: *Today it's Geeta's birthday!* Nobody had thought of it. Not on Tuesday, when they wrote their sheet, and not on Wednesday. It had always signed in as `office`.

No message came, and nobody missed it. Only the log of the database knew. At six in the morning, there was one line with the word *FATAL* and the name `office`. Nobody had read it.

> **Kavya:** "And how did *you* know?"
>
> **Radha:** "I read the list on the fridge, too. All of it. I wanted to know what you all know about me now." She opens the box. "And then I saw that one of you has his birthday on Thursday."

The cake has nine candles, one for each of the nine.

When the plates are empty, Radha stands up and reaches for her blanket. Raju is standing at the sink. He holds a dish towel in his hand, and he looks at it as if he'd never seen one before. Then he throws it to her across the table.

> **Raju:** "Your turn, by the way. Since Monday."

Radha catches it. It's quiet for one second. Then she puts the blanket down.

Kavya writes on her sheet of paper: *birthday post, reads names and birthdays*. It gets its own name tonight.

Beside her, Lata from Mango House looks at the new plan. She has a crumb on her chin.

> **Lata:** "It's good that the rent is gone. But Pankaj's computer still shows which room each of us lives in. All nine. If somebody calls and asks him nicely, does he tell them?"

Shweta puts her cake down.

That's the next question for a database: not which table, but **which rows**.

## Production checklist

Before you say "the rights are done", go through this list:

- [ ] Each person and each program has its own name. Nobody shares a login.
- [ ] There's a sheet: who, which table, what do they do with it. The owner of the work has read it.
- [ ] Private data is in a table of its own.
- [ ] Rights are given to roles, and the roles have the names of the work.
- [ ] No program signs in as the owner of the tables or as an administrator.
- [ ] No wide key: no `GRANT ALL`, and no "read everything" without a reason.
- [ ] Each role was tested twice: something that must work, and something that must be denied.
- [ ] A new table is closed for everybody until somebody opens it.
- [ ] The old login was turned off first, and deleted later.
- [ ] Twice a year, somebody asks for each name: "Still true?"

## Interview corner

**"How would you give access to a new database?"**

A weak answer: "I give the team read rights."

A strong answer goes in this order: "First I ask who works with it, which data they need, and what they do with it. I put private data into its own tables or schema. Then I create roles by work, give the rights to the roles, and add groups from Entra ID to them. Programs get their own managed identity. At the end, I test each role in both directions, and I put a date into the calendar to look at it again."

**"One login for the whole application: what's wrong with that?"**

"Two things. The log can't say who it was, and the database can't treat people differently. For an app with many users, one technical login is normal. But then the app has to tell the database who's asking, and the login must be small: it isn't the owner, and it only gets the tables that the app needs."

**"What's the difference between REVOKE and DENY?"**

"`REVOKE` takes back a right that was given. Another role can still allow it. `DENY` exists in SQL Server and forbids it, even when another role allows it. It doesn't stop owners and sysadmins."

## Check your understanding

Think about your own answer first. Then open the box.

1. A new intern may read the lunches. A colleague says: "Give them the login of Kavya, it's only for a week." What do you answer?

<details><summary>Answer</summary>

No. Then the log can't tell the two of them apart, and the intern can also change residents. Make a user for the intern, and give that user only `SELECT` on `lunches`. That takes two lines. On the last day, you turn the user off, and Kavya notices nothing.

</details>

2. You're the owner of the tables. You type `SELECT * FROM agreements`, and you see all rows. Is something wrong with the rights?

<details><summary>Answer</summary>

You can't know it from that. The owner always sees everything. Test as somebody else, for example with `SET ROLE pankaj`. If you see "permission denied" there, the right is closed.

</details>

3. Pankaj has two roles. One may read `agreements`, the other one has no right on it. Can he read the table?

<details><summary>Answer</summary>

Yes. Rights add up, and one key is enough. In SQL Server, a `DENY` in one of the roles would forbid it. PostgreSQL has no `DENY`. There, you have to take him out of the role that has the key.

</details>

4. You want to delete an old login. For three days, nobody has complained. Is it safe now?

<details><summary>Answer</summary>

Not yet. First turn it off, so that you can turn it on again in a second. Then wait longer than the slowest job takes to come round, and look into the log for attempts that were refused. And remember Babu: people often don't notice what doesn't come. So ask for each program that you know: "Did you run today?"

</details>

## Key takeaways

- One login for everybody means: no difference between people, and nobody to ask.
- First the sheet of paper: who, what, and what they do with it. Then the commands.
- What different people may see belongs in different tables.
- Users hold rings, rings hold keys. `GRANT` hangs a key on a ring.
- Too much shows a secret. Too little stops the lunch, and people find a way around the lock.
- Test as somebody else. Your own test as the owner says nothing.
- Turn an old key off first. Delete it when it has been quiet for long enough.
- On Friday, Radha brought Sunita the envelope. Sunita didn't take it. "Half the rent is half the rent," she said. "Keep it for your own bakery, one day." Then she took a key from her ring, number 31. It's the key to the kitchen in Neem House, for people who have to get up at five.

## Next steps

- **Practise it:** in the lab [Three keys for the school library](#labs/lab-ds-own-keys), you give three roles exactly the rights that they need.
- **Rights in Power BI:** [Ch 10 · Share a report](#pbi-sharing) shows what each reader of a report may see.
- **Without passwords:** [managed identities](#sec-managed-identity) let a program sign in without a secret.
- **Next chapter:** Pankaj looks after two houses, but he sees all three. In chapter 2, the database gives each manager only their own rows.

## Sources

- PostgreSQL: GRANT: https://www.postgresql.org/docs/current/sql-grant.html
- PostgreSQL: Privileges: https://www.postgresql.org/docs/current/ddl-priv.html
- PostgreSQL: ALTER DEFAULT PRIVILEGES: https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html
- Microsoft Learn: Getting started with Database Engine permissions: https://learn.microsoft.com/en-us/sql/relational-databases/security/authentication-access/getting-started-with-database-engine-permissions
- Microsoft Learn: Database-level roles: https://learn.microsoft.com/en-us/sql/relational-databases/security/authentication-access/database-level-roles
- Microsoft Learn: DENY (Transact-SQL): https://learn.microsoft.com/en-us/sql/t-sql/statements/deny-transact-sql
- Microsoft Learn: Microsoft Entra authentication for Azure SQL: https://learn.microsoft.com/en-us/azure/azure-sql/database/authentication-aad-overview
