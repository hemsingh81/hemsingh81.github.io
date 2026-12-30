---
title: Ch 8 · Good evening, Geeta!
track: Who May See What, from Zero
date: 2026-12-30
summary: Learn how to make a copy for testing in which nobody is real. An old computer greets a whole tea stall, Gopal gives everybody a secret name that isn't secret, and nine telephones ring at ten past eleven at night. All the PostgreSQL commands on the page ran on a real database.
---

You've locked rows, columns and letters. And then somebody makes a copy "only for testing", and all the locks stay behind. After this page, you know what's really in a copy. You can say why a list without names still has people in it. And you can build test data that finds mistakes without telling anything about anybody.

## Learning objectives

After reading this page, you'll be able to:

- Find the copies of your data, and say which ones have to go.
- Explain why removing the names isn't enough.
- Show why a hash of a telephone number hides nothing.
- Say what the difference is between a pseudonym and anonymous data.
- Build a masked copy in which the tables still fit together.
- Invent test data that contains the difficult cases, too.
- Find a mistake in the real data without copying it.
- Choose the right kind of test data for a task.

## In short

A copy of the data is a copy of the responsibility. The locks don't come with it.

There are three kinds of test data, from risky to safe:

1. **The real copy.** It has everything, also all the secrets. It needs the same locks as the original.
2. **The masked copy.** Names and numbers are replaced, but each row still stands for a real person. It's better, but it isn't anonymous.
3. **The invented data.** No row comes from a person. You can lose it, and nobody is hurt.

Begin at the bottom. Only go up if you've got a good reason.

## Words you need

| Word | Simple meaning |
|---|---|
| Production | The real system, with the real people |
| Test data | Data that you use to try out a program |
| Static mask | The values are replaced in the copy itself. The real ones aren't in there any more |
| Pseudonym | Another name for the same person. Somebody with the right list can turn it back |
| Anonymous | Nobody can find the person any more, not even with other lists |
| Synthetic data | Invented data that only looks like the real one |
| Hash | A program turns a value into a long code. The same value always gives the same code |

## Monday, 9 November, 7:20: in slippers

Raju runs. He's wearing two different slippers. When he reaches the tea stall, six people are standing around his old computer, and all of them are reading.

> **Gopal:** "There he is! It's a wonderful machine. Look, somebody has already typed in all my customers!"

On the screen, it says *Good evening, Geeta!* Under it, there's the list from the test in September, with all nine residents: name, house, room, telephone, birthday. Gopal has opened a new column at the end. He has called it *tea*, and he has already filled in five rows.

A man with a curtain over his arm is writing something on his hand. He's smiling.

> **Raju:** "How long has it been on?"
>
> **Gopal:** "Only since seven. And I was careful. I didn't let anybody touch it. Only look."

Raju shuts the computer. He takes it under his arm and stands there for a moment.

> **Raju:** "Gopal, what did you see in there?"
>
> **Gopal:** "Nothing," says Gopal, and he wipes a glass for a very long time. "Only the second of December."

The second of December is Raju's birthday. He had hoped that nobody would notice it.

How could that happen? In the real database, there's a policy on `residents`. There are roles, rights for columns, and a list of who may see what. Raju has worked on that for two months.

He even has the policies in this copy, because he tested them there. But on his own computer, he signed in as the superuser, and for a superuser, no policy counts. Whoever has the machine has the data.

And most copies don't even have the policies. Try it. If you're typing along, build his list from September beside the real tables:

```sql
CREATE SCHEMA old_copy;

CREATE TABLE old_copy.residents AS
  SELECT id, name, house, room, phone, birthday
  FROM residents;

CREATE TABLE old_copy.agreements AS
  SELECT resident_id, rent FROM agreements;

UPDATE old_copy.residents SET phone = '4405' WHERE id = 5;
```

The last line turns back the time. In September, Asha still had her old number. Now ask both tables if they're locked:

```sql
SELECT relnamespace::regnamespace AS place,
       relrowsecurity             AS locked
FROM pg_class
WHERE relname = 'residents';
```

In `public`, it's `true`. In `old_copy`, it's `false`. The rows have moved, and the lock has stayed at home.

> **Raju:** "But the letters in it were invented. I was so careful!"
>
> **Shweta:** "You were careful with what looks like a secret," she says on the telephone. "And the names?"

## How many copies are there?

At nine, Shweta comes with a sheet of paper. She draws two columns on it.

> **Shweta:** "How many databases do you have?"
>
> **Raju:** "One."
>
> **Shweta:** "And how many copies?"
>
> **Raju:** "One. The old computer." He thinks. "And the backup. Two." Then he opens his mailbox, and he gets quieter and quieter.

At noon, there are seven lines on the sheet:

| Copy | Why it's there | What happens now |
|---|---|---|
| The old computer | Tests in September | Wiped |
| The nightly backups | In case something breaks | They stay. Encrypted, with an end after fourteen days |
| A copy on the new computer | "Only for one evening", in October | Deleted |
| An email from Raju to Raju, with a file | He wanted to work on the bus | Deleted, in the bin, too |
| An Excel file in the shared folder | Kavya's plan for the washing days | Only names and days stay in it |
| A printed list | It has been lying under the pickle jars since September | Cut up |
| Something called `residents_final_2` | Nobody knows | Deleted |

Nobody had done anything bad. Each copy had a good reason, on one evening. But a copy doesn't go away when its reason does. So from now on, there's a small list. Each copy has a name on it, a purpose, and a last day. There's another reason for the list, too: if somebody moves out and wants their data deleted, it has to go from **all** the copies.

And how do you wipe a computer? It isn't enough to put the file into the bin. You know that from the dropped column: the name of the file is gone, but the content can still be there. There are two good ways:

- **The disk was encrypted from the first day.** Then you destroy the key and every copy of it, also the one on paper. Nobody can read the rest any more. That's quick, and it's the reason to switch it on **before** you need it.
- **It wasn't.** Then you use the function of the device or of its manufacturer that erases the whole disk. Writing over single files isn't reliable on modern disks, because the disk itself decides where it writes.

Raju's old computer wasn't encrypted. It takes until the evening. Then Gopal gets it back, empty and clean.

> **Gopal:** "And my tea list?"

## No Sugar and Two Sugars

Gopal does need a list. He wants to know who still has to pay for how many glasses.

> **Raju:** "Then please write it without names."
>
> **Gopal:** "No names!" says Gopal. "I understand."

The next morning, a big sheet is hanging at the stall, for everybody to see. Gopal is very proud of it. It says:

`No Sugar 4 · Two Sugars 9 · The One With The Goat 2 · Before Four 6`

The first customer reads it and laughs.

> **The customer:** "No Sugar, that's the girl from the bakery! And *Before Four* is the one from the post office!"

It takes less than a minute. Then the whole queue knows how much tea Radha and Shyam still have to pay for. There isn't one name on the sheet.

Raju wants to laugh, too. Then he thinks of his new test copy. Before he wiped the old computer, he had quickly put its list onto the new one. Only for one evening, of course. Then he made this, and he was just as proud as Gopal:

```sql
CREATE TABLE no_names AS
  SELECT id, house, room, birthday, phone
  FROM old_copy.residents;
```

No names! But the `id` is still the real one, and a telephone number points to one person all by itself. And even without these two, how many people live in Neem House, in room 3? Ask the table which descriptions fit only one person:

```sql
SELECT house, room, count(*)
FROM no_names
GROUP BY house, room
HAVING count(*) = 1;
```

Nine lines come back. So each of the nine is alone with their house and their room. Whoever knows who lives where has all the names back. The birthday does the same.

Such columns are called **quasi-identifiers**. None of them is a name. But together with something that people know already, they work like one. In a big table, it's the same with the date of birth, the postcode and the job.

> **Rule:** Don't ask if there's a name in it. Ask how many people one row could be. If the answer is one, it's a name.

You can make the groups bigger. Without the room, there are four people in Neem House, three in Peepal and two in Mango. With *born in spring* and not *14 March*, it gets bigger again. This is called **generalisation**. With nine people, it doesn't help much. With nine thousand, it does.

Gopal takes the sheet down. Now he has a small book under the counter, with real names, and only he looks into it. That's better than a secret on the wall.

## Ten thousand telephone numbers

> **Raju:** "Then I'll make the numbers unreadable. With a hash! Nobody can calculate that back."

A **hash** is a function that turns each value into a long code. For the same value, the same code comes out each time. And there's no way back from the code to the value. All of that is true.

> **Sonu:** "How many numbers are there?"
>
> **Raju:** "Nine."
>
> **Sonu:** "No. How many **could** there be?"

There are four digits, so ten thousand. Sonu doesn't calculate back. He calculates forward. He takes all ten thousand numbers, makes a hash of each one, and compares. This query looks for Babu's:

```sql
SELECT lpad(n::text, 4, '0') AS phone
FROM generate_series(0, 9999) AS n
WHERE sha256(lpad(n::text, 4, '0')::bytea)
    = (SELECT sha256(phone::bytea)
       FROM old_copy.residents
       WHERE id = 6);
```

`4406`, in less than a second. With real numbers of ten digits, it takes a bit longer, but a normal computer can do it. The same is true for birthdays, postcodes and staff numbers. There just aren't enough of them.

What's missing is something that Sonu doesn't know. So you mix in a secret key. This is called **HMAC**, and `pgcrypto` from the last chapter can do it:

```sql
SELECT id,
       encode(hmac(phone, 'a-long-random-secret', 'sha256'), 'hex')
         AS code
FROM old_copy.residents;
```

Without the key, nobody can try out all the numbers any more. With the key, everybody can. So we're back at the question from the last chapter: where's the key? It mustn't be beside the test data. (Here, it's written in the query, so that you can see it. In real life, it doesn't belong there.)

A code like this is a **pseudonym**. The same person always has the same code, and somebody can turn it back, or check it. That's useful. But it isn't anonymous. In the EU, it usually still counts as data about people, at least for everybody who can get the key or the list. For others, it depends on the case. So if you have to decide about this at work, ask somebody who knows the law in your country.

## The same person in every table

On Tuesday evening, Raju tries it once more. This time, he wants to do it properly.

> **Shweta:** "What do you need for the test?"
>
> **Raju:** "Nine people. And each one has to have the same number everywhere. If Lata is number 8 here and number 3 with the rent, the page doesn't work any more."

That's the difficulty with masked copies. If you replace each value by chance, the tables don't fit together any more. So he first makes a list with new numbers, in a random order. He uses the same list for all the tables:

```sql
CREATE TABLE who_is_who AS
  SELECT id AS old_id,
         100 + row_number() OVER (ORDER BY random()) AS new_id
  FROM old_copy.residents;

CREATE SCHEMA test;

CREATE TABLE test.residents AS
  SELECT w.new_id AS id, 'Person ' || w.new_id AS name, r.phone
  FROM old_copy.residents r
  JOIN who_is_who w ON w.old_id = r.id
  ORDER BY w.new_id;

CREATE TABLE test.agreements AS
  SELECT w.new_id AS resident_id, a.rent
  FROM old_copy.agreements a
  JOIN who_is_who w ON w.old_id = a.resident_id
  ORDER BY w.new_id;
```

The house, the room and the birthday aren't in it. Raju has known why since this morning. The `ORDER BY` helps, too: otherwise the rows could still stand in the old order, with Geeta at the top.

Now there are nine people from `Person 101` to `Person 109`, and the rent still belongs to the right one:

```sql
SELECT count(*) AS people, sum(rent) AS rent
FROM test.residents r
JOIN test.agreements a ON a.resident_id = r.id;
```

Nine people, and the same sum as in the original. The drawing shows why it fits:

```mermaid
flowchart LR
  A[Real residents] --> W[Who is who]
  W --> B[Test residents]
  W --> C[Test agreements]
  D[Real agreements] --> C
  B --> E[Page in the test]
  C --> E
```

This kind of copy is called a **static mask**. In chapter 6, the stars only came when somebody was reading. Here, the names are really replaced. In this table, there's no name behind `Person 104` any more.

But look at `who_is_who`. It's the most dangerous table on this page. Whoever has it can turn everything back. So it stays in the real database, or you delete it as soon as the copy is finished.

And look at what's beside the names. If only one person pays a certain rent, the rent is a name, too. If the sum doesn't matter, take invented numbers. And free text, such as a note about somebody, stays at home. Nobody can mask a sentence reliably.

Then there's the telephone. For the new program, Raju needs numbers that look real. So he mixes them up:

```sql
WITH people AS (
  SELECT id, row_number() OVER (ORDER BY random()) AS place
  FROM test.residents
), numbers AS (
  SELECT phone, row_number() OVER (ORDER BY random()) AS place
  FROM test.residents
)
UPDATE test.residents t
SET phone = n.phone
FROM people p
JOIN numbers n USING (place)
WHERE p.id = t.id;
```

This is called **shuffling**. The column still contains exactly the same values, but they're standing beside somebody else, by chance. One or two may even land in their old place. But nobody can see which ones.

> **Raju:** "Now nobody is real any more," he says, and he's satisfied.

He overlooks one small word. He says *nobody*, and he means the rows.

## Wednesday, 23:10: nine telephones

Soon, the page will get something new: a reminder. On the evening before, each resident gets a message on their telephone. On Wednesday night, Raju tries it out for the first time. He's using the test copy, of course. For the test, he gives everybody the same washing day. It's ten past eleven.

He presses the key.

Above him, a telephone rings. Then one beside him. Then one on the other side of the yard. In Mango House, a light goes on, and somebody falls over a chair.

> **Lata:** "*Good evening, Person 104! Tomorrow is your washing day.*" She's standing at the window with her telephone. "Raju? Who's Person 104?"

Shyam comes down the stairs in his socks. He has to get up at half past three.

> **Shyam:** "I'm 107," he says. "I think."

The rows were mixed up. But the numbers were real. The program only did what it's there for: it sent nine messages to nine numbers. A shuffled number doesn't tell you whose it is. But it still rings.

You can test for exactly that. How many numbers in the test data belong to a real person?

```sql
SELECT count(*) AS real_numbers
FROM test.residents t
JOIN residents r ON r.phone = t.phone;
```

> **Raju:** "Eight." He counts again. "But nine messages were sent."

He looks for the ninth. It's `4405`, and that's Asha's old number, from September. She hasn't had it since October. So whose telephone was that?

> **Shweta:** "Test data needs numbers that nobody can have," she says the next morning. "And a test computer needs a door that doesn't go outside."

Those are two different locks, and you need both:

- **Addresses that lead nowhere.** For email, there's `example.com`. This name is reserved for examples, and nobody lives there. For telephone numbers, some countries have reserved ranges. In Chaabi Ghar, all the numbers begin with 44, so in this story, a number beginning with `00` is safe. Don't do that with real numbers: in many countries, 00 begins a call to another country.
- **A box for everything that goes out.** On the test computer, the program doesn't send messages. It puts them into a table, and you can look at them there. If a real one has to go out, there's a short list of allowed numbers. Raju's own number is on it, and no other.

A whole copied database can bring even more with it: messages that are still waiting, jobs that start at night, passwords for other systems. So before you switch on such a copy, empty the waiting messages, stop the jobs, and change the passwords and keys.

Raju has bought nine bars of chocolate. He carries them from door to door. Asha gets one, too, because the noise woke her up. He says "I'm sorry" eight times. The ninth bar stays in his pocket. He doesn't know where that door is.

## A house that doesn't exist

On Thursday, he throws everything away: the `test` schema, the list with the old and new numbers, and the old copy with the real names. This time, he doesn't begin with the real table. He begins with an empty one.

> **Radha:** "What are the people called?"
>
> **Raju:** "Test 1, Test 2, Test 3."
>
> **Radha:** "That's sad." She looks around the kitchen. "That's Kettle. And that's Spoon."

So a fourth house is built, and it only exists in the test: Kitchen House. This is called **synthetic data**. No row comes from a real person. Only the form is the same:

```sql
DROP SCHEMA test, old_copy CASCADE;
DROP TABLE who_is_who, no_names;
CREATE SCHEMA test;

CREATE TABLE test.residents (LIKE residents INCLUDING ALL);

INSERT INTO test.residents (id, name, house, room, phone, birthday)
VALUES
  (1, 'Kettle',     'Kitchen', 1, '0001', '14 Mar'),
  (2, 'Spoon',      'Kitchen', 2, '0002', '29 Feb'),
  (3, 'Spoon',      'Kitchen', 3, '0003', '31 Dec'),
  (4, 'O''Ladle',   'Kitchen', 4, '0004', '1 Jan'),
  (5, 'चम्मच',       'Kitchen', 5, '0005', '14 Mar'),
  (6, 'The Blue Teapot With The Broken Handle',
                    'Kitchen', 6, '0006', '9 Oct');
```

`LIKE residents INCLUDING ALL` copies the form of the real table: the columns, the types and the rules, such as the one for telephone numbers. It doesn't copy a single row. But it doesn't copy the rights, the policies and the links to other tables, either. If you want to test the locks, you have to build them here, too.

And look at the names. They're not only funny. Each one is there because it could break something:

| Who | What it tests |
|---|---|
| Two people called Spoon | Does the program find people by their name? That's a mistake |
| O'Ladle | Does the small line in the name break a query? |
| चम्मच | Can it do other alphabets? |
| The Blue Teapot … | Is there enough space on the screen? |
| 29 Feb, 31 Dec, 1 Jan | Can it count over the end of a month and a year? |

The fifth name is *chammach*. That's Hindi for spoon. So there are three spoons in this house, but the computer only knows two.

A real copy doesn't give you that. In Chaabi Ghar, nobody is called Spoon, and nobody has a birthday on the 29th of February. The real data only shows you the cases that you've already had.

## Nine hundred cups

Sometimes, six people aren't enough. Is the page still quick with nine hundred? Let the database invent them. With `setseed`, the chance is the same each time, if you run both lines together. So a red test is red again tomorrow, and you have time to look for the mistake:

```sql
SELECT setseed(0.5);

INSERT INTO test.residents (id, name, house, room, phone, birthday)
SELECT n, 'Cup ' || n, 'Kitchen', n,
       lpad(n::text, 4, '0'), random(1, 28) || ' May'
FROM generate_series(100, 999) AS n;
```

`random` with two limits exists since PostgreSQL 17. There are also tools that learn from the real rows and then invent similar ones. They can repeat a rare row by mistake. So check their result as strictly as a masked copy.

And one check always runs before a test begins. It asks if anything real has got in:

```sql
SELECT count(*) AS real_values
FROM test.residents t
JOIN residents r
  ON r.phone = t.phone OR r.name = t.name;
```

It must say `0`. If it says anything else, the test doesn't start. On this page, everything is in one database, so that you can try it. In real life, the test has its own server. Then you take the invented list to the real system for this check, and never the other way round.

On Thursday evening, Raju presses the key again. The whole yard is quiet and waits. No telephone rings. In the box for outgoing messages, there are new rows. The first one says:

*Good evening, Kettle! Tomorrow is your washing day.*

## When only the real data is wrong

On Friday morning, all the tests are green. Raju switches the reminder on in the real house, and he sends the first messages himself. Ten minutes later, Kavya comes into the office.

> **Kavya:** "It only works for Radha. Sonu got two messages, and Geeta got three."

In the test, everything is fine. Raju looks at Kettle and at both Spoons, and he can't find anything. He nearly does it without thinking: a small copy, only for an hour, only to have a look.

> **Raju:** "No," he says to his own hand.

What does he need? He doesn't need to know who lives there. He needs to know what's **different** in the real data. So he doesn't ask for the values. He asks for their shape:

```sql
SELECT room, count(*) AS people
FROM residents
GROUP BY room
ORDER BY room;
```

| room | people |
|---|---|
| 1 | 3 |
| 2 | 3 |
| 3 | 2 |
| 4 | 1 |

There it is. There are three houses, and each one has a room 1. The program looks for people by the number of their room, and it forgets the house. Only room 4 exists once, and that's Radha's. In Kitchen House, each room number exists only once, so nobody noticed it.

That's how you find a mistake in real data without taking it with you: count, measure the length, look for empty fields, look for characters that don't belong there. There isn't one name in the answer. But he doesn't hang it up at the tea stall, either. *One person in room 4* is also a description, and you know from chapter 4 what somebody can do with it.

Then the test house gets a neighbour, so that the mistake can never come back:

```sql
INSERT INTO test.residents (id, name, house, room, phone, birthday)
VALUES (7, 'Bucket', 'Garage', 1, '0007', '3 Mar');
```

Now the test is red. Raju is happy about it. He repairs one line, and it's green, this time for the right reason.

> **Rule:** Each mistake from the real house gets an invented person in the test. The mistake moves in, and the real person stays outside.

## The same in Azure SQL

In Azure SQL, you can copy a whole database with one line, in the database `master`:

```sql
CREATE DATABASE chaabi_test AS COPY OF chaabi;
```

It's quick, and that's the danger. Microsoft writes that all the users and their rights are copied, too. So on the same server, the locks do come with it. On another server, some sign-ins may not work at first. But all the people come with it as well, and somebody new becomes the owner: the one who made the copy. If you need such a copy for a repair, give it the same protection as the original, and a last day.

There's also a trap with the masks from chapter 6. With dynamic data masking, the stored data doesn't change. So a copy of the whole database contains the real values, and every new `db_owner` sees them. But it's different if somebody **without** `UNMASK` copies the rows with `SELECT INTO`, or exports them. Then the stars are really written into the copy. Microsoft describes this as a way to a statically masked copy.

I looked in Microsoft's documentation for a ready tool that makes static masks for SQL Server, and I didn't find one. Teams write a script like Raju's, or they buy a product for it. For PostgreSQL, there's the extension *PostgreSQL Anonymizer*. You write a rule for each column, and it changes the data in place, or it makes a masked export. Its own documentation has a heading that you can hang up on the wall: pseudonymisation is not anonymisation.

If you only need the empty form of a PostgreSQL database, `pg_dump --schema-only` is enough. And with `--exclude-table-data`, the content of single tables stays at home.

I checked the line for Azure SQL with Microsoft's documentation in December 2026, but I haven't run it. I ran all the PostgreSQL commands on this page.

## Which data for which test?

Shweta asks one last time to see the sheet. There are only two copies left on it.

| What do you want to do? | Take this | Why |
|---|---|---|
| Try out a new feature | Invented data | You need difficult cases, not real people |
| Test if it's fast enough | Many invented rows, with a similar spread | The amount matters, and not who it is |
| Find a mistake that only exists in the real data | Questions about the shape | You see what's different, and take nothing with you |
| Check a report over many years | A masked copy, with few columns | The sums must be right |
| Practise getting back a backup | The real backup, in a place with the same locks | Only the real one shows if it works |
| Show the program to somebody | Invented data | You never know who's looking at the screen |

> **What decides it?** Would it hurt somebody if this copy were lying at the tea stall tomorrow morning? If yes, it's real data, no matter what it's called.

## Friday, 13 November: a torn pocket

In the afternoon, there's a knock at the fifth room. It's ten past four, so it's allowed.

Outside, there's a woman with grey hair, in a long coat. Nobody knows her. She has a small notebook in her hand, and she looks a bit strict.

> **The woman:** "Are you the one with the trousers?"

Asha has a needle in her mouth, so she only nods.

> **The woman:** "Since Monday, people have been calling me about trousers. A man wants curtains. I've told him four times that I'm a dentist. In the end, he was kind, and he told me where you live." She opens the notebook. "And on Wednesday, at ten past eleven at night, somebody told me that tomorrow is my washing day."

Raju is walking along the corridor at this moment. He stops, and he turns very red.

> **Raju:** "What's your number?"
>
> **The woman:** "It's a new one. I've had it since the first of November. 4405."

Raju thinks of Monday, of six people in front of a screen, and of a man who was writing something on his hand.

> **Raju:** "The washing day, that was me."
>
> **The woman:** "It wasn't my washing day," she says. "But I washed. I was awake."

He takes the ninth bar of chocolate out of his pocket. It has become a bit soft. Then he sees what's in her notebook. There are eleven orders in it. Each one has a name, a number, what's torn, and by when.

> **Asha:** "You wrote all of this down?"
>
> **The woman:** "I didn't understand half of it. So I wrote it down word for word. That's what you do."

Then she takes off her coat. The left pocket is torn.

> **The woman:** "Since I'm here," she says.

---

On Monday, Sunita wants to do something nice. She wants to ask the bank for a small loan, for a fourth house. A real one, not Kitchen House. So she has given Kavya the numbers, and Kavya has made a picture for the bank, with coloured bars: one bar for each house, how many people live there, and how much rent comes in. No names. They've both checked it, and it's only a chart.

At three in the afternoon, the woman from the bank calls. She's very friendly.

> **The woman from the bank:** "What a beautiful picture! I've only got one question. When I click on the tall green bar, a list opens." You can hear her click. "Who's Radha? And why does she only pay half?"

## Production checklist

Before somebody says "it's only test data", go through this list:

- [ ] There's a list of all copies. Each one has a person, a purpose and a last day.
- [ ] We've also looked in mailboxes, in shared folders, in Excel files and on old computers.
- [ ] Nobody uses a real copy only because it's quicker.
- [ ] In a masked copy, we've counted how many people each row could be, and not only looked for names.
- [ ] Short values, such as telephone numbers and birthdays, aren't only hashed. There's a secret key, and it's somewhere else.
- [ ] The list with old and new numbers is deleted, or it stays in the real system.
- [ ] Test data has no telephone number and no address that belongs to somebody.
- [ ] The test system can't send anything to the outside, except to a short list of allowed addresses.
- [ ] In a copied database, the waiting messages are gone, the jobs are stopped, and the passwords are new.
- [ ] Free text isn't in a masked copy.
- [ ] A check runs before each test: are there real values in it? It must say zero.
- [ ] The invented data contains the difficult cases: same names, long names, other alphabets, the end of the year, and empty fields if the table allows them.
- [ ] Each mistake from the real system has got a new invented row.
- [ ] Disks are encrypted from the first day. Old devices are erased before they leave the house.

## Interview corner

**"Our developers need realistic data. So we copy the production database every night and delete the column with the names. Is that okay?"**

A weak answer: "Yes, without names, it's anonymous."

A strong answer: "No. The rows still stand for real people. With the birthday, the postcode and a job title, you often find exactly one person. And telephone numbers and email addresses in it can still be reached, so a test could send them something. I'd first ask what the developers really need. For most tests, invented data is better, because we can put difficult cases into it. If they really need a masked copy, I'd remove columns, replace the identifiers with the same new values in all tables, and keep the key somewhere else. And I'd still treat it as personal data, with an end date."

**"What's the difference between pseudonymised and anonymous data?"**

"With a pseudonym, there's a way back, for example a list or a key. So it's still data about people, only better protected. With anonymous data, nobody can find the person any more, not even with other sources. That's much harder than it sounds. So I'm careful with the word."

**"A mistake only happens in production. How do you find it without a copy?"**

"I ask for the shape of the data, and not for the data. How many rows, how long are the values, which ones are empty, what exists twice? I run such questions in the real system, with a role that may only do this, and it's logged. When I know what's different, I build the same case with invented data, and I write a test that's red first."

## Check your understanding

Think about your own answer first. Then open the box.

1. A hospital gives a list to a student: no names, but date of birth, postcode and the day of the visit. Is it anonymous?

<details><summary>Answer</summary>

No. Date of birth and postcode together often fit only one person. Whoever knows somebody with this birthday in this street knows the day of the visit, too. These columns are quasi-identifiers.

</details>

2. A team replaces all the staff numbers with their SHA-256 hash. The numbers have six digits. Why doesn't this protect them?

<details><summary>Answer</summary>

There are only a million possible numbers. Somebody calculates the hash of each one and compares. That takes seconds. With a secret key, as in HMAC, it's better, as long as the key isn't beside the data.

</details>

3. Raju mixed up the telephone numbers, so nobody could see whose they were. What did he forget?

<details><summary>Answer</summary>

The numbers still belonged to real people, and the program sent messages to them. For a test, you need numbers that nobody has, and a system that can't send anything to the outside.

</details>

4. All the tests are green, but in the real house, most people get too many messages. Why did the invented data not show it?

<details><summary>Answer</summary>

One case was missing in it: the same room number in more than one house. A question about the shape of the real data shows that. Then the case gets into the invented data, and the test finds it from now on.

</details>

## Key takeaways

- A copy of the data is a copy of the responsibility. The locks stay behind, or they don't count any more.
- Don't ask if there's a name in it. Ask how many people one row could be.
- A hash of a short value hides nothing. Somebody simply tries them all.
- A pseudonym has a way back. So it isn't anonymous.
- A mixed-up telephone number still rings.
- Invented data is often the better test, because you can invite the difficult cases.
- Ask the real data for its shape, and leave the values where they are.
- A copy needs a last day.
- If you call somebody at ten past eleven at night, bring chocolate.

## Next steps

- **Practise it:** in the lab [The birthday that nobody has](#labs/lab-ds-test-copy), you turn a real guest list into test data, and a strict guard looks for real people in it.
- **Before this page:** [Ch 7 · Please don't tell Raju](#ds-sealed) locks a text so that even the owner can't read it.
- **Masks for readers, not for copies:** [Ch 6 · How many times may I ask?](#ds-masks).
- **Next chapter:** [Ch 9 · Who's Radha?](#ds-exports) A chart is only a picture. Or is it? What travels with a report, an Excel file and a data lake?

## Sources

- PostgreSQL Anonymizer: Static masking: https://postgresql-anonymizer.readthedocs.io/en/stable/static_masking/
- PostgreSQL Anonymizer: Masking functions, pseudonyms and hashes: https://postgresql-anonymizer.readthedocs.io/en/stable/masking_functions/
- PostgreSQL Anonymizer: Anonymous dumps: https://postgresql-anonymizer.readthedocs.io/en/stable/anonymous_dumps/
- PostgreSQL: pgcrypto, HMAC: https://www.postgresql.org/docs/current/pgcrypto.html
- PostgreSQL: Random functions and setseed: https://www.postgresql.org/docs/current/functions-math.html
- PostgreSQL: pg_dump: https://www.postgresql.org/docs/current/app-pgdump.html
- Microsoft Learn: Copy a database in Azure SQL: https://learn.microsoft.com/en-us/azure/azure-sql/database/database-copy
- Microsoft Learn: Dynamic data masking, copies and exports: https://learn.microsoft.com/en-us/sql/relational-databases/security/dynamic-data-masking
- GDPR, Article 4, definition of pseudonymisation: https://gdpr-info.eu/art-4-gdpr/
- GDPR, Recital 26, anonymous information: https://gdpr-info.eu/recitals/no-26/
- NIST SP 800-88 Rev. 2, Guidelines for Media Sanitization: https://csrc.nist.gov/pubs/sp/800/88/r2/final
- IANA: Reserved domains such as example.com: https://www.iana.org/domains/reserved
