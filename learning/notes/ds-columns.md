---
title: Ch 5 · Happy birthday from the milk van
track: Who May See What, from Zero
date: 2026-12-30
summary: Learn to open only the columns that somebody needs. A small program wants to say happy birthday, and it shows a room and a telephone number to the whole street. You give rights for columns, build a window with a view, and decide who may change what. Every PostgreSQL query on the page ran on a real database.
---

The row was right. It was Asha's birthday, and the program found Asha. But it also took her house, her room and her telephone number, and it put all of it on a screen in the street. After this page, you can open a table column by column, for reading and for writing. You know when a view is better, and when the private things need a table of their own. And you know which column gets open by itself if you aren't careful.

## Learning objectives

After reading this page, you'll be able to:

- Give a role the right to read only some columns of a table.
- Explain why taking one column away often changes nothing.
- Say which parts of a query need the right to a column.
- Build a view that shows only an answer, and say whose rights it uses.
- Choose between rights for columns, a view and a table of its own.
- Let people change their own row, but only the columns that they may change.
- Find out who can read a new column on the day when you add it.

## In short

In the last chapters, you asked: **which rows** may this person see? Now you ask: **which columns**?

There are three ways to close a column:

1. **Rights for columns.** The role gets a list of names: these columns, and no others.
2. **A view.** It's a window with its own question. It shows only the answer.
3. **A table of its own.** The private things don't stand beside the others at all.

One rule helps with all three. Write down what's **open**, and never what's closed. A list of closed things forgets everything that comes later.

## Words you need

| Word | Simple meaning |
|---|---|
| Column | One kind of information in a table, for example all telephone numbers |
| `SELECT *` | "Give me all columns", also those that will be added next year |
| Column privilege | A right that is only for the columns with these names |
| View | A saved question with a name. You read it like a table |
| Allowlist | A list of what's allowed. Everything else is closed |
| Mass assignment | A program saves every field that somebody sends, also those that nobody has asked for |
| Data minimisation | Take only what you need for the work, and nothing only because it might be useful one day |

## Friday, 20:50: who's calling?

Asha still has the telephone in her hand. The lanterns are moving in the wind. Everybody is looking at Raju.

> **Raju:** "I wanted to show a name," he says. "Only a name."

Gopal tells them what he saw this morning. He opens at five, but he stands with his back to the screen. At six, he turned round, and there it was, in big yellow letters:

`Happy birthday! 5 Asha Peepal 1 4405 9 Oct`

> **Lata:** "And who was there between five and six?"
>
> **Gopal:** "The milk van. The newspaper. The first two buses." He thinks. "The second one was full."

Raju goes and gets his computer. The program is so short that everybody can read it:

```python
def birthday_lines(conn, today):
    rows = conn.execute(
        "SELECT * FROM residents WHERE birthday = %s", [today])
    return ["Happy birthday! " + " ".join(str(v) for v in row)
            for row in rows]
```

There are two small things in it that belong together. The star means *all columns*. And the last line writes everything that comes. Nobody had to make a big mistake. Raju was in a hurry on Wednesday evening, and he wanted to see if it worked.

And who let the program do that? The database did. The birthday post has had this right since September. (If you're typing along and you don't have this role yet, begin with `CREATE ROLE birthday_post LOGIN;` and `GRANT SELECT ON residents TO birthday_post;`.)

```sql
BEGIN;
SET LOCAL ROLE birthday_post;
SELECT * FROM residents WHERE birthday = '9 Oct';
ROLLBACK;
```

One row comes back, with six columns: `id`, `name`, `house`, `room`, `phone` and `birthday`. The program needs two of them. Four are too many.

> **Shweta:** "In September, that was only untidy. The post wrote to the nine of you, and you know each other's rooms. On Wednesday, it got a new reader. The street."

That's the part that many people forget. The right was the same on Tuesday and on Thursday. But now more people saw the result. When a program begins to show its data in a new place, ask the three questions from chapter 1 again: who needs what, and why?

> **Asha:** "What he said was nice." She puts the telephone on the table, with the screen down. "I just don't know him."

## A REVOKE that does nothing

The guests are washing the glasses, and Raju is already sitting on the stairs with his computer. He wants it to be over. He finds the command that takes a right away, and he writes it for exactly one column:

```sql
REVOKE SELECT (phone) ON residents FROM birthday_post;
```

The database answers `REVOKE`. No error, no warning. Raju breathes out, and he shows it to Shweta.

> **Shweta:** "Nice. When will you know if it works?"
>
> **Raju:** "On the next birthday." He looks at the list. After Asha, there's nobody for a long time. Then he finds it. "On the second of December."
>
> **Shweta:** "And whose birthday is that?"

He reads the line again. His face turns red.

> **Raju:** "Mine."

So they don't wait. They try it at once, and they try the thing that **must fail**:

```sql
BEGIN;
SET LOCAL ROLE birthday_post;
SELECT phone FROM residents WHERE id = 5;
ROLLBACK;
```

`4405`. The number is still there.

What has happened? In September, Kavya wrote on her sheet: *birthday post, reads names and birthdays*. That was right. But then she gave the post a key for the whole table: `GRANT SELECT ON residents`. Nobody compared the two. A right for the table is one right. It isn't a bag with six small rights in it. Raju has asked the database to take away the small right for `phone`. There was no small right for `phone`. So there was nothing to take away, and the database said nothing about it.

Think of a key for a whole house. You can't take the kitchen out of it. You have to take the key back, and then give out single keys for the rooms.

There's a second reason why a column can stay open: another role gives the same right, or `PUBLIC` does. This question looks at all of them at once, and it should say `false`:

```sql
SELECT has_column_privilege('birthday_post', 'residents', 'phone', 'SELECT');
```

Here, it still says `true`.

> **Rule:** A right for a table can't be made smaller by columns. Take the whole right away first, and then name what's open.

Shweta writes something into her book. Raju can read it upside down: *He tested it at once. Not in December.*

## Two columns out of six

So Raju does it in two steps:

```sql
BEGIN;
REVOKE SELECT ON residents FROM birthday_post;
GRANT SELECT (name, birthday) ON residents TO birthday_post;
COMMIT;
```

A right with names in brackets is called a **column privilege**. Both commands are in one transaction. So there's no moment in between in which the post can't read anything.

He starts his program to test it. `ERROR: permission denied for table residents`.

> **Raju:** "Now I've broken everything!"

He hasn't. The message only sounds like it. PostgreSQL names the table there, and not the column. The program still says `SELECT *`, and the star also means the four closed columns. One closed column is enough, and the whole query is refused. That's good, because now nobody can get more by accident. But the program has to change, too:

```sql
BEGIN;
SET LOCAL ROLE birthday_post;
SELECT name FROM residents WHERE birthday = '9 Oct';
ROLLBACK;
```

*Asha*. Nothing else.

Then he gets curious. The post doesn't show the number any more. But can it still **use** it?

```sql
BEGIN;
SET LOCAL ROLE birthday_post;
SELECT name FROM residents WHERE phone = '4405';
ROLLBACK;
```

This is refused, too. And that's important. If you may search for a value, you can find it out, with enough tries. So the database asks for the right in each place where a column stands:

| Part of the query | Needs the right to the column? |
|---|---|
| `SELECT phone` | Yes |
| `SELECT *` | Yes, for each column of the table |
| `WHERE phone = '4405'` | Yes |
| `ORDER BY room`, `GROUP BY house`, a join | Yes |
| `RETURNING phone` after a change | Yes |
| `SELECT count(*)` | The right to at least one column, no matter which |
| A column that only stands in a row policy of the same table | No. The database reads it itself |

The last line is practical. Kavya's rule asks for `house`. She could read only the names, and the rule would still work. But if a policy asks **another** table, you do need the right there. That's why the managers may read `house_team`.

> **Watch out!** After such a change, old programs with `SELECT *` stop with an error. Search for the star before you change the rights. And remember Babu's birthday in chapter 1: somebody has to read the log on the next morning.

## Saturday, 5:20: a jacket at the door

On Saturday, there's a knock at the door of room 1 in Peepal House. It isn't half past five yet.

Asha opens, with a blanket around her shoulders. A man is standing there, with a big grin and a torn jacket.

> **The driver:** "You said you've got a sewing machine now!"

She had said that on the telephone, last night, because she was so happy about it. He's very nice. He has brought milk. The pocket of the jacket is hanging by one thread. She takes it. It's the first job from somebody who doesn't live here, and at seven, she's sitting in the fifth room and singing.

On Sunday, the festival begins. For nine nights, the whole city is out and dances, and everybody finds out that something doesn't fit any more. There are three people in front of her door before six. One is the cousin of the driver. One has read the number on the bus and written it on his hand.

On Monday, there are seven. Babu has to climb over a man with a curtain to get to work. Usha hasn't slept since Saturday, and she doesn't say so, but she closes her door very slowly. At eleven in the evening, the telephone rings. Somebody wants to know if Asha also sews tents.

She always says yes. She needs the work, and she knows what it's like without it.

> **Raju:** "But I've closed it!" he says in the kitchen. "On Friday! Nobody can read the number any more!"
>
> **Gopal:** "In your computer, no."

That's the hard part of this story. You can close a column. You can't close a head, or a hand, or a photo of a screen. What people have seen, they have seen. The driver would tear the page out of his little book at once if she asked him. But nobody knows who else was on the second bus.

In a company, this is the moment when you don't repair quietly. On the same day, tell the person who's responsible for data protection what was shown, where, and for how long. There are often short deadlines for this. They know what has to be done next, and who has to hear it. And the people it's about should hear it from you, and not from a stranger with a curtain.

## What may they know?

Late on Monday evening, Asha is sitting on the stairs in front of her own door. There are pins in her sleeve. Radha comes up with two cups of tea, and Shweta, who had only wanted to bring back a bowl, sits down as well.

> **Asha:** "They're all so nice. That's the worst part." She turns the cup in her hands. "I wanted customers. I didn't want them to know where I sleep."

Nobody says anything for a while.

> **Shweta:** "Then let's ask the other way round. Not: what do we hide? What **may** they know?"

Asha counts on her fingers. "My name. That I sew. The fifth room, in Neem House. From ten to six."

> **Shweta:** "And the rest?"
>
> **Asha:** "The rest is mine."

In data protection, there's a long word for this: **data minimisation**. Give out what's needed, and nothing more.

It's four things. She writes them on a piece of paper, and it's the first time since Friday that she looks as if she could sleep.

In the yard, Shweta meets Raju, and she tells him about the piece of paper. He thinks about Gopal's screen. He has closed four columns for the post. But if he's honest, two are still too many. The program can read nine birthdays every morning. And what does it need? One answer: *who has their birthday today, and is happy if the street knows it?*

For that, the database has a window. It's called a **view**. And it needs one new thing that he should have asked long ago:

```sql
ALTER TABLE residents
  ADD COLUMN on_screen boolean NOT NULL DEFAULT false;

CREATE VIEW birthdays_today WITH (security_barrier = true) AS
  SELECT name
  FROM residents
  WHERE on_screen
    AND birthday = to_char(now() AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon');

GRANT SELECT ON birthdays_today TO birthday_post;
REVOKE SELECT ON residents FROM birthday_post;
DROP POLICY birthdays ON residents;
```

- **`on_screen`** is the yes of the person. It starts with `false`, so silence means no.
- **The view** contains the whole question. The post can only read the answer.
- **`to_char(…)`** writes the date of today like the list does: `9 Oct`. The clock of Jaipur stands there for a reason. Many servers run on world time. At five in the morning in Jaipur, it's half past eleven in the evening there, and still yesterday.
- **`REVOKE`** takes away the rest, also the rights for single columns. Now the post can't read the table at all.
- **`DROP POLICY`** throws out the old rule that opened all nine rows for the post. Nobody needs it now.

And it still works? Yes, because this window looks with the eyes of its owner, as in chapter 4. There, that was a danger, because nobody had noticed it. Here, it's on purpose. So the view goes on Raju's list of ways around the lock, with the date and the reason.

`security_barrier` is for windows that hide rows. Without it, a clever function in somebody's query could look at a row before the view has thrown it out. The birthday post doesn't write such queries. But the word costs almost nothing here, and the next reader could be somebody else.

Today isn't anybody's birthday, so the view is empty. An empty list doesn't prove anything. So Raju makes a birthday, and he takes it back at the end:

```sql
BEGIN;
UPDATE residents
SET birthday = to_char(now() AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon')
WHERE id IN (5, 6);
UPDATE residents SET on_screen = true WHERE id = 6;
SET LOCAL ROLE birthday_post;
SELECT * FROM birthdays_today;
ROLLBACK;
```

Two people have their birthday, and one of them has said yes. The view shows *Babu*, and it doesn't show Asha.

Now the program of the post is short, and it has no star any more:

```python
def birthday_lines(conn):
    rows = conn.execute("SELECT name FROM birthdays_today")
    return [f"Happy birthday, {name}!" for (name,) in rows]
```

It uses this window for the screen, and for the message in the group of the houses. On Tuesday morning, Raju asks all of them. Babu says yes, and he wants a bigger font. Geeta, Lata and Sonu say yes. Shyam asks who's awake at five. Then he remembers that he is, and he says yes, too. Usha and Radha say no, and nobody asks why. ("The cake finds me anyway," says Radha.) He doesn't ask Asha in the kitchen. He goes up to the fifth room.

> **Asha:** "Not this year," she says. "Ask me again next October."

He writes down: *no*. Then he puts all the answers into the table. (If you're typing along: `UPDATE residents SET on_screen = true WHERE id IN (1, 2, 3, 6, 8, 9);`)

## A list, a window or a table of its own?

Now you've got three ways. When do you take which one? Ask: **what does this reader need?**

| The reader needs | Take | Example in Chaabi Ghar |
|---|---|---|
| Many rows, but only some columns | Rights for columns | The rent office needs names and telephone numbers |
| One answer, or fewer rows, or something calculated | A view | The post needs the names of today |
| Nothing. The thing is for very few people | A table of its own | The rent, and why somebody pays less |

You've already seen the third one. In chapter 1, the rent moved out of the big list into `agreements`, because only Sunita's office needs it. A column beside the others is always one `*` away from the wrong reader. A table of its own is closed until somebody opens it.

And in chapter 3, there was a line with brackets. I promised to say more about it here:

`GRANT SELECT (resident_id, rent) ON agreements TO house_page;`

Now you can read it. On Raju's page, Radha sees her rent. But `agreements` has a third column, `note`. Sunita writes the reason there. The page can't read this column, not even for Radha herself. It's nothing bad, but the page has no work for it. If Radha asks what's written there, Sunita shows it to her. So Sunita only writes what she could also say to her.

**And why not in the program?** Raju could also just write better Python: take the name, and leave the rest. He should do that. But a program can only give away what it has got. If the database gives it one name, the next hurry on a Wednesday evening can show one name. So do both, and let the database be the one that you rely on.

> **What decides it?** Columns only? Rights for columns. Rows or an answer, too? A view. Almost nobody? A table of its own.

## Tuesday, 18:00: a new number

Asha gets a new telephone number. She's a little sad about it. She has had the old one since school. Now only the people who live here should have it, and she wants to write it into the list herself.

> **Raju:** "I can build that. *My details.* You type it in, and you press Save."

Until now, his page could only read the residents. So it needs two things: the right to change something, and a rule for the rows. He writes them quickly:

```sql
GRANT UPDATE ON residents TO house_page;

CREATE POLICY page_change_own_row ON residents
  FOR UPDATE TO house_page
  USING (id = (SELECT app_resident()));
```

The rule is good. Each person can only change their own row. Asha types in `4415`, she presses Save, and it works. (Typing along? `UPDATE residents SET phone = '4415' WHERE id = 5;`) No other resident can touch it. Raju tests that with two names, and it's green.

The form has two fields: the telephone number, and a small box *Show my birthday on the screen*. The page sends both to Raju's program, and the program saves what the page sends.

That's the sentence with the hole in it. Can you see it already?

## Wednesday, 7:00: a cake for Sonu

At six in the morning, there's a message in the group of the houses. *Today it's Sonu's birthday!* And on Gopal's screen, his name shines in yellow letters.

At seven, there's a cake. Nobody knows how Geeta does it. There's a candle on it, and Lata begins to sing.

> **Radha:** "On the list on the fridge, it was the thirtieth of January."

It gets quiet. Sonu is holding the small padlock in his hand, as he always does now.

> **Sonu:** "It's a test," he says. "Raju's form has two fields. I sent him three."
>
> **Geeta:** "And the cake?"
>
> **Sonu:** "I'll test that, too."
>
> **Geeta:** "You'll test the dishes."

He had asked for permission, on Tuesday evening, and the rules from the notebook still count. He only used his own sign-in and his own row. But a form in the browser is only a suggestion. Anybody can send other fields with it. And the program took every field that came, and it wrote it into the column with the same name. This hole is so common that it has a name: **mass assignment**.

Raju wants to laugh, but Shweta has stopped eating.

> **Shweta:** "Which other columns are there?"

They try it on the table, and they take it back at once:

```sql
BEGIN;
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '3', true);
UPDATE residents SET house = 'Mango' WHERE id = 3;
SET LOCAL ROLE kavya;
SELECT count(*) FROM residents;
ROLLBACK;
```

The count is `3`. In the morning, Kavya had four residents in Neem House. In this test, Sonu isn't on her list any more. He's on Pankaj's list. He hasn't broken the lock. He has moved himself to the other side of it.

Look at Kavya's rule again: it asks for `house`. So whoever may change `house` decides who sees this row. The birthday only costs a cake. This column costs the whole lock.

So Raju does the same as on Friday, but for writing:

```sql
BEGIN;
REVOKE UPDATE ON residents FROM house_page;
GRANT UPDATE (phone, on_screen) ON residents TO house_page;
COMMIT;
```

And they test both directions, the one that must work and the one that must fail:

```sql
BEGIN;
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '5', true);
UPDATE residents SET phone = '4415' WHERE id = 5 RETURNING name, phone;
UPDATE residents SET birthday = '14 Oct' WHERE id = 5;
ROLLBACK;
```

The first change brings back *Asha, 4415*. The second one is refused. Then Raju writes the thirtieth of January back into the list. Sonu can't do it himself any more, and that's right.

> **Rule:** Users of a page never write to a column that a policy asks for: the owner of the row, the house, the team, the customer number. If somebody must change it for their work, the policy has to check the new value, too.

## What the program hands out

The database has its list now. But Raju's program should have one, too. Then it can say something friendly before the database says no:

```python
MAY_CHANGE = {"phone", "on_screen"}

def save_details(ticket, form):
    if "phone" not in form or not set(form) <= MAY_CHANGE:
        return "That didn't work."
    rows = as_resident(ticket.resident_id,
        "UPDATE residents SET phone = %s, on_screen = %s "
        "WHERE id = %s RETURNING id",
        [form["phone"], "on_screen" in form, ticket.resident_id])
    return "Saved." if rows else "That didn't work."
```

- `MAY_CHANGE` says what's allowed. That's called an **allowlist**. A new column in the table isn't in it, so it stays closed.
- A browser doesn't send a box without a tick. So if `on_screen` is missing, that's a no. Taking back a yes must be just as easy as giving it.
- The names of the columns are written in the program. They never come from the form.
- The number of the person comes from the ticket, as in chapter 3, and not from the form.
- If no row comes back, nothing was changed. Then the page mustn't say *Saved*.

It's the same in the other direction. Many programs read a whole row, send it to the browser, and show only the name there. On the screen, it looks right. But the browser has got everything, and anybody can look into the answer with two clicks. Hiding something on the page isn't closing it. So make the answer from a list, too: `{"name": row.name}`, and not `row`.

In companies, both mistakes are so frequent that they have a place on the well-known OWASP list for APIs. It puts them together under one name: *Broken Object Property Level Authorization*. That means: the right object, but the wrong fields, for reading or for writing.

> **What decides it?** Say it aloud: "This page gives out …, and it takes in …" If you have to say "everything", you haven't decided it yet.

## Thursday, 15 October: Kavya is back

Kavya comes back from her holiday, brown from the sun, with a box of sweets and a serious face. Her aunt slipped on the wet steps by the sea. It wasn't bad. But there were five people around her, and nobody knew whom to call.

> **Kavya:** "Do we know that? For everybody here?"

They don't. So she goes from door to door with a sheet of paper. Usha writes down her mother, of course. Babu writes down his sister. Shyam holds the pencil for a long time.

> **Shyam:** "Four in the morning, that's when I go. Who's awake then?" And he writes down the name behind the wall: *Lata*.

In the evening, Kavya sits in front of the computer. First, she takes Raju's name out of `house_team`, because he doesn't look after Neem House any more. Then she comes to her new idea. She learned something in September, and so she doesn't just begin. First, she puts an empty column into the table:

```sql
ALTER TABLE residents ADD COLUMN emergency_contact text;
```

Then she asks who can read it, before anything is in it:

```sql
SELECT grantee, privilege_type,
       string_agg(column_name, ', ' ORDER BY column_name) AS open_columns
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name = 'residents'
  AND grantee <> (SELECT tableowner FROM pg_tables
                  WHERE schemaname = 'public' AND tablename = 'residents')
  AND privilege_type IN ('SELECT', 'UPDATE')
GROUP BY grantee, privilege_type
ORDER BY grantee, privilege_type;
```

The owner of the table isn't in this list, because the owner can read everything. `emergency_contact` stands in five lines:

| Who | Right | Why the new column is open |
|---|---|---|
| `house_manager` | read | They have the right for the whole table |
| `house_manager` | change | They have this right for the whole table, too |
| `house_page` | read | It has the right for the whole table to read |
| `rent_office` | read | It has the right for the whole table |
| `night_copy` | read | It copies the table at night, since chapter 2 |

And in the line with `house_page` and `UPDATE`, there are only two names: `on_screen, phone`. There, somebody had named the columns, and so the new one stayed closed.

> **Kavya:** "The rent program knows whom to call if Shyam falls down the stairs?"
>
> **Raju:** "It didn't ask for it. It was just there."

That's the difference between the two ways to give a right. A right for the **table** also counts for columns that don't exist yet. A right for **named columns** doesn't. Nobody has to make a mistake for this. It happens on the day when somebody adds a column, and nobody looks.

So Kavya takes the column out again. The contacts get a table of their own, because only two readers need them: the manager of the house, and the person themselves.

```sql
ALTER TABLE residents DROP COLUMN emergency_contact;

CREATE TABLE emergency_contacts (
  resident_id int PRIMARY KEY DEFAULT app_resident() REFERENCES residents,
  name        text NOT NULL,
  phone       text NOT NULL
);

CREATE POLICY own_houses_contacts ON emergency_contacts
  FOR SELECT TO house_manager
  USING (EXISTS (
    SELECT 1 FROM residents r
    WHERE r.id = emergency_contacts.resident_id
  ));

CREATE POLICY page_own_contact ON emergency_contacts
  TO house_page
  USING (resident_id = (SELECT app_resident()));

ALTER TABLE emergency_contacts ENABLE ROW LEVEL SECURITY;

GRANT SELECT                              ON emergency_contacts TO house_manager;
GRANT SELECT, INSERT (name, phone),
      UPDATE (name, phone)                ON emergency_contacts TO house_page;
```

Everything from five chapters is in it. The rules for the rows come first, then the switch, and the rights come last. And the columns that may be written have names.

Kavya can't write into this table, and she doesn't want to. All nine type in their own contact on the page, and first they ask the person whose number it is. Shyam has done that already. It was a short talk through the wall. This is the test for it:

```sql
BEGIN;
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '9', true);
INSERT INTO emergency_contacts (name, phone) VALUES ('Lata', '4408');
SET LOCAL ROLE pankaj;
SELECT count(*) FROM emergency_contacts;
SET LOCAL ROLE kavya;
SELECT count(*) FROM emergency_contacts;
SET LOCAL ROLE rent_program;
SELECT count(*) FROM emergency_contacts;
ROLLBACK;
```

Pankaj looks after Mango House, so he sees `1`. Kavya sees `0`. And for the rent program, there's a red message. On this evening, everybody is happy about it. Then Kavya tears up the sheet of paper.

## Who may read which column?

It's nine o'clock, but Kavya isn't finished. If the rent office could read the new column, what else can it read? She calls Sunita.

> **Kavya:** "What do you need from the list of the residents?"
>
> **Sunita:** "The name and the house. And the telephone number. If the rent doesn't come, I don't write a letter. I call, and I ask if everything's all right."
>
> **Kavya:** "And the room? The birthday?"
>
> **Sunita:** "I know the birthdays."

So the rent office gets a list with names, too. And the page gets one, although it only sees one row at a time:

```sql
BEGIN;
REVOKE SELECT ON residents FROM rent_office, house_page;
GRANT SELECT (id, name, house, phone) ON residents TO rent_office;
GRANT SELECT (id, name, house, room, phone, birthday, on_screen)
  ON residents TO house_page;
COMMIT;
```

The rent program has to show the same number as before:

```sql
BEGIN;
SET LOCAL ROLE rent_program;
SELECT count(*) AS residents, sum(a.rent) AS rent
FROM residents r
JOIN agreements a ON a.resident_id = r.id;
ROLLBACK;
```

`9` residents, `48000` rupees. Then Kavya draws the sheet of paper again. In September, there were tables on it. Now there are columns:

| Column | Managers, own houses | Rent office | Page, own row | Street |
|---|---|---|---|---|
| Name | read, change | read | read | only today, and only with a yes |
| House | read, change | read | read | – |
| Room | read, change | – | read | – |
| Telephone | read, change | read | read, change | – |
| Birthday | read, change | – | read | – |
| *On the screen?* | read, change | – | read, change | – |
| Emergency contact | read | – | read, change | – |
| Rent | – | read, change | read | – |
| Note about the rent | – | read, change | – | – |

The managers keep the right for the whole table. That's a decision, and there's a reason beside it: *they look after this list*. So a new column will always be open for them. They can also change `house`, but their rule from chapter 2 checks the new value, too. Kavya can't move anybody to Mango. And the box *On the screen?* belongs to the person. The managers only touch it if somebody asks them to.

> **Shweta:** "Read the last column," she says to Raju. "From top to bottom."

One short sentence, and then eight dashes. A week ago, *read* stood there five times.

Two readers aren't on the sheet. The night copy takes everything, and that's its work. What happens with copies is a chapter of its own. And the page also shows who's having lunch today. That's the window from chapter 4, and all nine said yes to it.

A program can help with such a sheet. Kavya's query can run each night with the account of the owner, for all tables. If a line appears that wasn't there yesterday, somebody gets a message. It doesn't show what a view gives out. For that, there's the query from chapter 4.

## The same in Azure SQL

Rights for columns look almost the same there:

```sql
REVOKE SELECT ON dbo.residents FROM birthday_post;
GRANT  SELECT ON dbo.residents (name, birthday) TO birthday_post;
GRANT  UPDATE ON dbo.residents (phone, on_screen) TO house_page;
```

But three things are different:

| Question | PostgreSQL | Azure SQL, SQL Server |
|---|---|---|
| Somebody has the whole table. Can I close one column? | Not with `REVOKE` for the column | Yes. `REVOKE` for the column works here, unless another role still opens it. `DENY` closes it for all roles of this user |
| And the other way round: the table is denied, but one column is granted? | There's no `DENY` | The column stays open. Microsoft keeps this for old programs |
| Whose rights does a view use for the columns? | The owner's, unless you say `security_invoker` | The table isn't checked again if the view and the table have the same owner |

So Raju's command from Friday would have worked in SQL Server. That's the reason to test it in your own database, and not only to read about it. But both ways are again a list of what's closed. The next new column isn't on it. So name what's open there, too.

One trap is about views. If you write `SELECT *` into a view, both databases remember the columns of that day. In PostgreSQL, a new column simply doesn't appear. In SQL Server, the view can show wrong things after a change of the table, until somebody runs `sp_refreshview`. So write the names of the columns into each view. The warehouse in Microsoft Fabric knows rights for columns as well, with the same `GRANT`.

I checked these lines with Microsoft's documentation in December 2026. I haven't run them in Azure. I haven't run the three Python programs, either. I ran all the PostgreSQL commands.

## Friday, 16 October: ten to six

On Friday, there's a sign at the door of the fifth room. Asha has painted it herself, with a blue border: *Asha sews. 10 to 6. Please not before.*

> **Raju:** "I can put it on Gopal's screen, too! Give me an hour. I need a table, and a view, and …"
>
> **Gopal:** "I've got a keyboard," says Gopal.

He types in four short lines. No database is needed for that. Not everything that the street may read has to come out of the table with the private things.

At ten o'clock, somebody knocks at the open door of the fifth room. It's the driver of the milk van. He's been up since three, and he has finished his work. He isn't carrying anything that's torn. He's wearing the jacket, with the pocket on it, and he has a small can of milk with him.

> **The driver:** "For the goat," he says. And then: "I heard that it was too early. On Saturday. I'm sorry. For me, that's the middle of the day."

Asha laughs. She clears the chair of curtains, and he sits down. The machine rattles, and the light comes in from the side. After a while, she stops.

> **Asha:** "You were the first one to say happy birthday to me. When's yours?"

He has to think. In twenty years, he's brought milk to four hundred doors every morning, and nobody has ever asked him that.

> **The driver:** "On the third of March."
>
> **Asha:** "May I write that down?"
>
> **The driver:** "Where?"
>
> **Asha:** "Only here." She shows him her small book. "For nobody else."

He nods. And then he tells her his name, too.

It isn't on this page. He only said yes to her book.

At six in the evening, two houses away, Pankaj's telephone rings. A man says that he's Asha's uncle, and he only wants to know if her new number ends with 15 or with 50. Pankaj looks at the screen. Raju has built something new there, and he's proud of it. Where the number was, there are stars now: `**15`.

> **Raju:** "You can check it, but you can't see it! Isn't that perfect?"

Sonu looks at the two stars, and he turns the small padlock in his hand.

> **Sonu:** "How many times may I ask?"

## Production checklist

Before a program gets data from a table with people in it, go through this list:

- [ ] Each role has a list of named columns, or there's a reason why it has the whole table.
- [ ] No program and no view says `SELECT *` on a table with private data.
- [ ] After each `REVOKE`, somebody has tried to read the closed column, with the name of the role. No other role opens it again.
- [ ] Each view that uses its owner's rights is on the list, with a date and a reason.
- [ ] A view that hides rows has `security_barrier`.
- [ ] Users of a page can only change the columns that they need. Columns in a policy aren't among them.
- [ ] The program takes only known fields from a form, and it sends only named fields to the browser.
- [ ] A new column is checked on the first day: who can read it already?
- [ ] If a program shows its data in a new place, somebody asks again who needs what.
- [ ] If something was shown by mistake, we tell the one who's responsible for data protection. The person hears it from us, too.

## Interview corner

**"A reporting tool may read the customer table, but not the telephone numbers. How do you do that?"**

A weak answer: "I run `REVOKE SELECT (phone)` for the tool."

A strong answer: "First I look at which right it has now. If it has `SELECT` on the whole table, taking away one column changes nothing in PostgreSQL. So I take the right for the table away, and I grant the columns by name. Then new columns are closed, too. After that, I sign in as the tool. I check that the number can't be read, and that it can't be used in a `WHERE`, either. Before the change, I look for queries with `SELECT *`, because they'll stop."

**"When do you use a view, and when do you use rights for columns?"**

"If the reader needs the same rows, only with fewer columns, I use rights for columns. If they need fewer rows, or a calculated answer, I use a view. But then I ask whose rights the view uses. In PostgreSQL, it's normally the owner's, and that walks past row security. It can be right, but I want it on a list. And if only very few people need a column at all, I put it into a table of its own."

**"Users can edit their own profile. Row security makes sure that it's only their own row. Is that enough?"**

"No. It protects the other rows, but not the columns. Somebody could send `role = admin`, or another customer number, together with the new address. So I grant `UPDATE` only for the columns of the form, and the program has a list of allowed fields as well. I'm most careful with columns that a policy uses, because a change there moves the row to other people."

## Check your understanding

Think about your own answer first. Then open the box.

1. A colleague works with PostgreSQL. He writes `REVOKE SELECT (salary) ON staff FROM reports;`, and the database says `REVOKE`. He says: "Done!" What do you ask him?

<details><summary>Answer</summary>

"Have you tried to read it as `reports`?" If the role has `SELECT` on the whole table, his command has changed nothing. He has to take the right for the table away and grant the other columns by name. The word `REVOKE` as an answer only says that the command was understood.

</details>

2. The birthday post may read `name` and `birthday`. Can it find out who has the telephone number 4405?

<details><summary>Answer</summary>

No. The database also asks for the right in `WHERE`. Without the right to `phone`, the query is refused. If it weren't like that, somebody could try all the numbers, one after another.

</details>

3. Somebody adds the column `illness` to a table. Three roles have `SELECT` on the table, and two have rights for named columns. Who can read the new column on the first day?

<details><summary>Answer</summary>

The three with the right for the table. This right also counts for later columns. For the other two, the column is closed. And `illness` is so private that it should stand in a table of its own. That one is closed for everybody until you open it.

</details>

4. On the page *My details*, the program saves all fields that come. Row security is right. Why is `house` worse than `birthday`?

<details><summary>Answer</summary>

A wrong birthday is only a wrong value. But the policy for the managers asks for `house`. Whoever changes it decides who sees the row. So the person could take themselves off the list of one manager and appear at another one. Columns that a policy uses must be closed for writing.

</details>

## Key takeaways

- The right row can still be too much. Ask for the columns as well.
- A right for the whole table can't be made smaller with a `REVOKE` for one column. Take it back, and name what's open.
- The database asks for the right in `WHERE`, `ORDER BY` and joins, too.
- A view gives an answer and not a table. Know whose rights it uses.
- A right for a table is also a right for columns that don't exist yet.
- Let people change only the columns of the form, and never those that a policy asks for.
- What was on a screen can't be called back. So decide before you show it, and ask the person.
- Don't start with *what do we hide?* Start with *what may they know?*
- The sign at the fifth room is made of tin now. The first one was paper, and it was there for forty minutes. Moti says that the blue border was the best part.

## Next steps

- **Practise it:** in the lab [The school trip list](#labs/lab-ds-columns), you open a list for a bus driver, a teacher and the parents.
- **Before this page:** [Ch 4 · Nobody told Sonu](#ds-side-channels) explains how views and functions walk around a policy.
- **More about safe web pages:** [Web API security](#sec-owasp-web-api).
- **Next chapter:** [Ch 6 · How many times may I ask?](#ds-masks). Two stars and two digits. What does a mask really hide, and what can you find out with enough questions?

## Sources

- PostgreSQL: GRANT, rights for columns: https://www.postgresql.org/docs/current/sql-grant.html
- PostgreSQL: REVOKE, notes about tables and columns: https://www.postgresql.org/docs/current/sql-revoke.html
- PostgreSQL: Privileges, the overview: https://www.postgresql.org/docs/current/ddl-priv.html
- PostgreSQL: CREATE VIEW, security_barrier and security_invoker: https://www.postgresql.org/docs/current/sql-createview.html
- PostgreSQL: Rules and privileges, why a view needs a barrier: https://www.postgresql.org/docs/current/rules-privileges.html
- PostgreSQL: The view column_privileges: https://www.postgresql.org/docs/current/infoschema-column-privileges.html
- Microsoft Learn: GRANT object permissions, with columns: https://learn.microsoft.com/en-us/sql/t-sql/statements/grant-object-permissions-transact-sql
- Microsoft Learn: DENY object permissions, tables and columns: https://learn.microsoft.com/en-us/sql/t-sql/statements/deny-object-permissions-transact-sql
- Microsoft Learn: sys.database_permissions, REVOKE for one column: https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-database-permissions-transact-sql
- Microsoft Learn: CREATE VIEW, sp_refreshview: https://learn.microsoft.com/en-us/sql/t-sql/statements/create-view-transact-sql
- Microsoft Learn: Column-level security in Fabric Data Warehouse: https://learn.microsoft.com/en-us/fabric/data-warehouse/column-level-security
- OWASP: API3:2023 Broken Object Property Level Authorization: https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/
- OWASP: Mass Assignment: https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html
