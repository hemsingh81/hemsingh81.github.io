---
title: Interview bank · Tier 1, names, rows, one login and columns
track: Who May See What, from Zero
date: 2026-12-30
summary: Eighteen questions about rights in a database for your first job. A right that you've taken away and that's still there, a rule that shows more people and not fewer, a login that belongs to everybody, and a hidden number that everybody can calculate. Each one has a good answer, a weak answer and a follow-up. The PostgreSQL commands on the page ran for real.
---

Eighteen cards hang on a washing line in a cellar. Below them, a washing machine is running. When it stops, Sonu has to be finished. He knows a lot about locks. But one of his answers will be perfect, and still wrong.

After this page, you know 18 questions that beginners are often asked about rights in a database. And you know what's missing from many good answers.

## Learning objectives

After reading this page, you'll be able to:

- Answer 18 common questions about roles, row security and columns aloud, in about one minute each.
- Explain why a right can still be there after you've taken it away.
- Say what a rule must show, and not only what it must hide.
- Name the person who's hurt by a mistake, and not only the setting that caused it.

## In short

This is part 1 of the interview bank: **Q1 to Q18**. It covers chapters 1 to 5: names and roles, row security, one login for a whole app, what a page gives away without showing it, and columns.

Many candidates can explain what `GRANT` does. Fewer can say what happens on the morning after. So most questions here begin with something that somebody has already done.

The examples come from Chaabi Ghar, three small houses in Jaipur with nine residents. Kavya looks after Neem House, with four people. Pankaj looks after Peepal and Mango, with five. It helps if you've read chapters 1 to 5.

We ran the PostgreSQL commands. The sentences about Azure SQL come from Microsoft's documentation, and nothing on this page was run in Azure.

## Saturday, 12 December: eighty-eight minutes

Sonu has one white shirt. It's in the washing machine.

On Monday at ten, he has an interview. The company that Shweta works for needs a student, two afternoons a week. *Somebody who can look without touching*, says the job advert. He read it four times. Then he sent them two pages about himself.

> **Shweta:** "I won't be in the room," she told him. "I know you. Nobody should check their own friends."
>
> **Sonu:** "Can you help me a little?"
>
> **Shweta:** "No," she said. Then she put eighteen empty cards on the kitchen table, and she went home.

It took the others one evening. Everybody has written down something that they've wanted to ask since September. Then Raju turned it into sentences as people say them in an office. Now the cards hang on the washing line in the cellar, each one on a peg. There are no names on them.

Saturday is Radha's washing day. She has given it to him. The machine shows a number: *88*. That's how many minutes the program needs. When it turns, something rings inside, very quietly.

> **Lata:** "A button," says Lata.

On an upside-down bucket sits Lata. She has borrowed Babu's good jacket, and it reaches down to her knees. She wants to look like a boss.

> **Sonu:** "This one is Geeta's handwriting."
>
> **Lata:** "I can't say," says Lata, and she takes the first card from its peg.

## What a good answer sounds like

Names of commands are the easy part. A good answer about rights has four steps:

| Step | What it sounds like |
|---|---|
| *Who's asking?* | "A program, with one login for all its users." |
| *What do they need it for?* | "The list for the washing machine. So a name and a day." |
| *What if it goes wrong, and for whom?* | "Then somebody's rent hangs on the fridge." |
| *How do I test it?* | "I sign in as this role. One thing must work, and one must not." |

You can use the same steps for your answers:

```mermaid
flowchart TB
  A["Who's asking?"] --> B["What do they<br/>need it for?"]
  B --> C["Who's hurt if<br/>it goes wrong?"]
  C --> D["How do I<br/>test it?"]
```

The third step is the one that most people forget. It's also the one that makes you different from the documentation.

> **Practise it like this:** read a question, and close your eyes. Answer aloud. Then look. The good answers on this page are right. But at one question, you'll first see what Sonu says. Stop there, and think before you read on.

## Group 1: A name of your own

These questions belong to chapter 1, [The list on the fridge](#ds-own-keys).

### Q1. A new colleague starts on Monday. Her boss writes: "Just give her the same rights as Kavya." What do you do?

> **The idea:** If you copy a person, you also copy their past.

**A good answer:** "I ask one question back: which part of Kavya's work will she do? Kavya has been here for a while. She has the role for her daily work. But maybe she also has a right from a project last year, and one from two weeks in which she helped a colleague. Nobody remembers them, and nobody has taken them back. If I copy her, the new colleague gets all of that on her first day. So I don't copy a person. I give her the role for the work. If there isn't one yet, this is a good day to make it. And if I see that Kavya still has old rights, I ask her about them, too."

**Weak answer:** "They're in the same team, so that's fine." (The team is the same. The history isn't.)

**Interviewer follow-up:** *Her boss says that he has no time for questions.*

**Answer:** "Then I start small, with the role of the team. If something is missing, she'll notice it on the first day, and she'll tell me. If something is too much, nobody ever notices it."

### Q2. You've taken a right away from Pankaj. The database said yes. The next day, he can still read the table. Why?

> **The idea:** You've taken one key. He had two.

> **Scenario:** Pankaj could read the rents. Somebody types the command below. There's no error.

```sql
REVOKE SELECT ON agreements FROM pankaj;

SELECT has_table_privilege('pankaj', 'agreements', 'SELECT');
```

The answer is `true`.

**A good answer:** "He has the right in another way as well. Here, somebody once gave him the role `rent_office`, and this role may read the rents. Rights add up. One key is enough, no matter where it hangs. So I don't look at what I've taken away. I look at what's still there. I check his roles, the roles inside these roles, and `PUBLIC`, which means everybody. It can also be that two people gave him the same right, and I've only taken back one of them. Then I take away the role. After that, the same question says `false`. And I'd first ask why he had the role. Perhaps he needs it once a month."

**Weak answer:** "He has to sign in again." (In PostgreSQL, a right is checked with each command. A new sign-in changes nothing here.)

**Interviewer follow-up:** *And what does the database say if you take away a right that he never had?*

**Answer:** "Nothing special. It says `REVOKE`, as always. So the answer of the database isn't a test. The test is to try it as Pankaj."

### Q3. Last month, you gave a report program the right to read all tables. Today, somebody creates a new one. Can the program read it?

> **The idea:** "All tables" can mean *all of today* or *all for ever*. Ask which one it is.

**A good answer:** "It depends on how I did it. With `GRANT SELECT ON ALL TABLES`, PostgreSQL goes through the tables that exist now. The new one isn't among them, so it's closed. With the role `pg_read_all_data`, it's open at once, and that's also true for `db_datareader` in Azure SQL. There's a third way, `ALTER DEFAULT PRIVILEGES`. It opens each new table from now on. But it leaves the older ones alone, and it only counts for tables that this one role creates. For a report, I'd name the tables. Then a new table begins closed. If the report needs it, it says so with an error on the first day."

| How the right was given | The new table |
|---|---|
| `GRANT SELECT ON ALL TABLES IN SCHEMA` | closed |
| `ALTER DEFAULT PRIVILEGES`, before the table was made | open |
| `pg_read_all_data`, or `db_datareader` in Azure SQL | open |

**Weak answer:** "Yes. All means all." (In PostgreSQL, *all* is a list from the day on which you typed it.)

**Interviewer follow-up:** *What's so bad about "open"?*

**Answer:** "The next table could be the one with the illnesses. Then nobody has decided that the report may read it. It just happened."

### Q4. The password that everybody uses is on a yellow note at the screen. It has to go by tonight. What's your plan?

> **The idea:** Don't plan for the program that runs every day. Plan for the one that runs once a month.

> **Scenario:** In the log of the last week, three programs have signed in with it. The billing isn't among them. It runs once, on the first of each month.

**A good answer:** "The note goes tonight. Then I ask if somebody from outside has seen it. If yes, I turn the login off tonight, too, and I end the connections that are still open. Something will stop, so I tell everybody before I do it. If no, I say honestly: the login can't go tonight, or there are no bills on the first. So we do it step by step. Each person and each program gets its own name. Then I read the log, and I move one after the other. One week isn't enough, because the billing only comes on the first. I'd wait at least a month. Then I don't delete the login, I only turn it off. If somebody has been forgotten, I can turn it on again in a second. When it has been quiet for longer than the slowest job needs, I delete it."

**Weak answer:** "I change the password and tell the three programs." (Then the new one is on a yellow note tomorrow. And on the first of the month, there are no bills.)

**Interviewer follow-up:** *How do you find the slow ones before they fail?*

**Answer:** "I ask people, not only the log. *What happens here only once a month, or once a year?* The person who does the bills knows it at once."

## Group 2: Whose rows?

Babu comes down the stairs. He looks at his jacket. Lata looks at the ceiling. He says nothing, and he takes a card from the line and gives it to her.

These questions belong to chapter 2, [The mother at the gate](#ds-rows).

### Q5. Your app writes "WHERE house = ..." into every query. Why do you also want a rule at the table?

> **The idea:** A rule in forty places is forgotten in one of them.

**A good answer:** "Because I'd have to be right each time. Say the app has forty queries on this table. In thirty-nine, the condition is there. In the last one, somebody was in a hurry. Then this one page shows everybody, and there's no error. Next year, there's a second program, a report, and a colleague who writes their own SQL. None of them knows my forty conditions. With row security, the rule stands once, at the table, and the database adds it to every query. So I need the condition for what the user *wants* to see. And I need the policy for what they *may* see."

**Weak answer:** "Our developers are careful." (They are. And there will be a forty-first query.)

**Interviewer follow-up:** *Then you can delete the WHERE from the app, can't you?*

**Answer:** "Only where it was there to protect the data. If somebody chooses one house from a list, they want to see only this house. That `WHERE` stays. And I'd first check with numbers that both give the same result."

### Q6. You add a second rule, so that people who've moved out aren't shown any more. Now Pankaj sees eight people. Before, there were five. What has happened?

> **The idea:** Two normal policies are joined with *or*, and not with *and*.

> **Scenario:** Five people live in Pankaj's houses, and four in Kavya's. One of his has moved out, and one of hers. So he should see four now.

```sql
CREATE POLICY still_here ON residents
  FOR SELECT TO house_manager
  USING (moved_out IS NULL);
```

**A good answer:** "A row is shown if *one* of the policies says yes. The first one says: it's one of your houses. The second one says: they still live here. So Pankaj now sees his own five, and also everybody else who still lives here. That's three people from Neem House. The new rule should have made it smaller, but it's opened a second door. For *and*, PostgreSQL has a special word: `AS RESTRICTIVE`. Such a policy can only take away. Then he sees four. I'd find that with a number. Before I write a rule, I write down how many rows must come out."

| Policies | Pankaj sees |
|---|---|
| Only his own houses | 5 |
| Plus `still_here`, as a normal policy | 8 |
| Plus `still_here`, `AS RESTRICTIVE` | 4 |

**Weak answer:** "The new policy is broken, I'd delete it." (It does exactly what it says. It's only joined in another way than people think.)

**Interviewer follow-up:** *What happens if there's only the restrictive one, and no other?*

**Answer:** "Then nobody sees anything. It can only take away, so there must be at least one normal policy that gives something."

### Q7. A manager wants to move Usha to another house. The database says: "new row violates row-level security policy". Is the lock broken?

> **The idea:** A policy looks twice: at the row as it is, and at the row as it will be.

> **Scenario:** Pankaj has Peepal and Mango. Usha lives in Peepal. He types *Neem* as her new house.

**A good answer:** "No, it's doing its job. The database asks two questions. *May he touch this row?* Yes, Usha lives in Peepal. *May he write the row in its new form?* No, because then she'd be in Neem House, and that isn't his. The first question is `USING`, the second one is `WITH CHECK`. If I leave the second one out, PostgreSQL uses the first one for both. That's good. Otherwise, one wrong click could move somebody into another house, and then he couldn't even see them any more to repair it. If he moves her to Mango, it works. For a move to Neem, somebody needs the right to both houses, or it goes through a small function that writes down who did it."

**Weak answer:** "I'd give Pankaj the right to all houses." (Then he also sees everybody, only because one person has moved.)

**Interviewer follow-up:** *And if he changes Sonu's room, in Neem House?*

**Answer:** "Then there's no error at all. It says `UPDATE 0`. For him, there's no Sonu. So a program must look at this number, or it says *Saved*, and nothing has happened."

### Q8. Your test says: "No manager sees a row of another house." It's green. An hour later, all the lists are empty. Why was the test green?

> **The idea:** Whoever sees nothing also sees nothing wrong.

**A good answer:** "Because the sentence was true. Nobody saw a wrong row, because nobody saw any row at all. A test for rights always needs two halves: this must be closed, and this must be open. So I write numbers. I use invented test data for that, or the numbers change when somebody moves in. Kavya sees 4, Pankaj sees 5, and together that's all nine. The app with a user's number sees 1, and without a number, it sees 0. Then I test writing. And I run it all with the role of the app, because the owner of the table sees everything anyway."

| Who | What | It must say |
|---|---|---|
| `kavya` | counts the residents | 4 |
| `pankaj` | counts the residents | 5 |
| the app, for Lata | counts the residents | 1 |
| the app, for nobody | counts the residents | 0 |
| `pankaj` | moves Usha to Neem House | an error |

**Weak answer:** "The test was wrong, so I'd delete it." (It's half a test. Keep it, and add the other half.)

**Interviewer follow-up:** *When do you run these tests?*

**Answer:** "Each time somebody changes a table, a role or a policy. And I also run them once when I've broken a rule on purpose. A test that has never been red hasn't shown me anything yet."

## Group 3: One login for everybody

*52*, says the machine. It has begun to spin, and the bucket moves slowly across the floor, together with Lata. She doesn't let anybody notice it.

These questions belong to chapter 3, [Somebody else's sugar](#ds-one-login).

### Q9. Your app has ten thousand users. A colleague wants to create ten thousand users in the database, so that each policy can use the real name. What do you say?

> **The idea:** People get names in the database if they work in the database. Users of an app don't.

**A good answer:** "I understand the idea, and with nine people it would even work. But normally, a connection belongs to one name. An app keeps a few connections open and lends them out. If everybody signs in with their own name, they can't share them. PostgreSQL normally allows a hundred connections, and each one needs memory. There's a trick: the app can change its role for one transaction. But then somebody still has to create and delete all these names, each day. And everybody could then try to sign in to the database directly, past the app. So the app gets one small login. It tells the database for whom it's asking, with a value in the same transaction. The policy uses this value and not the name."

**Weak answer:** "Then we need a bigger server." (It would also have to look after ten thousand passwords.)

**Interviewer follow-up:** *And for whom would you create real names?*

**Answer:** "For people who write SQL themselves, for example two analysts or an administrator. There are few of them, and I want to see their names in the log."

### Q10. In set_config, the last word is true or false. A colleague says: "I tried both, and there's no difference." What do you show them?

> **The idea:** With `false`, the value stays in the connection. The next user gets it, too.

**A good answer:** "I show them what happens *after* the transaction, on the same connection. With `false`, the value lives as long as the connection. An app doesn't close its connections. It lends them to the next user. If the app then forgets to set the new number, the next user gets the old one, and sees somebody else's data. With `true`, the value ends with the transaction. After that, nobody is signed in, and the policy shows nothing. They probably looked inside one transaction, and there, both give the same result. The difference only comes after the `COMMIT`. So with `true`, the number and the question must be in the same transaction. Without `BEGIN`, the number is already gone when the question comes."

| On one connection | `false` | `true` |
|---|---|---|
| Lata's number is set, and Lata asks | Lata | Lata |
| The transaction ends | | |
| The next one asks, without a number | **Lata** | no rows |

**Weak answer:** "Our pool cleans the connections." (Some do, and some don't. Do you know what yours does?)

**Interviewer follow-up:** *After the transaction, your policy suddenly fails with "invalid input syntax for type integer". What's that?*

**Answer:** "The value isn't `NULL` then. It's an empty text, and an empty text isn't a number. So I put `nullif(…, '')` around it before I turn it into a number. Then *nobody* is simply `NULL`, and no row fits."

### Q11. Row security is switched on, and all the policies are right. But in the app, every user sees every row. Where do you look?

> **The idea:** The lock doesn't count for the person who owns the door.

**A good answer:** "At the login of the app. My first guess is that it owns the tables. That happens easily: somebody lets the app create its own tables, and whoever creates a table is its owner. In PostgreSQL, the policies don't count for the owner. I tried it. The app sets Lata's number, and it sees nine rows. With `FORCE ROW LEVEL SECURITY`, it's one. But I'd rather have two logins. One owns the tables and changes them, and it's only used for a new version. The other one is for the app, and it can only read and write what it needs. My second guess is a role with `BYPASSRLS`, or a superuser. They skip the rules, even with `FORCE`. And my third guess is a view. Normally, it looks with the rights of its owner, so it walks past the policies."

**Weak answer:** "I'd write the policies again." (They're right. They just aren't asked.)

**Interviewer follow-up:** *Why isn't FORCE enough for you?*

**Answer:** "Because the owner can switch it off again. If somebody gets into the app, they have a login that can remove the lock. I don't want this login to be able to do that at all."

### Q12. It's eight in the evening, and the page is busy. A user calls: "It says good evening to somebody else." What do you do?

> **The idea:** Something has already happened, and it has happened to a person.

> **Scenario:** Nine people are using your page. One of them has seen a private letter that wasn't hers.

Sonu smiles. He knows this one better than any other. He was there. He doesn't even look at the card, and he speaks quickly and clearly:

*"First I turn the page off. Then I look for something that's shared between two requests. That's the connection pool. Somebody has set the number with `false`, so it stays in the connection. I change it to `true` and put it into the same transaction. Then I make the pool as small as one connection, and I write a test with two users who take turns. It's red first, and then it's green. After that, I turn the page on again. It takes me an hour."*

Every word of it is correct.

Stop here for a moment. What's missing?

Lata says nothing. She's holding the card, and she's looking past him, at the stairs.

There stands Shyam, with a basket full of washing in his arms. He must have been there for a while.

> **Shyam:** "That's good," he says. "And when do I hear it?"

The machine turns to the left. It stops, and then it turns to the right.

> **Sonu:** "I forgot you," he says quietly.
>
> **Shyam:** "Yes. That happens quickly, when something is so interesting."

**A good answer:** "First I turn the page off. It takes a minute, and it stops the harm. I thank the person who called, and I ask them not to pass on what they've seen. I don't ask what it was. I save the log, and I find out whose page it was. In a company, I now call the one who's responsible for data protection, because there may be rules and a deadline. We decide together who tells the person it belongs to. It happens today, and we say what happened and what we're doing now. If it's my own small page, I go there myself. Only then do I look for the reason. I think of the pool first, with a number that has stayed in the connection. I write a test that shows the mistake, I repair it, and I turn the page on again. Last, I ask if anybody else has seen something, because one call often means three cases."

**Weak answer:** "I repair it before anybody notices." (Two people already know: the one who saw it, and you. The third one should be the person it belongs to.)

**Interviewer follow-up:** *And if you don't know whose page it was?*

**Answer:** "Then I need a log of the page: who asked, when, and whose rows came back. If I don't have one, I have to ask all the users. That's unpleasant, but it's better than hoping. And afterwards, I build the log."

Shyam puts his basket on the floor. He sits down on the lowest step.

> **Shyam:** "It was at four in the morning," he says, and he looks at the machine. "Raju had been sitting on the stairs for ten minutes, and he was cold. I've forgotten what he said about the database. I haven't forgotten that he came."

## Group 4: What the page tells you without saying it

For a while, nobody takes a card. Then Lata stands up, pushes the bucket back to its old place, and sits down again.

> **Lata:** "Next," she says, very strictly.

These questions belong to chapter 4, [Nobody told Sonu](#ds-side-channels).

### Q13. On Monday at nine, you order something in a small shop. The next Monday at nine, you order again. Your orders have the numbers 48,210 and 49,330. What do you know now?

> **The idea:** A number that counts also tells others how much there is to count.

**A good answer:** "I know about how many orders the shop gets. The difference is 1,120 in one week, so about 160 a day. It isn't exact, because a failed order can also use up a number. But a competitor could do that each week and draw a nice line. And the number is easy to guess. If the shop doesn't check whose order it is, somebody can go through all of them. So I keep the number inside, where it's practical. Outside, there's a random code. But the code isn't the lock. The page still checks whose order it is."

**Weak answer:** "Nothing. It's only a number." (It's the size of the business, and the shop has never told it to anybody.)

**Interviewer follow-up:** *And if the shop simply begins at 48,000, so that it looks bigger?*

**Answer:** "That hides how many orders there have been since the beginning. But two orders still show how many came in between. And the next number is still easy to guess. So with any kind of number, the page checks whose order it is."

### Q14. Your page says: "This email address is already registered." The product manager wants to keep the sentence, because it helps people. What do you say?

> **The idea:** The same sentence can be harmless on one page and terrible on another.

> **Scenario:** Two of your customers use the same sign-up page. One sells garden plants. The other one is a clinic for people with addictions.

**A good answer:** "She's right, it helps. But it also answers a question from strangers: *does this person have an account here?* I can type in the address of my neighbour, and I get a yes or a no. At the plant shop, that isn't so bad. At the clinic, the yes is already the secret. As both use the same page, I'd build it for the difficult case. The page always says: *We've sent you an email.* If the address is new, there's a link in it to go on. If it's known, it says: *You already have an account. Did you forget your password?* So the right person gets the help, and the stranger learns nothing. And both ways must take the same time."

**Weak answer:** "I'd remove the sentence, security comes first." (Then people type their address five times, and somebody puts it back in. The mail helps them, too.)

**Interviewer follow-up:** *Why does the time matter?*

**Answer:** "If the known address needs two seconds, and the new one is there at once, I can read the answer from the clock. So I put the work into a queue, and the page answers before it knows."

### Q15. A report shows the sick days for each team, without names. Teams with fewer than five people are left out. Is that enough?

> **The idea:** If you know the total and all the other parts, you also know the hidden part.

> **Scenario:** This is the report:

| Team | People | Sick days |
|---|---|---|
| Kitchen | 12 | 70 |
| Delivery | 15 | 96 |
| Office | *too small* | *hidden* |
| All | 31 | 186 |

**A good answer:** "No. I add up what's there: 12 and 15 people are 27, and 70 and 96 days are 166. Then I subtract. So the office has four people and twenty sick days. And it gets worse. The four know their own days. If three of them were never ill and say so at lunch, the twenty days belong to the fourth one. So hiding one line isn't enough when the total stands below it. I'd leave out the total, or put small teams together, so that no part can be calculated. But first I'd ask what the report is for. Perhaps one number for the whole company is all that anybody needs."

**Weak answer:** "Yes. There are no names, so it's anonymous." (Nobody needs a name if there are only four people.)

**Interviewer follow-up:** *And if you round all the numbers to tens?*

**Answer:** "Not here. I try it: 190 minus 70 minus 100 is 20 again. That's chance, but I can't trust chance. Rounding makes the numbers less exact. It doesn't hide them. So I'd still make the groups larger, or leave out the total."

## Group 5: One column too many

*9*, says the machine. Gopal comes down with two glasses of tea. There's a blue piece of paper on his sleeve. It's the corner of a card. So now they know who wrote the next one.

These questions belong to chapter 5, [Happy birthday from the milk van](#ds-columns).

### Q16. Three programs say SELECT * on the same table. Today, somebody adds the column "allergy". What does each of them see tomorrow?

> **The idea:** Ask *when* the star is turned into a list of columns.

> **Scenario:** The table `lunches` has two columns today: the day, and the number of the resident. One program has the right to the whole table. One reads a view that was made with `SELECT *`. The third one has the right to exactly these two columns, by name.

**A good answer:** "The first one sees the allergies tomorrow, and nobody has decided that. The right for the table also counts for new columns, and the star is read again with each query. The second one sees nothing new. When you make a view, PostgreSQL writes down the columns of that day. The third one stops with an error. Its star now includes a column that it may not read. That's annoying at seven in the morning, but it's the best of the three mistakes: it's loud, and it shows nothing. So I name the columns in the program and in the right. And I put allergies into a table of their own."

| Who asks | Tomorrow |
|---|---|
| Right for the whole table | sees `allergy` |
| View, made with `SELECT *` | sees the old columns |
| Right for two columns | `permission denied for table lunches` |

**Weak answer:** "All three see it, a star is a star." (It isn't. It's a list, and it's made at different times.)

**Interviewer follow-up:** *Is it the same in SQL Server?*

**Answer:** "For the view, nearly. It also keeps the old columns. But after a change of the table, it can show wrong things, until somebody runs `sp_refreshview`. So I don't write a star into a view there, either."

### Q17. An app shows the name of a neighbour. In the background, the server sends the whole row, with the telephone number and the birthday. A colleague says: "Nobody sees that." What do you say?

> **The idea:** What reaches the browser has been given away. It doesn't matter what's drawn on the screen.

**A good answer:** "I'd open the page with him, press one key, and show him the answer of the server. It has six fields, and the screen shows one of them. Everybody who can use the app can do the same, and a small program can collect it for all the neighbours. So hiding on the page isn't closing. The answer must be made from a list of allowed fields: here, that's only the name. I'd do the same in the other direction. If a form sends more fields than it has boxes, the server doesn't save them. And the login of the app only gets the columns that some page really shows."

**Weak answer:** "We could hide it better, or encrypt it in the browser." (The browser would need the key for that. Then the reader has it, too.)

**Interviewer follow-up:** *But the page for the managers needs the telephone number.*

**Answer:** "Then there are two answers for two kinds of people, and the server decides which one, from the sign-in. I wouldn't send everything to everybody and let the page choose."

## The last card

### Q18. You're testing a page. By accident, you see something private about a colleague. What do you do?

> **The idea:** Write down where the hole is, and not what's behind it.

There's only one card left on the line. Sonu knows the handwriting. It's small and neat, and the last letters lean a little to the right. It looks like a seam.

Asha has been standing at the door for some time, with a needle in her collar.

> **Sonu:** "I stop," he says. "I don't look any further, only to be sure. I write down where the hole is, so that somebody can close it. I don't write down what I saw."
>
> **Lata:** "And then?"
>
> **Sonu:** "Then the person should hear it. In a company, I go to whoever is responsible for data protection, and they decide who does it. And if somebody asks me what I saw, I say that I can't say."
>
> **Asha:** "And if everybody wants to buy you a green bag?"

Sonu turns red.

> **Sonu:** "Then I say: *not the bag.*"

**A good answer:** "I stop at once. I don't open a second page to see if it works there, too. I write down the place, the time and what I did, but not the content. If I've made a picture of the screen, I don't send it to anybody. I ask if it's still needed, and then I delete it. I report it on the same day, to the team and to the person who's responsible for data protection. I don't talk about it with others, not even as a funny story without a name. And I don't act as if I knew nothing when the person asks me. When it's clear who tells her, she hears it: somebody has seen something, where the hole was, and that it's shut now."

**Weak answer:** "I send my team a picture, so that they can see how bad it is." (Now ten more people have seen it.)

**Interviewer follow-up:** *Why do you want to report it if you're the only one who saw it?*

**Answer:** "Because I don't know that. I only know that I'm the first one who says something."

## The answer that forgets somebody

Look at question 12 again. Sonu's first answer had no mistake in it. In many interviews, it would even get a good mark. But it was an answer about a database, and the question was about a person.

That happens most easily with the things that you know best. So after each technical answer, ask one more question:

| Your answer | What's still missing |
|---|---|
| "I've closed the hole." | Who has looked through it? |
| "I've taken the right away." | What can't she do tomorrow morning? |
| "The report has no names." | Who recognizes themselves in it? |
| "The test is green." | What must people still be able to see? |

You don't need many words for it. One sentence is enough: *"And then I'd tell the person it belongs to."* You can say it calmly, at the end of your answer.

> **Limit:** don't tell a sad story after each answer. If the question is about `USING` and `WITH CHECK`, explain `USING` and `WITH CHECK`. The person belongs in the answer when something has happened, or when something is about to change for them.

## Rapid-fire round

You know most of these from the chapters. Cover the right column with your hand, and answer each one in one short sentence. But be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| User or role? | A person or a program signs in. A role is a ring of keys |
| Can a right be there twice? | Yes, and then one `REVOKE` isn't enough |
| What does `PUBLIC` mean? | All roles, also those that don't exist yet |
| REVOKE or DENY? | Take a key back, or forbid it. PostgreSQL has no `DENY` |
| Turn off or delete an old login? | Turn it off first, and delete it when it's been quiet for long enough |
| Row security is on, and there's no policy. Who sees what? | The owner sees everything, the others see nothing |
| USING or WITH CHECK? | The row as it is, or the row as it will be |
| Two normal policies: *and* or *or*? | *Or*. For *and*, there's `RESTRICTIVE` |
| What does `UPDATE 0` mean? | For you, there's no such row |
| Where does the number of the user come from? | From the sign-in, never from the address |
| How long may this number live? | As long as one transaction |
| *Not yours* or *doesn't exist*? | The same answer for both |
| When is a sum private? | When somebody can calculate one person from it |
| Whose rights does a view use? | The owner's, unless you say `security_invoker` |
| Which columns should a user of the page not change? | Those that a policy asks for |
| Somebody saw the wrong page. What comes first? | Turn it off. Then the person, and then the repair |

## Key takeaways

*0.* The machine gives a long, tired sound. Then something in the door says *click*.

The line is empty. Eighteen pegs hang on it, with nothing between them. On the stairs sit Babu, Asha, Shyam and Gopal. It's become a little like a theatre.

> **Lata:** "Well," she says, and she closes the last button of the jacket. "We'll call you."

Everybody claps. Sonu makes a small bow. Then he opens the machine and takes out his only white shirt.

It's pink.

It isn't a little pink, so that you could say it's the light. It's as pink as an ice cream for children. Nobody says a word. Sonu puts his arm into the machine, up to the shoulder. Right at the top, something is stuck to the metal. He pulls it off. It's a very small red sock, and there's a bell on it.

There are only three others like it. Moti is wearing them.

> **Lata:** "Did you look inside before you put your shirt in?"
>
> **Sonu:** "I looked at the *shirt*," he says.

An hour ago, he explained very well that you mustn't trust a connection just because it looks empty.

- Give people the role for the work. Don't copy a colleague.
- After you've taken a right away, look at what's still there.
- A test for rights has two halves: this must be closed, and this must be open.
- Two normal policies add up. Write down the number of rows first.
- What the last user left behind belongs to the next one. So clean up, or use a value that ends by itself.
- A hidden number isn't hidden if the total stands below it.
- When something has gone wrong, there's a person at the other end. Say that, too.
- Look into the machine first.

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. Then take the next three.
- Do it with your hands: [three keys for the school library](#labs/lab-ds-own-keys), [three drivers and one list](#labs/lab-ds-rows) and [the tablets at the music school](#labs/lab-ds-one-login).
- Which chapter felt weak? Read its production checklist once more. Many interview questions come from there.
- Many of these jobs also ask for SQL: [queries, joins, groups and windows](#sql-interview-tier1).
- Go on with [part 2](#ds-interview-tier2): masks, keys, copies, exports, and the question who has looked. It's Monday, and it's the real interview.

## Sources

- PostgreSQL: [GRANT](https://www.postgresql.org/docs/current/sql-grant.html) and [REVOKE](https://www.postgresql.org/docs/current/sql-revoke.html)
- PostgreSQL: [ALTER DEFAULT PRIVILEGES](https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html)
- PostgreSQL: [Predefined roles](https://www.postgresql.org/docs/current/predefined-roles.html)
- PostgreSQL: [Row security policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- PostgreSQL: [CREATE POLICY](https://www.postgresql.org/docs/current/sql-createpolicy.html)
- PostgreSQL: [Settings for connections](https://www.postgresql.org/docs/current/runtime-config-connection.html)
- PostgreSQL: [CREATE VIEW](https://www.postgresql.org/docs/current/sql-createview.html)
- Microsoft Learn: [Database-level roles](https://learn.microsoft.com/en-us/sql/relational-databases/security/authentication-access/database-level-roles)
- Microsoft Learn: [sp_refreshview](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sp-refreshview-transact-sql)
- OWASP: [Broken Object Property Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/)
