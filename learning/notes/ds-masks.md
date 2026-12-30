---
title: Ch 6 · How many times may I ask?
track: Who May See What, from Zero
date: 2026-12-30
summary: Learn what a mask really hides. A man on the telephone wants only two digits, and Raju has put stars in front of the others. Then somebody needs eight questions, somebody says a friendly no, and a list forgets a real number. Every PostgreSQL query on the page ran on a real database.
---

Stars look safe. You see them on receipts, in apps and on the screens of banks. But stars only change what somebody **sees**. They don't change what somebody can **find out**. After this page, you know what a mask is good for and what it can't do. You can count how many questions a secret survives. And you know the one question that comes before each mask: who needs this at all?

## Learning objectives

After reading this page, you'll be able to:

- Build a mask with a view, and choose which part of a value it shows.
- Say how many possible values are left behind the stars.
- Explain why a box that says yes or no gives away the whole value.
- Limit the number of questions, and name three weak places of such a limit.
- Say if a database puts the mask on before or after the question.
- Stop a form from writing stars over a real value.
- Use dynamic data masking in Azure SQL, and explain why it isn't a lock.

## In short

A **mask** shows a value with a part of it hidden: `**15` and not `4415`.

A mask helps against people who only walk past and look. It's weak against somebody who may ask questions. Three things decide how strong it is:

1. **What do people know already?** What everybody knows doesn't have to be hidden. The rest does.
2. **May they ask about the real value?** Each yes and each no takes away some of the secret.
3. **Who needs the value at all?** If nobody does, leave it out. Nothing is stronger than that.

## Words you need

| Word | Simple meaning |
|---|---|
| Mask | A part of the value is replaced, for example by stars |
| Dynamic mask | The table keeps the real value. The stars only come when somebody reads it |
| Static mask | A copy of the data in which the real values are gone |
| Inference | You find out something hidden by asking about it and thinking |
| Rate limit | Only so many questions in a certain time |
| `UNMASK` | The right in SQL Server and Azure SQL to see the real values |

## Friday, 18:00: fifteen or fifty?

The telephone in Pankaj's office is old and heavy, and the line is bad. A man says that he's Asha's uncle.

> **The man:** "I've only got one question. Her new number. Does it end with fifteen or with fifty?"

Pankaj looks at the screen beside the telephone. This screen is on all day, and everybody who walks through the office can read it: the parcel man, the goat, and everybody who's waiting for a key. That's why Raju has put stars on it this afternoon. There, he reads:

`Asha   Peepal   **15`

It's such a small question. The man already has the number, or nearly. He's friendly. And the answer is in front of Pankaj's eyes. He opens his mouth.

> **Pankaj:** "Fif…"

Then he sees the piece of paper beside the telephone, with the three lines from September. He closes his mouth again. He breathes in, and he reads them out, one after another. *I can't say who lives here. Please tell me your name, and wait at the gate. If I know the person, I'll pass it on.*

For a while, there's only the noise in the line. Then the man says something, a short sentence. Pankaj asks him to say it again. He writes it on a piece of paper, shakes his head, and puts the paper into the small pickle jar with his pencils. The man has hung up.

> **Pankaj:** "He got *fif*," he says, and he's a little pale.

*Fifteen* and *fifty* both begin like that. So the man still doesn't know which one it is. But that was luck. And he does know one thing more: Pankaj has her number in front of him.

Raju has heard all of it, and he's still proud of his stars. Under the list, there's a small box as well. It says if a number fits.

> **Raju:** "You can check it, but you can't see it! Isn't that perfect?"
>
> **Sonu:** "How many times may I ask?"
>
> **Raju:** "As often as you like! It only says yes or no."

Sonu writes that into his notebook. He's got time until tomorrow.

This is how Raju has built his stars. The screen has a role of its own now, `phone_desk`, and it reads a view:

```sql
CREATE ROLE phone_desk LOGIN;

CREATE VIEW desk_list WITH (security_barrier = true) AS
  SELECT name, house, '**' || right(phone, 2) AS phone
  FROM residents
  WHERE house IN ('Peepal', 'Mango');

GRANT SELECT ON desk_list TO phone_desk;
```

- `right(phone, 2)` takes the last two characters. `||` puts the two stars in front of them.
- Pankaj looks after Peepal and Mango, so only these five people are in the view. It uses its owner's rights. So it stands on Raju's list, like the others.
- The role has no right to the table. It gets the stars, and nothing behind them.

```sql
BEGIN;
SET LOCAL ROLE phone_desk;
SELECT * FROM desk_list ORDER BY name;
ROLLBACK;
```

Five lines come back, and Asha's says `**15`. That's called a **dynamic mask**. The real number is still in the table. The stars only come when this role reads it.

In the evening, they all sit in the fifth room, between skirts and curtains.

> **Raju:** "And what did he say at the end? You've written something down."
>
> **Pankaj:** "Nonsense." He turns to Asha. "Who is he? A brother of your father?"

Asha is sitting at the sewing machine, and she doesn't look up.

> **Asha:** "My father's an only child," she says. "And my mother has four sisters."

## What everybody knows already

The machine stops. Shweta goes to the window and closes it, although it's warm.

> **Shweta:** "What did the man need, to have the whole number?"
>
> **Raju:** "All of it! He only saw … he only had the end. And not even that."

Sonu is sitting on the floor with the goat. He counts something on his fingers.

> **Sonu:** "Mine is 4403. Yours is 4402. What do they all begin with?"

Raju looks at him. Then he types a question, and he already knows the answer while he's typing:

```sql
SELECT left(phone, 2) AS beginning, count(*)
FROM residents
GROUP BY beginning;
```

`44`, nine times. It's the same for the whole street. It's on the bakery's bag, on the sign of the bus company, and on Gopal's stall. Raju has hidden the only two digits that everybody knows. And he has shown the two that nobody knew.

> **Raju:** "I took it from the receipt of the supermarket," he says. "There, they always show the end."

On a receipt, that's right. The last four digits of a card help you to see *which* of your cards it was. There are twelve digits in front of them, and nobody knows all of these. Here, on a list with nine people and the same beginning, it's exactly the wrong way round.

So don't ask how many stars there are. Ask **how many values are left**:

| Mask | What people know already | How many numbers are left for a stranger? |
|---|---|---|
| `**15` | All begin with 44 | 1 |
| `44**` | All begin with 44 | 100 |
| `****` | All begin with 44 | 100 |

The last two lines are the same. `44**` looks as if it shows more, but it says nothing new.

> **Sonu:** "And if I live here? Then I know four or five numbers. They all begin with 440."

He's right again. For a stranger, a hundred numbers are left. For Sonu, it's more like ten. The same mask is strong for one reader and weak for another. Raju changes one line in his view:

```sql
CREATE OR REPLACE VIEW desk_list WITH (security_barrier = true) AS
  SELECT name, house, left(phone, 2) || '**' AS phone
  FROM residents
  WHERE house IN ('Peepal', 'Mango');
```

> **Rule:** The strength of a mask isn't in the stars. Count the values that are still possible for somebody who lives in the same street.

> **Pankaj:** "But now I can't check anything any more," he says. "If somebody has a number, and it's wrong by one digit?"
>
> **Raju:** "For that, there's the box!" His eyes begin to shine again.

## Saturday, 11:00: eight questions

*Does it fit?* That's what stands above the box. You choose a name, you type in a number, and the page says yes or no. It never shows the number. Often, a caller only knows a part of it, so the box also takes parts. The percent sign stands for *anything may follow*.

```sql
BEGIN;
CREATE FUNCTION phone_fits(who text, pattern text) RETURNS boolean
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM residents
    WHERE name = who AND phone LIKE pattern
      AND house IN ('Peepal', 'Mango')
  )
$$;

REVOKE EXECUTE ON FUNCTION phone_fits FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION phone_fits TO phone_desk;
COMMIT;
```

You know this form from chapter 4. The function works with the rights of its owner, so it can look at the real number. The role `phone_desk` can't. It only hears yes or no. The function doesn't know the list on the screen, so Raju has to write the two houses into it as well. Without them, the box would also answer for the others.

Sonu hasn't forgotten his question. But behind the box, there are real numbers of real people. So he needs a yes first, and he asks Babu. Babu's number has been on the bakery's order book for three years, and he doesn't mind.

Sonu sits down at the desk, with a samosa in one hand. He types with the other one. After four minutes, he turns the notebook round.

> **Sonu:** "4406."

Raju counts the lines in the notebook. There are eight.

| Question | Pattern | Answer |
|---|---|---|
| 1 | `440%` | yes |
| 2 | `4400` | no |
| 3 | `4401` | no |
| 4 | `4402` | no |
| 5 | `4403` | no |
| 6 | `4404` | no |
| 7 | `4405` | no |
| 8 | `4406` | yes |

There were 100 possible numbers, and he needed eight questions. How is that possible? Because he didn't ask for the whole number. He asked for one digit, and then for the next one. For each digit, there are only ten answers. So two digits need twenty questions at most, and not a hundred. With all four digits unknown, it would be forty at most, and not ten thousand.

If a box also answers *bigger* or *smaller*, it goes even faster. Then you always ask for the middle, and half of the numbers are gone each time. For 100 numbers, seven questions are enough. For a salary between zero and a million rupees, it's twenty.

This way of finding out has a name: **inference**. Nobody has broken anything. Nobody has seen a closed column. Sonu has only asked, and each answer was a small piece of the number.

And what if the box only takes whole numbers? Sonu would need up to a hundred questions. That sounds like a lot of work for one hand and a samosa. But he doesn't have to do it by hand:

```sql
BEGIN;
SET LOCAL ROLE phone_desk;
SELECT n FROM generate_series(4400, 4499) AS n
WHERE phone_fits('Babu', n::text);
ROLLBACK;
```

A hundred questions in one line. It takes less time than a bite. One line comes back: `4406`.

> **Rule:** A yes or a no about a secret is a piece of the secret. If somebody may ask as often as they like, you've given it to them. It only takes a little longer.

Raju doesn't say anything for a while. Then he takes the rest of the samosa.

## A friendly no

At noon, Geeta comes back from Gopal's stall with a bag of milk. She's very proud.

> **Geeta:** "He called again! The uncle who isn't one! At Gopal's this time. Gopal had his hands full, so I picked it up."

Asha puts the scissors down.

> **Asha:** "And?"
>
> **Geeta:** "He's a clever one! He asked: *It was fifty at the end, wasn't it?* And I said: *Fifty? No, no! And more I can't tell you.*" She puts the milk on the table. "I gave him nothing. Not one digit."

Sonu slowly holds up two fingers. Then he takes one of them down.

> **Sonu:** "It was fifteen or fifty."

Geeta looks at the finger that's still there. She sits down on the sack of rice.

> **Geeta:** "Oh."

It's the same as in the box. For the one who asks, *no* is as good as *yes* when only two things are left. On Friday, they were lucky, because Pankaj stopped after *fif*. And Geeta didn't do anything bad. She wanted to protect Asha, and she did what everybody does: she corrected something that was wrong.

That's an old trick, by the way, and also a very human reflex. People who won't answer a question will often correct a mistake. So the rule for the telephone isn't *don't tell the number*. It's: **don't say yes, and don't say no.** The three lines beside Pankaj's telephone do exactly that. Since Saturday, they also hang at Gopal's stall. Geeta has written them out herself, in big letters.

> **Asha:** "He really wants it," she says. She has pulled up her knees on the chair. "Who wants my number so much?"

## Three tries, and then?

Raju can't change the past, but he can repair his box. He makes a list of what he needs:

1. Only whole numbers. No percent sign, no parts.
2. Each answered question is written down.
3. After three wrong answers for the same person within 24 hours, the box stops answering.

The third one is called a **rate limit**. You know it from your bank card.

```sql
CREATE TABLE phone_checks (
  asked_for text        NOT NULL,
  fits      boolean     NOT NULL,
  asked_at  timestamptz NOT NULL DEFAULT now()
);

BEGIN;
CREATE FUNCTION check_phone(who text, number text) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  yes boolean;
BEGIN
  IF (SELECT count(*) FROM phone_checks
      WHERE asked_for = who AND NOT fits
        AND asked_at > now() - interval '1 day') >= 3 THEN
    RETURN 'too many questions';
  END IF;
  yes := EXISTS (SELECT 1 FROM residents
                 WHERE name = who AND phone = number
                   AND house IN ('Peepal', 'Mango'));
  INSERT INTO phone_checks (asked_for, fits) VALUES (who, yes);
  RETURN CASE WHEN yes THEN 'yes' ELSE 'no' END;
END
$$;

DROP FUNCTION phone_fits;
REVOKE EXECUTE ON FUNCTION check_phone FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION check_phone TO phone_desk;
COMMIT;
```

The old function has to go. Otherwise, the old door stays open beside the new one. Then Sonu tries his long line again:

```sql
BEGIN;
SET LOCAL ROLE phone_desk;
SELECT n, check_phone('Babu', n::text)
FROM generate_series(4400, 4406) AS n;
COMMIT;
```

Three times `no`, and then four times `too many questions`, also for the right number. Raju leans back. (The refused questions aren't in the table. In a real system, you'd want to see exactly those.)

Sonu thinks for so long that the goat falls asleep. Then he asks: "Where does it write that down?" This time, he takes Shyam, who has also said yes.

```sql
BEGIN;
SET LOCAL ROLE phone_desk;
SELECT check_phone('Shyam', '4400');
ROLLBACK;
```

And then he looks into the list, as the owner:

```sql
SELECT count(*) FROM phone_checks WHERE asked_for = 'Shyam';
```

The answer was `no`. And the count is `0`. In the list, nobody has ever asked about Shyam.

A `ROLLBACK` takes back everything that has happened since `BEGIN`. The line in `phone_checks` belongs to it. So somebody who writes their own SQL can ask, read the answer, and take the question back. It's a counter with an eraser.

> **Raju:** "But nobody does that at the desk! They only have my page."

He's right. People only see a box and a button. His program opens the transaction, it saves the question with `COMMIT`, and only then it shows the answer. That order is important. If the program stops in between, the question still counts. So this limit works for people who use the page. It doesn't work for people who have the database password of the desk. That's true for most rules like this one, and it's a good sentence for your notes: **a limit must stand where the asker can't walk around it.**

There are more weak places, and you should know them before you build something like this:

| Weak place | What happens | What helps |
|---|---|---|
| Two questions at the same moment | Both still see a count of two, and both get an answer | Let them go one after another, for example with a lock for this name |
| Somebody asks about each person three times | Three tries for each of a thousand people are three thousand tries | Also count per asker, and for everybody together |
| Somebody uses up the three tries on purpose | The one who really needs it can't ask any more | A second way with a person, and not only a closed door |
| Few values are left | With ten possible values, somebody has it after four days at most. With 100, it takes 34 days | A limit is only strong if there are many values |

> **Shweta:** "How much have you built since yesterday?"

Raju counts. A view, a function, a second function, a table, a limit. And in the table, he still finds holes.

> **Shweta:** "And who asked you for the box?"

He opens his mouth. Then Pankaj calls from outside that dinner's ready, and Raju doesn't have to answer.

## Before the question or after it?

On Sunday morning, Shweta has time, and she shows him something. It's the most important thing about masks, and most people only learn it when it's too late.

The number has two ways to become stars:

```mermaid
flowchart LR
  A[Real number] --> B[Mask first]
  B --> C[Question about the stars]
  C --> D[Nothing to find]
  A --> E[Question first]
  E --> F[Mask on the answer]
  F --> G[The name gives it away]
```

In Raju's view, the mask comes first. After that, the question only meets stars:

```sql
BEGIN;
SET LOCAL ROLE phone_desk;
SELECT name FROM desk_list WHERE phone = '4406';
SELECT name FROM desk_list WHERE phone = '44**';
ROLLBACK;
```

The first query finds nobody. The second one finds all five. In this view, nobody can look for a real number, because there isn't one. The hole wasn't in the view. Raju had built it himself, with the box beside it, because the box asked about the real value.

> **Shweta:** "In the database at my work, it's the other way round. It has masks already built in. The question goes to the real value, and the stars only come at the end, onto the answer."
>
> **Raju:** "So I ask: who has the number 4406?"
>
> **Shweta:** "And you get one line. The number in it is masked, very correctly. And beside it, there's the name."

So when somebody tells you that a column is masked, ask one thing: **does the filter see the stars or the real value?** Try it. Take a value that you know, put it into `WHERE`, and use the role that's masked. If a line comes back, the filter sees everything.

Products are different here. Masks in SQL Server and Azure SQL come after the question. In Google BigQuery, masking comes before the other steps of a query. For other products, read the documentation, and then try it anyway. It's one line.

## The same in Azure SQL

There, a mask is a property of the column. It's called **dynamic data masking**, and you don't need a view for it:

```sql
ALTER TABLE dbo.residents
  ALTER COLUMN phone ADD MASKED WITH (FUNCTION = 'partial(2,"**",0)');

GRANT SELECT ON dbo.residents (name, house, phone) TO phone_desk;
```

`partial(2,"**",0)` means: show two characters at the beginning, then two stars, and none at the end. The mask doesn't choose any columns or rows. So the three columns stand in the right, and the desk would still see all nine people here. For the rows, you need a policy, as in chapter 2.

These are the functions:

| Function | What a masked reader sees |
|---|---|
| `default()` | `xxxx` for text, `0` for numbers, the first of January 1900 for dates |
| `partial(…)` | The beginning, your own filling, and the end |
| `email()` | The first letter, and then always the same: `aXXX@XXXX.com` |
| `random(…)` | A random number from a range that you choose |
| `datetime(…)` | Only a part of the date is hidden, for example the year. In SQL Server since version 2022 |

It's quick to set up, and old programs get stars at once without a change. That's its real strength. But `phone_desk` can now ask this:

```sql
SELECT name, phone FROM dbo.residents WHERE phone = '4406';
```

One line comes back: *Babu*, `44**`. Microsoft shows the same thing in its own documentation, with salaries: the filter asks for a salary between 99,999 and 100,001. The answers show a zero as the salary. But beside it, there are the names, and now everybody knows that these people earn 100,000. So Microsoft says it clearly: don't use this alone to protect sensitive data, and write down who asks what.

> **What decides it?** Can the reader write their own queries? If yes, a mask of this kind isn't enough. Close the column, as in chapter 5. If they only have a page with fixed queries, the mask is a good second layer.

Four more things are good to know:

- **Who sees the real value?** Everybody with the right `UNMASK`, and always the administrators and `db_owner`. Since SQL Server 2022, and in Azure SQL, you can give `UNMASK` for one single column: `GRANT UNMASK ON dbo.residents (phone) TO rent_office;`.
- **A calculation is masked, too.** If somebody without `UNMASK` puts the number into an expression, the whole result gets the mask of `default()`.
- **A copy contains the stars.** If a masked reader copies the rows into a new table, the stars are really written there.
- **A mask doesn't stop writing.** Whoever may change the column can change it, even if they only see stars.

PostgreSQL has no masks built in. A view like Raju's is the usual way. There's also an extension for it, *PostgreSQL Anonymizer*. With it, you mark a role as masked, and you write the rule for each column.

I checked the lines for Azure SQL with Microsoft's documentation in December 2026, but I haven't run them. I ran all the PostgreSQL commands on this page.

## Monday, 19 October: Sunita presses the star

On Sunday evening, everybody dances. It's the eighth night, and Asha has made four of the skirts that turn in the yard. She's laughing. Then the telephone in her pocket begins to ring. It's a long number that she doesn't know. She lets it ring. It rings again. After the fourth time, she goes in, and puts the telephone into the drawer with the spoons.

On Monday, at ten in the morning, Sunita calls the office. She sounds as she does when somebody has moved her chair.

> **Sunita:** "I wanted to call Usha, because of the letter from the water company. I've got a star on my telephone. I pressed it twice."
>
> **Pankaj:** "And?"
>
> **Sunita:** "A lady said that this number doesn't exist. She said it in three languages."

This is what the rent office sees:

```sql
BEGIN;
SET LOCAL ROLE pankaj;
UPDATE residents SET phone = '44**', on_screen = true WHERE name = 'Usha';
SET LOCAL ROLE rent_program;
SELECT name, phone FROM residents WHERE house = 'Peepal' ORDER BY name;
COMMIT;
```

The first change in this block is what happened on Sunday evening. You run it here yourself, so that you've got the same mess. Now it says *Usha*, `44**`. And this time, it isn't a mask. It's really in the table. The rent office has the right to the real number, and there's no real number any more.

What had happened? On Sunday, after three dances and two glasses of lemonade, Usha changed her mind. "Put me on the screen, too!" she called to Pankaj. "In April!" So he went into the office, he opened her line, and he put a tick into the box. Then he pressed Save.

Raju's page works with two names. It had filled the form with the name of the desk, so it got the stars. And it saved with Pankaj's name, because he may change the list. Save wrote back **all** the fields, also the one that nobody had touched. The database did what it was told.

> **Pankaj:** "I only wanted to put in a tick."
>
> **Raju:** "You did. The rest was me."

This happens in big companies, too. There, a thousand rows are already broken before somebody notices. No error comes. Stars are text, and text is allowed in this column. So Raju wants the database to say no from now on:

```sql
ALTER TABLE residents
  ADD CONSTRAINT phone_is_a_number CHECK (phone ~ '^[0-9]{4}$');
```

The database refuses it: the rule is broken by some row. That's useful, because now they know that there's at least one. This query finds it:

```sql
SELECT name, phone FROM residents WHERE phone !~ '^[0-9]{4}$';
```

Only Usha. They're lucky. Where does the real number come from now? Not from the stars. Nobody can calculate back from `44**`. Pankaj goes up the stairs and asks her. Then the rule goes in, too:

```sql
UPDATE residents SET phone = '4407' WHERE name = 'Usha';

ALTER TABLE residents
  ADD CONSTRAINT phone_is_a_number CHECK (phone ~ '^[0-9]{4}$');
```

From now on, a star in this column brings an error. The emergency contacts have telephone numbers, too, so they need the same rule. And Raju changes the form as well: it only sends the fields that somebody has changed. A masked field never goes back.

> **Rule:** A mask is for reading. Never fill a form with it that somebody can save. And let the database check what a real value looks like.

Then he wants to be sure. He signs in as the owner, and he looks for stars in all the other tables, too. He's in a hurry, so he lets the computer show him the whole rows. Suddenly, he closes the computer, much too fast.

> **Pankaj:** "Did you find something?"
>
> **Raju:** "No." He gets up. "No stars."

## What stars still tell

Raju goes for a long walk, and we've got time for a table. A mask often says more than its author thinks. You don't even need a question for it. It's enough to look:

| The mask shows | What it tells | Better |
|---|---|---|
| `*****` and `***` | How long the value is. A name with three letters is easy to guess | Always the same number of stars |
| `***` or an empty field | **That** there's something. For a note about the rent, that's already the secret | Show the same for both, or leave the column out |
| `X,000` for a rent | There are only two rents in this house. So it's `3,000` or `6,000` | Show no digit at all |
| `A***`, Peepal, room 1 | The other columns say who it is | Look at the whole line, and not only at one column |
| The same code for the same person | Who belongs together, also in two different lists | Only do it if the work needs it. Chapter 8 is about this |

The second line is the one that people forget most often. In September, Kavya didn't want anybody to see that Radha pays less. If a list had shown `***` beside one of nine names, nobody would have needed the number.

So read a masked list like a curious neighbour, and not like its author. Take one line, and ask: what do I know now that I didn't know before?

When is a mask right, then? There are good places for it:

- **Against people who only walk past:** a screen in a shop, a shared screen in a meeting, a receipt.
- **To recognise something that you know already:** "Is it the card with 7120 at the end?" You see it on your own page, and you know the rest.
- **In logs:** the program needs to know that there was a number, but not which one.
- **As a second layer:** the column is closed for most people, and the few who need it see stars first. For the value, they need one more click, and this click is written down.

In all these cases, the person who sees the stars can't ask questions about what's behind them. Or they know it already.

## Tuesday: a piece of paper in a pickle jar

On Tuesday, it's a holiday. In the evening, they'll burn the big paper giants in the park, and Babu has been looking for good shoes since the morning. Usha's mother has sent a parcel by bus, with a new jar of pickle. So the small old one can finally be washed.

Pankaj shakes the pencils out of it. A piece of paper falls onto the table.

> **Pankaj:** "Ah, that." He wants to throw it away. "That was your uncle, on Friday. It made no sense."
>
> **Asha:** "What did he say?"
>
> **Pankaj:** "I thought it was a trick. So I didn't tell you." He holds it a little further away from his eyes. "*Tell her that the left drawer still sticks.*"

It's quiet. Asha takes the piece of paper out of his hand. She reads it, and she reads it again. And then she begins to laugh, and she has to hold on to the table.

> **Asha:** "That's Uncle!"
>
> **Geeta:** "But your father's an only child!"
>
> **Asha:** "It's the tailor! I sat beside him for six years. I've always called him Uncle. I don't think I've ever said anything else to him."

In this city, you call half of the older men *Uncle*: the man with the vegetables, the man at the ticket window, your friend's father. He hadn't lied. But Pankaj had asked about brothers, and so Asha had thought of her family.

> **Pankaj:** "I've had it since Friday," he says. He turns the empty jar in his hands.
>
> **Raju:** "Where else could you put it? I built you a box for yes and no. I didn't build you one for this."

Asha is already looking for her telephone, among the spoons.

> **Asha:** "You didn't say the number, and that was right." She stops at the door. "But if somebody leaves nonsense for me again, I'd like to have it. Maybe it's *my* nonsense."

She goes out onto the stairs to call him. They hear her voice through the door, first very quiet, and then not quiet at all.

He's staying with his daughter, in another city. He has to empty the shop by the end of the month. He left on Wednesday, and at the bus stop he met the man with the tent. Asha had given that man her new number, because of the tent. He began to say it, but then the bus came, and the tailor only heard *fif*. The number of the office was in his old book, and so was Gopal's. And why hadn't he said who he was, on Friday and on Saturday? He laughs so loudly that everybody can hear it.

> **The tailor:** "I did say it! I said: Uncle!"

## Who needs the answer?

On Wednesday, Raju comes into the office with a clean sheet of paper. He sits down beside Pankaj, and for the first time, he doesn't begin with what he can build.

> **Raju:** "When somebody calls, what do you need to know?"

Pankaj thinks about it for a long time.

> **Pankaj:** "If the person lives in my houses. And then, what I have to pass on."
>
> **Raju:** "And the number?"
>
> **Pankaj:** "If I want to call somebody myself, I sign in, and I look. Beside the telephone?" He shakes his head. "I've never needed it there. I thought *you* needed it."

So the stars go, and the box goes, and the counter goes. It isn't a repair. It's better than a repair: there's nothing left that could break.

```sql
DROP FUNCTION check_phone;
DROP TABLE phone_checks;
DROP VIEW desk_list;

CREATE VIEW desk_list WITH (security_barrier = true) AS
  SELECT id, name, house
  FROM residents
  WHERE house IN ('Peepal', 'Mango');

GRANT SELECT ON desk_list TO phone_desk;
```

In their place, Raju builds what was really missing. A message mustn't lie in a pickle jar for four days:

```sql
CREATE TABLE messages (
  resident_id int         NOT NULL REFERENCES residents,
  caller      text        NOT NULL,
  words       text        NOT NULL,
  at          timestamptz NOT NULL DEFAULT now()
);

CREATE POLICY desk_writes ON messages
  FOR INSERT TO phone_desk
  WITH CHECK (resident_id IN (SELECT id FROM desk_list));

CREATE POLICY page_own_messages ON messages
  FOR SELECT TO house_page
  USING (resident_id = (SELECT app_resident()));

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

GRANT INSERT (resident_id, caller, words) ON messages TO phone_desk;
GRANT SELECT (caller, words, at)          ON messages TO house_page;
```

The desk can write a message, and it can't read it again. The person it's for sees it on their own page. Look at the direction: with the box, something went **out** to the caller. Now something comes **in**, and Asha decides what she does with it.

The test goes through all three doors:

```sql
BEGIN;
SET LOCAL ROLE phone_desk;
INSERT INTO messages (resident_id, caller, words)
VALUES (5, 'says he is her uncle', 'The left drawer still sticks.');
SET LOCAL ROLE house_page;
SELECT set_config('app.resident_id', '5', true);
SELECT caller, words FROM messages;
SELECT set_config('app.resident_id', '3', true);
SELECT count(*) FROM messages;
SET LOCAL ROLE phone_desk;
SELECT words FROM messages;
ROLLBACK;
```

Asha reads her message. Sonu sees `0`. And the desk itself is refused.

Three things are still open, and Raju writes them down with a date:

- Who deletes old messages? The names of the callers mustn't stay there for ever.
- Everybody who reaches the keyboard can write a message. So the screen locks itself when Pankaj gets up.
- The owner of the table can read all of them. Raju looks at this line longer than at the others.

And the names are still on the screen. The paper beside it says *I can't say who lives here*, and the screen says it to each parcel man. So Pankaj does something that no program can do for him. He turns the screen round.

Then he writes a fourth line onto the paper: *What's your message? I'll write it down word for word.*

When you plan a mask the next time, go through these questions from top to bottom. Stop at the first yes:

| Question | If yes |
|---|---|
| Can the work be done without this value? | Leave it out. No mask is needed |
| Is there one fixed question that needs an answer? | Give the answer in a view, and not the value |
| Must people recognise a value that they know already? | A mask, and they can't ask about the rest |
| Must some people check a value that somebody tells them? | Whole values only, a limit, and a log. And a person as the second way |
| Do they need the real value? | Then give them the right to it, by name, and write down who looks |

> **What decides it?** Not how much you hide, but how many questions somebody may ask. Zero questions is the best number. You get it by leaving the value out.

## Friday, 23 October: the left drawer

At ten o'clock, the milk van stops in front of Neem House. It isn't bringing milk. The driver and Babu lift a table out of it, long and dark, with a hundred years of needle holes. Behind them, an old man with a measuring tape around his neck climbs out very carefully.

> **The tailor:** "Not so fast around the corner! The left side is sensitive!"

They carry it up into the fifth room, and there it stands, as if it had always been there. Everybody tries the left drawer. Raju pulls. Babu pulls. Even Gopal has come up to pull.

> **Asha:** "You have to lift it a little," she says, "and think of something else."

She lifts it a little, and it opens. There's a thick book in it. It contains thirty years of customers: names, telephone numbers, and how wide everybody was, and when.

> **The tailor:** "They call me, and they ask where you are now. So I asked each of them if I may give you their page. I've been on the telephone for three days." He's a bit embarrassed. "And you? What may I tell them?"

Asha doesn't have to think about it for long.

> **Asha:** "The fifth room. From ten to six."

Sonu has opened the book. On many pages, there are thick black lines from a felt pen.

> **The tailor:** "Those are the ones who said no, or who I couldn't reach. I've masked them." He's proud of the word. He learned it from Asha on the telephone.

Sonu lifts one of the pages. Behind it, there's the window, with the morning sun. He turns his head a little. Then he closes the book at once, as if it were hot.

> **Sonu:** "I can read it," he says. "Against the light."

The old man takes the book, and he holds a page up to the window himself. He sees a name, and a number, and a waist from 1998.

Asha takes the big scissors from the hook. She cuts out one page after another, and the tailor puts them into his coat, for the oven at home. When they're finished, the book is only half as thick.

> **The tailor:** "And now?"
>
> **Asha:** "Now it closes," she says, and she pushes the drawer shut. It sticks.

In the evening, Raju is sitting alone on the stairs. He has been quiet since Monday. Shweta sits down beside him and waits.

> **Raju:** "On my page, there's the box for the letters to Sunita. *Only she can read it.* I wrote that myself." He's looking at his shoes. "On Monday, I was looking for stars. In all the tables. As the owner."
>
> **Shweta:** "And?"
>
> **Raju:** "I only read half a sentence. Then I closed it." He swallows. "It said: *Please don't tell Raju*."

## Production checklist

Before you put a mask into a real system, go through this list:

- [ ] Somebody has asked if the reader needs this value at all.
- [ ] We've counted how many values are left for somebody who knows the usual things.
- [ ] We know if a filter sees the mask or the real value, and we've tried it with the masked role.
- [ ] Readers who write their own queries don't get the column at all.
- [ ] No box, search or error message says yes or no about the real value without a limit.
- [ ] Each box, function and view answers only for the people that this reader may see.
- [ ] The limit counts per person and per asker, and the asker can't take a question back.
- [ ] There's a second way if somebody has used up the tries.
- [ ] No form saves a masked field. The database checks what a real value looks like.
- [ ] The mask doesn't show the length, and it doesn't show if a field is empty.
- [ ] We know who sees the real value anyway: owners, administrators, everybody with `UNMASK`.
- [ ] A screen that's always on has as few rights as possible, and visitors can't read it.
- [ ] People on the telephone say neither yes nor no. And they pass on what they hear.

## Interview corner

**"The support team shouldn't see the full card number. So we've masked the column in Azure SQL. Are we done?"**

A weak answer: "Yes, they only see the last four digits."

A strong answer: "It depends on how they reach the data. Dynamic data masking changes the result, but the filter still sees the real value. If the team only uses an app with fixed queries, the mask is a good second layer. If they can write their own SQL, they can find a value with `WHERE`, step by step. Then I'd close the column for them, or give them a table without it. I'd also check who has `UNMASK` or is `db_owner`, because they see everything."

**"Why is a page with *Is this the right number? Yes or no* a risk?"**

"Because each answer is a part of the number. If it accepts parts, somebody finds it digit by digit: forty questions for four digits, and not ten thousand. So first I'd ask if we need the page. If we do, I'd only compare whole values, limit the wrong tries per person and per asker, and write each question down. And the program saves the question first, and only then it shows the answer."

**"After a release, some customers have stars in their address. What has happened?"**

"Probably a form was filled with masked values, and it saved all the fields. A mask doesn't stop writing. I'd stop the form first. Then I'd find the rows that look like a mask, and get the real values from a backup or from the customers. After that, the form only sends changed fields, and a check in the database refuses stars."

## Check your understanding

Think about your own answer first. Then open the box.

1. All the staff numbers in a company begin with `70` and have five digits. A list shows `***42`. How many numbers are left for a colleague?

<details><summary>Answer</summary>

Ten. The colleague knows the first two digits, and the list shows the last two. Only the one in the middle is missing. With `70***`, a thousand numbers would be left.

</details>

2. A view shows `left(phone, 2) || '**'`. A role may only read this view. Can it find Babu's number with `WHERE phone = '4406'`?

<details><summary>Answer</summary>

No. In the view, the column `phone` contains only stars at the end. The mask comes before the question. In SQL Server with dynamic data masking, it would be different: there, the filter compares the real value, and Babu's line comes back.

</details>

3. Raju's counter allows three wrong questions a day. Why does it still help little against somebody with the password of the role?

<details><summary>Answer</summary>

They can ask inside a transaction and end it with `ROLLBACK`. Then the answer is known, but the line in the counter is gone. The limit has to stand where the asker can't walk around it, for example in the program that does the `COMMIT`.

</details>

4. Somebody asks on the telephone: "Mr Shyam lives in room 3, doesn't he?" It's room 2, and you've already opened your mouth. What do you say?

<details><summary>Answer</summary>

Neither yes nor no, and you don't correct it, either. "I can't say who lives here. What's your message? I'll write it down word for word." If you know the person, you pass it on, and they decide. Don't ask "What may I tell him?" That already says that he lives here.

</details>

## Key takeaways

- A mask changes what somebody sees. It doesn't change what's in the table, and often not what they can find out.
- Don't count the stars. Count the values that are left.
- Each yes and each no is a piece of the secret. Four digits need forty questions, not ten thousand.
- Ask each product: does the filter see the mask or the real value?
- A limit helps if the asker can't walk around it, and if there are many possible values.
- A mask is for reading. If a form saves it, the real value is gone.
- The strongest mask is a column that isn't there.
- Don't only think about what may go out. What comes in may be important for somebody.
- The left drawer still sticks. Nobody wants to repair it.

## Next steps

- **Practise it:** in the lab [The lost green bag](#labs/lab-ds-masks), a green bag has to go back to the right person, and a stranger has already said yes.
- **Before this page:** [Ch 5 · Happy birthday from the milk van](#ds-columns) closes whole columns.
- **The short version for architects:** [Data masking is not a security boundary](#services-security/h-data-masking-is-not-a-security-boundary).
- **Next chapter:** [Ch 7 · Please don't tell Raju](#ds-sealed). Half a sentence that Raju shouldn't have read. How do you lock something so that even the owner of the database can't open it?

## Sources

- Microsoft Learn: Dynamic data masking, with the salary example: https://learn.microsoft.com/en-us/sql/relational-databases/security/dynamic-data-masking
- Microsoft Learn: Dynamic data masking in Azure SQL: https://learn.microsoft.com/en-us/azure/azure-sql/database/dynamic-data-masking-overview
- Microsoft Learn: Dynamic data masking in Fabric Data Warehouse: https://learn.microsoft.com/en-us/fabric/data-warehouse/dynamic-data-masking
- Google Cloud: Introduction to data masking in BigQuery: https://docs.cloud.google.com/bigquery/docs/column-data-masking-intro
- PostgreSQL Anonymizer: Dynamic masking: https://postgresql-anonymizer.readthedocs.io/en/stable/dynamic_masking/
- PostgreSQL: CREATE FUNCTION, writing SECURITY DEFINER functions safely: https://www.postgresql.org/docs/current/sql-createfunction.html
- PostgreSQL: Pattern matching, LIKE and regular expressions: https://www.postgresql.org/docs/current/functions-matching.html
- PostgreSQL: Constraints, CHECK: https://www.postgresql.org/docs/current/ddl-constraints.html
- PostgreSQL: Transactions and ROLLBACK: https://www.postgresql.org/docs/current/tutorial-transactions.html
- OWASP: Authentication Cheat Sheet, limits for wrong tries: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
