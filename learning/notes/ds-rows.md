---
title: Ch 2 · The mother at the gate
track: Who May See What, from Zero
date: 2026-12-29
summary: Learn row-level security, so that everybody sees only their own rows of a table. A mother is sent away on the telephone, and a stranger hears everything. Then a program says that nine people have disappeared, and it says so with a green tick. Every PostgreSQL query on the page ran on a real database.
---

On Monday, Pankaj says no on the telephone, and a mother stands in the rain. On Tuesday, he says yes, and a stranger knows a room. After this page, you can decide which rows of a table somebody sees. And you know why this lock is more dangerous than the first one: when it closes too much, it doesn't say a word.

## Learning objectives

After reading this page, you'll be able to:

- Say what row-level security does, and what `GRANT` can't do.
- Turn it on, and write a policy that gives each person their own rows.
- Keep the answer to "who has which house?" in a table, and not in the code.
- Explain why two policies together open more, and not less.
- Protect writing, too, with `USING` and `WITH CHECK`.
- Test with numbers, because closed rows bring no red message.

## In short

`GRANT` answers the question "may you open this table?" Then you see all its rows, or none. **Row-level security** answers the next question: "which rows are yours?"

You turn it on for one table. Then you write a rule, called a **policy**. For each row, the database asks the rule: may this person see it? If the answer is no, the row isn't in the result. The person who asks doesn't have to do anything, and they can't switch it off.

Three things surprise people at the beginning:

1. After you turn it on, and before the first policy, **nobody sees anything**. Only the owner of the table and the superusers still do.
2. There's **no red message**. The rows are simply missing. An empty list looks like a quiet day.
3. Policies add up, like the keys on a ring. One policy that's too wide opens everything again.

You need [Ch 1 · The list on the fridge](#ds-own-keys) for this page: users, roles and `GRANT`. A little `EXISTS` helps, too: [Ch 4 · Queries inside queries](#sql-subqueries) shows how one table asks another one.

## Words you need

| Word | Simple meaning |
|---|---|
| Row-level security, RLS | The database shows each person only the rows that are theirs |
| Policy | A rule that says for one row: yes or no |
| `USING` | The question about a row that's already there: may you see it or change it? |
| `WITH CHECK` | The question about a row that you want to write: may it look like this? |
| `current_user` | The name under which you're working in the database at this moment |
| `PUBLIC` | Everybody. A policy without `TO` is for everybody |
| Security policy | The word for it in SQL Server and Azure SQL |
| Predicate | A question with the answer yes or no. SQL Server uses this word for the rule |

## Monday, 16:20: a voice at the gate

It began on Thursday evening, with a cake. Lata from Mango House asked a question: if somebody calls Pankaj and asks him nicely, does he tell them which room she lives in?

> **Pankaj:** "Of course not!"
>
> **Shweta:** "May I try it? Next week, somebody will call you. I won't say who, and I won't say when."

Pankaj laughed. Sunita nodded. From that evening on, he didn't trust any telephone call. On Saturday, his own mother called. He asked her when she was born, to be sure that it was her.

On Monday, the 14th of September, it rains the whole afternoon. At twenty past four, the telephone rings. It's a woman, and she's out of breath.

> **The voice:** "My daughter lives with you, Usha. I'm standing at the gate. Which door is it, please?"

Pankaj smiles. So that's how they do it.

> **Pankaj:** "I'm sorry. I can't tell you that."
>
> **The voice:** "But I'm her mother!"
>
> **Pankaj:** "Everybody would say that."

He hears the rain in the telephone. She's a good actress, he thinks. Then he hangs up. From the office, you can't see the gate. He takes a piece of paper, writes two words on it, and pins it to the wall: *Test passed.*

## Tuesday, 11:05: a very friendly voice

The next morning, it rings again. This time, it's a man in a very good mood. Something hisses behind him. A van, perhaps.

> **The voice:** "Good morning, my friend! Parcel for Sonu. A big one, and heavy! I'm standing in front of three houses, and it only says *Chaabi Ghar*."
>
> **Pankaj:** "One moment." He types the name. "Neem House, room 3."
>
> **The voice:** "You're an angel. Is he at home?"
>
> **Pankaj:** "Not before six."

It has taken twenty seconds. Pankaj was happy to help. The test was yesterday, after all.

## Twice wrong

On Tuesday evening, they're all in the kitchen. Usha has her telephone in her hand.

> **Usha:** "Who was in the office yesterday, at twenty past four?"

Nobody answers. Pankaj looks at her.

> **Usha:** "My mother was here. She wanted to surprise me. I was in the laboratory, and my telephone was off. She stood at the gate for an hour, in the rain. Then she took the bus back." She turns the telephone around in her hand. "When I called her, she said it was nothing. My aunt told me the rest today." She swallows. "It's four hours by bus."

Pankaj's face goes white.

> **Pankaj:** "That was the test."
>
> **Shweta:** "No. The test was this morning."

The door opens, and Gopal comes in to fetch the empty lunch boxes. He says good evening. Pankaj knows this voice. He has heard it every day for four years, but never with a cloth over the telephone. And what hissed was no van. It was milk.

Gopal turns over the lid of the first box. Something is written on it, in pencil: *Sonu, Neem, 3. After six.*

> **Pankaj:** "So I sent a mother away. And I told everything to somebody who never said his name." He takes a breath. "Take the telephone away from me."
>
> **Shweta:** "No. *I* made the mistake. I tested you. I should have tested the computer."

A stranger can sound friendly. A mother can sound strange. Nobody can hear the difference on the telephone, and nobody should have to. But there's another question, and it has an answer: Sonu lives in Neem House. Pankaj looks after Peepal and Mango. **Why could he see room 3 at all?**

> **Rule:** Nobody can give away what they can't see. That protects the people in the list. And it protects the one who answers the telephone.

## Which rows does the work need?

They take the sheet of paper from last week. It says who needs which **table**. Now it gets one more column:

| Who | What they read | Which rows |
|---|---|---|
| Kavya | residents | Neem House: 4 |
| Pankaj | residents | Peepal and Mango: 5 |
| Sunita and the rent program | residents | all 9 |
| The birthday post | residents | all 9 |
| The screen at the tea stall | lunches | all of today's |

Shweta writes the numbers beside it. Four, five, nine, nine.

> **Kavya:** "What do you need the numbers for?"
>
> **Shweta:** "You'll see. This lock doesn't make any noise."

## The first idea: a WHERE in the question

Pankaj has a good idea himself. He takes his piece of paper with the line on it, and he changes it:

```sql
SELECT name, house, room
FROM residents
WHERE house IN ('Peepal', 'Mango')
ORDER BY id;
```

Five rows. That's right! So what's wrong with it?

The `WHERE` is part of the **question**. And the question belongs to the one who asks. If Pankaj leaves the line out, all nine are there again. If somebody builds a new program, they have to think of it, too. And the next one. It only takes one that forgets it.

It's like a sign on a door that says *Please don't look inside*. For a polite person, that's enough. But on Tuesday at 11:05, Pankaj was polite. He was polite to the wrong person.

The rule must not be in the question. It has to be at the table, where every question passes.

> **What decides it?** Ask: "What happens if somebody forgets this line?" If the answer is "then they see everything", it's a wish and not a lock.

## One switch, and nobody lives here any more

On Wednesday at three, they turn it on. It's one line, and it needs the owner of the table:

```sql
ALTER TABLE residents ENABLE ROW LEVEL SECURITY;
```

No error comes. Shweta wants to write the first rule, but her telephone rings, and she goes outside. "One minute!" It takes an hour.

At four, the rent program starts. It runs every afternoon. It counts the residents and adds up the rent for a month. Normally, it writes this:

`9 residents, 51000 rupees. Finished.`

Today, it writes this, with a green tick beside it:

`0 residents, 0 rupees. Finished.`

> **Sunita:** "Kavya? Do we still have a house?"

What has happened? You can see it as Pankaj:

```sql
SET ROLE pankaj;
SELECT * FROM residents;
RESET ROLE;
```

No rows. And no message, either. As soon as the switch is on, the database says for every row: "I don't know any rule that allows this." So it leaves the row out. That's a good rule for safety. If in doubt, it's closed.

But compare it with last week:

| | `GRANT` is missing | The rows are closed |
|---|---|---|
| What you see | a red message: *permission denied* | an empty list |
| What a program does | it stops | it goes on, with zero |
| Who can notice it | whoever reads the screen or the log | nobody. In the log, there's nothing, either |

A closed table shouts. Closed rows are silent. For the rent program, there was no error. There was only a world in which nobody lives.

(A red message needs a reader, too. Remember Babu's birthday. But here, there isn't even one that somebody could read.)

> **Shweta:** "That was me. I've turned the key, and then I went to the telephone. First the rules. The switch comes last."

That works, because a policy can wait. You can write it on a table where the switch is still off. It sleeps there until you turn the switch on.

> **Rule:** Write all policies first, and turn the switch on last. Do it on a copy before you do it on the real table.

And the rent program learns something, too. It now stops with an error when it finds no residents. A program should know when a number can't be true.

## The first policy: who has which house?

Now the rule. You could write it like this: "Kavya sees Neem, Pankaj sees Peepal and Mango." But then the names are in the code. In October, Raju takes Kavya's place, and somebody would have to change the rule.

It's better to write down in a **table** who looks after which house:

```sql
CREATE TABLE house_team (
  house   text,
  manager name,
  PRIMARY KEY (house, manager)
);

INSERT INTO house_team VALUES
  ('Neem',   'kavya'),
  ('Peepal', 'pankaj'),
  ('Mango',  'pankaj');

GRANT SELECT ON house_team TO house_manager;
```

And the rule looks it up:

```sql
CREATE POLICY own_houses ON residents
  TO house_manager
  USING (EXISTS (
    SELECT 1
    FROM house_team t
    WHERE t.house = residents.house
      AND t.manager = current_user
  ));
```

Read it slowly, from the top:

- **`ON residents`**: this rule belongs to one table.
- **`TO house_manager`**: it's only for people with this role.
- **`USING`**: here comes the question for each row.
- **The question:** "Is there a line in `house_team` with the house of this resident and with *my* name?"

Then `EXISTS` says yes or no. If it's yes, the row is in the result.

```mermaid
flowchart LR
  A["Kavya"] --> P["Policy"]
  B["Pankaj"] --> P
  P -->|"whose house?"| T["House team"]
  P -->|"only these rows"| R["Residents"]
```

Now Pankaj uses his old line again, the one with the star and without any `WHERE`:

```sql
SET ROLE pankaj;
SELECT * FROM residents ORDER BY id;
RESET ROLE;
```

| id | name | house | room |
|---|---|---|---|
| 5 | Asha | Peepal | 1 |
| 6 | Babu | Peepal | 2 |
| 7 | Usha | Peepal | 3 |
| 8 | Lata | Mango | 1 |
| 9 | Shyam | Mango | 2 |

(Telephone numbers and birthdays are there, too. I've left them out here.)

Kavya types exactly the same line, and she gets four: Geeta, Raju, Sonu, Radha. One question, one table, two answers.

> **Watch out!** The policy works with the rights of the person who asks. So the house managers must be allowed to read `house_team`. If you forget the last `GRANT`, a red message comes: `permission denied for table house_team`. Be glad about it, because the next mistake doesn't shout. Write `residents.house`, with the name of the table. If you only write `t.house = house`, PostgreSQL takes `house` from `house_team`. Then each line is compared with itself, the answer is always yes, and Pankaj sees all nine again.

## Search for Sonu

Kavya wants to try it herself. She sits down beside Pankaj, takes an empty lunch box, and holds it to her ear.

> **Kavya:** "Good morning, my friend! Parcel for Sonu!"

Pankaj types the name:

```sql
SET ROLE pankaj;
SELECT name, house, room
FROM residents
WHERE name = 'Sonu';
RESET ROLE;
```

Nothing.

> **Pankaj:** "I can't find a Sonu in my list."

He stops. He turns to her.

> **Pankaj:** "That isn't even a lie."

He doesn't have to be brave, and he doesn't have to be suspicious. For him, there's no Sonu in this list. The database doesn't say "you may not see this row". That would already be an answer, because then you'd know that there is one.

> **Kavya:** "And if it's really his mother?"
>
> **Pankaj:** "Then I don't say that there's no Sonu. I've sent one mother away already. I say that I'll pass it on. And I ask you."

An empty list only means: *not in your rows*. It never means: *doesn't exist*. Remember that for reports, too. If Pankaj asks `SELECT count(*) FROM residents`, he gets 5. The number is right for him, and it's wrong for Chaabi Ghar. Under a number in a report, it should always say who counted.

Kavya puts the lunch box down. Then she looks past him, at the fridge. There hangs the new washing plan, with nine names, nine houses and nine rooms. *Sonu, Neem, 3.*

Nobody says anything. She takes the scissors and cuts off the houses and the rooms. For a washing day, a name and a day are enough.

> **Watch out!** The rule is at the table, and only there. Each copy lives without it: a paper, an Excel file, a second table.

## Everybody else needs a policy, too

The switch closes the table for **all**, and not only for the house managers. So everybody else needs a rule, too. First come Sunita and her rent program. They read everything:

```sql
CREATE POLICY rent_reads_all ON residents
  FOR SELECT
  TO rent_office
  USING (true);
```

`USING (true)` means: yes, for each row. `FOR SELECT` means that this policy only opens reading.

> **Sunita:** "Nine residents, 51,000 rupees. We're back!"
>
> **Kavya:** "And the birthday post?"

Everybody looks at her. Last week, all of them had forgotten it. This time, she's the one who asks. When would they have noticed it? Asha has her birthday on the ninth of October. Until then, the program would have read an empty list each morning, and it would have thought: nobody's birthday today.

> **Shweta:** "Do you want to write it yourself?"

Kavya writes it herself. It's her first policy. (If you're typing along, the post needs its name and its key first: `CREATE ROLE birthday_post LOGIN;` and `GRANT SELECT ON residents TO birthday_post;`.)

```sql
CREATE POLICY birthdays ON residents
  FOR SELECT
  USING (true);
```

The birthday post reads nine names. Kavya claps her hands. Shweta says nothing. She only points to the sheet of paper, to the line with Pankaj, and to the number 5.

## One word is missing, and all doors are open

Kavya tests as Pankaj:

```sql
SET ROLE pankaj;
SELECT count(*) FROM residents;
RESET ROLE;
```

Nine.

Sonu is there again, and Radha, and all the others. What happened? Look at the list of policies:

```sql
SELECT policyname, roles, cmd FROM pg_policies ORDER BY policyname;
```

| policyname | roles | cmd |
|---|---|---|
| birthdays | public | SELECT |
| own_houses | house_manager | ALL |
| rent_reads_all | rent_office | SELECT |

Kavya has forgotten the line with `TO`. Without it, a policy is for `PUBLIC`, and that's everybody. So two policies are now true for Pankaj. The first one says: "your own houses". The second one says: "every row".

And two policies **add up**. It's enough if one of them says yes. It's the same as with the ring in chapter 1: one key is enough for the door.

```sql
ALTER POLICY birthdays ON residents TO birthday_post;
```

Now it's five again.

> **Kavya:** "One word. And I'd have been so proud."
>
> **Shweta:** "Be proud. You looked."

Many people think that a new policy makes a table safer. Normally, it's the other way round: each policy opens a little more. PostgreSQL also has a second kind, `AS RESTRICTIVE`. All policies of this kind must say yes, too. It's good for a rule that must hold without exception. But it doesn't open anything by itself.

> **Rule:** Write `TO` and `FOR` in every policy. Without `TO`, it's for everybody. Without `FOR`, it's for reading **and** writing.

The same thing can happen without any new policy. In December, Pankaj will help Sunita with the letters. Then he also gets the ring `rent_office`, and with it the policy `rent_reads_all`. How many residents does he see from that day on? Nine. So count again when somebody gets a new ring, too.

## Test with numbers

With `GRANT`, you waited for a red message. Here, there won't be one. That's why the numbers are on the sheet. They come from the owner, who sees all rows, and they're from the same day. You try each name, count the rows, and compare:

| As | Count | It must say |
|---|---|---|
| `kavya` | residents | 4 |
| `pankaj` | residents | 5 |
| `sunita` | residents | 9 |
| `rent_program` | residents | 9 |
| `birthday_post` | residents | 9 |

Both directions are in this one table. Nine for Pankaj is too much. But zero for the birthday post is just as wrong, and nobody would hear it.

A right number can still be the wrong rows. So for each name, look at the houses once, too.

And don't test as the owner of the table. For the owner, all rows are open. Shweta always sees nine, and that says nothing.

> **Watch out!** Repeat the test after **each** new policy, and with **all** names. Kavya's mistake wasn't visible to the birthday post, which she was thinking of. It was visible to Pankaj, and he wasn't on her mind at that moment.

## Writing needs a rule, too

Reading is closed. But the house managers may also add and change. What happens there? Pankaj tries four things. He puts `BEGIN` before each one and `ROLLBACK` after it. If a lock doesn't hold, nothing has happened.

**He changes Usha's telephone number.** She lives in Peepal. It works.

**He changes Geeta's number.** She lives in Neem:

```sql
BEGIN;
SET LOCAL ROLE pankaj;
UPDATE residents SET phone = '9999' WHERE name = 'Geeta';
ROLLBACK;
```

`UPDATE 0`

(`SET LOCAL ROLE` ends together with the transaction. So after the `ROLLBACK`, you're yourself again.)

Zero rows changed, and again no error. For him, there's no Geeta, so there's nothing to change.

**He adds somebody in Neem.** Now it's different:

`ERROR: new row violates row-level security policy for table "residents"`

**He moves somebody.** The store room in Neem House has become a fifth room, and Asha would like to have it:

```sql
BEGIN;
SET LOCAL ROLE pankaj;
UPDATE residents SET house = 'Neem', room = 5 WHERE name = 'Asha';
ROLLBACK;
```

The same red message comes. Why? There are two questions, one before the change and one after it:

| Question | Which row it looks at | If the answer is no |
|---|---|---|
| `USING` | the old one, that's already there | the row is left out, silently |
| `WITH CHECK` | the new one, as you want to write it | an error |

Asha's old row is in Peepal, so Pankaj may touch it. Her new row would be in Neem, and he may not decide anything there. In the policy `own_houses`, there's no `WITH CHECK`. Then PostgreSQL uses the question from `USING` for both. That's nearly always what you want.

> **Pankaj:** "So I can't move Asha. And Kavya can't, either?"
>
> **Shweta:** "Kavya doesn't even see her."

By the way, an error message can also tell something. If Pankaj gives a new person the number 4, he reads: `duplicate key value`. Now he knows that there's a number 4. That's a small hole, and we'll look at it in chapter 4.

A move between two houses needs both. That isn't a mistake of the policy. It's also like that in real life: one gives a room away, and the other one gives a room. If it happens three times a year, both say yes on a piece of paper, and the administrator types it. If it happens three times a day, you build a small program that can do only this one thing, and that writes down who wanted it.

## The table next door

Pankaj is already putting his jacket on. Shweta asks for one more line:

```sql
SET ROLE pankaj;
SELECT resident_id FROM lunches ORDER BY resident_id;
RESET ROLE;
```

`1, 3, 4, 5, 7, 8, 9`

Lunches have no names, only numbers. But 1, 3 and 4 belong to Neem House. So Pankaj can still see on which days number 4 isn't there for lunch. If he finds out one time who number 4 is, he always knows it.

Row security is a switch for **one** table. All the other tables stay as they are. So look for each table that uses the number of a resident: lunches, payments, messages, photos.

The policy for it is short, because it can use the first one:

```sql
CREATE POLICY own_lunches ON lunches
  TO house_manager
  USING (EXISTS (
    SELECT 1 FROM residents r
    WHERE r.id = lunches.resident_id
  ));

CREATE POLICY screen_reads_all ON lunches
  FOR SELECT
  TO lunch_screen
  USING (true);

ALTER TABLE lunches ENABLE ROW LEVEL SECURITY;
```

The first policy doesn't mention a house at all. It asks: "Can you see the person?" Pankaj sees only his five residents, so he sees only their lunches: 5, 7, 8 and 9. If somebody changes the rule for the residents one day, the lunches follow by themselves.

And the second policy? That's for Gopal's screen. This time, all three of them think of it at the same moment. The switch comes last. Then they write three more numbers on the sheet: Kavya 3 lunches, Pankaj 4, the screen 7.

## October in one line

In October, Kavya goes on holiday, and Raju does her work. He has a name and the ring `house_manager`. How many rows does he see?

Zero. The ring opens the table. But in `house_team`, there's no line with his name yet:

```sql
INSERT INTO house_team VALUES ('Neem', 'raju');
```

Now he sees four. When Kavya is back, the line is deleted, and he sees nothing again. The ring and the login go back on the same day, as in chapter 1. No policy was changed, and no code.

You see how strong this small table is. A few lines decide who sees what. So there's one more question: who may write into it?

> **Pankaj:** "If I put myself in there, with Neem ..."

He tries it at once: `permission denied for table house_team`. He grins.

The house managers may read it, and nothing more. A table that gives out rights is a key itself. Treat it like one: few people may change it, and each change is written down.

> **Rule:** The rule stays in the policy. The names are in a table. And the table has a lock, too.

## Who isn't stopped by it

Some names walk past every policy. You need to know them, because your own tests may be running under one of them:

- **Superusers**, and roles with the attribute `BYPASSRLS`. Always.
- **The owner of the table.** Normally, the policies aren't for the owner. With `ALTER TABLE ... FORCE ROW LEVEL SECURITY`, they are.
- **A view that belongs to such an owner.** It reads the table with the owner's rights, and so it shows all rows. There's a switch against it, and we'll need it in chapter 5.
- **A function with `SECURITY DEFINER`** that belongs to such an owner. It does the same as the view.
- **`TRUNCATE`**. It empties the whole table and doesn't look at rows. Give this right to nobody who doesn't need it.

The second line is the most common trap. If an app signs in as the owner of the tables, all your policies can be perfect, and they do nothing. [Who skips a row-level security rule](#azs-databases) shows how to set it up right.

## The job that reads only half

The rent program now stops when it finds zero residents. But what if it finds five?

Imagine that Sunita wants a copy of the residents in a second database, for her report at the end of the year. A small job brings it there every night. And somebody lets it sign in with a name that already exists: `pankaj`.

The job reads five rows. Five isn't zero, so there's no alarm. Then it does what many such jobs do: whoever isn't in the list any more is deleted in the copy. In the morning, four people are gone there. And everything is green.

So a job that copies a table needs more than one good idea:

- **A name of its own.** It must see all rows, or it must stop.
- **A number to compare with.** Not only "more than zero", but "as many as the owner counts".
- **A rule for the copy.** The policies don't travel with the rows. In the second database, all rows are open again until somebody closes them there.

PostgreSQL can help you with the first point:

```sql
CREATE ROLE night_copy LOGIN BYPASSRLS;
GRANT SELECT ON residents TO night_copy;
```

`BYPASSRLS` means: policies aren't for this role. It's a strong right, so it belongs to one job, and never to a person. The `GRANT` still says which tables the job may open.

And there's a switch that makes silence loud:

```sql
SET row_security = off;
```

That sounds as if it opened everything. It doesn't. It means: "Don't leave anything out quietly. If a policy is for me, stop with an error." Then Pankaj doesn't get five rows. He gets `query would be affected by row-level security policy for table "residents"`. The error also comes if the policy would show you every row. So this line isn't for the rent program. It's for jobs that should walk past all policies, and for the day when a list looks too short and you want to know why.

The backup program `pg_dump` does exactly that. If its role isn't a superuser, isn't the owner and has no `BYPASSRLS`, the backup stops from the day on which you turn the switch. So run it once by hand on the same day.

## The same lock in Azure SQL

SQL Server and Azure SQL have it, too. The idea is the same. But there, the rule is a small function, and a **security policy** ties it to the table. The table `house_team` must be there first, as above:

```sql
CREATE SCHEMA security;
GO
CREATE FUNCTION security.own_houses (@house nvarchar(20))
RETURNS TABLE
WITH SCHEMABINDING
AS RETURN
  SELECT 1 AS ok
  WHERE IS_ROLEMEMBER('rent_office') = 1
     OR USER_NAME() = 'birthday_post'
     OR EXISTS (SELECT 1 FROM dbo.house_team t
                WHERE t.house = @house AND t.manager = USER_NAME());
GO
CREATE SECURITY POLICY security.residents_by_house
  ADD FILTER PREDICATE security.own_houses(house) ON dbo.residents,
  ADD BLOCK PREDICATE security.own_houses(house) ON dbo.residents AFTER INSERT,
  ADD BLOCK PREDICATE security.own_houses(house) ON dbo.residents AFTER UPDATE
  WITH (STATE = ON);
```

- `GO` isn't SQL. It tells the tool where one part ends and the next one begins.
- The function gets the house of one row. Give `@house` the same type and length as your column. If it gives back a line, the row is visible. If it gives back nothing, the row is closed.
- The **filter** is for reading. It works for `SELECT`, `UPDATE` and `DELETE`, and it's silent, too.
- The **blocks** are for writing. They bring an error.

Five things are different from PostgreSQL:

| | PostgreSQL | Azure SQL, SQL Server |
|---|---|---|
| Who it's for | the roles behind `TO` | everybody. Exceptions are in the function |
| Several rules | they add up | one filter for each table, all in one function |
| Owner and administrators | the owner, superusers and `BYPASSRLS` walk past it | see nothing, either, if the function doesn't let them. But they can change the policy |
| Right to read `house_team` | the managers need it | normally not needed, because `SCHEMABINDING` ties it all together |
| Forgotten check for writing | `USING` is used for both | with a filter alone, Pankaj can add somebody in Neem, and then he doesn't see the row any more |

The last line is the most dangerous one. In SQL Server, always think of the blocks yourself. And in a Fabric warehouse, there are only filters and no blocks. There, `GRANT` has to stop the writing.

> **Watch out!** If people come in through a group from Entra ID, don't guess what `USER_NAME()` says for them. Ask it once under a real account, with `SELECT USER_NAME();`. This exact word must be in `house_team`.

I checked these lines with Microsoft's documentation in December 2026. I haven't run them in Azure.

## What a policy can't do

| It doesn't help | Because | What helps |
|---|---|---|
| An app signs in with one name for a thousand people | For the database, that's only one person | The app says who's asking: chapter 3 |
| Somebody asks clever questions, or measures the time | Error messages and numbers can tell something, too | Chapter 4 |
| Pankaj sees all the telephone numbers of his five | A policy chooses rows, and not columns | Rights for columns, views, masks |
| A big table becomes slow | The rule runs for many rows | A simple rule, and an index on the column that it asks for |
| A copy: a paper on the fridge, an Excel file, a second database | The rule stays at the table | Fewer copies, and a rule for each one |
| Pankaj reads a row aloud on the telephone | The row has left the database | A rule for people |

The last line is the reason why the telephone rang in the first place. Lata, Shyam, Asha, Babu and Usha are still on Pankaj's screen. They have to be. He needs them for his work.

So on Wednesday evening, he takes the paper with *Test passed* off the wall. He turns it over and writes three lines on the back:

1. *I can't say who lives here.*
2. *Please tell me your name, and wait at the gate.*
3. *If I know the person, I'll pass it on.*

The first sentence is just as careful as the database. It doesn't say yes, and it doesn't say no. If he doesn't know the name, he asks Kavya. It doesn't matter any more if the voice is friendly or strange. Everybody gets the same answer. And nobody has to stand in the rain without knowing why.

```mermaid
sequenceDiagram
  participant C as Caller
  participant P as Pankaj
  participant U as Usha
  C->>P: Which room is Usha's?
  P->>C: I can't say. Please wait
  P->>U: Somebody asks for you
  U->>C: I'm coming!
```

The question goes to the one it's about. Usha decides, and not Pankaj, and not the computer.

## Sunday, 15:40: the same voice again

On Sunday, it's raining again. At twenty to four, the telephone rings. Pankaj knows the voice after one word.

> **Usha's mother:** "I'm Usha's mother. I'm standing at the gate. I know, you can't tell me the room."
>
> **Pankaj:** "No, I can't. But please wait there. Don't go away!"

He calls Usha. She doesn't answer. He calls again. She's in the cellar with the washing machine. It's her day, it's on the plan. And the machine is loud.

So he takes the umbrella. He runs across the yard, down the stairs to the cellar, shouts something, and runs out to the gate. There stands a small woman with a wet scarf. She's holding a big jar in both arms, as if it were a child.

He holds the umbrella over her. They wait. For a while, nobody says anything.

> **Usha's mother:** "You're the one who didn't tell me."
>
> **Pankaj:** "Yes. I'm sorry."
>
> **Usha's mother:** "I was so angry with you. On the bus, I was angry for two hours. Then I thought: he didn't tell me. And I said that I'm her mother, and I even cried a little. So he doesn't tell *anybody*." She looks at the houses. "That night, I slept well for the first time since she moved here."

Pankaj looks at his shoes. Water is running out of them.

> **Pankaj:** "I have to tell you something. The next morning, I told somebody."

She looks at him for a long time.

> **Pankaj:** "It was about a boy in another house. And I can't do it any more. I can't even see him now."

Then the cellar door bangs. Usha comes across the yard, without shoes and without a jacket, with a wet towel over her shoulder. She doesn't stop in front of her mother. She runs right into her, with the jar between them.

Pankaj still holds the umbrella. Nobody is standing under it any more.

Later, they're all in the kitchen, and the jar is open. It's lemon pickle, for a whole winter. Raju puts his telephone on the table. He's building something, a small page for everybody. On it, you'll see your own washing day, your own lunches, your own rent. So far, it only shows invented names.

> **Raju:** "Now it needs the real data. Can I have a name for the database?"
>
> **Shweta:** "One name for each of you?"
>
> **Raju:** "No, no. One for the page. It signs in for all nine of us."

It gets quiet. Shweta takes the small padlock out of her bag and puts it next to the pickle.

## Production checklist

Before you say "the rows are closed", go through this list:

- [ ] There's a sheet with a number for each name: how many rows must they see?
- [ ] The policies are written first, and the switch comes last. It was tried on a copy.
- [ ] Each policy has a `TO` with a role behind it, and a `FOR`.
- [ ] Every program that reads the table has a policy, also the one that runs only once a month.
- [ ] Reading **and** writing were tested. In SQL Server, there are block predicates, too.
- [ ] The tables next door have their own policies.
- [ ] The table that says who belongs to what is closed for writing.
- [ ] No app signs in as the owner of the tables.
- [ ] Jobs that copy a table compare their number with the number of the owner. The backup has run once by hand.
- [ ] After each new policy and each new role for somebody, all numbers are checked again.
- [ ] Somebody has looked for copies: on paper, in Excel, in a second database.

## Interview corner

**"What is row-level security, and when do you use it?"**

A weak answer: "It hides rows."

A strong answer: "It's a rule at the table. The database adds it to every query of a normal user, so nobody can forget the `WHERE`. In PostgreSQL, the owner and superusers walk past it, so the app mustn't sign in as the owner. I use it when people may use the same table, but not the same rows, for example branches, teams or customers. The rule looks up in a table who belongs to what. And I test it with row counts for each role, because closed rows bring no error."

**"You turn it on, and a report shows zero. What's wrong?"**

"Probably nothing is broken. In PostgreSQL, a table with row security and without a policy for this role shows no rows. I look into `pg_policies` to see if there's a policy for the role of the report. And I'd make the report stop when it gets zero rows, because an empty report looks like a quiet day."

**"What's the difference between USING and WITH CHECK?"**

"`USING` asks about rows that are already there. If the answer is no, they're left out without a message. `WITH CHECK` asks about the new row, for `INSERT` and `UPDATE`, and brings an error. It stops people from giving a row to somebody else, or from writing one there. If a policy for all commands has no `WITH CHECK`, PostgreSQL uses the question from `USING` for both. In SQL Server, I have to add block predicates myself."

## Check your understanding

Think about your own answer first. Then open the box.

1. You turn on row security for `payments`. You're the owner, and you see all rows. Does that mean it doesn't work?

<details><summary>Answer</summary>

No. Normally, the policies aren't for the owner. Test as somebody else, for example with `SET ROLE pankaj`. If you haven't written a policy yet, Pankaj sees no rows at all.

</details>

2. A colleague adds a policy: "Everybody may read rows from last year." After that, Pankaj sees residents of all houses who came last year. Why?

<details><summary>Answer</summary>

Policies add up. For a row from last year, the new policy says yes, and one yes is enough. If the rule was meant to make things tighter, it has to be `AS RESTRICTIVE`. If it was meant for one report, it needs `TO` and the role of the report.

</details>

3. Kavya changes the telephone number of Shyam, who lives in Mango House. What does she see: an error or something else?

<details><summary>Answer</summary>

She sees `UPDATE 0`. For her, there's no Shyam, so no row is changed, and there's no error. A program should look at this number. If you change one person, and zero rows were changed, something is wrong.

</details>

4. In SQL Server, there's only a filter predicate on `residents`. Pankaj adds a new person in Neem House. What happens?

<details><summary>Answer</summary>

It works, and then the row disappears from his sight. The filter is only for reading, changing and deleting. A block predicate with `AFTER INSERT` stops it.

</details>

## Key takeaways

- `GRANT` opens a table. A policy chooses the rows.
- A rule in the question can be forgotten. A rule at the table can't.
- A closed table shouts. Closed rows are silent. So write down numbers, and count.
- An empty list means "not in your rows". It doesn't mean "doesn't exist".
- The policies come first, and the switch comes last. It closes the table for everybody, also for the programs that nobody is thinking of.
- Policies add up. Without `TO`, a policy is for everybody.
- Who belongs to what is in a table. Whoever can write there can open every door.
- Look at the tables next door.
- On Monday, a small jar stood beside the telephone. On the label, in the handwriting of Usha's mother, it said: *For the man who doesn't tell.*

## Next steps

- **Practise it:** in the lab [Three drivers and one list](#labs/lab-ds-rows), you give each driver only their own parcels.
- **A second lab, a little harder:** [Each tenant sees only its own rows](#labs/lab-sql-row-security).
- **Rows in Power BI:** [Ch 10 · Share a report](#pbi-sharing) has the same idea for a report.
- **Next chapter:** Raju's page signs in with one name for nine people. How does the database find out who's holding the telephone?

## Sources

- PostgreSQL: Row Security Policies: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- PostgreSQL: CREATE POLICY: https://www.postgresql.org/docs/current/sql-createpolicy.html
- PostgreSQL: pg_dump: https://www.postgresql.org/docs/current/app-pgdump.html
- Microsoft Learn: Row-level security: https://learn.microsoft.com/en-us/sql/relational-databases/security/row-level-security
- Microsoft Learn: CREATE SECURITY POLICY (Transact-SQL): https://learn.microsoft.com/en-us/sql/t-sql/statements/create-security-policy-transact-sql
