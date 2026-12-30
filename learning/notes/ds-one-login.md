---
title: Ch 3 · Somebody else's sugar
track: Who May See What, from Zero
date: 2026-12-30
summary: Learn how a database can tell people apart when an app signs in with one name for all of them. Lata opens her page, and it says good evening to Shyam. The answer is at the bottom of a tea glass. Every PostgreSQL query on the page ran on a real database.
---

Nine people open the same page on the same evening. Eight of them are happy. The ninth reads three sentences that weren't written for her. After this page, you can tell the database who is asking, even when an app signs in with one name for everybody. And you know why a page can be right in every test, and wrong on the first evening.

## Learning objectives

After reading this page, you'll be able to:

- Explain why an app with many users has one name in the database.
- Say where the number of the user may come from, and where it must never come from.
- Hand this number to the database, and use it in a policy.
- Explain what a connection pool is, and how it can mix people up.
- Make the number disappear by itself, at the end of each transaction.
- Test an app so that this mistake shows up before the first evening.

## In short

In [chapter 2](#ds-rows), the policy asked for `current_user`. That works when each person has their own name in the database. An app is different. It signs in with **one** name, and a thousand people stand behind it. For the database, they're all the same person.

So the app has to say who is asking. It takes three steps:

1. The app finds out who you are, from your sign-in. It never believes a number in the address.
2. It opens a transaction and tells the database: "This is for resident 9."
3. The policy compares this number with each row.

The dangerous part is the end. Apps don't open a new connection for each question. They borrow one, use it, and give it back. If your number is still in it, the next person gets your rows. So the number must only live as long as one transaction.

## Words you need

| Word | Simple meaning |
|---|---|
| Connection | An open line between the app and the database |
| Connection pool | A few open connections that the app lends out again and again |
| Session | Everything that belongs to one connection, from opening it to closing it |
| Transaction | Some commands that belong together. `BEGIN` starts it, `COMMIT` ends it |
| Setting | A small value with a name that the database keeps for a session or a transaction |
| `set_config` | The function that writes such a value |
| `current_setting` | The function that reads it |
| `SESSION_CONTEXT` | The same idea in SQL Server and Azure SQL |

## Monday, 19:10: one name for nine people

The small padlock has been lying next to the pickle since yesterday. It's open, and nobody has touched it. Now Shweta is here again. Raju looks at the padlock, and then at her.

> **Raju:** "Was that a no?"
>
> **Shweta:** "It's a question. Tell me what your page does."

Raju has worked on it for three weeks, at night. You open it on your telephone. At the top, it says good evening to you, with your name. Below, you see your washing day, your lunches and your rent. And at the bottom, there's a small box: *A letter to Sunita. Only she can read it.*

> **Sunita:** "I like the box."
>
> **Lata:** "Then I can finally tell her that my window doesn't close." She laughs. "And who reads it before her?"
>
> **Raju:** "Nobody! That's the point of it."

Shyam sits beside her. He lives in Mango House, too, on the other side of Lata's wall. He doesn't say much, and usually nobody notices it. Today he asks something.

> **Shyam:** "Really nobody?"

Raju nods. On Wednesday after dinner, he wants to show it to everybody.

## Why not nine names?

Kavya has her own name in the database, and Pankaj has his. So why doesn't Raju do the same for the nine residents? He could. With nine, it would even work. But look at what happens when it grows:

- **People come and go.** Each new user of the app would be a new role in the database, with a sign-in of its own.
- **A connection belongs to one name.** If a thousand people have a thousand names, they normally can't share connections. And each open connection costs the database memory.
- **Then everybody could sign in to the database itself**, and not only to the page. That's a second door, and somebody has to watch it.

So nearly all apps do it like Raju. There's one name for the page, and it's a small one:

```sql
CREATE ROLE house_page LOGIN;

CREATE TABLE letters (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  resident_id int NOT NULL REFERENCES residents,
  body        text NOT NULL
);

GRANT SELECT ON residents, lunches         TO house_page;
GRANT SELECT (resident_id, rent) ON agreements TO house_page;
GRANT SELECT, INSERT ON letters            TO house_page;
```

The line for `agreements` is new. The page gets only two columns there, the number and the rent. The reason for Radha's rent stays closed. More about that in chapter 5.

`house_page` doesn't own any table, and it has no `BYPASSRLS`. That's important, because the policies aren't for owners.

But now ask the database who is there:

```sql
SET ROLE house_page;
SELECT current_user;
RESET ROLE;
```

It says `house_page`. It says that for Geeta, for Shyam, and for all the others.

```mermaid
flowchart LR
  A["Geeta"] --> P["Page"]
  B["Lata"] --> P
  C["Shyam"] --> P
  P -->|"one name"| D["Database"]
```

On the left, there are three people. On the way to the right, they become one.

> **What decides it?** Ask: "Who signs in to the database?" If it's a few people from the office, give each one a name. If it's the users of an app, the app gets one name, and it has to say for whom it's asking.

## Tuesday, 19:00: a number in the address

On Tuesday evening, Raju has his first version ready. He shows it to Shweta. He signs in with his telephone, gets a code, and types it in. Then he sees his page. The address at the top ends like this:

`/my-page?resident=2`

And in his program, the query uses this number:

```sql
SELECT name, house, room
FROM residents
WHERE id = 2;
```

> **Shweta:** "May I?"

She changes the 2 to a 6. That's all. *Good evening, Babu!*

> **Raju:** "But nobody would do that!"
>
> **Shweta:** "Sonu would do it before dessert."

It has nothing to do with being good at computers. Everybody can change a number in an address. This mistake is so common that it has a name: **insecure direct object reference**, or IDOR. It means that the app believes a number that the user can change.

Two questions got mixed up here:

| Question | Who answers it |
|---|---|
| Who are you? | The sign-in. Raju's page sends a code to your telephone |
| What may you see? | A rule that uses this answer |

Raju's page asks the first question, and then it forgets the answer. It reads the number from the address instead.

After the sign-in, the page has to remember for itself who you are. Usually, the browser gets a **ticket** for that, for example a cookie or a token. The server has signed it, or it has written it down. If you change one letter, the ticket isn't valid any more. The number of the resident comes from this ticket, each time.

> **Rule:** The user may say what they want to see. Who they are comes only from the sign-in.

Raju changes it in ten minutes. The number is gone from the address.

> **Raju:** "Finished!"
>
> **Shweta:** "And how many queries does your page have?"
>
> **Raju:** "Eleven. And I've written the `WHERE` in every one of them."

He hears it himself. In October, he'll write number twelve, late in the evening. One forgotten line, and everybody sees everything. That was the lesson of chapter 2: a rule in the question can be forgotten. The rule has to be at the table.

## Tell the database who is asking

So the policy has to know the number. But where can it find it? `current_user` doesn't help, because it's always `house_page`.

PostgreSQL has a place for such things. You can give a session your own small value, with a name that has a dot in it:

```sql
SELECT set_config('app.resident_id', '9', false);
SELECT current_setting('app.resident_id');
RESET app.resident_id;
```

The first line writes the 9, and the second one reads it: `9`. The last line takes it away again. The database doesn't know what it means. It only keeps it, like a label on a coat. The third part, `false`, looks harmless. Please remember it. We'll need it on Wednesday at 20:04.

Now a small function reads the label for all policies:

```sql
CREATE FUNCTION app_resident() RETURNS int
LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('app.resident_id', true), '')::int
$$;
```

- **`current_setting(..., true)`**: the `true` means "if there's no such value, don't stop with an error". Then the answer is `NULL`, so nothing.
- **`nullif(..., '')`**: after somebody has used the value and it's gone again, PostgreSQL can answer with an empty text. This turns the empty text into `NULL`, too.
- **`::int`**: the label is text, and the number of a resident is a number.

And the policies use it:

```sql
CREATE POLICY page_own_row ON residents
  FOR SELECT TO house_page
  USING (id = app_resident());

CREATE POLICY page_own_lunches ON lunches
  FOR SELECT TO house_page
  USING (resident_id = app_resident());

CREATE POLICY page_own_letters ON letters
  TO house_page
  USING (resident_id = app_resident());

ALTER TABLE letters ENABLE ROW LEVEL SECURITY;
```

For `residents` and `lunches`, the switch has been on since chapter 2. The table `letters` is new, so it needs its own.

Look at what happens when nobody has set a number. Then `app_resident()` is `NULL`. No number is equal to `NULL`, so the answer is never yes, and the page shows **nothing**. If in doubt, it's closed. That's exactly what you want.

The rent table `agreements` has no switch yet, either. Before they turn it, Shweta writes a policy for Sunita's office, too. Everybody remembers the day with zero residents:

```sql
CREATE POLICY page_own_rent ON agreements
  FOR SELECT TO house_page
  USING (resident_id = app_resident());

CREATE POLICY rent_office_all ON agreements
  TO rent_office
  USING (true);

ALTER TABLE agreements ENABLE ROW LEVEL SECURITY;
```

> **Watch out!** Don't write `current_setting('app.resident_id')` without the `true`, and don't let the policy say "or if it's empty, show everything" for some test. Then the page is open on just the day when something goes wrong.

## Letters: writing for yourself only

The page may also write, but only letters, and only your own. The policy `page_own_letters` has no `FOR`, so it's for reading and writing. As in chapter 2, PostgreSQL uses the question from `USING` for a new row, too. Here, somebody with the number 8 tries to write a letter in the name of number 9:

```sql
BEGIN;
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '8', true);
INSERT INTO letters (resident_id, body) VALUES (9, 'I like the wall');
ROLLBACK;
```

`ERROR: new row violates row-level security policy for table "letters"`

It's even better if the program doesn't have to send this number at all. The database knows it already:

```sql
ALTER TABLE letters
  ALTER COLUMN resident_id SET DEFAULT app_resident();
```

Now the page only writes the text, and the number comes by itself. What a program doesn't send, it can't get wrong.

And who reads the letters? Only Sunita. Raju wants to use her role `rent_office`, because it's there already. But Shweta asks who else has this ring. It's the rent program. What would a program do with letters? So there's a new ring:

```sql
CREATE ROLE letter_reader;
GRANT letter_reader TO sunita;
GRANT SELECT ON letters TO letter_reader;

CREATE POLICY sunita_reads ON letters
  FOR SELECT TO letter_reader
  USING (true);
```

Kavya and Pankaj have no `GRANT` for letters. If they try it, they get the red message. Only the administrator's account, which owns the tables, could still read the letters. A lock against that comes in chapter 7.

## Wednesday, 20:00: nine telephones

It works. On Tuesday night, Raju tries all nine numbers, one after the other. He signs in, he looks, he signs out. Every page is right. At half past one, he goes to bed. He's very happy.

On Wednesday after dinner, they all sit in the kitchen of Neem House. Nine people, nine telephones. Raju has washed his good shirt.

> **Raju:** "Three, two, one. Now!"

*Good evening, Geeta! Good evening, Babu!* They hold up their telephones and show them to each other. Radha sees that she has the washing machine on Saturday. Then she sees her rent, and she quickly holds the telephone a little closer. Nobody else can see it. She smiles.

Asha was the first one. She has already touched the next thing.

> **Asha:** "My lunches are empty."
>
> **Raju:** "Press it again."
>
> **Asha:** "Now they're there."

Everybody laughs, and nobody thinks about it any more. Some of them are already typing. Geeta sends the first letter, about the tap in the kitchen. At the end of the table, Shyam has turned a little to the side. He types for a long time with one finger.

At four minutes past eight, Lata wants to write about her window. She touches the box with the letters. It opens.

*Good evening, Shyam!*

Below it, there are three sentences. They're short. She has read them before she understands that they aren't for her.

She looks up. Shyam is sitting opposite her. He has just put his telephone into his pocket, and he looks like somebody who has finally done something difficult.

Lata turns her telephone over and puts it on the table.

> **Lata:** "Raju. Please turn it off."
>
> **Raju:** "Don't you like the colour?"
>
> **Lata:** "Turn it off. Now."

## In the yard

It's quiet in the yard. Raju has turned the page off. Lata is standing by the wall, and she holds her telephone with both hands. Shweta is on the loudspeaker.

> **Lata:** "I saw the page of somebody else. It said good evening to Shyam."
>
> **Raju:** "That can't be. I tested it nine times!"
>
> **Shweta:** "Lata, thank you for saying it at once. Did you see only the name?"
>
> **Lata:** "No." She waits. "I won't tell you what it said."
>
> **Shweta:** "You don't have to. And please don't tell anybody else, either."

Raju looks at the ground. *Nobody*, he had said. *That's the point of it.*

> **Raju:** "I'll repair it tonight. Tomorrow, it's right, and nobody has to know."
>
> **Shweta:** "One person has to know."

Raju looks up at the window in Mango House. It's already dark. Shyam goes to bed early, because he gets up at four.

If you've shown something private to the wrong person, there are four things to do, and the repair is only one of them:

1. **Close it.** First stop it, then look for the reason. Raju did that in one minute.
2. **Find out who saw what.** The log of the database only says `house_page`, for everybody. So the page needs its own log: who asked, when, for which page, and **whose** rows came back. Only the number, and never the text of a letter.
3. **Tell the person it belongs to.** Say what happened, who saw it, and what you're doing now. Do it early, and do it yourself.
4. **Repair it, and write a test** that would have found it.

Raju's page has no such log yet. So the next day, he asks each of the nine: "Did you see anything that wasn't yours?" Babu did. It said that his washing day was Saturday, and he had thought that the plan was new.

In a company, there's also somebody who is responsible for data protection. Call this person at once, because there may be rules about whom you have to tell, and by when.

> **Rule:** The person whose data it is hears it from you. They shouldn't hear it from somebody else, and they shouldn't find it out themselves.

## Thursday, 4:00: on the stairs

At ten to four, Raju sits down on the stairs in Mango House. It's cold. Above him, a floor creaks. Then the door opens, and Shyam comes down with his shoes in his hand.

> **Shyam:** "Raju? Has something happened?"
>
> **Raju:** "Yes. To you." He has practised the sentence for an hour. "My page showed your letter to somebody else. It was my mistake. It's turned off. And I don't know what's in the letter."

Shyam sits down beside him. He puts one shoe on, and then he doesn't do anything with the other one.

> **Shyam:** "To whom?"
>
> **Raju:** "To Lata. She turned her telephone over at once. She didn't tell us what it says. Not even Shweta."

It takes a while.

> **Shyam:** "Then she knows now that I'm moving out."

Raju doesn't ask why. Shyam ties his shoe. He works at the post office, on the early shift, and the bus doesn't wait.

> **Shyam:** "Thank you for telling me," he says at the door. "You could have just said nothing."

## Thursday, 5:05: sugar in the tea

Raju can't go back to bed now. He walks to Gopal's tea stall. Radha is there already, before her work at the bakery. One tea, no sugar, as every morning. She drinks, and she makes a face.

> **Radha:** "Gopal, that's sweet."
>
> **Gopal:** "I didn't put anything in it!"

He takes the glass and holds it against the lamp. At the bottom, there's something white. The guest before her was the driver of the milk van, and he takes four spoons.

> **Gopal:** "I'm so sorry. There are only three glasses today, and so many people. I gave it to you as it came back."
>
> **Radha:** "The tea was right." She laughs. "It was only somebody else's sugar."

Raju has his own glass in his hand. He looks at it. Then he puts it down so quickly that it spills.

> **Raju:** "How many glasses do you need when only one person comes?"
>
> **Gopal:** "One, of course. Always the same one."

Now he has it. When he tested alone, there was only one glass. And each time he signed in, he put the right sugar into it himself.

## What a connection pool does

Opening a connection to a database takes time. The two have to find each other, agree on a secret line, and check the name. So an app doesn't do it for each question. It keeps a few connections open and lends them out. That's a **connection pool**. You borrow one, you ask, and you give it back. The next one gets it.

Raju's pool starts with one connection. When it's busy, it opens more, and three is the most:

```python
pool = ConnectionPool(DATABASE, min_size=1, max_size=3)

def after_sign_in(resident_id):
    with pool.connection() as conn:
        conn.execute("SELECT set_config('app.resident_id', %s, false)",
                     [str(resident_id)])
        return conn.execute("SELECT name FROM residents").fetchone()

def my_letters():
    with pool.connection() as conn:
        name = conn.execute("SELECT name FROM residents").fetchone()
        letters = conn.execute("SELECT id, body FROM letters").fetchall()
        return name, letters
```

Do you see it? There are two functions, and each one borrows a connection. The first one writes the number into **its** connection, and then it says good evening. That's always right. The second one takes whichever is free, and it doesn't say who's asking. And `false` means: keep this value for the whole session, so until the connection is closed. In this pool, that can take an hour. In others, it can take days.

This pool lends out the glass that has been free the longest. So the glasses take turns. This is what happened on Wednesday, with two of the three:

| Time | What happens | Glass 1 | Glass 2 |
|---|---|---|---|
| 20:01 | Lata and Shyam sign in at the same moment, as the last ones | 8 | 9 |
| 20:02 | Lata looks at her lunches, with glass 1. Right, by luck | 8 | 9 |
| 20:03 | Shyam sends his letter, with glass 2. Right, by luck | 8 | 9 |
| 20:03 | Lata looks at her washing day, with glass 1. Right again | 8 | 9 |
| 20:04 | Lata opens her letters. Now it's the turn of glass 2 | 8 | **9** |

```mermaid
sequenceDiagram
  participant S as Shyam
  participant L as Lata
  participant G as Connection 2
  participant D as Database
  S->>G: I'm number 9
  S->>G: My letter, please send it
  L->>G: My letters, please
  G->>D: Letters for number 9
  D->>L: Shyam's letter
```

The policy was right. The database did exactly what it was told: it showed the letters of number 9. But number 9 wasn't the one who was asking.

In the third glass, there was a 4, from Radha. Geeta sent her letter with it. So the letter about the tap was saved under Radha's name. This mistake doesn't only show the wrong things. It also writes them.

And Asha's empty page? She was so quick that the pool was still opening new connections. Her second question got a glass that was brand new, without any number in it. So she saw nothing. It was the only warning of the evening, and all of them laughed about it.

> **Watch out!** "Press it again, then it works" isn't a small thing. It means that the answer depends on something that you don't know yet. Look for it before you go on.

## A paper cup: the number ends with the transaction

Gopal has bought paper cups in the meantime. You drink from one, and then it's gone. Nobody can get somebody else's sugar.

The database has that, too. It's the third part of `set_config`. With `true`, the value only lives until the end of the transaction:

```sql
BEGIN;
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '8', true);
SELECT name, house, room FROM residents;
COMMIT;
```

The answer has one row: Lata, Mango House, room 1. Directly after it, somebody asks on the same connection, and doesn't say who they are:

```sql
SET ROLE house_page;
SELECT count(*) FROM residents;
RESET ROLE;
```

`0`

The number is gone, and nobody had to clean up. It also disappears when there's an error in the middle, because a `ROLLBACK` ends the transaction, too.

In the program, all this goes into **one** place:

```python
def as_resident(resident_id, sql, values=()):
    with pool.connection() as conn:
        with conn.transaction():
            conn.execute("SELECT set_config('app.resident_id', %s, true)",
                         [str(resident_id)])
            return conn.execute(sql, values).fetchall()

def my_letters(ticket):
    return as_resident(ticket.resident_id, "SELECT id, body FROM letters")

def send_letter(ticket, text):
    return as_resident(ticket.resident_id,
        "INSERT INTO letters (body) VALUES (%s) RETURNING id", [text])
```

- `as_resident` borrows one connection, writes the number and asks the question. It's all in the same transaction, so on the same connection.
- The number comes from the ticket of the sign-in, and not from the address.
- `RETURNING id` gives back the number of the new letter. The page shows it as a thank-you.
- The rest of the program doesn't use `pool` any more. There's only this one door.

You can also write `SET LOCAL app.resident_id = '8'`. It does the same thing. But you can't put a value from your program into `SET` as a parameter. With `set_config`, you can, and that's safer than putting the text together yourself.

> **Watch out!** Without `BEGIN`, the paper cup is gone at once. Then each command is a transaction of its own. `set_config` with `true` writes the number, the command ends, and the number has disappeared before the next query. You see zero rows. That's annoying, but it's a safe mistake: it shows too little, and not too much. (The Python driver here, psycopg, normally begins a transaction by itself. Many others don't.)
>
> There's one exception. If somebody has left a value for the **session** in this connection, with `false`, the paper cup only covers it. After the `COMMIT`, the old value is back. So search your whole program for `false` and for `SET` without `LOCAL`, and throw them all out.

## Who washes the glass?

You might ask: why doesn't the pool wash the glass itself? Some do. And you have to know what yours does:

| Who lends the connection | What happens to your values |
|---|---|
| Npgsql, the PostgreSQL driver for .NET | It resets the session before the next use. With *No Reset On Close*, it doesn't |
| The driver for SQL Server in .NET | It resets the session when the connection is used again |
| The pool of psycopg for Python | It ends the transaction. For the session, you can give it a `reset` function of your own |
| PgBouncer, a pool **between** app and database | In transaction mode, it doesn't reset anything by default |

The last line surprises people the most. With PgBouncer in transaction mode, you get a connection for each **transaction**, and not for each session. Then a value for the session can land with somebody else, even if your driver is careful. In Azure Database for PostgreSQL, PgBouncer is built in, except in the small Burstable tier. When you switch it on, transaction mode is the default.

So don't trust that somebody else has washed the glass. The paper cup works with all four of them, because it asks nothing of the pool.

> **Rule:** Put the number into the same transaction as the question. Then it doesn't matter who used the connection before you.

## Test it with one glass

> **Raju:** "I tested it nine times. How should I have found it?"
>
> **Shweta:** "You always came alone."

A test with one person after the other can't find this mistake. But you don't need nine telephones for it, either. You make the pool as small as possible, with `max_size=1`. Then everybody **must** drink from the same glass, and each bit of sugar shows up at once.

These are the four tests that Raju writes on Thursday evening. They run on a copy of the database, with invented letters:

| Test | It must say |
|---|---|
| Lata signs in, and then Shyam. Now Lata opens her letters, **without a new sign-in** | the name Lata, and her letters |
| Somebody asks without a number | 0 rows |
| Lata's query stops with an error, and then Shyam opens his letters | the name Shyam, and his letters |
| Lata writes a letter with the number of Shyam | an error |

The first line is the important one. In Raju's old tests, everybody signed in again before they looked. So the right number was always fresh.

He first runs the tests with the old program. The first one fails at once. He's happy about it, and that surprises him. A test that has never been red hasn't shown yet that it can see anything.

Then comes one more test, for real life: fifty requests at the same time, from nine people, with three connections. Each answer must have the name of the one who asked.

And look at the numbers. Each resident may see exactly **one** row in `residents`. So the page can check it each time: there must be exactly one row, and its `id` must be the number from the ticket. If not, it shows an error and writes it into its log. It doesn't say "press it again".

## What the number doesn't protect

Raju wants to know if it's safe now. Shweta takes a while to answer.

> **Shweta:** "Against forgetting, yes. Against a stranger inside your program, no."

The policy believes the number. And everybody who can type SQL under the name `house_page` can also type another number:

```sql
SET ROLE house_page;
SELECT set_config('app.resident_id', '4', false);
SELECT name FROM residents;
RESET ROLE;
RESET app.resident_id;
```

`Radha`

PostgreSQL has no lock for this value. That's a big difference to chapter 2. There, the database itself checked who Kavya was. Here, it only knows what the page says.

So this lock helps in some cases, and in others, it doesn't:

| What goes wrong | Does the policy help? |
|---|---|
| Somebody forgets the `WHERE` in query twelve | Yes |
| A new report uses the same door, `as_resident` | Yes |
| The page takes the number from the address | No. It passes on a wrong number |
| Somebody can slip their own SQL into a query | No. They can set the number themselves |
| Somebody steals the ticket of the sign-in | No. For the page, they're this person |
| The password of `house_page` is written on a yellow note | No |

Against somebody's own SQL in a query, there's an old rule: never put text from a user into the SQL text. Give it as a parameter, like the `%s` in Raju's program. Then it always stays a value and never becomes a command. More about that: [Web API security](#sec-owasp-web-api).

And `house_page` needs a good lock itself. In Azure, that's a [managed identity](#sec-managed-identity), so that there's no password at all.

## The same idea in Azure SQL

SQL Server and Azure SQL have a place for the number, too. It's called `SESSION_CONTEXT`. And there's one thing that PostgreSQL doesn't have:

```sql
EXEC sp_set_session_context
  @key = N'resident_id', @value = 9, @read_only = 1;
```

With `@read_only = 1`, nobody can change the number until the connection is lent out again. If you try, you get an error. If somebody later slips in their own SQL, they can't become number 4.

The rule is a function again, with a security policy, as in chapter 2:

```sql
CREATE FUNCTION security.own_letters (@resident_id int)
RETURNS TABLE
WITH SCHEMABINDING
AS RETURN
  SELECT 1 AS ok
  WHERE (USER_NAME() = 'house_page'
         AND @resident_id = CAST(SESSION_CONTEXT(N'resident_id') AS int))
     OR IS_ROLEMEMBER('letter_reader') = 1;
GO
CREATE SECURITY POLICY security.letters_by_resident
  ADD FILTER PREDICATE security.own_letters(resident_id) ON dbo.letters,
  ADD BLOCK PREDICATE security.own_letters(resident_id) ON dbo.letters AFTER INSERT
  WITH (STATE = ON);
```

The block is for writing. Without it, Lata could write a letter in the name of Shyam.

Here, the number belongs to the session, and not to a transaction. That's all right, because the .NET driver resets the session before the next one gets the connection. So the number must be set again **each time** a connection is opened. In EF Core, the library that many .NET programs use for their database, an **interceptor** does that. It's a small piece of code that always runs at a certain moment:

```csharp
public sealed class ResidentInterceptor(ICurrentResident me) : DbConnectionInterceptor
{
    public override async Task ConnectionOpenedAsync(
        DbConnection connection, ConnectionEndEventData data, CancellationToken ct = default)
    {
        await using var cmd = connection.CreateCommand();
        cmd.CommandText =
            "EXEC sp_set_session_context @key = N'resident_id', @value = @id, @read_only = 1;";
        var id = cmd.CreateParameter();
        id.ParameterName = "@id";
        id.Value = me.Id;   // from the sign-in. If nobody is signed in, this must throw an error
        cmd.Parameters.Add(id);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
```

- `ICurrentResident` is a small interface of your own. It has one value, `Id`, and it takes it from the ticket of this request.
- There's a second method without *Async*, `ConnectionOpened`. Write it in the same way, or some calls go past it.
- `me` belongs to one request. If your app also keeps a pool of `DbContext` objects, this is one more glass that can have old sugar in it. [Question Q464](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant) shows how to do it right.
- If you forget the interceptor, `SESSION_CONTEXT` is `NULL`, and the page shows nothing. Again, it's too little, and not too much.

Microsoft describes a known problem with `SESSION_CONTEXT` in SQL Server 2019 (from CU14) and later. When a query runs on several processors at once, and the connection comes from a pool, the query can crash or bring wrong results. The page in the sources also names a way around it. Read it before you use this in a big system.

I checked these lines with Microsoft's documentation in December 2026. I haven't run them in Azure. I haven't run the two Python programs with a real pool, either. I only ran the PostgreSQL commands.

## Which way for which app?

There are four ways to tell people apart. This table says when each one fits:

| Way | It fits when | The price |
|---|---|---|
| Each person has their own name in the database | A few people from the office, with their own tools | They normally can't share connections, and somebody has to manage the names |
| The app has one name, and `WHERE` in each query | Data that isn't private | One forgotten line shows everything |
| The app has one name, sets a number, and policies check it | Many users, and one table for all of them | Each query needs the transaction with the number. You have to trust the app |
| Each customer gets their own database | A few big customers who demand it | Many databases to look after |

For most apps with private data, the third way is a good choice. And keep the `WHERE` in the query as well. It says what you mean, and it often helps the database to find the rows quickly. The policy is the net below it.

> **What decides it?** Ask: "How many people ask, and do they come through an app?" Few people without an app: names. Many people through an app: a number for each transaction.

## Friday, 4:02: the wall

The page has been on again since Thursday night. Nobody has written a letter yet.

On Friday, Shyam gets up at four. He puts his feet on the floor very slowly. It creaks. It always creaks. He holds his breath.

And there it is, as on every morning. *Knock, knock.* It comes from the other side of the wall.

He sits down on the bed. That's what he had written in his letter. *I'll move out at the end of October. My floor creaks at four, and Lata knocks on the wall every morning. I don't want to be the reason that she can't sleep.*

> **Lata:** "Good morning, Shyam!"

The wall is thin. It sounds as if she were sitting beside him.

> **Shyam:** "I'm sorry. I'm trying to be quiet."
>
> **Lata:** "I know. I can hear how you're trying." She yawns. "That was *good morning*. The knocking. It has always been *good morning*."

He looks at the wall.

> **Shyam:** "Since March?"
>
> **Lata:** "My grandmother's bed was behind the wall, when I was little. She knocked every morning, and I knocked back. Then she knew that I was awake, and I knew that she was there." It's quiet for a moment. "You never knocked back. I thought you didn't like me."

Shyam doesn't know what to say to that. He never knows it. So he lifts his hand.

*Knock, knock.*

> **Lata:** "There. And now go to work. I can sleep for three more hours, and that's the best part of it."

A knock on a wall only says that somebody is there. It doesn't say who, and it doesn't say why.

## Sunday: a number too many

On Sunday, the kitchen smells of Radha's bread. Shyam is sitting at the table, and Lata is sitting beside him. Under the table, somebody knocks twice. They both look at the ceiling.

Sonu comes in with his telephone. His face says that he has found something.

> **Sonu:** "On Friday evening, I wrote a letter to Sunita. The page said: *Thank you, your letter has the number 3.* Today, I wrote another one. *Your letter has the number 5.*"
>
> **Raju:** "Yes, and? You can only see your own two. I've tested it. With one glass!"
>
> **Sonu:** "That's right. I can't see the others." He grins. "But who wrote number 4?"
>
> **Raju:** "It can also be a letter that failed. Then a number is missing, too."
>
> **Sonu:** "It can. But on Saturday, there was only one of us sitting here with his telephone, and he was typing with one finger."

Nobody says anything. Shyam turns red up to his ears. Under the table, it knocks again.

Raju looks at the ceiling. He has hidden every row. And still, one of them has just told something.

## Production checklist

Before you say "each user sees only their own data", go through this list:

- [ ] The number of the user comes from the sign-in, and never from the address or a form.
- [ ] The app has its own name in the database. It isn't the owner, and it has no `BYPASSRLS`.
- [ ] The number and the question are in the same transaction, with `set_config(..., true)` or `SET LOCAL`.
- [ ] There's one place in the program that lends connections. Nobody walks past it.
- [ ] Without a number, each table shows zero rows.
- [ ] Writing was tested, too: nobody can write in the name of somebody else.
- [ ] The tests ran with a pool of one connection, and with many requests at the same time.
- [ ] You know if your pool resets a session. And you know if there's a second pool, such as PgBouncer.
- [ ] All values from users go into queries as parameters.
- [ ] The page has its own log: who asked for what, and when. No private text is in it.
- [ ] In SQL Server, `@read_only = 1` is set, and there are block predicates.
- [ ] Everybody knows whom to call when somebody sees the wrong page.

## Interview corner

**"Your app has one database login and ten thousand users. How do you use row-level security?"**

A weak answer: "With `current_user` in the policy."

A strong answer: "`current_user` is the same for all of them, so it doesn't help. The app takes the user's ID from the checked token. Then it opens a transaction, sets the ID with `set_config` and `true`, and runs the query in the same transaction. The policy compares the ID with the row. If no ID is set, the policy shows nothing. The login of the app isn't the owner of the tables. In Azure SQL, I'd use `SESSION_CONTEXT` with `read_only`, and set it each time a connection is opened."

**"Sometimes a user sees the data of another user, but only when it's busy. Where do you look?"**

"First I'd turn off the page, because it's private data. Then I'd look for something that's shared between requests and keeps an old value. My first suspect is the connection pool: a value for the session that nobody has reset. A cache with a key that doesn't contain the user is the second one. I'd make the pool as small as one connection, and send two users one after the other. Then it usually shows up at once. And I'd find out who saw what, because the people have to be told."

**"Is row-level security with a session value safe against SQL injection?"**

"Not in PostgreSQL. Whoever can run their own SQL under the app's login can set another number. It protects against forgotten filters. Against injection, I use parameters, and a login with few rights. In SQL Server, `read_only` makes it harder, because the value can't be changed in the same session."

## Check your understanding

Think about your own answer first. Then open the box.

1. A colleague tests the new page with twenty users, one after the other. Everything is right. Why isn't that enough?

<details><summary>Answer</summary>

One after the other, each user signs in and writes their number before they ask. An old number is always covered by the new one. The mistake only shows up when somebody asks again **without** a new sign-in, after another person has used the connection. Test with a pool of one connection, and with users who take turns.

</details>

2. The program calls `set_config('app.resident_id', '8', true)`, and then it runs the query. But it forgets `BEGIN`. What does the user see?

<details><summary>Answer</summary>

Nothing, so zero rows. Without `BEGIN`, each command is normally its own transaction. The number is gone when the first command ends. That's annoying, but it's safe: nobody sees the rows of somebody else. Some drivers, such as psycopg, begin a transaction by themselves, and then it works. Don't count on it, and write it down.

</details>

3. An address ends with `/letters?id=3`. Is that always a mistake?

<details><summary>Answer</summary>

No. The user may say **which** letter they want to see. It's a mistake if the page doesn't check to whom letter 3 belongs. With the policy, it's checked: if letter 3 isn't yours, no row comes back.

</details>

4. In Azure SQL, somebody wants to set `SESSION_CONTEXT` only once, when the app starts. What do you say?

<details><summary>Answer</summary>

That doesn't work. When the app starts, nobody has signed in yet. And the driver resets the session each time a connection from the pool is used again. The value must be set after **each** opening, with the number of the one who's asking right now.

</details>

## Key takeaways

- For the database, an app with a thousand users is one person. The app has to say for whom it's asking.
- Who you are comes from the sign-in. A number in the address is only a wish.
- A connection is a glass that many people drink from. Don't leave anything in it.
- Put the number into the same transaction as the question. Then it disappears by itself.
- If no number is there, the policy shows nothing.
- Test with one connection. Then the mistake can't hide.
- The policy believes the app. So parameters, a small login and a good sign-in are still needed.
- If somebody saw the wrong page: close it, find out what was seen, and tell the person yourself.
- Letter number 4 was very short. *Dear Sunita, please forget number 2. The wall is fine. Shyam.*

## Next steps

- **Practise it:** in the lab [The tablets at the music school](#labs/lab-ds-one-login), you repair a program that lends out the same connection again and again.
- **The same idea for companies:** [Each tenant sees only its own rows](#labs/lab-sql-row-security).
- **Before this page:** [Ch 2 · The mother at the gate](#ds-rows) explains policies from the beginning.
- **Next chapter:** [Ch 4 · Nobody told Sonu](#ds-side-channels). Nobody can see the letter. But Sonu knows that it's there. What else do numbers, error messages and time tell?

## Sources

- PostgreSQL: SET: https://www.postgresql.org/docs/current/sql-set.html
- PostgreSQL: set_config and current_setting: https://www.postgresql.org/docs/current/functions-admin.html
- PgBouncer: Features by pooling mode: https://www.pgbouncer.org/features.html
- Npgsql: Performance and connection reset: https://www.npgsql.org/doc/performance.html
- Psycopg: Connection pools: https://www.psycopg.org/psycopg3/docs/advanced/pool.html
- Microsoft Learn: PgBouncer in Azure Database for PostgreSQL: https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-pgbouncer
- Microsoft Learn: Row-level security: https://learn.microsoft.com/en-us/sql/relational-databases/security/row-level-security
- Microsoft Learn: sp_set_session_context: https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sp-set-session-context-transact-sql
- Microsoft Learn: SESSION_CONTEXT, with the known issue: https://learn.microsoft.com/en-us/sql/t-sql/functions/session-context-transact-sql
- Microsoft Learn: Connection pooling in SqlClient: https://learn.microsoft.com/en-us/sql/connect/ado-net/sql-server-connection-pooling
- OWASP: Insecure Direct Object Reference Prevention: https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html
