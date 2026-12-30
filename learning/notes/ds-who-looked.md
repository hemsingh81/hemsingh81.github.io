---
title: Ch 10 · Reason: the goat
track: Who May See What, from Zero
date: 2026-12-30
summary: Learn how to write down who has looked at private data, and how to keep this list without making a new secret. A bank asks a simple question, thirty-one keys lie on a table, a student reads something and takes it back, and on the last evening, there's a line in the book that makes no sense. The PostgreSQL commands on the page ran for real.
---

For nine chapters, you've decided who **may** look. This page is about who **did** look. After it, you can build a log that answers this question, and you know what mustn't be in it. You can check all the rights twice a year, without a big project. And you can throw old data away before it becomes a problem.

## Learning objectives

After reading this page, you'll be able to:

- Say what a normal database log knows, and what it doesn't.
- Decide which looks are worth a line in a log, and which ones are only noise.
- Build a door that writes down who, when, whose data and why, before it opens.
- Explain why a log can lose exactly the line that matters.
- Notice if somebody has changed the log later.
- Go through all the rights with a simple list, and take back what nobody needs.
- Delete old data with a role that can't delete anything else.
- Name the matching tools in Azure SQL, Fabric and Entra ID.

## In short

Rights say what somebody may do. A log says what somebody has done. You need both, because allowed isn't the same as right.

A good log has five things in each line: **who**, **when**, **whose data**, **what**, and **why**. It never has the private data itself.

And three jobs belong to it. Somebody reads it. Somebody checks the rights twice a year. And somebody throws away what's too old. Without these three, it's only one more table with secrets in it.

## Words you need

| Word | Simple meaning |
|---|---|
| Log | A book in which a system writes down what has happened |
| Audit | A check: what happened here, and was it right? |
| Fingerprint, hash | A short text that's calculated from a long one. If one letter changes, the fingerprint is different |
| Ticket | A number that lets you in for a short time |
| Access review | Somebody goes through all the rights and asks: does this person still need it? |
| Purpose | What the data was given for |
| Retention | How long something is kept before it's deleted |

## Friday, 20 November, 17:10: three lines and no answer

The sheet from the bank is back in the thin folder. Shweta is still looking at the cake.

> **The woman from the bank:** "It isn't a trick question," she says. "I ask it everywhere."

Raju gets up and fetches his computer. The database writes a log, and that one has helped before, in September. He looks for Radha's name. Then he turns the screen round.

There are 1,412 lines from this week. In nearly all of them, there's the same name: `house_page`. That's his page. All nine residents come in with it. Between them stands `kavya`, and sometimes `pankaj`. Always with a time, and always the same text: *connection authorized*. And one line isn't even one visit, because the pool from chapter 3 uses the same connection for many people.

> **Raju:** "I can tell you who came through the door," he says. "But not which cupboard they opened."
>
> **The woman from the bank:** "And Radha's row?"

It's so quiet that you can hear the fridge.

> **Sunita:** "No," she says. "We can't tell you."

She doesn't like saying it. The woman nods, and she writes something into her folder.

> **The woman from the bank:** "Most people tell me that they'll send it to me later," she says. "I'll be at the candle shop next Friday. Then I'll ask you again."

## What a log can know

On Saturday morning, Raju wants to switch on the right log. But there isn't only one. There are three books, and each one answers another question:

| Book | What's in it | What it can't tell you |
|---|---|---|
| Who came in? | `kavya` signed in at 9:14 | What she did after that |
| What was asked? | The text of each command | Who sat in front of the page, and whose row came back |
| Who looked at whose data, and why? | *Pankaj, contact of Usha, she fell* | That's all you need here |

PostgreSQL has a setting for each of the first two. `log_connections` writes down who comes in. `log_statement` writes down the commands. Without a change, it's off, and with `mod`, it only writes down changes. Only `all` also has the `SELECT`. The extension **pgAudit** can do it better: you choose the tables, and reading counts, too.

But for Raju's page, neither of them is enough. For the database, there's only one user, `house_page`. It's like a hotel in which all the guests use the same name. The page itself has to say who's asking.

> **Raju:** "Then I'll make a trigger! If somebody reads, it writes a line."

He looks for it for half an hour. There are triggers for inserting, changing and deleting. For reading, there's none. In a database, reading leaves no trace, unless you switch something on or build it yourself.

And there's one more thing that Raju doesn't like at all.

> **Raju:** "She asked about the last three months. When I switch it on now, what do we know about September?"
>
> **Shweta:** "Nothing."

You can't switch on a log for yesterday. So don't wait for the day when somebody asks.

## Which looks are worth a line?

> **Sonu:** "Just write down everything!"

Shweta opens the kitchen drawer. There are receipts in it, from three years. She looks for the one from last Tuesday, and she doesn't find it.

If everything is in the book, nobody reads it. The page shows each resident their own washing day, forty times a day. Nobody will ever ask about that. So they make a list with only three things:

1. **The emergency contacts.** They belong to people outside, who have never heard of this database.
2. **The notes about the rent.** You know what's in there.
3. **The letters to Sunita.** Nobody can read them without the key. But who fetched one is still interesting.

The names and houses aren't on it. Kavya and Pankaj need them all day.

Then Raju builds the book. Each line is one look:

```sql
CREATE TABLE looks (
  ticket      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  at          timestamptz NOT NULL    DEFAULT clock_timestamp(),
  who         name        NOT NULL    DEFAULT session_user,
  resident_id int         NOT NULL    REFERENCES residents,
  what        text        NOT NULL    CHECK (what IN ('contact', 'note', 'letter')),
  why         text        NOT NULL,
  tx          xid8        NOT NULL    DEFAULT pg_current_xact_id()
);

ALTER TABLE looks ENABLE ROW LEVEL SECURITY;
```

Who, when, whose, what, why. `session_user` is the name with which somebody **signed in**. Kavya can't type in another one. (Only an administrator could, and we'll come to that.) `clock_timestamp()` is the real time at this moment. `now()` would be the time at which the transaction began, and that can be hours ago. You'll see in a minute what `ticket` and `tx` are for.

And look at what's missing. The contact itself isn't in it, and the note isn't in it, either. The book says that Kavya opened something. It doesn't say what she read there.

Before anybody switches it on, Sunita tells everybody whose name can stand in it. Kavya, Pankaj, Shweta, and herself.

> **Rule:** Write down that somebody looked. Never write down what they saw.

## Ask first, then open

Now nobody may go past the book. So Kavya loses her right to the table, and she gets a door instead. That's a function with the rights of its owner, as in chapter 4. Raju's first version does two things. It writes the line, and then it shows the contact. They build it in the test copy first, and there, the numbers are invented:

```sql
INSERT INTO emergency_contacts (resident_id, name, phone)
  VALUES (2, 'My mother', '7318');

DROP POLICY own_houses_contacts ON emergency_contacts;
REVOKE SELECT ON emergency_contacts FROM house_manager;

CREATE FUNCTION open_contact(resident int, reason text)
RETURNS TABLE (name text, phone text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO looks (resident_id, what, why)
    VALUES (resident, 'contact', reason);
  SELECT c.name, c.phone
  FROM emergency_contacts c
  JOIN residents r  ON r.id = c.resident_id
  JOIN house_team h ON h.house = r.house
  WHERE c.resident_id = resident
    AND h.manager = session_user;
$$;

REVOKE EXECUTE ON FUNCTION open_contact(int, text) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION open_contact(int, text) TO house_manager;
```

Kavya tries it with Raju's row, and it works. There's a name, there's a number, and there's a new line in the book. Raju is very happy with himself.

Sonu has been sitting beside him the whole time, with his notebook.

> **Sonu:** "And if she takes it back?"

## The line that disappears

Sonu says four lines aloud, and Kavya types them. (You need the sign-in of Kavya for this. As the superuser, you get it with `SET SESSION AUTHORIZATION`. `SET ROLE` isn't enough here, because it doesn't change `session_user`.)

```sql
SET SESSION AUTHORIZATION kavya;
BEGIN;
SELECT * FROM open_contact(2, 'Nobody will know');
ROLLBACK;
RESET SESSION AUTHORIZATION;

SELECT count(*) FROM looks WHERE why = 'Nobody will know';
```

First, there's the name and the number on the screen. Then comes the answer to the last question: `0`.

The line was written, and then `ROLLBACK` took it back. A database does that very well: everything or nothing. But it can't take back what somebody has already read. You can give a letter back. You can't un-read it.

(The log of the server and pgAudit don't have this problem. They write outside the transaction. But they don't know the reason.)

So the book and the look mustn't be in the same transaction. First ask, and this line has to be finished. Only then may the door open:

```sql
DROP FUNCTION open_contact(int, text);

CREATE FUNCTION ask_for(resident int, thing text, reason text)
RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  INSERT INTO looks (resident_id, what, why)
  VALUES (resident, thing, reason)
  RETURNING ticket;
$$;

CREATE FUNCTION open_contact(my_ticket uuid)
RETURNS TABLE (name text, phone text)
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT c.name, c.phone
  FROM looks l
  JOIN emergency_contacts c ON c.resident_id = l.resident_id
  JOIN residents r  ON r.id = l.resident_id
  JOIN house_team h ON h.house = r.house AND h.manager = session_user
  WHERE l.ticket = my_ticket
    AND l.who  = session_user
    AND l.what = 'contact'
    AND l.at > clock_timestamp() - interval '5 minutes'
    AND pg_xact_status(l.tx) = 'committed';
$$;
```

`ask_for` writes the line, and it gives you a ticket. `open_contact` looks at the ticket. Is it yours? Is it fresh? And is the line really finished? The column `tx` has the number of the transaction, and `pg_xact_status` says if it's `committed`. In the same transaction, it's still `in progress`, so the door stays shut.

Then come the rights, as always:

```sql
REVOKE EXECUTE ON FUNCTION ask_for(int, text, text), open_contact(uuid) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION ask_for(int, text, text), open_contact(uuid) TO house_manager;
```

Sonu tries it again with `BEGIN` and `ROLLBACK`. He gets nothing at all. He seems to be a little disappointed.

There's one more nice thing in it. If Kavya asks for somebody in another house, she gets an empty answer. But her question is in the book, and Shweta can look for such lines later. The looks that **didn't** work are often the most interesting ones.

> **What decides it?** Can somebody see the data and still make the line disappear? Then your log is only for honest people.

## The notes, and the night when somebody falls

The notes about the rent get the same door. Until now, Sunita could read them all the time. Now she keeps the rent, but the notes only open with a ticket:

```sql
REVOKE SELECT ON agreements FROM rent_office;
GRANT SELECT (resident_id, rent) ON agreements TO rent_office;

CREATE FUNCTION open_note(my_ticket uuid) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT a.note
  FROM looks l
  JOIN agreements a ON a.resident_id = l.resident_id
  WHERE l.ticket = my_ticket
    AND l.who  = session_user
    AND l.what = 'note'
    AND l.at > clock_timestamp() - interval '5 minutes'
    AND pg_xact_status(l.tx) = 'committed';
$$;

REVOKE EXECUTE ON FUNCTION open_note(uuid) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION ask_for(int, text, text), open_note(uuid) TO sunita;
```

> **Sunita:** "So I have to tell a computer why I'm reading my own notes?"
>
> **Shweta:** "They aren't your notes. They're about Radha."

The letters get a door in the same way. It isn't on this page.

Then Pankaj asks the question that nobody had thought of.

> **Pankaj:** "And if Geeta falls down the stairs, and Kavya is by the sea?"

He looks after other houses, so his answer would be empty. And if the computer is broken, there's no answer for anybody. So they need a way for the worst night. In many hospitals, it's called **break the glass**. In an emergency, each manager may open each contact. But then the person and Shweta get a message at once. And for the day without a computer, there's a closed envelope in Sunita's cupboard. Whoever opens it writes their name on it.

> **Rule:** A door that's too strict on the worst night will be left open on all the others.

## Tuesday, 24 November: thirty-one keys on the table

It's a holiday, Guru Nanak's birthday, and nobody has to go to work. After breakfast, Sunita takes the ring from her belt. She opens it, and the keys fall onto the kitchen table. All of them.

> **Shweta:** "I've wanted to do that for eleven weeks," she says.

They take one key after another. For each one, there are three questions. *What does it open? Who needs it? When did somebody use it last?* Sonu runs through the houses and tries them. Geeta makes a list.

At noon, there are five heaps:

| Heap | Keys |
|---|---|
| Opens a door that we need | 20 |
| The small stick with the key for the letters | 1 |
| Belongs to a lock that doesn't exist any more | 6 |
| Nobody knows | 3 |
| Belongs to a bicycle that Sunita sold when she was thirty | 1 |

> **Sunita:** "I've been carrying a bicycle for half my life," she says.

She puts 21 pieces back onto the ring. The three keys that nobody knows go into a jam jar, with a date on it: *24 May*. If nobody has looked for them by then, they go away.

That's exactly the way to do it with old rights, too. Don't throw them away at once, if you don't know what they're for. Take them away, write a date on it, and wait to see who complains.

Then she fastens the ring to her belt and goes across the yard. It takes a moment before the others notice what's wrong. She's taken the big old keys away, and you can hardly hear her any more.

(In the evening, she catches Sonu with his finger in the pickle jar. He never had a chance.)

## The same table for the database

In the afternoon, it's the turn of the database. Who can sign in, and which rings do they have?

```sql
SELECT r.rolname AS who,
       string_agg(g.rolname, ', ' ORDER BY g.rolname) AS rings,
       r.rolsuper OR r.rolbypassrls AS skips_the_policies
FROM pg_roles r
LEFT JOIN pg_auth_members m ON m.member = r.oid
LEFT JOIN pg_roles g        ON g.oid = m.roleid
WHERE r.rolcanlogin
GROUP BY r.rolname, r.rolsuper, r.rolbypassrls
ORDER BY r.rolname;
```

Twelve lines come out. At two of them, it says that they skip the policies: `night_copy`, and the administrator's account. Both of them get a red dot on the sheet. (The list only shows the rings. Rights that somebody has without a ring, like the ones of `night_copy`, need a second question.)

Then they come to the line with `raju`, and everybody looks at him.

> **Kavya:** "Why do you still have my ring?"

It's from October. Kavya was on holiday, and for two weeks, Raju did her work. When she came back, she took his name out of the list of houses. So he hasn't seen a row since then. But the ring `house_manager` still hangs there, and nobody had noticed it. If somebody writes his name into `house_team` again, the door is open.

Here, they know exactly what it was for, so it can go today. For his work, he has another account.

```sql
REVOKE house_manager FROM raju;
DROP ROLE raju;
```

Nobody did anything wrong. That's how it always happens: somebody gives a right quickly, because there's a hurry. And there's never a hurry to take it back.

So now there's a sheet with one line for each right, and it has a new column at the end:

| Who | What | What for | Until when |
|---|---|---|---|
| Kavya | `house_manager` | Neem House | next check, 24 May |
| `night_copy` | reads all residents | the backup | next check, 24 May |
| `bank_report` | two numbers | the loan | until the bank decides |
| Pankaj, from 1 December | `letter_reader`, with his own padlock | helps with the letters | 31 January |
| Shweta, from next week | reads the book | looks for strange lines | next check, 24 May |

PostgreSQL can't take back a ring by itself on a certain day. (`VALID UNTIL` only ends the password.) So the date stands on the sheet, and somebody has to look at it. In May, and in November.

> **Rule:** Ask "Who needs this?", and not "Does anybody mind if it stays?". Nobody ever answers the second question.

## A paper on the fridge

On Wednesday, Shweta asks Raju something that isn't very nice.

> **Shweta:** "Kavya can't change the book. Pankaj can't, either. Who can?"

Raju thinks. Then he points at himself. The tables belong to the administrator, and the administrator is Raju. He can change each line, and he can take one out. And nobody would see it.

> **Raju:** "I'd never do that!"
>
> **Shweta:** "I know. And how can you prove it?"

You can't stop the owner. But you can make sure that somebody notices it. For that, there's the fingerprint. You know it from chapter 8, and here it does a useful job. Each night, a little after midnight, a program makes one from all the lines of the day that's just over:

```sql
SELECT (at AT TIME ZONE 'Asia/Kolkata')::date AS day,
       count(*) AS lines,
       left(encode(sha256(convert_to(
         string_agg(
           concat_ws('|', ticket, extract(epoch FROM at), who,
                     resident_id, what, why),
           E'\n' ORDER BY ticket),
         'UTF8')), 'hex'), 16) AS fingerprint
FROM looks
GROUP BY day
ORDER BY day;
```

Out comes a date, a number, and something like `2dddb29fc5d8b377`. The program sends this line to Shweta. And because Sunita likes to have things on paper, it also hangs on the fridge, under the magnet that looks like a mango.

Imagine that next month, somebody changes a line from this Wednesday. Then Wednesday gets another fingerprint, and it doesn't match the paper any more. So Raju would have to change the database, Shweta's mailbox **and** the fridge.

Two things are important here:

- **The fingerprint has to leave the house.** If it lies beside the log, the same person can change both of them.
- **It only proves one thing:** nobody has changed the list since that night. It doesn't prove that the list was right before. And if Raju reads a table directly, past the door, there's no line at all. The paper doesn't notice that. Against the owner, you need a log outside, or a lock like the one on the letters.

And nobody can guess from the paper what's in the lines. There's a random ticket in each of them, and you'd have to guess that, too.

Radha stands in front of the fridge for a long time. In September, there was a list here with eight columns.

> **Radha:** "I can't read a single word of it," she says. She looks very pleased.

## Friday, 27 November: the same question again

The candle shop smells of honey and fresh paint. Radha's father shakes hands with everybody, two times. In the middle of all the people stands a woman with red glasses. She's holding three candles, and she can't decide.

> **The woman from the bank:** "So," she says to Sunita. "Who's looked at Radha's row?"
>
> **Sunita:** "Ask Radha."

Radha dries her hands and takes out her telephone. Since Thursday, there's something new on the page, right at the bottom. Raju gave each resident a small window into the book, with a policy, as always:

```sql
GRANT SELECT (at, who, what, why) ON looks TO house_page;

CREATE POLICY page_own_looks ON looks
  FOR SELECT TO house_page
  USING (resident_id = (SELECT app_resident()));
```

There are two lines in it. *Wednesday, 18:20. Sunita. Note. Reason: she'll pay the whole rent from December.* And: *Wednesday, 18:25. Sunita. Note. Reason: I pressed the wrong button. Sorry.*

> **The woman from the bank:** "And before that?"

Radha turns the page a little further down. There, in small letters, stands the last line. Raju put it there himself. *Before 21 November 2026, nobody wrote this down.*

The woman reads it. Then she reads it again.

> **The woman from the bank:** "I've been doing this for nineteen years," she says. "That's the first time that somebody has shown me the hole, too."

She takes all three candles. On Monday, there's a letter from the bank. They're getting the loan. On the same evening, Shweta crosses out a line on the sheet: `bank_report`. *Until the bank decides*, it says there, and the bank has decided.

```sql
DROP OWNED BY bank_report;
DROP ROLE bank_report;
```

## Monday, 30 November: Shweta reads the book

A log that nobody reads is only a heap of paper. So on Monday evening, Shweta sits down with a cup of tea, and she reads. She has her own ring for that. Neither Kavya nor Pankaj has it, because nobody should check their own work. (And in May, somebody else will look at Shweta's sheet.)

```sql
CREATE ROLE log_reader;
CREATE ROLE shweta LOGIN;
GRANT log_reader TO shweta;
GRANT SELECT ON looks TO log_reader;

CREATE POLICY reader_reads_all ON looks
  FOR SELECT TO log_reader
  USING (true);
```

She doesn't begin with the single lines. First, she looks for what's unusual:

```sql
SELECT who, what,
       count(*)                    AS looks,
       count(DISTINCT resident_id) AS people,
       count(*) FILTER (WHERE extract(hour FROM at AT TIME ZONE 'Asia/Kolkata')
                              NOT BETWEEN 7 AND 21) AS at_night
FROM looks
WHERE at > now() - interval '7 days'
GROUP BY who, what
ORDER BY looks DESC;
```

There's nothing strange in it. But then she reads the reasons, and she puts her cup down.

*Because.* · *asdf* · *.* · *Test* · *Test 2* · *Geeta has a fever, and she doesn't want anybody to know.*

> **Shweta:** "Five of them say nothing," she says. "And one of them says far too much."

The field for the reason was free, so people wrote what was in their heads. Now the log has a secret in it that's in no other table. It's the same with nearly every log: **in the end, it knows more than the thing it watches over.** Who looked at whom, when, and how often. A thief would love to have that.

So nobody types a reason any more. You choose one:

```sql
CREATE TABLE reasons (why text PRIMARY KEY);
INSERT INTO reasons VALUES
  ('emergency'), ('the person asked me'), ('moving in or out'), ('rent');

ALTER TABLE looks
  ADD FOREIGN KEY (why) REFERENCES reasons NOT VALID;
```

`NOT VALID` means: the old lines stay as they are, and each new line has to follow the rule. Only Geeta's fever comes out. That day gets a new fingerprint on the fridge, and two people write their names beside it: Shweta and Sunita.

Today, they only try the new list in the test copy. Tomorrow evening, Raju will switch it on, in the database and on the page.

## The night broom

> **Geeta:** "And how long does it stay there? That thing with my fever?"

That's a good question. In October, they wrote down that messages should go after a month. But nobody has built it. *Your parcel is here*, says one of them, and the parcel has been empty for weeks. There are lunches from September, too. All of that can get out one day, and it isn't useful to anybody.

> **Sunita:** "Then I know what goes first," she says. She types it herself, and Radha stands beside her.

```sql
UPDATE agreements SET rent = 6000, note = NULL WHERE resident_id = 4;
```

With this note, everything had begun, on a list on the fridge. Now the shop is open, and nobody needs it any more.

So they write a date for each thing, too. They ask: until when do we need it for its **purpose**?

| What | How long | Why |
|---|---|---|
| Messages and lunches | 30 days | After that, nobody asks about them |
| A note about the rent | Until the reason is over | Then it's only a secret without a use |
| The book of looks | 200 days | Long enough for the check in May and in November |
| Emergency contact | Until the person moves out | Then, on the same day |
| Rent that was paid | Ask the person who does the taxes | There can be rules that say how long you **have to** keep it |

At night, a broom sweeps. It's a program with its own small role. But a program that may delete is dangerous. So it gets a policy, and this policy only shows it the old lines:

```sql
CREATE ROLE night_broom LOGIN;
GRANT SELECT (at), DELETE ON messages, looks TO night_broom;

CREATE POLICY broom_old_messages ON messages
  TO night_broom
  USING (at < now() - interval '30 days');

CREATE POLICY broom_old_looks ON looks
  TO night_broom
  USING ((at AT TIME ZONE 'Asia/Kolkata')::date
       < (now() AT TIME ZONE 'Asia/Kolkata')::date - 200);
```

Now the broom can say `DELETE FROM looks;`, without any `WHERE`. Only the lines that are too old disappear. For it, the others don't exist. Even if somebody steals its key, they can't clean away last week.

The broom always takes whole days out of the book, never half a day. So the fingerprints of all the other days are still right.

Two more things belong to deleting, and you know them from the last chapters. The data is also in the backups, so it's only really gone when the last of them is gone. And there are the copies on the sheet in the office. Somebody has to go through them, too. And if somebody moves out, their contact goes on the same day, but their name can only go when the last line about them is gone from the book.

> **Rule:** You can't lose, sell, leak or explain what you no longer have.

## The same in Azure and Fabric

You don't have to build all of this yourself. These are the matching tools in Microsoft's cloud:

| What we've built | What there is |
|---|---|
| The book of looks | **Auditing** in Azure SQL. It writes the commands to a storage account, to Log Analytics or to Event Hubs |
| The paper on the fridge | **Ledger** in SQL Server and Azure SQL. It makes fingerprints by itself, and you keep them outside. It only knows about changes, so your looks have to stand in a table like that |
| A place where nobody can change anything | **Immutable storage** in Azure. Until a certain day, files can be read, but not changed or deleted. The rule must be **locked**, or somebody can take it away |
| Who opened a file in the lake | **OneLake diagnostics**. Somebody has to switch it on for the workspace. If people read through an engine such as Spark, you need the log of the engine, too |
| Who opened or exported a report | The **audit log** in Microsoft Purview. By default, most of its entries are kept for 180 days |
| The keys on the table | **Access reviews** in Microsoft Entra ID, for example every three months. They check groups and apps, not the `GRANT` in your database. So hang your database roles on groups |

There are four things that you should know before you rely on it:

1. **The database only sees the app.** If your app signs in with one name for everybody, this name is in the audit log, too. You still need the ticket, or at least the session value from chapter 3.
2. **The text of the commands can hold secrets.** If somebody searches for a telephone number, it stands in the log. So protect the log at least as well as the table.
3. **Under a heavy load, lines can be missing.** Microsoft says this openly about auditing in Azure SQL. pgAudit also writes that it only does its best, and that it can't watch superusers reliably.
4. **Ledger doesn't stop anybody.** It only makes sure that you notice it when you check. And somebody has to check. A table that only takes new lines also fights with your broom, so decide first how long you want to keep things.

In an access review, you decide what happens if nobody answers. You can choose that the person then loses the right. That's strict, and it's often good. But if the only person who knows the night job is on holiday, the night job stands still, too. I've checked all of this in Microsoft's documentation in December 2026, and I haven't run it.

## Which log for which question?

| Question | Where you look |
|---|---|
| Who signed in at night? | The log of the sign-ins |
| Who changed this price? | A trigger that also saves the name. A temporal table alone only shows what changed, and when |
| Who read this person's data, and why? | Your own book, with a ticket |
| What did an administrator do? | A log that lies outside, where the administrator can't get at it |
| Why was the page slow yesterday? | The technical log. There should be no private data in it at all |

> **What decides it?** Write down the question first, with the words of the person who'll ask it. If your log can't answer it in five minutes, it's the wrong log.

## Tuesday, 1 December, 22:30: one more line

It's been a long day. In the morning, Pankaj made his own padlock for the letters, and its fingerprint hangs on the fridge now, beside Sunita's.

Raju is sitting on his bed. The new list of reasons has been on the page for a minute. He's tired, and he only wants to see if it looks right on the telephone. So he opens his own page and goes down to the bottom.

There's a line that he doesn't know.

*Today, 21:52. Kavya. Emergency contact. Reason: the goat.*

He reads it three times.

His emergency contact is his mother. Why does Kavya need his mother at eight minutes to ten? And what does the goat have to do with it?

He runs down the stairs and knocks at the office. Kavya opens the door only a little.

> **Raju:** "Has something happened?"
>
> **Kavya:** "Nobody is ill. I promise." She's gone quite red. "I can't say more. Go to sleep, Raju. Please."

The door shuts.

He calls his mother. *The person you are calling is not available.* He calls again at eleven, at twelve, and at one. Her telephone is never off. She even takes it with her when she waters the tomatoes.

At two, he looks for the first bus home. It goes at six. He puts a pullover into his bag, and his charger, and then the pullover again, because he'd taken it out to look for the charger.

At four, he hears two short knocks from Mango House. That's Shyam, on his way to work, saying good morning to the wall. Everybody in this house knows who's all right, thinks Raju. Only he doesn't.

## Wednesday, 5:50: a voice at the gate

At ten to six, Raju comes down the stairs, with his bag over his shoulder and his shoes in his hand. It's still dark. He opens the door to the yard.

The yard is full of small lights. They're standing on the steps, on the wall, and around the well. Forty candles, all of them blue. Between them stand nearly all of them, in pullovers. Radha has swapped her shift. Gopal has brought his biggest teapot. Sonu has a paper crown on, and the goat has one, too.

For three seconds, nobody moves. Raju looks at the candles. He'd completely forgotten what day it is.

> **All of them:** "Happy …"

Then the telephone in the office rings.

Everybody looks at Pankaj. He's still holding the matches. He runs in, and through the open window, they hear each word.

> **Pankaj:** "I can't say who lives here. Please tell me your name, and wait at the gate. If I know the person, I'll pass it on."

He listens. Then he comes back out into the yard, very slowly, and he stops in front of Raju.

> **Pankaj:** "There's a woman at the gate," he says. "She's come with the night bus, and she's calling from the driver's telephone. She says that she's your mother. Do you know somebody like that?"

Raju drops his shoes.

She's a small woman with a big bag, and she holds him very tightly. Then she holds him away from her, and she looks at him from top to bottom. Two arms. Two legs. No bandage.

> **Raju's mother:** "At eight minutes to ten, the telephone rings," she says. "A young woman says: *Good evening, I'm calling from the house where Raju lives. Please don't worry.* And then there's nothing. Not a sound. My battery was empty!" She takes a breath. "If somebody tells you not to worry, you pack a bag. I had twenty minutes."

It's quiet in the yard. Kavya has put both hands in front of her mouth.

> **Kavya:** "I called back six times," she says. "Then I thought that you'd gone to bed. I only wanted to ask which cake he likes."

## Allowed isn't the same as right

> **Kavya:** "I was allowed to," she says after a while. "I look after Neem House. The database let me in."
>
> **Raju:** "It asked you why."
>
> **Kavya:** "Yes. And I sat there for a whole minute. I couldn't write *birthday*. You'd have seen it on your page." She looks at Moti. "I should have noticed then. If I can't write down the real reason, I shouldn't open it."
>
> **Raju:** "And today, there's only the list."
>
> **Kavya:** "Then I'd have had to choose *emergency*. That would have been a lie, with my name beside it."

No policy could have stopped that. The permission was correct. The row was correct, and the column, too. Only the **purpose** was wrong. Nine people had given these numbers for the day when somebody falls down the stairs. Not for a cake.

That's what a reason is good for. A computer can't check it. But somebody has to choose one and put their name beside it. For one minute, they have to think.

> **Raju's mother:** "And what's the answer?"
>
> **Kavya:** "To what?"
>
> **Raju's mother:** "The cake. None. He doesn't eat cake. At home, he always gave it to the goat."

Radha has baked for him since September. She turns round very slowly.

> **Radha:** "And here?"

Raju looks at Moti. Moti looks at the wall.

> **Shweta:** "Then the reason was correct," she says, and she writes it into her book.

---

Later, they all have breakfast, and there's a lot of cake left. The mother has brought a jar of tomatoes. Nobody will say who ordered the forty candles. But Pankaj has blue wax on his sleeve.

Kavya asks if they could take the line out of the book. It's a bit embarrassing, she says. Everybody points at the fridge.

Then Sunita comes in. They only notice it when she's already standing behind Raju. She puts a key in front of him. It's the key to the office. There's a small label on it, and it's got three lines:

*For Raju. For the computer, which is his anyway. Until 24 May.*

> **Raju:** "You're giving me a key with a last day?"
>
> **Sunita:** "Everybody has one now," she says. "Me, too. And in May, we'll ask each other again."

He turns it round in his fingers. Outside, it's getting light, and Gopal is collecting the glasses.

> **Raju's mother:** "And where do you live now?" she asks. "Which house? Which room?"

Raju opens his mouth. Then he looks at Pankaj. Pankaj looks at the ceiling.

> **Raju:** "Come on," he says, and he takes her bag. "I'll show you."

## Production checklist

- [ ] We've written down which questions the log must answer, and for whom.
- [ ] Each line says who, when, whose data, what, and why. The private data itself isn't in it.
- [ ] With one login for the whole app, the app tells us who's asking.
- [ ] Nobody can read the data and then take the line back.
- [ ] Looks that were refused are in the log, too.
- [ ] The reason comes from a short list. Nobody can type in secrets.
- [ ] People who are watched by the log can't change it. A fingerprint is kept outside.
- [ ] A certain person reads the log on a certain day, and nobody checks their own work.
- [ ] The person whose data it is can see who has looked.
- [ ] Twice a year, we go through all the logins and rings. Each right has a reason and a last day.
- [ ] There's a way for the real emergency, and it makes a lot of noise.
- [ ] The people whose names are in the log know about it.
- [ ] If somebody only stands in for a colleague, the end is written down on the first day.
- [ ] Each table with private data has a time after which it's deleted. The role that deletes can only see old lines.
- [ ] We've asked if there are rules that say how long we have to keep something.

## Interview corner

**"How do you find out who has read a certain customer's data?"**

A weak answer: "I look into the database log."

A strong answer: "It depends on what was switched on before. A normal log shows who signed in, and with auditing, I also see the commands. But if the app uses one technical login, I only see the app. So for really sensitive data, I build a door: a function or a service that writes who, when, whose data and why, before it shows anything. I make sure that this line is finished first, so that a rollback can't remove it. And I keep the log, or at least its fingerprints, in a place where the administrators can't change them."

**"How do you do an access review without everybody just clicking *yes*?"**

"I ask fewer questions, and better ones. I don't show a list with four hundred rights. I show what's unusual: rights that nobody has used for ninety days, people who've changed their team, and roles that skip all the rules. The question goes to somebody who knows the work, and not only to the boss. And *I don't know* is an allowed answer. Then the right is taken away for a while, with a date, and we wait to see if somebody needs it."

**"The team wants to keep all the logs for ever. Storage is cheap. What do you say?"**

"Storage is cheap, but the data isn't harmless. A log shows who did what, for years. If it gets stolen, that's bad for our own people, too. I'd ask which question we still want to answer after six months. Then I set a time for each kind of log. For some, there are rules about how long we have to keep them. I ask the people who are responsible for that."

## Check your understanding

Think about your own answer first. Then open the box.

1. In the log of the database, there's always the same name, `web_app`. Why, and what can you do?

<details><summary>Answer</summary>

The app signs in with one login for all its users. So the database doesn't know who's sitting in front of it. The app has to say it, for example with a session value or with its own log.

</details>

2. A function writes a line into the log, and then it shows a salary. Why isn't that enough?

<details><summary>Answer</summary>

Both things happen in the same transaction. Somebody can read the salary, and then use `ROLLBACK`. The line disappears, but they still know the salary. So the line has to be finished first, in its own transaction.

</details>

3. Each evening, a fingerprint of the log is made, and it's stored in the same database. What's wrong with that?

<details><summary>Answer</summary>

Somebody who can change the log can also change the fingerprint beside it. It has to go to a place that this person can't change: to another team, into immutable storage, or onto a fridge.

</details>

4. Kavya was allowed to see the number. She had the right role, and it was the right house. What was the mistake?

<details><summary>Answer</summary>

She used it for something else. The number was given for emergencies. Rights can't check that. A reason in the log, and somebody who reads it, can at least show it.

</details>

## Key takeaways

- Rights say who may look. A log says who did.
- You can't switch on a log for yesterday.
- In a database, reading leaves no trace, unless you switch something on or build it yourself.
- Ask first, then open. Otherwise, a rollback takes the line away, but not the knowledge.
- Write down that somebody looked, and never what they saw.
- The log is a secret, too. It needs its own lock and its own last day.
- A right without a last day stays for ever.
- If you can't write down the real reason, don't open it.
- If you call somebody's mother, begin with the cake.

## Next steps

- **Practise it:** in the lab [The visitors' book](#labs/lab-ds-who-looked), you build a door that asks first, and a fingerprint that notices each change.
- **Before this page:** [Ch 9 · Who's Radha?](#ds-exports) follows the data out of the house.
- **From the beginning:** [Ch 1 · The list on the fridge](#ds-own-keys).
- **More about unchangeable logs:** [Compliance in finance](#fin-compliance) shows a chain of fingerprints in C#.

## Sources

- PostgreSQL: Error reporting and logging: https://www.postgresql.org/docs/current/runtime-config-logging.html
- PostgreSQL: CREATE TRIGGER: https://www.postgresql.org/docs/current/sql-createtrigger.html
- PostgreSQL: Functions for transaction IDs: https://www.postgresql.org/docs/current/functions-info.html
- PostgreSQL: SET SESSION AUTHORIZATION: https://www.postgresql.org/docs/current/sql-set-session-authorization.html
- pgAudit: https://github.com/pgaudit/pgaudit
- Microsoft Learn: Auditing for Azure SQL Database: https://learn.microsoft.com/en-us/azure/azure-sql/database/auditing-overview
- Microsoft Learn: Ledger overview: https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview
- Microsoft Learn: Immutable storage for Azure Blob Storage: https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview
- Microsoft Learn: OneLake diagnostics: https://learn.microsoft.com/en-us/fabric/onelake/onelake-diagnostics-overview
- Microsoft Learn: Track user activities in Microsoft Fabric: https://learn.microsoft.com/en-us/fabric/admin/track-user-activities
- Microsoft Learn: Audit log retention in Microsoft Purview: https://learn.microsoft.com/en-us/purview/audit-log-retention-policies
- Microsoft Learn: What are access reviews?: https://learn.microsoft.com/en-us/entra/id-governance/access-reviews-overview
