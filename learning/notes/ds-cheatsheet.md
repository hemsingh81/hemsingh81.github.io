---
title: Access cheat sheet · The page that you may lose
track: Who May See What, from Zero
date: 2026-12-30
summary: The ten chapters on one page. Look for the sentence that somebody says, and find the question that helps. You also get a table with eight locks and what they don't stop, rules for rows and columns, six blocks of SQL to copy, two drawings for the moment when somebody sees too much or nothing at all, numbers to look up, and ten mistakes without an error message. The PostgreSQL on the page ran for real.
---

Shweta wants to lift Sonu's bag with one finger. It doesn't move.

"Your notebook," she says. "All of it?"

"From September until yesterday," says Sonu. He's proud of it.

At the corner, the bus blows its horn.

"And if you leave it on the seat?"

This page is what he took with him instead.

## Learning objectives

After reading this page, you'll be able to:

- Answer a sentence like *it's encrypted* with the right question.
- Choose a lock for the person who mustn't see something, and say whom it doesn't stop.
- Copy a rule for rows, a rule for an app and a small view, and test each one as another role.
- Find out quickly why somebody sees too much, or nothing at all.
- Check your own notes, so that you may lose them.

## In short

Use this page in three situations:

- **At work:** somebody says a sentence, and you want to ask the right question back.
- **When something is wrong:** somebody sees too much, or nothing at all. Go to one of the two drawings.
- **Before an interview:** read only the headings, and say aloud what you'd write there. Then look.

Each card links to the place where the reasons are. If the topic is new for you, begin with [the form with ten lines](#ds-story).

> [!NOTE]
> The house and its people are invented. The PostgreSQL blocks ran on a real database. What the page says about Azure, Fabric and Power BI comes from Microsoft's documentation, checked in December 2026. We haven't run it. For questions of law, ask an expert.

## Monday, noon: a bag that's too heavy

It's 4 January 2027, and it's Sonu's first afternoon in the office of Sanjay and Rekha. He's been packing since breakfast: the notebook, two pencils, and the small red sock with the bell, for luck.

In the notebook is each hole that they've found since September. Beside each hole is the person who fell into it.

> **Shweta:** "How many copies are there of it?"
>
> **Sonu:** "One. This one."
>
> **Shweta:** "And who else can read it on the bus?"

He carries it back up the stairs, and he locks it in his room.

> **Sonu:** "But I can't remember all that!"
>
> **Shweta:** "Then write it down again. One sheet. But write it so that you may lose it."

He takes the first sheet of paper that he finds in the kitchen. She turns it round without a word. It's an old washing plan, with nine names on it. So he takes an empty one.

On the way to the bus, he passes the fourth house. Since New Year's Eve, there's a sign on it: *I CAN'T SAY.* That would be a good title for his sheet, too, he thinks.

The bus is old, and one window doesn't close. It rattles. Beside it sits an old woman with a basket of carrots on her knees, and her eyes are shut. Sonu sits down next to her and begins to write.

At the top, in the right corner, he writes his name, as he did at school. He looks at it. Crossing it out isn't enough, because you can hold paper [against a window](#ds-masks/h-friday-23-october-the-left-drawer). So he tears off the corner and puts it into his pocket.

Then he writes down his rule: **no name, no house, and no number that fits only one person.** For each line, he asks the same question: *how many people could it be?* If the answer is *one*, the line goes.

On his sheet, there are only the short words. On this page, you also get the tables, the commands and the reasons.

## What have you just heard?

In the office, nobody asks for a chapter. People say sentences. Look for the sentence, and ask back:

| Somebody says | Ask back | Chapter |
|---|---|---|
| "Just give her the same rights as him." | What does her work need? | [1](#ds-own-keys/h-three-questions-before-any-lock) |
| "There was no error, so it's fine." | How many rows came out? | [2](#ds-rows/h-test-with-numbers) |
| "The app checks that." | And if one query forgets it? | [2](#ds-rows/h-the-first-idea-a-where-in-the-question) |
| "We've added one more rule." | Did it close something, or open it? | [2](#ds-rows/h-one-word-is-missing-and-all-doors-are-open) |
| "Press it again, then it works." | Who had this connection before you? | [3](#ds-one-login/h-what-a-connection-pool-does) |
| "There are only sums in it." | How many people are in each sum? | [4](#ds-side-channels/h-how-big-must-a-group-be) |
| "But it's hidden!" | Is it still sent? | [5](#ds-columns/h-what-the-program-hands-out) |
| "You only see stars." | How many values are left? | [6](#ds-masks/h-what-everybody-knows-already) |
| "It's encrypted." | Against whom, and where's the key? | [7](#ds-sealed/h-three-thieves-and-three-locks) |
| "It's only a test copy." | Who has it, and until when? | [8](#ds-test-copy/h-how-many-copies-are-there) |
| "There are no names in it." | How many people could it be? | [8](#ds-test-copy/h-no-sugar-and-two-sugars) |
| "I'll just send you the file." | What do they need to know? | [9](#ds-exports/h-tuesday-what-does-the-bank-really-need) |
| "He's allowed to." | Yes. But for what? | [10](#ds-who-looked/h-allowed-isn-t-the-same-as-right) |
| "We log everything." | Who reads it? | [10](#ds-who-looked/h-monday-30-november-shweta-reads-the-book) |

It's very quiet in the office today. Before the middle of January, hardly anybody gets married here. So in the shop downstairs, eleven men are polishing eleven trumpets.

> **Sanjay:** "Well? What have you heard so far?"
>
> **Sonu:** "Somebody said: *it's only a test copy.*"
>
> **Sanjay:** "Who?"
>
> **Sonu:** "Everybody."

Sanjay laughs, and Sonu writes it down.

## Which lock helps against whom?

No lock helps against everybody. So first say **who** mustn't see it, and then look into the third column:

| Lock | It stops | It doesn't stop |
|---|---|---|
| A right (`GRANT`) | Everybody who hasn't got it | The owner, the administrators. And it opens all the rows |
| A rule for rows | Somebody who asks for the rows of others | A login that skips the rules, or a view with the rights of such a login |
| A mask | Somebody who only walks past | Somebody who writes their own queries |
| The way is encrypted (HTTPS) | Somebody who listens on the way | Everybody on the server |
| The disk is encrypted | Somebody who steals the disk or the files | Everybody who may ask the database |
| A column, with the key in the app | The people of the database | The people of the app |
| A text that's shut before it's sent, with the key at the reader | Everybody in between, also the administrator | Somebody who holds the reader's telephone, or who can change the page |
| A log | Nobody. It only tells you afterwards | – |

The locks don't replace each other. And the strongest one isn't in the table: it's a column that isn't there. What you don't store needs no key.

> **What decides it?** Ask who mustn't read it. A colleague: a right or a rule. The people of the database: a key that they don't have. The people of the app, too: shut it before it reaches them.

More: [When is it worth it?](#ds-sealed/h-when-is-it-worth-it)

## Names, roles and GRANT on one card

First you need paper, and only then the commands. Write one line for each kind of work:

| Who | What for | What they may do | Until |
|---|---|---|---|
| Team leads | Plan the week | Read names, own team only | Next check in May |
| Screen at the door | Shows who's in | Read one small view | Next check in May |
| Night copy | Backup | Read all rows | Next check in May |
| Holiday help | Two weeks | The role of the colleague | Last day of the holiday |

Then turn it into SQL, in this order:

1. **One name for each person, and one for each program.** What two people share belongs to nobody.
2. **One role for each kind of work.**
3. **Rights go to roles, and roles go to people.**
4. **Name the columns** if a reader doesn't need all of them.
5. **Test twice as this role:** one thing must work, and one must not.

Four things surprise people:

- Rights add up. If you take one away, another one can still open the door.
- `PUBLIC` means everybody, also those who come later.
- *All tables* can mean *all of today*, or *all for ever*. Ask which one it is.
- Turn an old login off first, and end its open connections. If a job runs once a month, wait for longer than a month. Only then delete it.

More: [Three questions before any lock](#ds-own-keys/h-three-questions-before-any-lock), [A new table begins closed](#ds-own-keys/h-a-new-table-begins-closed), and [Take the old key away slowly](#ds-own-keys/h-take-the-old-key-away-slowly).

## The rule for rows on one card

A right opens a table. A rule for rows, called a **policy**, decides row by row. These are its parts in PostgreSQL:

| Part | The question | If you leave it out |
|---|---|---|
| `TO` | For which role? | It's for everybody |
| `FOR` | For reading, or also for writing? | It's for both |
| `USING` | May you touch the row as it is? | This policy doesn't show any rows |
| `WITH CHECK` | May the row look like this afterwards? | PostgreSQL takes `USING` for both |

- **No policy, no rows.** The switch is `ALTER TABLE … ENABLE ROW LEVEL SECURITY`. As soon as it's on, the table is closed for all normal roles. So write all the policies first, and turn the switch on last.
- **Closed rows are silent.** A forbidden old row is simply missing, or you read `UPDATE 0`. Normally, only a forbidden new row brings an error.
- **Two normal policies are joined with *or*.** Each one opens a little more. For *and*, write `AS RESTRICTIVE`. But a restrictive one alone opens nothing.
- **Who belongs to what is in a table.** Whoever can write into this table can open every door.
- **The column that the policy asks for needs an index.**

These walk past the rules: superusers, roles with `BYPASSRLS`, and the owner of the table, if you don't say `FORCE`. A view or a function that runs with the rights of such a role does it, too. And `TRUNCATE` doesn't look at rows at all.

More: [One word is missing, and all doors are open](#ds-rows/h-one-word-is-missing-and-all-doors-are-open), [Writing needs a rule, too](#ds-rows/h-writing-needs-a-rule-too), and [Who isn't stopped by it](#ds-rows/h-who-isn-t-stopped-by-it).

## Many people behind one login

For the database, an app with a thousand users is one person. So the app has to say who's asking:

1. The number of the person comes from the **sign-in**. It never comes from the address or from a form.
2. The app borrows a connection, and it begins a transaction.
3. It writes the number down: `set_config('app.person_id', '2', true)`.
4. It asks its question **in the same transaction**.
5. At the end, the number disappears by itself.

The most important word is `true`. With `false`, the number stays in the connection, and the next person gets it, too. It's like a glass of tea that nobody has washed.

Or should each person get a real database user? Compare:

| | A name for each person | One login and a number |
|---|---|---|
| It fits | A few people with their own tools | Many people who come through an app |
| Who checks who it is | The database | The app. The database believes it |
| Its weak place | Somebody has to look after all the names | Whoever gets into the app can set any number |

> **What decides it?** How many people ask, and do they come through an app?

An app keeps a few open connections and lends them out. This is called a *pool*. Test it with a pool of only one connection, and with two people who take turns. Then an old number can't hide.

More: [A paper cup: the number ends with the transaction](#ds-one-login/h-a-paper-cup-the-number-ends-with-the-transaction).

## What a page tells without showing a row

All the rows can be closed, and the page still talks:

| The page shows | What somebody learns | Better |
|---|---|---|
| Numbers in a row: 48, 49, 51 | How many others there are | A random code outside, the number inside |
| *Forbidden* here, *not found* there | This one exists | The same answer for both |
| *This address is already in use* | This person is a customer | Say it in an email to this address |
| The same words, but two seconds later | The name was found | The same way for everybody. The slow work comes after the answer |
| The red text of the database | Names of tables, perhaps a value | A short number. The real text goes into the log |
| A sum | One person, if you know the others | Large groups, fixed questions, or no sum |

Sums are the most difficult ones. If you ask for *all*, and then for *all except one*, you can subtract. It also works with time: if somebody leaves, the difference between two months is that person.

> **What decides it?** Does this person need the answer for their work? If yes, give the shortest one. If no, both cases have to look the same.

More: [What may be told?](#ds-side-channels/h-what-may-be-told)

## Columns and views

The right row can still say too much. There are three ways to give out less:

| The reader needs | Take | Watch out |
|---|---|---|
| Many rows, only some columns | Rights with column names | `SELECT *` stops with an error. Good! |
| One answer, or fewer rows | A view | Know whose rights it uses |
| Nothing. It's for very few people | A table of its own | It's closed until you open it |

- **In PostgreSQL, a right for the whole table can't be made smaller** by taking one column away. Take the whole right back, and then name what's open.
- **A right for the table also counts for columns that don't exist yet.** A list of names doesn't. So a new column stays closed.
- **In PostgreSQL, a view normally looks with the eyes of its owner.** With `security_invoker = true`, it looks with the eyes of the one who asks.
- **Give the program two lists:** what it hands out, and what it lets people change.

Hiding a field on the screen isn't closing it. If the server sends it, everybody can read it in the browser.

> **What decides it?** Only columns: rights with names. Rows or an answer: a view. Almost nobody: a table of its own.

More: [What may they know?](#ds-columns/h-what-may-they-know) and [A list, a window or a table of its own?](#ds-columns/h-a-list-a-window-or-a-table-of-its-own)

## How much does a mask hide?

Don't count the stars. Count what's left, for somebody who knows a little. In this invented list, all telephone numbers have four digits, and they all begin with 70:

| The mask | It looks like | What's really left |
|---|---|---|
| `**38` | Half is hidden | 1 number |
| `70**` | Half is hidden | 100 numbers |
| `****` | Everything is hidden | 100 numbers, too |

But perhaps somebody already has all twelve numbers on the list, and only doesn't know whose they are. Then there are never more than twelve left. So ask what the reader knows already, and don't only count digits.

Then ask the second question: **does the filter see the stars, or the real value?**

- **Mask first, then the question** (a view with a mask in it): nobody can search for the real value, because it isn't there.
- **Question first, then the mask** (dynamic data masking in Azure SQL): `WHERE` still finds the real value.

Two more traps:

- **A yes and a no are pieces of the secret, too.** If a box checks single digits, forty questions are enough for four digits.
- **A form can save the stars.** Then the real value is gone. Let the database check what a value has to look like.

A mask is good for a screen in a shop, or for a receipt. It's a second layer, and not a lock.

More: [Before the question or after it?](#ds-masks/h-before-the-question-or-after-it) and [Who needs the answer?](#ds-masks/h-who-needs-the-answer)

## Where's the key?

*It's encrypted* is half a sentence. These questions are the other half:

- [ ] **Against whom?** Say it in one sentence, for example: *the people of the database mustn't read it.*
- [ ] **Where is it opened again?** Everybody who stands behind this place sees the text.
- [ ] **Where's the key?** If it lies beside the data or in the settings file, it's like a key under the doormat. That's where a thief looks first.
- [ ] **How many copies of the key are there?** Two, in two places. And you've opened something with each of them.
- [ ] **What happens when somebody deletes it?** A vault can bring it back, but only for some time.
- [ ] **What stays visible?** Who, when, how often, how long.
- [ ] **Is the old readable text gone?** Also from the backups and the copies.

If two people have to read a text that's shut, don't share the key. Each reader gets their own pair: a public key that shuts, and a private one that opens. The text is shut once, and its key is packed once for each reader.

> **What decides it?** Can the thief stand at the place where it's opened? If yes, the lock is at the wrong door.

More: [The key under the doormat](#ds-sealed/h-sunday-the-key-under-the-doormat) and [Two keys, two places](#ds-sealed/h-two-keys-two-places).

## A copy for testing

Before you copy anything, ask what you want to find out:

| You want to | Take |
|---|---|
| Try a new feature | Invented data, with difficult cases |
| See if it's fast enough | Many invented rows |
| Find a mistake that only the real data has | Questions about its shape: count, length, empty fields |
| Check sums over many years | A masked copy with few columns |

- **No names doesn't mean no people.** House and room, or birthday and postcode, work like a name. Group by them, and count who's alone.
- **A hash of a short value hides nothing.** For four digits, a computer tries all ten thousand in less than a second. With a secret key, it's better. But then you need a place for the key.
- **A copy doesn't know that it's a copy.** It sends messages to real people. Shut the way out before you start it.
- **Each copy gets a line on a list:** who, what for, and a last day.

> **What decides it?** Would it hurt somebody if this copy were lying on a bus tomorrow? If yes, it's real data, no matter what it's called.

More: [Which data for which test?](#ds-test-copy/h-which-data-for-which-test)

## What leaves the house

In the break, Rekha points to the sheet beside his tea.

> **Rekha:** "May I see that?"

Sonu holds it out to her. He doesn't have to think about it. She reads both sides, and she takes her time.

> **Rekha:** "Whose data is in it?"
>
> **Sonu:** "Nobody's."

She gives it back. She doesn't say anything, but she makes a copy of it for herself. So here's the card for everything that goes out:

| Who wants it? | Give them | Why |
|---|---|---|
| Somebody outside who wants to look | A PDF or a picture, with only this number | Nothing is behind it |
| Somebody outside who calculates | A new file, with only their columns | You know each cell in it |
| Many people inside, each week | A report. They're *Viewers* | You can take it back |
| A colleague who builds reports | The right to build, on the tables behind the report | They get all that's in there. So put nothing private into it |
| A program | Its own role for one view | You can switch it off |

- **Begin with an empty file.** Whoever begins with everything has to find each secret, each time.
- **An embedded chart carries the whole workbook with it.** A hidden column is still there.
- **The rules don't travel with a file.** It shows what the person who made it could see.
- **A data lake is a big store of files, and programs read these files themselves.** A rule that's only written in SQL doesn't count for them. Try each door.
- **In Power BI, the rules for rows only stop readers.** Whoever may change the model walks past them.

> **What decides it?** Do you have to be able to take it back? A report can be switched off. A file can't. And what somebody exports from a report is a file, too.

More: [A picture with a whole workbook behind it](#ds-exports/h-a-picture-with-a-whole-workbook-behind-it), [Which way for which reader?](#ds-exports/h-which-way-for-which-reader), and [Rights in the lake](#ds-exports/h-rights-in-the-lake).

## Who looked?

Rights say who may look. A log says who did. And you can't switch it on for yesterday.

| Belongs in each line | Never belongs in it |
|---|---|
| Who, with their own name | The name of the app, and nothing else |
| When | – |
| Whose data | The data itself |
| What, for example *telephone number* | The number |
| Why, chosen from a short list | A free text. People write secrets into it |

- **First the line, then the door.** If the line and the look are in the same transaction, a `ROLLBACK` takes the line away. But nobody can un-read what they've read.
- **Few looks, and somebody who reads them.** Choose what could really hurt somebody.
- **Whoever is in the log mustn't be able to change it.** Each day, calculate a short code from all the lines, a *fingerprint*, and send it to somebody outside. If somebody changes a line later, the code doesn't fit any more.
- **The log is a secret, too.** It gets its own lock and its own last day.
- **Show people who has looked at their data.**

Twice a year, put all the keys on the table. What does each one open, who needs it, and until when? If nobody knows, take it away, write a date on it, and wait.

More: [The line that disappears](#ds-who-looked/h-the-line-that-disappears) and [Which log for which question?](#ds-who-looked/h-which-log-for-which-question)

## PostgreSQL and Azure SQL side by side

The ideas are the same, but some doors open in the other direction:

| | PostgreSQL | Azure SQL |
|---|---|---|
| Forbid something | No command for it. You only take rights away | `DENY`. It doesn't stop the owner |
| Close one column of an open table | Take the whole right back first | `REVOKE` or `DENY` for the column |
| A rule for rows | A policy for a role | A function and a security policy, for everybody |
| Several rules | Joined with *or* | One filter for each table |
| Owner and administrators | Walk past it | Are filtered, too. But they can change it |
| Rule for writing | Comes from `USING`, if you forget it | You write it yourself, as a *block* |
| The number of the person | A setting, for one transaction | A value in the session. It can be read-only |
| Mask | A view, or an extension | Built in. The filter sees the real value |
| Test as somebody else | `SET ROLE` | `EXECUTE AS USER` |
| Log of the commands | pgAudit. It only knows the login | Auditing. It only knows the login |

Two lines are dangerous if you change from one to the other:

- **Writing.** In Azure SQL, a filter alone still lets somebody add a row for another team. They just can't see it afterwards.
- **Errors.** In Azure SQL, a division by zero can give away a value behind a rule. Microsoft warns about it. So be careful with people who write their own SQL.

More: [The same lock in Azure SQL](#ds-rows/h-the-same-lock-in-azure-sql) and [The same holes in Azure SQL](#ds-side-channels/h-the-same-holes-in-azure-sql).

## Blocks to copy: a key and a rule

These blocks are for PostgreSQL, and they belong together. Run them in order, as the administrator, in a test database that you can throw away. The roles belong to the whole server, and not to the database. So throw them away last: `DROP ROLE lead_north, team_lead, app, door_screen;`

Run the lines of a check one by one. Some of them must bring an error, and after it, the `ROLLBACK` still has to run.

**Block 1: a role for the work, with named columns.** The telephone number isn't on the list:

```sql
CREATE TABLE people (
  id    int  PRIMARY KEY,
  name  text NOT NULL,
  team  text NOT NULL,
  phone text NOT NULL
);
INSERT INTO people VALUES
  (1, 'Kettle', 'north', '0001'),
  (2, 'Spoon',  'north', '0002'),
  (3, 'Ladle',  'south', '0003');

CREATE ROLE team_lead;
CREATE ROLE lead_north LOGIN;
GRANT team_lead TO lead_north;
GRANT SELECT (id, name, team), UPDATE (team) ON people TO team_lead;
```

The check, as the other role. The first question says `3`. The second one must say *permission denied*:

```sql
BEGIN;
SET LOCAL ROLE lead_north;
SELECT count(*) FROM people;
SELECT phone FROM people;
ROLLBACK;
```

**Block 2: only the rows of your own team.** The policy comes first, and the switch comes last:

```sql
CREATE TABLE team_leads (
  team text,
  who  name,
  PRIMARY KEY (team, who)
);
INSERT INTO team_leads VALUES ('north', 'lead_north');
GRANT SELECT ON team_leads TO team_lead;

CREATE POLICY own_team ON people
  FOR ALL TO team_lead
  USING (EXISTS (
    SELECT 1 FROM team_leads t
    WHERE t.team = people.team
      AND t.who  = current_user
  ));

ALTER TABLE people ENABLE ROW LEVEL SECURITY;
```

Now the check must give three different answers: `2`, then `UPDATE 0`, and then an error.

```sql
BEGIN;
SET LOCAL ROLE lead_north;
SELECT count(*) FROM people;
UPDATE people SET team = 'north' WHERE id = 3;
UPDATE people SET team = 'south' WHERE id = 1;
ROLLBACK;
```

The first `UPDATE` wants to fetch somebody from the other team, and this role can't see that row. The second one wants to give somebody away, and the new row would be in *south*.

More: [Writing needs a rule, too](#ds-rows/h-writing-needs-a-rule-too).

## Blocks to copy: an app, a window and a search

**Block 3: one login for many people.** Without a number, the page shows nothing:

```sql
CREATE ROLE app LOGIN;
GRANT SELECT (id, name) ON people TO app;

CREATE FUNCTION app_person() RETURNS int
LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('app.person_id', true), '')::int
$$;

CREATE POLICY own_row ON people
  FOR SELECT TO app
  USING (id = (SELECT app_person()));
```

The check asks twice on the same connection. Inside the transaction, it says *Spoon*. After it, it must say `0`:

```sql
SET ROLE app;

BEGIN;
SELECT set_config('app.person_id', '2', true);
SELECT name FROM people;
COMMIT;

SELECT count(*) FROM people;
RESET ROLE;
```

**Block 4: a window for a screen.** It gives an answer, and not the table:

```sql
CREATE ROLE door_screen LOGIN;

CREATE VIEW names_north WITH (security_barrier = true) AS
  SELECT name
  FROM people
  WHERE team = 'north';

GRANT SELECT ON names_north TO door_screen;
```

The view must show two names, and the table must stay shut:

```sql
BEGIN;
SET LOCAL ROLE door_screen;
SELECT * FROM names_north;
SELECT phone FROM people;
ROLLBACK;
```

**Block 5: who can walk past the rules?** Run it as the administrator, and put a reason beside each line:

```sql
SELECT 'role skips the policies' AS what, rolname::text AS name
FROM pg_roles
WHERE (rolsuper OR rolbypassrls) AND rolname !~ '^pg_'

UNION ALL
SELECT 'table without the switch', relname::text
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relkind IN ('r', 'p') AND NOT relrowsecurity

UNION ALL
SELECT 'view with the eyes of its owner', relname::text
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND (relkind = 'm' OR (relkind = 'v' AND NOT coalesce(
        reloptions::text ILIKE '%security_invoker=true%', false)))

UNION ALL
SELECT 'function with the rights of its owner', proname::text
FROM pg_proc
WHERE pronamespace = 'public'::regnamespace AND prosecdef
ORDER BY 1, 2;
```

After the blocks on this page, there are three lines: the administrator, `team_leads`, and `names_north`. All three have a reason. The query only looks into the schema `public`. The owners of the tables aren't on the list, but they walk past, too.

**Block 6: who's alone in their group?** Put in the columns that other people could know:

```sql
SELECT team, count(*) AS people
FROM people
GROUP BY team
HAVING count(*) = 1;
```

One line comes out: *south*. In this list, *the person from the south* is a name.

More: [the number in the transaction](#ds-one-login/h-a-paper-cup-the-number-ends-with-the-transaction), [the window](#ds-columns/h-what-may-they-know), [who can walk around the lock](#ds-side-channels/h-who-can-walk-around-the-lock), and [who's alone](#ds-test-copy/h-no-sugar-and-two-sugars).

## Somebody sees too much: where do I look first?

First stop the harm: turn the page off, or take the right away. Save the log. At work, call the person who's responsible for data protection. Decide together who tells the person whose data it was, and do it today. Then look for the reason, from the top to the bottom:

```mermaid
flowchart TB
  A{"Too many columns<br/>or too many rows?"} -->|"columns"| B["A right for the<br/>whole table"]
  A -->|"rows"| S{"Is the switch of<br/>this table on?"}
  S -->|"no"| T["Policies first,<br/>then turn it on"]
  S -->|"yes"| C{"Does this login<br/>skip the rules?"}
  C -->|"yes"| D["Owner or a<br/>special role"]
  C -->|"no"| E{"Is there a view or<br/>function between?"}
  E -->|"yes"| F["The eyes of<br/>its owner"]
  E -->|"no"| G{"More than<br/>one policy?"}
  G -->|"yes"| H["They add up"]
  G -->|"no"| I["A wrong rule, or<br/>an old number"]
```

- **A right for the whole table:** ask the database, and not your memory. `SELECT has_column_privilege('lead_north', 'people', 'phone', 'SELECT');` says *true* or *false*, and it also counts the rights that come through roles. But it doesn't know what a view hands out.
- **Owner or a special role:** the app needs a login of its own that owns nothing.
- **The eyes of its owner:** make the view smaller, or write `security_invoker = true`. Then the reader also needs a right to the table. So the table needs its own rule first.
- **They add up:** look into `pg_policies`. Each one opens a little more.
- **A wrong rule, or an old number:** does the policy say `true`, or is `TO` missing? If not, look at the number that the app sends. Perhaps it's from the person before.

Is all of that right? Then it didn't come from the table. Look for a copy, a file, or a report that has imported the rows.

More: [the question with the wrong name on the page](#ds-interview-tier1/h-q12-it-s-eight-in-the-evening-and-the-page-is-busy-a-user-calls-it-says-good-evening-to-somebody-else-what-do-you-do).

## Somebody sees nothing: where do I look first?

This one is quieter. Often nobody calls, because an empty list looks like a quiet day:

```mermaid
flowchart TB
  A{"A red message or<br/>an empty list?"} -->|"red"| B["A right<br/>is missing"]
  A -->|"empty"| C{"Does the owner<br/>see rows?"}
  C -->|"no"| D["Nothing is there"]
  C -->|"yes"| E{"Is there a policy<br/>for this role?"}
  E -->|"no"| F["Write one"]
  E -->|"yes"| G{"Does it ask for<br/>a number?"}
  G -->|"yes"| H["Same transaction?"]
  G -->|"no"| I["Look into the<br/>table of who has what"]
```

- **A right is missing:** in PostgreSQL, the message names the table, even if only one column is closed. So look for a `SELECT *`, too.
- **Write one:** programs are forgotten most often. Think of the copy at night, and the screen at the door.
- **Same transaction?** With `true`, the number is gone after the `COMMIT`. Without a `BEGIN`, it's gone at once.
- **The table of who has what:** is this person in it, with exactly the name that `current_user` shows?

Don't open the table for everybody *only for a test*. Tests like that stay for years.

In PostgreSQL, there's one line that makes silence loud: `SET row_security = off;`. It opens nothing. But a query that a policy would touch now stops with an error.

More: [One switch, and nobody lives here any more](#ds-rows/h-one-switch-and-nobody-lives-here-any-more) and [The job that reads only half](#ds-rows/h-the-job-that-reads-only-half).

## Numbers that you look up again and again

They were checked in December 2026. Limits change, so open the link before you plan with a number:

| What | How much | Look here |
|---|---|---|
| You can bring back a deleted key in Azure Key Vault for | 90 days. When you make the vault, you can choose 7 to 90. Somebody with a special right can still delete it for ever before that. *Purge protection* stops this, but you have to switch it on | [Soft delete](https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview) |
| Azure SQL can go back in time for | 7 days, if you don't change it. 1 to 35 are possible, in Basic 1 to 7 | [Backups](https://learn.microsoft.com/en-us/azure/azure-sql/database/automated-backups-overview) |
| Encrypted files in Azure SQL | On for new databases. An exported file isn't encrypted | [TDE](https://learn.microsoft.com/en-us/azure/azure-sql/database/transparent-data-encryption-tde-overview) |
| `UNMASK` for one single column | Since SQL Server 2022, and in Azure SQL | [Masks](https://learn.microsoft.com/en-us/sql/relational-databases/security/dynamic-data-masking) |
| Rules for writing in a Fabric warehouse | None. The filters are for reading. `GRANT` has to stop the writing | [Row security](https://learn.microsoft.com/en-us/sql/relational-databases/security/row-level-security) |
| Export from a Power BI chart | CSV 30,000 rows, Excel 150,000. With a live connection, 500,000 | [Export](https://learn.microsoft.com/en-us/power-bi/visuals/power-bi-visualization-export-data) |
| `VACUUM` leaves old Delta files for | 7 days, if you don't change it. They only go when it runs again after that | [Vacuum](https://learn.microsoft.com/en-us/azure/databricks/tables/operations/vacuum) |
| The audit log in Purview keeps most entries for | 180 days, if you don't change it. With an E5 licence, some of them stay for a year | [Audit log](https://learn.microsoft.com/en-us/purview/audit-log-retention-policies) |
| Views with the eyes of the one who asks | Since PostgreSQL 15 | [Views](https://www.postgresql.org/docs/current/sql-createview.html) |

If you delete a person today, they can still be in a backup or in an old file next week. So each deletion also needs a second date.

## Ten mistakes without an error message

There's no error here. Everything is green, and it's wrong:

| You see | Probably | Do this |
|---|---|---|
| An empty list, and a program that says *finished* | No policy for this role | Count as this role, and compare with the owner |
| The right to a column is taken away, and it's still open | A right for the whole table | Take that one back, and name the columns |
| One rule more, and also more rows | Two policies, joined with *or* | `AS RESTRICTIVE`, or one policy |
| The page says *Saved*, and nothing has changed | `UPDATE 0` | Look at the number of rows |
| All rules are right, and everybody sees everything | The app owns the tables | A login that owns nothing |
| Now and then, the wrong name | A number from the person before | `true`, and the same transaction |
| A view shows more than its reader may see | It looks with the eyes of its owner | `security_invoker = true`, and a rule at the table |
| A new column is in an old list | A `*`, or a right for the table | Name the columns |
| One morning, half of the copy is gone | The job only sees its own rows | A role of its own, and compare the counts |
| There are stars in the table | A form has saved the mask | A rule for the column. Only save what was changed |

What helps against most of them? Write down how many rows **and which columns** you expect, before you look. Then you notice too many, and you also notice zero. And run your test once with a broken rule. A test that has never been red hasn't shown you anything yet.

## Before you switch something on

One *I don't know* is enough to wait until tomorrow:

- [ ] I can say in one sentence who needs this, and what for.
- [ ] I've written down how many rows each role must see.
- [ ] I've tried it as this role, and not as the owner. One thing worked, and one thing was refused.
- [ ] I've also tried to write a wrong row.
- [ ] I've thought of the programs that run only once a month.
- [ ] I've looked for copies, views and files that don't know this rule.
- [ ] Private data has a last day, and so has each right.
- [ ] I know how to switch it off again, and whom to tell if something goes wrong.
- [ ] Somebody whose data it is would nod if they read my reason.

More: [Test with numbers](#ds-rows/h-test-with-numbers) and [The same table for the database](#ds-who-looked/h-the-same-table-for-the-database).

## Monday, ten past six: the window that rattles

When Sonu gets on the bus, it's dark, and it's cold. The old woman is there again. Her basket is empty now. She has pulled her shawl over her head, and her eyes are shut.

The window beside her still doesn't close. There's a gap as wide as a finger, and the wind comes in, straight onto her neck. At each hole in the road, it rattles.

Sonu looks for something. The sock is too thin, and it rings. So he takes his sheet, folds it four times, and pushes it into the gap.

It's quiet. The woman doesn't open her eyes, but her shoulders come down a little.

He's so pleased with himself that he nearly misses his stop. At the gate, he puts his hand into his pocket. Something rings. The sheet isn't there.

He runs back to the corner. Far away, two red lights go round a bend.

*And if you leave it on the seat?*

It's not even on the seat, he thinks. It's in the window, where everybody can see it.

He sits down on the wall. His heart is beating fast. *Where is it now?* But that's the wrong question. The right one is: **what's on it?** So he goes through it in his head, from the first line to the last. How many people could it be?

- Fourteen sentences. Everybody says them.
- Rules, tables, two drawings. They aren't about anybody.
- A kettle, a spoon and a ladle.
- His own name? He feels in his pocket once more. There's the corner.

He goes through it a second time, because he can't believe it. Then he writes to Shweta all the same. If something is lost, a second person should know.

> **Sonu:** "I've lost the sheet. On the bus."
>
> **Shweta:** "Who's on it?"
>
> **Sonu:** "Nobody."
>
> **Shweta:** "Then you've lost a piece of paper. Good night."

In September, one sheet of paper hung on a fridge in this house for one night, and it kept them busy until winter. This one is driving through the whole city. Sonu lies down, and he sleeps until Geeta knocks at his door.

More: [An example without a person](#ds-interview-tier2/h-an-example-without-a-person).

## Check your understanding

**1. Which of these lines may be on a sheet that you can lose? A: "The only woman on the night shift." B: "In a small group, one evening." C: "Customer 48,210."**

<details><summary>Show answer</summary>

Only B. *The only woman on the night shift* is one person, for everybody who knows the company. The number of a customer is also one person, for everybody who can look it up. With B, somebody who finds the sheet can't tell who it was.

</details>

**2. A colleague adds a policy, and the role now sees nine rows instead of five. She wants to add another one, to make it smaller again. What do you say?**

<details><summary>Show answer</summary>

Another normal policy can't make it smaller. They're joined with *or*, so each one only opens more. She has to make the new one `AS RESTRICTIVE`, or put both questions into one policy, with *and*.

</details>

**3. "The column is encrypted, and the key is in the settings file on the same server." Which thief does it stop, and which one doesn't it stop?**

<details><summary>Show answer</summary>

It stops somebody who only has a copy of the table. It doesn't stop anybody who can get onto the server. For them, the key is under the doormat.

</details>

**4. A program writes a line into the log and shows a private number, in one function. In the evening, the log is empty, although somebody has looked. How is that possible?**

<details><summary>Show answer</summary>

Somebody has used `ROLLBACK` after looking. It takes back the line, because the line was in the same transaction. The line has to be finished first. Only then may the door open.

</details>

## Key takeaways

On Friday, 8 January, Sonu goes to the office for the second time. It's the same bus. He knows it by the lemon and the green chillies that hang at the front, for luck. He sits down beside the old woman. Today, her basket is full again.

After the second stop, he notices that something is missing. He needs a moment to find out what it is.

It's quiet.

There's something in the gap of the window: a piece of paper, folded four times, and quite grey at the edges. One corner has been torn off.

It's been there for four days. Half the city has sat beside it.

He pulls it out and unfolds it. Everything is still there: the fourteen sentences, the kettle, the ten mistakes. But below them, there's an eleventh line, and he didn't write it. It's written in large, round letters, with a thick pencil:

*The seat beside you can read, too.*

Sonu reads it twice. He thinks of Monday, and of forty minutes on this bus, with the sheet open on his knees. He had asked himself who might **find** it. He'd never asked himself who was reading it already.

Very slowly, he turns his head. The old woman has shut her eyes, as always. Between the carrots, there's a thick pencil. She needs it for the prices.

> **Sonu:** "That's better than all of mine," he says quietly.

The bus drives through a hole. The window rattles.

> **The woman with the carrots:** "Put it back," she says, and she doesn't open her eyes. "It's cold."

He copies her line onto the back of his hand. Then he folds the paper four times, and he pushes it into the gap. It's quiet again.

It's probably still there.

- Write your notes so that you may lose them. For each line, ask how many people it could be.
- Say first who mustn't see it. Then choose the lock.
- Write down the number of rows before you look. Too many is wrong, and zero can be wrong, too.
- Test as the other role: one thing must work, and one must not.
- Each right, each copy and each log needs a last day.
- Think of the one who may find it. And think of the one who's sitting beside you now.

## Next steps

- Read one page of your own notes from work with Sonu's question. How many people could it be?
- Write your own sheet, without looking. What's missing is your next chapter.
- Do it with your hands: [three drivers and one list](#labs/lab-ds-rows), [the tablets at the music school](#labs/lab-ds-one-login) and [the visitors' book](#labs/lab-ds-who-looked).
- Say it aloud: [eighteen interview questions](#ds-interview-tier1) about names, rows and columns, and [eighteen more](#ds-interview-tier2) about masks, keys, copies and logs.

## Sources

- PostgreSQL: [Row security policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- PostgreSQL: [CREATE VIEW](https://www.postgresql.org/docs/current/sql-createview.html)
- Microsoft Learn: [Row-level security](https://learn.microsoft.com/en-us/sql/relational-databases/security/row-level-security)
- Microsoft Learn: [Dynamic data masking](https://learn.microsoft.com/en-us/sql/relational-databases/security/dynamic-data-masking)
- The links for the numbers are in the table above. All pages were opened in December 2026.
