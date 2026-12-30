---
title: Ch 4 · Nobody told Sonu
track: Who May See What, from Zero
date: 2026-12-30
summary: Learn what a page can give away without showing one closed row. Sonu gets an empty notebook and five days. He finds out two secrets, from an error message and from a sum, and he has to decide what to do with them. Every PostgreSQL query on the page ran on a real database.
---

Each row is closed, and each test is green. And still, somebody finds out two things that nobody has told him. After this page, you know where numbers, error messages, time and sums can give something away. You can close these holes, or decide on purpose to leave one open. And you know what to say when you've found something that wasn't meant for you.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a side channel is, with an example from your own app.
- Use codes that nobody can count, instead of numbers in a row.
- Write answers that don't say if something exists.
- Say when a sum gives away a single person, and why a rule for small groups isn't enough.
- Find the functions, views and roles that walk around a policy.
- Make a policy fast, with an index and a simple rule.
- Report a hole without telling what you saw behind it.

## In short

In the last two chapters, you closed the rows. But a program says more than its rows. It gives out numbers, it says "sorry, that's taken", it's quick or slow, and it shows totals. All of this comes from the closed rows, too. If you put it together, you can learn something without ever seeing a row. That's called a **side channel**. (For sums, some people also say *inference*. The danger is the same.)

There are four of them on this page:

1. **Numbers** in a row tell how many others there were.
2. **Error messages** tell that something exists.
3. **Time** tells which way the program went.
4. **Sums** tell something about one person, if you know the rest.

You can't close them all, and you don't have to. A cinema has to say that a seat is taken. But you should know what your page tells, and you should have decided it yourself.

## Words you need

| Word | Simple meaning |
|---|---|
| Side channel | A way to learn something about closed rows without seeing them |
| Sequence | The counter in the database that gives out numbers: 1, 2, 3 |
| UUID | A very long code that a computer makes. The random kind can't be guessed |
| Unique constraint | The rule that a value may only be there once |
| Aggregate | One number made from many rows, for example a sum or an average |
| `SECURITY DEFINER` | A function that runs with the rights of its owner, and not with yours |
| `security_invoker` | A setting for a view: use the rights of the person who asks |
| Leakproof | A function that PostgreSQL trusts not to give anything away |
| Index | A sorted list that helps the database to find rows quickly |

## Monday, 18:30: an empty notebook

Since Sunday, everybody in the kitchen has been asking Sonu how he knew about letter number 4. He enjoys it very much. He has told it six times, and each time it gets a little longer.

On Monday, Shweta puts an empty notebook in front of him.

> **Shweta:** "You've got until Friday. Find out what Raju's page tells you, although it doesn't show it."
>
> **Sonu:** "I may break in?"
>
> **Shweta:** "No. You may look. That's harder."

Raju isn't sure if he likes this. But he says yes, and Sunita says yes, too. That's important. If you test a page that belongs to somebody else, you need their yes first. Then Shweta writes four rules on the first page:

1. *Only with your own sign-in.*
2. *Only on this page. Nothing gets broken, and nothing gets changed for others.*
3. *Write down where the hole is. Don't write down what's behind it.*
4. *If you learn something private, stop. Then talk to the person it belongs to.*

In a company, you get the yes in writing, with the name of the system and the days. And if you see something private there, you tell the person who's responsible for data protection. They decide who talks to whom.

> **Geeta:** "Sonu? Of all people?" She laughs. "He told me about my own birthday cake. Two days before."

Sonu writes his name on the notebook. On the way out, he writes down some numbers from the page. They look boring. But the notebook is so empty, and he wants to fill at least one page.

## A number that counts

The first hole is the one from Sunday. Each new letter gets the next number. Sonu has the numbers 3 and 5, so there's a number 4.

It isn't quite certain. Raju was right about that. Here, a letter is written, and then it's taken back:

```sql
BEGIN;
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '3', true);
INSERT INTO letters (body) VALUES ('Only a test') RETURNING id;
ROLLBACK;
```

In Raju's database, it says `6`. (In yours, it can be another number.) The letter is gone, but the next one gets the number after that. The counter doesn't go back. It's called a **sequence**, and it only makes sure that no number comes twice. So a gap can be a letter from somebody else, or a letter that failed.

For nine people, that's a small thing. But think of a shop. You order something on Monday, and your order has the number 20,410. On Tuesday, you order again: 20,460. Now you know roughly how many orders the shop gets in a day. Its owner has never told anybody.

There's a second problem. Whoever has number 5 also knows that there's a 4 and a 6, and can try them out. The policy stops that. But if it's missing one day, the whole list is easy to walk through.

So the outside gets a code that nobody can count:

```sql
ALTER TABLE letters
  ADD COLUMN code    uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  ADD COLUMN sent_at timestamptz NOT NULL        DEFAULT now();

REVOKE SELECT, INSERT ON letters FROM house_page;
GRANT SELECT (code, body, sent_at) ON letters TO house_page;
GRANT INSERT (body)                ON letters TO house_page;
```

- **`gen_random_uuid()`** makes a random code, such as `7cd89098-8ffe-4a29-8c29-0a63919b4dc6`. It has nothing to do with the code before it.
- **`sent_at`** is for sorting, because random codes have no order. The old letters all get the time of today. Raju corrects them by hand.
- **The two `GRANT` lines** name the columns. The page can't read `id` any more, so it can't show it by mistake. The number stays inside, where it's practical for the database.
- **`UNIQUE`** makes sure that each code is there only once, and it gives the table an index for it.

On a big table, the first command writes every row again, and nobody can use the table during that time. So do it at a quiet hour. And the program has to change on the same day: `SELECT code, body` and `RETURNING code`. If it still asks for `id`, a red message comes.

Now the page says: *Thank you, your letter has arrived.* Sonu writes a letter to try it, and he looks at the long code in the address.

> **Sonu:** "I can't see anything in that."
>
> **Raju:** "Exactly!"

> **Watch out!** Some codes look random, but they aren't. A UUID of version 7 begins with the time at which it was made. That's good for the speed of a big table. But whoever sees the code can also read the time from it. In SQL Server, `NEWSEQUENTIALID()` gives codes in a row, and Microsoft advises against it if privacy matters.

And a code isn't a lock. It can be in an email, in a log, or in somebody's browser. The policy must still check whose letter it is. The code only makes sure that nobody can count or guess.

> **Rule:** Inside, count as you like. What goes outside mustn't tell how many there are.

## Tuesday, 19:00: an evening that's taken

At the weekend, Raju added something new. You can book the yard for an evening, and you can only see your own bookings:

```sql
CREATE TABLE yard_evenings (
  evening     date PRIMARY KEY,
  resident_id int  NOT NULL DEFAULT app_resident() REFERENCES residents,
  plan        text NOT NULL
);

ALTER TABLE yard_evenings ENABLE ROW LEVEL SECURITY;

CREATE POLICY page_own_evenings ON yard_evenings
  TO house_page
  USING (resident_id = app_resident());

GRANT SELECT, INSERT ON yard_evenings TO house_page;
```

`PRIMARY KEY` means that each evening can only be there once. Two parties in one yard don't work.

Sonu wants to organise a race for Moti. Moti is the goat from across the road. She'll be the only one who runs, so she'll win. He looks for a Friday, and he takes the ninth of October. His list is empty, so the evening must be free.

(If you're typing along, somebody must have booked first. Do this as the owner, and don't tell Sonu:)

```sql
INSERT INTO yard_evenings (evening, resident_id, plan)
  VALUES ('2026-10-09', 8, 'A secret');
```

And this is what Sonu's page does:

```sql
BEGIN;
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '3', true);
SELECT count(*) FROM yard_evenings;
INSERT INTO yard_evenings (evening, plan)
  VALUES ('2026-10-09', 'A race for Moti');
COMMIT;
```

The count says `0`. And then:

`ERROR: duplicate key value violates unique constraint "yard_evenings_pkey"`

Raju's page shows this message as it is, in red. Sonu reads it twice. He has seen zero rows. But there **is** one.

The rule "only once" can't look at your rows alone. It must look at all of them, or it would be wrong. So it walks past the policy, and it does that on purpose. PostgreSQL is careful here. It normally adds the value to the message, but on a table with row security, it leaves that out. Still, the message itself says enough.

`REFERENCES` walks past the policy, too. Imagine a table in which you may write the number of somebody else. A number that exists is accepted, even if you can't see this person. A number that doesn't exist brings an error. So you could try out who exists. In our table, the policy stops both cases before that.

*Somebody has booked the yard on the ninth of October.* Who has something to do on the ninth of October?

Then he remembers. The list on the fridge. Asha, *9 Oct*.

He jumps up. There's a party for Asha! A secret one! He's already at the door, and he's taking a deep breath, when he hears the voices from the kitchen. Geeta is there, and Lata. They're talking very quietly. When he comes in, they stop.

> **Lata:** "Hello, Sonu! We're talking about the weather."

They all know it. All of them, except Asha. And except him.

It takes a moment before he understands why. He sits down on the stairs, and he opens the notebook. He writes: *Booking the yard. The red message says that something is there.* Below it, he writes a second line, and he shuts the notebook quickly.

## Which answer is the right one?

Raju wants to repair it so that the page says nothing at all. But that doesn't work here:

> **Shweta:** "And when two people want the same evening?"
>
> **Raju:** "Then the second one has to know that it's taken."

So the page **must** tell it. This is a hole that you leave open, because the work needs it. But it should only say what the work needs: *taken*. It shouldn't say who, or what for, and it shouldn't show the red text of the database:

```sql
BEGIN;
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '3', true);
INSERT INTO yard_evenings (evening, plan)
  VALUES ('2026-10-09', 'A race for Moti')
  ON CONFLICT DO NOTHING
  RETURNING evening;
COMMIT;
```

There's no error now, only zero rows. If a row comes back, the evening is yours. If nothing comes back, the page says: *This evening is already taken.*

And if even *taken* is too much? Then the page can't help. Don't put the secret into it. Ask Sunita to keep the evening free, without the page.

In other places, nobody needs the answer. Then don't give it:

| The question | It tells something | It doesn't tell anything |
|---|---|---|
| Open the letter of somebody else | *You may not read this letter* | *There's no such letter*, exactly as for a code that doesn't exist |
| Book an evening | *Duplicate key*, or the name of the other person | *This evening is already taken* |
| Something broke | The text of the database, with names of tables | *That didn't work. Number 7F2A.* The real text is in the log |

The first line is an old question for web pages: 403 or 404? The first one means *forbidden*, and the second one *not found*. If you say 403 for a letter that exists, and 404 for one that doesn't, you've answered a question that nobody should have asked. Say 404 for both.

> **What decides it?** Ask: "Does this person need the answer to do their work?" If yes, give the shortest one that helps. If no, let both cases look the same.

## Wednesday, 18:10: two seconds

On Wednesday, Sonu sits at Gopal's tea stall. He isn't signed in. He looks at the first page, the one where you type your telephone number and get a code.

> **Sonu:** "Gopal, may I type in your number?"
>
> **Gopal:** "Of course. Do I get a room then?"

*This number doesn't live here.* Then Sonu types his own. *Your code is on its way.*

He looks at the two answers for a long time. Then he thinks of Usha's mother, in the rain. And he thinks of the paper beside Pankaj's telephone: *I can't say who lives here.* Pankaj doesn't say it any more. But the page says it to everybody who can type.

He calls Raju, and Raju repairs it in five minutes. Now the page always says the same: *If this number lives with us, a code is on its way.*

> **Raju:** "Finished!"

Sonu types Gopal's number. The answer is there at once. He types his own. One, two. Then it's there.

> **Sonu:** "Do it again, but look at the clock."

This is the program:

```python
def ask_for_code(phone):
    resident = find_resident(phone)
    if resident:
        send_code(resident)      # takes about two seconds
    return "If this number lives with us, a code is on its way."
```

The words are the same, but the way isn't. For a resident, the program sends a message first, and that takes two seconds. For Gopal, it has nothing to do. So you don't have to read the answer. You only have to wait for it.

The repair is to go the same way for everybody:

```python
def ask_for_code(phone):
    jobs.put(phone)              # the same work for each number
    return "If this number lives with us, a code is on its way."

def worker():
    while True:
        resident = find_resident(jobs.get())
        if resident:
            send_code(resident)
```

- The page only puts the number into a queue, and it answers at once. It doesn't know itself if the person lives here.
- A second part of the program works through the queue. It looks for the person, and it sends the code. Nobody is waiting in front of it with a clock.

Three things are missing in this short program, and a real one needs them:

- **A limit.** Count the tries for each telephone number and for each sender. Otherwise, a program could try thousands of numbers, and Lata would get a hundred messages at night. Say the same sentence when the limit is reached, or the limit tells something, too.
- **A strong worker.** It catches errors and writes them into the log. And the queue is kept outside the program, so that no job is lost after a restart.
- **The next page.** There, you type in the code. It must also say the same for everybody: *This code isn't right.*

The same thing goes for each sign-in, for *I've forgotten my password*, and for a new account. If the page says *this email address is already in use*, it has just told a stranger that you're a customer. It's better to write it into an email to this address.

> **Rule:** The same words aren't enough. The way must be the same, too.

## Thursday, 18:00: three thousand rupees

It's the first of October. At the bottom of the page, there's a small table that Raju is proud of. It's called *Our houses in numbers*. No name is in it.

Sonu looks at it, and he turns back to the first page of his notebook. There are the boring numbers from Monday:

| House | Residents | Rent on Monday | Rent today |
|---|---|---|---|
| Mango | 2 | 12,000 | 12,000 |
| Neem | 4 | 21,000 | 21,000 |
| Peepal | 3 | 18,000 | 15,000 |

Everybody pays 6,000 rupees. Radha pays half, and since the list on the fridge, all of them know it. So Neem is right. And Peepal was right on Monday, three times 6,000. But today, 3,000 rupees are missing there.

Since today, somebody in Peepal pays half.

He doesn't want to go on thinking, but his head does it alone. Three people live there. Babu paid his 6,000 rupees this morning, and he told the whole kitchen about it. Usha's mother pays her rent, and she says so to everybody at the gate. So it's Asha.

He sits very still.

Asha, who sews in the tailor's shop. Asha, who goes out each morning at half past eight with her old brown bag. This morning, too. He held the door for her.

Nobody has told him anything. He has only subtracted.

Sonu takes his pencil. He writes: *Our houses in numbers. Sums of small groups.* Then he writes a second line below it, as on Tuesday. He gets up and goes to Raju.

> **Sonu:** "The table with the houses has to go. Now, please."
>
> **Raju:** "But there's no name in it! It's only sums!"
>
> **Sonu:** "Yes."
>
> **Raju:** "And what can you see in it?"
>
> **Sonu:** "I can't say."

Raju looks at him. Sonu isn't grinning. Raju has never seen that before. He opens his computer without another word, and he takes the table off the page.

## Why the lock didn't help

Later in the evening, Raju wants to understand it. The policy on `agreements` is right. For Sonu, the page sees one row there, his own. So how could it add up nine?

He had needed a way around the lock, for the sums. And he had built one. (If you're typing along, first give Asha her new rent, as Sunita did on Thursday morning: `UPDATE agreements SET rent = 3000 WHERE resident_id = 5;`)

```sql
CREATE FUNCTION house_numbers()
RETURNS TABLE (house text, residents bigint, rent bigint)
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT r.house, count(*), sum(a.rent)
  FROM residents r
  JOIN agreements a ON a.resident_id = r.id
  GROUP BY r.house
  ORDER BY r.house
$$;
```

The important words are **`SECURITY DEFINER`**. Normally, a function runs with the rights of the person who calls it. This one runs with the rights of its **owner**. The owner is the administrator's account, it owns the tables, too, and policies aren't for owners. So inside this function, all rows are open.

That isn't forbidden, and sometimes you need it. It's a small window in a thick wall. But the wall doesn't look after the window any more. Only the function decides what goes out.

One more thing surprises Raju. In PostgreSQL, everybody may call a new function until you take that right away. Even Gopal's screen could have done it. So for each function of this kind, write two more lines:

```sql
REVOKE EXECUTE ON FUNCTION house_numbers() FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION house_numbers() TO house_page;
```

Put them into the same transaction as `CREATE FUNCTION`. Then the function is never open to everybody, not even for a second.

And the line `SET search_path` belongs to it, too. It says in which schemas the function looks for its tables. Without it, somebody could put a table with the same name in front of it.

## How big must a group be?

> **Raju:** "Then I only show groups that are big enough. At least five people."

That's a common rule, and it's easy to write. You add one line after `GROUP BY`:

```sql
SELECT r.house, count(*), sum(a.rent)
FROM residents r
JOIN agreements a ON a.resident_id = r.id
GROUP BY r.house
HAVING count(*) >= 5;
```

Neem has four people, Peepal three, and Mango two. So the answer has zero rows. For Chaabi Ghar, the table is empty.

> **Raju:** "And if I only show one number, for all nine?"

Shweta takes a sheet of paper. She writes two sums, with the numbers from Monday. Both groups are big enough:

| Question | People | Rent |
|---|---|---|
| All residents | 9 | 51,000 |
| All residents who don't live in Peepal | 6 | 33,000 |

Then she draws a line below it and subtracts. 51,000 minus 33,000 is 18,000. That's Peepal again, with its three people. Nobody had shown it.

It also works with time. Imagine that somebody moves out. The sum of this month is smaller than the sum of last month, and the difference is exactly their rent.

So a smallest group is a good start, but it doesn't help alone. These things belong to it:

- **Fixed questions.** If people can choose the filter themselves, they can subtract. A fixed report once a year is much safer than a free search.
- **Look at the total beside it.** If only one group is hidden, everybody can calculate it from the total. So hide a second group as well, and together, the hidden ones must be big enough. Or leave out the total.
- **Not too fresh.** If the number changes on the day on which one person changes something, it tells you who it was.
- **Less exact.** Rounded to ten thousand, 51,000 and 49,000 both say 50,000. But if you look often enough, you can still see when it jumps.
- **One question first.** Who needs this number, and for what?

Raju thinks about the last one for quite a while.

> **Raju:** "Nobody. I built it because it was easy."

So it doesn't come back. And he removes the window from the wall as well:

```sql
DROP FUNCTION house_numbers();
```

> **Rule:** A sum isn't anonymous because there's no name in it. Think of the person who already knows all the others.

## Friday, 9:30: the brown bag

On Friday, there are no lectures. It's the second of October, Gandhi's birthday, and nearly everything is closed. Sonu goes to Gopal's stall, because he wants to think about rule number 4. *Talk to the person it belongs to.*

He doesn't have to look for her. Behind the stall, there's a small table that he has never noticed. Asha is sitting there, with the brown bag on her knees. She went out at half past eight, as always. But nobody works today.

They see each other at the same moment.

> **Asha:** "I forgot that it's a holiday," she says quietly.

Sonu sits down. He had a clever sentence, but it's gone.

> **Sonu:** "Asha, I know something about you, and you didn't tell me. I'm sorry. The page showed a sum. Since yesterday, it's smaller, and I subtracted." He's talking too fast. "It's off the page now. I haven't told anybody. Only that there was a hole. Not what I saw."

Asha looks into her tea.

> **Asha:** "Does your sum also say why?"
>
> **Sonu:** "No."

For a while, she only turns her glass.

> **Asha:** "The tailor has closed his shop. Wednesday was the last day. He cried more than I did." She opens the bag. There's a book in it, and an apple. "I don't want everybody to be careful with me. You remember how it was with Radha. So I go out at half past eight, and I come back at six. Gopal has put this table here for me. He didn't ask why."
>
> **Sonu:** "And nobody knows?"
>
> **Asha:** "Only Sunita, because of the rent." She closes the bag. "It's only been two days. I'm on page ninety. I'll tell them. But I want to do it myself, and not today."

Sonu nods. *Next Friday*, he thinks. *The yard.* He opens his mouth, and he shuts it again. He presses his lips together.

> **Asha:** "Have you got a toothache?"
>
> **Sonu:** "Yes."

## Who can walk around the lock?

On Friday evening, Raju asks himself how many more windows he has built. One of them is from last Saturday. It shows who's having lunch today:

```sql
CREATE VIEW todays_table AS
  SELECT r.name, r.house
  FROM lunches l
  JOIN residents r ON r.id = l.resident_id
  WHERE l.day = '2026-09-23';

GRANT SELECT ON todays_table TO house_page;
```

(The day is written into it here, so that everybody gets the same result. Take a day that's in your own table. Raju's view says `current_date`.)

He wouldn't have thought of it. So he doesn't try to remember. He asks the database. This question needs three parts:

```sql
SELECT 'role' AS what, rolname::text AS name
FROM pg_roles
WHERE (rolsuper OR rolbypassrls) AND rolname !~ '^pg_'

UNION ALL
SELECT 'function', p.proname::text
FROM pg_proc p
WHERE p.prosecdef
  AND p.pronamespace = 'public'::regnamespace

UNION ALL
SELECT 'view', c.relname::text
FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace
  AND (c.relkind = 'm'
       OR (c.relkind = 'v' AND NOT coalesce(
             c.reloptions::text ILIKE '%security_invoker=true%', false)))
ORDER BY 1, 2;
```

These are the ways that it looks for:

- **Roles** for which policies don't count: superusers, and roles with `BYPASSRLS`. The owner of a table comes on top of that, and so does everybody who has the role of the owner. You find the owners with `SELECT tablename, tableowner FROM pg_tables`.
- **Functions** that run with the rights of their owner.
- **Views** that do the same. In PostgreSQL, that's the normal case for a view. And a **materialized view** is a copy of the rows, and no policy is on it.

It only looks into the schema `public`. If you use others, add them.

Three lines come back. The first two are roles: `night_copy` from chapter 2, which copies the residents at night, and the administrator's account. Both have a reason. The third one is the view from Saturday.

If the page asks this view for Sonu, seven names come back. They're from all three houses. The view was made by the owner, so it looks with the owner's eyes. This line changes it:

```sql
ALTER VIEW todays_table SET (security_invoker = true);
```

Now the view looks with the eyes of the one who asks, and Sonu only sees himself. This setting has existed since PostgreSQL 15.

> **Raju:** "But then nobody sees who's at lunch!"
>
> **Shweta:** "Then ask them if they want to be seen."

That's the point. The seven names weren't a mistake of the database. Nobody had decided if they should be visible. At breakfast on Saturday, Raju asks all nine. They all say yes, also Babu, who doesn't even have lunch. So he opens the view again, on purpose, and only with the names:

```sql
ALTER VIEW todays_table RESET (security_invoker);
```

In Raju's list, it says beside it: *all nine asked, 3 October*.

> **Rule:** A way around the lock may exist. But it has a name, a reason, and somebody who said yes.

## Clever questions

People who may write their own SQL can also ask in a clever way. This question doesn't ask for the rent. It only does a calculation with it:

```sql
BEGIN;
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '3', true);
SELECT count(*) FROM agreements WHERE 1 / (rent - 3000) >= 0;
ROLLBACK;
```

If somebody has a rent of 3,000, it divides by zero, and that gives an error. Two people pay 3,000 now. So does the error come?

It doesn't. The answer is `1`, and that's Sonu's own row. If the owner asks the same thing, without a policy, it says `division by zero`. So for Sonu, PostgreSQL first asks the policy, and only then does it calculate. It only makes an exception for functions that it knows can't give anything away. They're called **leakproof**. A simple *equals* for numbers is one of them. A division isn't, because it can bring an error.

Don't mark your own functions as leakproof because somebody on the internet says that it makes a query faster. You'd be giving a promise that the database can't check. That's why only superusers may do it.

Azure SQL and SQL Server are different here. Microsoft itself warns about such questions in the documentation. An error from a division can give something away there, in spite of a security policy. So if people may write free SQL there, row security alone isn't enough for private values. Give them a view or a procedure with fixed questions, or a copy without the private column.

This care has a price. If a search uses a function that isn't leakproof, PostgreSQL can't take the index for it first. `LIKE` is such a case. So a text search can get slower after you turn on row security.

And some things always remain. PostgreSQL's documentation says it openly, too: whoever can write queries can measure the time, or look at the plan that the database makes. Both depend on rows that they can't see. If even that is too much, these people shouldn't get any access to the data at all.

## Tuesday, 6 October: not the bag

On Tuesday evening, Pankaj calls Sonu down to the cellar. It's warm there, and the washing machine is running, so that nobody can hear them. Pankaj has brought all the residents together. Only Asha is missing. Sunita is still in the office, and Kavya has been on holiday since Thursday.

> **Geeta:** "Sonu, there's something that we have to tell you. On Friday, there's a party for Asha. It's a secret." She waits for the scream.
>
> **Sonu:** "Oh."
>
> **Geeta:** "We're only telling you now, because ..."
>
> **Sonu:** "Because I'm Sonu. I know."

Each resident gives 200 rupees. With Sonu, that makes eight people and 1,600 rupees. And Pankaj has already found the present. He shows them the picture on his telephone. It's a leather bag, dark green and very beautiful.

> **Pankaj:** "For work! Her old one is falling apart. She carries it every morning."

They all think that it's perfect. Sonu looks at the picture, and he feels hot.

> **Sonu:** "Not the bag."
>
> **Raju:** "Why not?"
>
> **Sonu:** "I can't say."

Babu laughs. Lata wants to know if the colour is wrong. They all talk at the same time, and Sonu shakes his head again and again. His ears are red.

Only Pankaj has gone quiet. He looks at Sonu. *I can't say.* He knows this sentence. It's hanging beside his telephone, in his own handwriting. He puts his telephone into his pocket, with the green bag.

> **Pankaj:** "Then it's not the bag," he says. "What else is there?"

And nobody asks any more.

Behind the washing machine stands something heavy, under a blanket. It has been there for as long as anyone can remember. Sonu lifts a corner of the blanket.

> **Sonu:** "The belt is torn. Otherwise, it's fine, I think. It belonged to Sunita's mother. So we have to ask her."

It's a sewing machine. Lata runs up to the office. Two minutes later, she's back, and she's out of breath.

> **Lata:** "She said yes. And then she looked out of the window for a long time."

## What does the lock cost?

By Wednesday, there's only one thing left on Raju's list. He has written it himself: *Is it getting slow?* Each query now also asks the policy. With nine letters, nobody notices. So he makes a test table with 500,000 invented letters from 5,000 invented people. He asks for the letters of one of them, and he measures it three times:

| The table | Time |
|---|---|
| The policy as it is, without an index | about 90 ms |
| The number is only read once, without an index | about 23 ms |
| With an index on `resident_id` | less than 1 ms |

(I measured this with PostgreSQL in a browser, each query four times, and took the best. On your computer, the numbers are different. The order should be the same.)

What happens there? Without an index, the database has to pick up all 500,000 letters and ask for each one: is this yours? For 100 letters, it says yes. With an index, it goes straight to these 100:

```sql
CREATE INDEX letters_by_resident ON letters (resident_id);
```

(On a big table that's in use, write `CREATE INDEX CONCURRENTLY`. It takes longer, but people can go on writing in the meantime.)

That's the most important line on this page for speed. **The column that the policy asks for needs an index.**

And the second line of the table? Normally, PostgreSQL reads the number again for each row. If you put it into a small `SELECT` of its own, it reads it once and remembers it:

```sql
ALTER POLICY page_own_letters ON letters
  USING (resident_id = (SELECT app_resident()));
```

This only works if the value is the same for all rows, and it is here. It helps the most when a function is slow, for example because it looks into another table.

You can look at what the database does with `EXPLAIN ANALYZE` in front of the query. Do it with the role of the app, and with a number. As the owner, you'd measure a table without a lock. If you see `Seq Scan` and a big number behind `Rows Removed by Filter`, an index is probably missing. And look at this number once more: it has just told you how many letters the others have. So such a plan isn't for users, either.

By the way, that's also good against holes. If a page gets slower when **others** write more letters, it tells something about the others. With the index, it hardly depends on them any more.

On the same evening, Raju does one more small thing. From now on, the birthday post also writes on Gopal's screen. It takes him five minutes, and he doesn't put it on any list.

## The same holes in Azure SQL

Most of it is the same, only the words are different:

| Hole | PostgreSQL | Azure SQL, SQL Server |
|---|---|---|
| Numbers in a row | `IDENTITY`, also with gaps | `IDENTITY`, also with gaps |
| Random code | `gen_random_uuid()` | `NEWID()`. Not `NEWSEQUENTIALID()` |
| Duplicate key | The value isn't in the message if the table has row security | The message normally shows the value of the key. Catch it with `TRY ... CATCH` |
| Views and procedures | The owner's eyes, unless you say `security_invoker` | The policy is asked there, too. But with `EXECUTE AS`, it sees another user |
| Errors from a calculation | The policy comes first | They can give something away |
| Numbers about the table | `pg_stats` hides values that you may not see. But `pg_class` tells everybody who can write SQL roughly how many rows there are | `DBCC SHOW_STATISTICS` is only for owners and administrators if there's a policy |

The line about views is good news. In SQL Server, the policy hangs on the table and asks each time: who's there? Whoever looks through a view is still the same person. If a procedure says `EXECUTE AS OWNER`, somebody else is there. The number in `SESSION_CONTEXT` stays the same. But our rule from chapter 3 also asks for the name `house_page`, and that's different now. So this procedure would see nothing.

I checked these lines with Microsoft's documentation in December 2026. I haven't run them in Azure. I haven't run the two Python programs for the sign-in, either. I ran all the PostgreSQL commands.

## What may be told?

You can't close all the holes. So make a list, as Raju does now. In it, there's one line for each thing that the page tells without showing it:

| What the page tells | Who needs it? | Decision |
|---|---|---|
| How many letters there are | nobody | closed: random code |
| That an evening is taken | everybody who books | stays open, without a name |
| That a telephone number lives here | nobody | closed: same words, same way |
| The rent of each house | nobody | removed |
| Who's having lunch today | all nine, and they said yes | stays open, only names |

```mermaid
flowchart TD
  A["The page tells something"] --> B["Does somebody need it for their work?"]
  B -->|"No"| C["Remove it"]
  B -->|"Yes"| D["Is it about one person?"]
  D -->|"No"| E["Give the shortest answer"]
  D -->|"Yes"| F["Ask this person first"]
```

Start at the top, with one thing that your page tells. The most common way out is the one on the left. Most holes don't need a clever repair. They need somebody who says that nobody wants this number.

> **What decides it?** How bad is it if the wrong person knows it? A taken evening is a small thing. The question if somebody is a patient, is looking for a new job or can't pay the rent isn't. For the big things, also close the small holes.

## Friday, 9 October: lanterns

At half past seven, it's dark. Shyam has carried chairs for an hour. Lata has climbed into the mango tree with a string of paper lanterns, although everybody told her not to.

At twenty to eight, Asha comes through the gate, with the brown bag. Usha had asked her to fetch a parcel at the other end of the city. There was no parcel.

They sing much too loudly. Moti eats a lantern. Asha laughs, and she holds her hands in front of her face. Then Pankaj pulls the blanket away.

The sewing machine is black, with small golden flowers. It has a new belt, and somebody has polished it until it shines. Beside it, there's a key.

> **Sunita:** "The fifth room in Neem House is still empty. There's good light in the afternoon. You asked about it once."

Asha doesn't say anything. She puts her hand on the wheel and turns it a little. Then she looks up, and she looks for Sonu.

He shakes his head. *It wasn't me.*

It gets quiet in the yard. She could just say thank you now. It would be enough.

> **Asha:** "I've got no work," she says. "Since the first of October. The tailor has closed. I've been sitting behind Gopal's stall every day, reading a book." She swallows. "I'm on page four hundred."

Nobody knows where to look. For a moment, it's just as quiet as it was that evening in the kitchen, with the list on the fridge.

Radha stands up. She takes the wet dish towel from the washing bowl, and she throws it across the whole yard.

> **Radha:** "Then you've got time. It's your turn."

It hits Asha on the shoulder. She stares at the towel. And then she laughs so much that she has to sit down.

Babu has already disappeared. He comes back with a pair of trousers that have a hole in the knee.

Later, Shweta sits down beside Sonu, and she holds out her hand for the notebook. She reads it slowly. There are four holes, and each one is described clearly. In two places, there's a second line, always the same one: *Here I know something. I'm not writing it down.* The first one is from Tuesday, 29 September.

> **Geeta:** "What did you know on the 29th of September?"

Sonu points up, to the lanterns.

It takes a moment.

> **Geeta:** "You've known it for ten days? And you didn't say **anything**?"
>
> **Sonu:** "Nobody told me. So who should I have told that I knew it?"

Shweta gives the notebook back. Then she puts her hand into her bag, takes out the small open padlock, and lays it on top.

> **Shweta:** "It's yours."

He turns it over in his hand for a while. Then he presses it shut.

*Click.*

At the same moment, Asha's telephone rings. She doesn't know the number.

> **A voice:** "Happy birthday, Asha! And all the best in Peepal House, room 1! It's me!"
>
> **Asha:** "Who's *me*?"
>
> **The voice:** "The driver of the milk van! Your number was on Gopal's screen, at five this morning!"

Asha looks at Gopal. Gopal had seen it at six, and he had pulled out the plug at once. Now he looks at Raju. The birthday post had only one job: a name and a birthday. It had read the right row.

It had only read all of it.

## Production checklist

Before you say "nobody can see the others", go through this list:

- [ ] Numbers in a row don't leave the database. Outside, there are random codes.
- [ ] The policy checks each code, too. A code isn't a lock.
- [ ] No text of a database error is shown to users. They get a short sentence and a number for the log.
- [ ] *Not yours* and *doesn't exist* look the same, in words, in status and in time.
- [ ] The sign-in says the same for each telephone number and each email address, and it limits the tries.
- [ ] Each sum has somebody who needs it. Small groups aren't shown, and people can't choose the filter freely.
- [ ] There's a list of all roles, functions and views that walk around the policies, with a reason for each one.
- [ ] `EXECUTE` on functions with `SECURITY DEFINER` was taken away from `PUBLIC`, and `search_path` is set.
- [ ] The column that a policy asks for has an index. It was measured with the role of the app.
- [ ] If somebody finds a hole, they know whom to tell, and that they don't have to say what they saw.

## Interview corner

**"Row-level security is on. Can a user still learn something about rows that they can't see?"**

A weak answer: "No, the rows are filtered."

A strong answer: "Yes, through side channels. A unique constraint must look at all rows, so a duplicate key error says that something exists. Numbers in a row tell how many there are. Sums can give away one person, and time can tell which way the program went. I use random IDs outside, I show my own short messages, and I give the same answer for *not yours* and *not found*. I also check functions with `SECURITY DEFINER` and views, because they can walk past the policy."

**"Marketing wants a report with averages for each team. No names. Is that anonymous?"**

"Not by itself. In a team of two, each one can calculate the other's value. A smallest group helps, but two big groups can differ by only one person. So I'd ask first what they need it for. Then I'd give them a fixed report with bigger groups, and not a free filter. And I'd be careful with numbers that change on the day when one person joins or leaves."

**"After you turned on row-level security, a page got slow. What do you do?"**

"I look at the plan with `EXPLAIN ANALYZE`, as the role of the app and not as the owner. Often there's no index on the column in the policy, so the database reads the whole table. Then I look at the policy itself. Maybe it calls a function for each row, but the value is always the same. Then I put it into a `SELECT`, so that it's read only once. I wouldn't turn off the policy, and I wouldn't mark functions as leakproof just for speed."

## Check your understanding

Think about your own answer first. Then open the box.

1. A web shop uses random codes in its addresses. A colleague says: "Then we don't need the policy any more. Nobody can guess the code." What do you say?

<details><summary>Answer</summary>

We still need it. A code can be passed on, or it can be in an email or in a log. Then somebody has it without guessing. The code stops people from counting and trying. The policy checks if the order belongs to the person who's asking.

</details>

2. A page says *Wrong password* for some people, and *We don't know this email address* for others. What does it give away, and how do you repair it?

<details><summary>Answer</summary>

It says who has an account there. For some pages, that's already private. Say the same sentence in both cases, for example *Email address or password is wrong*. And do the same work in both cases, so that the time doesn't tell it, either. Limit the tries as well.

</details>

3. A report shows the average salary of a department with twelve people. In May, one person leaves. In June, the report comes again. What can a colleague calculate?

<details><summary>Answer</summary>

The salary of the one who left, if the others haven't changed. Twelve times the old average minus eleven times the new one is exactly this number. Both groups were big enough. So don't show such a number each month, or make it less exact, and ask first who needs it.

</details>

4. Raju writes a view for the page, and he tests it with his administrator's account. All rows are there. He tests it as `house_page`, and all rows are there, too. Is that good?

<details><summary>Answer</summary>

No. As `house_page`, he should only see the rows of one resident. The view looks with the rights of its owner, so it walks past the policies. With `security_invoker = true`, it uses the rights of the one who asks. If the view should show more, somebody has to decide that, and it belongs on the list.

</details>

## Key takeaways

- A closed row is silent. But numbers, errors, time and sums can still talk about it.
- Inside, count as you like. Outside, use codes that nobody can count.
- *Not yours* and *doesn't exist* get the same words, and they take the same time.
- A sum without names can still be about one person. Think of somebody who knows all the others.
- Functions with `SECURITY DEFINER`, views and special roles walk around the lock. Keep a list of them.
- Put an index on the column that the policy asks for.
- Test only with a yes. Report where the hole is, and not what's behind it.
- If you learn something about a person, this person should hear it. In a company, go to the one who's responsible for data protection first. And if somebody says *I can't say*, don't ask again.
- By Sunday evening, there were six pairs of trousers in the fifth room. There would have been seven, but Moti was quicker.

## Next steps

- **Practise it:** in the lab [The hotel that says too much](#labs/lab-ds-side-channels), you close five such holes.
- **Before this page:** [Ch 3 · Somebody else's sugar](#ds-one-login) explains how the page tells the database who's asking.
- **More about safe web pages:** [Web API security](#sec-owasp-web-api).
- **Next chapter:** [Ch 5 · Happy birthday from the milk van](#ds-columns). The birthday post may read all nine rows. But why does it also know the telephone number? Now it's about the columns.

## Sources

- PostgreSQL: Row security policies, with covert channels: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- PostgreSQL: Rules and privileges, with leakproof functions: https://www.postgresql.org/docs/current/rules-privileges.html
- PostgreSQL: CREATE FUNCTION, writing SECURITY DEFINER functions safely: https://www.postgresql.org/docs/current/sql-createfunction.html
- PostgreSQL: CREATE VIEW, security_invoker: https://www.postgresql.org/docs/current/sql-createview.html
- PostgreSQL: Sequence functions, why there are gaps: https://www.postgresql.org/docs/current/functions-sequence.html
- PostgreSQL: UUID functions: https://www.postgresql.org/docs/current/functions-uuid.html
- Microsoft Learn: Row-level security, side-channel attacks: https://learn.microsoft.com/en-us/sql/relational-databases/security/row-level-security
- Microsoft Learn: IDENTITY, gaps in the values: https://learn.microsoft.com/en-us/sql/t-sql/statements/create-table-transact-sql-identity-property
- Microsoft Learn: NEWSEQUENTIALID and privacy: https://learn.microsoft.com/en-us/sql/t-sql/functions/newsequentialid-transact-sql
- OWASP: Authentication, error messages and response time: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- OWASP: Insecure Direct Object Reference Prevention: https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html
