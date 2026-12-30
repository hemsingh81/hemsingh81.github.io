---
title: Interview bank · Tier 2, masks, keys, copies, exports and logs
track: Who May See What, from Zero
date: 2026-12-30
summary: Eighteen questions for people who look after real data. Four stars that hide nothing, a key that somebody has deleted, a list without names in which everybody is alone, a birthday card for somebody who was deleted, and an example that you mustn't tell. Each one has a good answer, a weak answer and a follow-up. The small programs on the page ran for real.
---

It's Monday, ten o'clock, and the interview is real. Sonu knows a story, and with it, he'd surely get the job. It's true, it's funny, and it's about a neighbour. In an hour, somebody will ask him for exactly this story.

After this page, you know 18 questions for people who already look after data. And you can tell an example from your work without giving anybody away.

## Learning objectives

After reading this page, you'll be able to:

- Answer 18 questions about masks, encryption, copies, exports and logs.
- Ask back when somebody says *it's encrypted* or *there are no names in it*.
- Tell an example from your work without harming the people in it.
- Ask your interviewer a question that shows how you think.

## In short

This is part 2 of the interview bank: **Q19 to Q36**. It covers chapters 6 to 10: masks, keys, copies for testing, files that leave the house, and the question who has looked. Part 1 is [names, rows, one login and columns](#ds-interview-tier1).

In part 1, most mistakes were in a setting. Here, all the settings can be right. The data has only gone to another place: into a mask that somebody can count, into a file, into a test, into a log. So the good answers often begin with a question back.

If you're new to this, read chapters 6 to 10 first.

We ran the small programs and the PostgreSQL commands. The sentences about Azure, Power BI and Fabric come from Microsoft's documentation, December 2026. Nothing on this page was run there. And it isn't legal advice: where rules and deadlines count, ask the people who are responsible for them.

## Monday, ten o'clock: the pink shirt

The office is on the second floor, above a shop that rents out wedding bands. It's December, and in December, half of Jaipur gets married. So downstairs, eleven men are practising the trumpet. They always play the same three notes.

Shweta opens the door. She looks at Sonu's face. Then she looks at his shirt.

It's still pink. Radha has washed it once more, and now it's very clean and pink.

> **Shweta:** "Good morning," she says. She's trying very hard not to laugh. "I'm sitting here at the front. I'm not in there. I know you."

In the room, there are two people whom he has never seen. Sanjay looks after the security of eleven companies. He has a pencil behind his ear, and he has forgotten it there. Rekha looks after the rules, the contracts, and everything that's called private. In front of her, there's an empty sheet of paper.

Sonu sits down. In his pocket, something rings, very quietly. Sanjay feels for his telephone.

> **Sonu:** "That's me," he says. "It's a sock."

Rekha writes something down.

## Before you answer, ask one question back

At this level, a fast answer is often the wrong one. Many questions leave something out, and the interviewer waits to see if you notice it. Four short questions help nearly every time:

| When somebody says | Ask back |
|---|---|
| "It's hidden." | How many are left, for somebody who knows a little? |
| "It's encrypted." | Against whom, and where's the key? |
| "It's only a copy." | Who has it, and until when? |
| "We log everything." | Who reads it? |

```mermaid
flowchart LR
  A["Table"] --> B["Mask"]
  A --> C["Copy"]
  A --> D["File"]
  A --> E["Log"]
  C --> F["Who has it?<br/>Until when?"]
  D --> F
  E --> F
```

Ask one question, wait for the answer, and then begin. If you ask four at once, it sounds as if you don't know the answer.

## Group 6: Masks

> **Sanjay:** "Let's begin with something easy," he says.

People who say that never begin with something easy.

These questions belong to chapter 6, [How many times may I ask?](#ds-masks).

### Q19. A list hides two of the six digits of each staff number. The first two digits are the year in which somebody started. How well is the person hidden?

> **The idea:** Don't count the stars. Count the people who are left.

> **Scenario:** The list shows `20**17`. In 2020, twenty-five people started. They got their numbers in order, from 200001 to 200025.

**A good answer:** "Not at all, I'm afraid. It looks as if a hundred numbers were possible, because two digits are missing. But only twenty-five people started in that year, and their numbers go from 1 to 25. So the last two digits are already the person. `20**17` is number seventeen, and nobody else. The stars stand exactly where there are only zeros. So before I choose a mask, I ask what everybody in the company knows already. Then I count how many real people still fit. If the reader needs the person, I show the name. If not, I leave the number out."

**Weak answer:** "Two of six digits are hidden, so it's about a third." (Digits aren't people. Here, a third of the number hides nothing.)

**Interviewer follow-up:** *And if we show only the last digit?*

**Answer:** "Then two or three people of that year are left, and in the whole company, about a tenth of everybody. That's better. But I'd still ask what the reader does with one digit. If there's no answer, I'd leave it out."

### Q20. An analyst sees only zeros in the salary column, because it's masked. She writes her own queries. How many questions does she need to find one salary?

> **The idea:** If the filter sees the real value, each question cuts the rest in half.

> **Scenario:** It's Azure SQL with dynamic data masking. The salaries are between 20,000 and 200,000, in steps of 1,000.

**A good answer:** "Eight at most. The mask only changes what's shown. The `WHERE` still works with the real value. So she asks: *is it 111,000 or more?* If the line comes back, it's yes. Each question cuts the rest in half. There are 181 possible values, and after eight questions, there's one left. I've counted it with a small program: seven or eight, for each of them. So this mask is fine on a page with fixed queries. For somebody who writes SQL, it isn't a lock. There, I'd take the right to the column away. She probably needs an average for each department, and she can get that from a view with groups that are large enough."

**Weak answer:** "Never, she only sees zeros." (She doesn't have to see the number. It's enough to see if the name comes back.)

**Interviewer follow-up:** *Could you notice that she's doing it?*

**Answer:** "With auditing, perhaps. Eight queries on the same person, with a border that comes closer and closer, look strange. But somebody would have to read it. I'd rather make it impossible."

### Q21. When somebody calls, the support team must check who it is. Now their screen shows the date of birth, so that they can compare. How would you do it?

> **The idea:** Let the caller say it, and let the computer compare it. Then only a yes or a no goes out, and you can count those.

**A good answer:** "Now, everybody in the team sees all the dates of birth. And there's a second problem. A friendly person quickly says: *You're born on 14 March, aren't you?* Then the caller knows it, no matter who they are. I'd turn the direction round. The caller says the date, the support types it in, and the screen only says *fits* or *doesn't fit*. That tells something, too. So the box only takes the whole date, and the program counts the wrong tries for this customer, and after three, there's another way, for example a call back to the number that we already have. The count is saved first, and only then is the answer shown. And I ask if the team needs this check at all. Pankaj's list for the telephone has no such box, because he only takes messages. Here, they change things in the account. And a date of birth is weak, because many friends know it. For something important, I'd use a code in the app."

**Weak answer:** "I'd mask the year." (Then they still read the day and the month aloud.)

**Interviewer follow-up:** *A caller gets very angry, because she's forgotten the date that she gave us.*

**Answer:** "Then the support needs a sentence that they're allowed to say, and a second way that really works. If the only way is a no, somebody will have pity one day, and help. That isn't their mistake. It's a hole in the process."

## Group 7: Keys

The trumpets stop. Then they begin again, a little higher.

> **Rekha:** "They have a wedding tonight," she says. It's the first thing that she's said.

These questions belong to chapter 7, [Please don't tell Raju](#ds-sealed).

### Q22. A provider writes to you: "All data is encrypted." Which two questions do you ask?

> **The idea:** *Encrypted* is half a sentence. The other half is: against whom?

**A good answer:** "First: where is it opened again, and who stands there? If they mean the way over the internet, it's opened on their server. If they mean the disk, it's opened when the database reads it. Both are good and normal. They help against somebody who listens, or who steals a disk. They don't help against an administrator of the provider, or against somebody who has stolen a password. Second: who has the key? If they keep it themselves, beside the data, they can read it. If it's only with us, they can't. But then we have to look after it, and searching in the data gets difficult. So I'd ask the boss which thief we're afraid of. Then I know which answer I need."

**Weak answer:** "Which method? Is it AES-256?" (It nearly always is. The method is hardly ever the weak place. The key is.)

**Interviewer follow-up:** *They write back: "The key is in a vault, and only authorised persons can reach it."*

**Answer:** "Then I ask who they are, how many there are, and if we can see when somebody has used it. *Only authorised persons* is a sentence that's true everywhere."

### Q23. With Always Encrypted, a colleague wants to encrypt the column "town" in the deterministic way, because a report counts the patients for each town. Do you agree?

> **The idea:** What the database can count, the administrator can count, too.

> **Scenario:** There are 400 patients in three towns. The encrypted column has three different values. One is there 260 times, one 110 times, and one 30 times.

**A good answer:** "No, not for this column. Deterministic means that the same town always looks the same. That's why the database can count it. But whoever sees the table can count it as well. The value with 260 lines is surely the large town, and the one with 30 is the village. So the administrator reads all three, and never needs a key. I'd take randomized. Then the report has to count in the app, where the data is open anyway. With 400 lines, that's no work. I use deterministic only if I have to search for an exact value, and if there are very many different ones, such as a customer number."

**Weak answer:** "Yes, it's encrypted either way." (It's encrypted, and everybody can guess it.)

**Interviewer follow-up:** *And if it's four million lines, and the app can't count them any more?*

**Answer:** "Then I'd ask if the town has to be secret against this administrator. If yes, I'd look at enclaves, a protected area in the server, and test it. If no, I'd leave the town open and encrypt what really hurts. The diagnosis, for example."

### Q24. On Friday, somebody deleted a key in the key vault, because "nobody knew what it was for". On Monday, the app can't open a column. What do you do?

> **The idea:** A lost key is lost data. But *deleted* isn't always *lost*.

**A good answer:** "I stay calm, and I don't create a new key with the same name. A new key can't open anything old. First I look into the list of deleted keys. In Azure Key Vault, a deleted key can be brought back for 7 to 90 days, and new vaults have that switched on. So on Monday, it's normally still there. I bring it back, and I test with one line if the app can read it. Then I find out who could delete it, and why that person needed the right. And I switch on *purge protection*. Without it, somebody with enough rights can remove the deleted key for good before the time is over. I tell the team before, because nobody can switch it off again. The last step is the most important one. Next to each key, it should say what it opens, and who has to be asked."

**Weak answer:** "I restore the database from the backup of Friday." (The data in the backup is shut with the same key.)

**Interviewer follow-up:** *And if it's really gone, for good?*

**Answer:** "Then the column is gone, too. I say that on the same day, and I don't promise anything. After that, I look for places where the value also exists: at the customer, in a contract, on paper. And I'd write down that we had never tested the copy of the key. That's usually how such a story begins."

### Q25. Sealed letters are stored in a table, and only one person has the key. From now on, a colleague should read them, too. Do you give him the key?

> **The idea:** Not a second key for the same lock. A second box for the same letter.

**A good answer:** "No. If two people use the same key, I can't take it away from one of them. In a good design, each letter is shut with its own small key, and only this small key is shut with the reader's padlock. So he makes a padlock of his own. The first reader opens the small keys, and she shuts them once more, with his. The letters themselves don't change, and they're stored only once. Each reader has a line of their own, in a second table. I check the fingerprint of his padlock, and from now on, each new letter gets a box for him, too. And I tell the people who write the letters *before* I do it. Somebody promised them that there's only one reader."

In Chaabi Ghar, Pankaj helps with the letters until the end of January, as planned. This is the second table, and the line for the day after that:

```sql
CREATE TABLE letter_keys (
  letter_id int  NOT NULL REFERENCES letters,
  reader    text NOT NULL,
  key_box   bytea NOT NULL,
  PRIMARY KEY (letter_id, reader)
);

DELETE FROM letter_keys WHERE reader = 'pankaj';
```

**Weak answer:** "Yes, but he has to promise that he keeps it safe." (He will. And one day, he'll get a new telephone.)

**Interviewer follow-up:** *After the DELETE, can he really not read the old letters any more?*

**Answer:** "Not in our table. But what he has read, he has read. And he may have saved a small key or a letter. If I'm really afraid of that, the letters have to be sealed again, with new small keys. That still doesn't take back a copy. So I tell people before they get the right, and not after."

## Group 8: Copies

Sanjay takes the pencil from behind his ear and looks at it, surprised. Then he writes his first note.

These questions belong to chapter 8, [Good evening, Geeta!](#ds-test-copy).

### Q26. A student gets a list of 1,000 patients, without names. How do you find out if it's safe?

> **The idea:** Count how many people are alone in their row.

> **Scenario:** For each patient, the list has the date of birth, the sex, the postcode, and the kind of visit.

**A good answer:** "First I ask who has allowed this list at all. Then I group by everything that somebody else could know, and I count the groups with only one person. The kind of visit isn't one of these columns. That's the secret. I tried it with 1,000 invented patients. With the date of birth, the sex and the postcode, all 1,000 are alone. So each line is a person, and a neighbour can find the visit. With the *year* of birth, 616 are still alone. With only the decade, it's 32, and those are the ones who'd be recognised. If I also leave out the postcode, nobody is alone any more, and the smallest group has 38 people. I also count the groups of two or three, because they're too small as well. And I'd ask the student what the work is about. Nobody needs the birthday for a study about ages."

```sql
SELECT count(*) AS alone
FROM (
  SELECT 1
  FROM patients
  GROUP BY born, sex, postcode
  HAVING count(*) = 1
) AS x;
```

| What's in the list | Alone in their row |
|---|---|
| Date of birth, sex, postcode | 1,000 of 1,000 |
| Year of birth, sex, postcode | 616 |
| Decade, sex, postcode | 32 |
| Decade, sex | 0 |

**Weak answer:** "There are no names, so it's fine." (With 1,000 people, there are 1,000 names in it. They're only written in another way.)

**Interviewer follow-up:** *In one group of 38 people, everybody came for the same blood test. Is that a problem?*

**Answer:** "Yes. Then I don't need to know which line is my neighbour's. It's enough to know that he's in this group. So I also look if the secret is different inside each group."

### Q27. Marketing says: "We don't give any addresses to the advertising company. We only send them the hash of each email address." Is that anonymous?

> **The idea:** The same address always gives the same hash. So the hash is a name, too.

**A good answer:** "No. The advertising company doesn't have to calculate anything back. It takes the addresses that it already has, makes the hash of each one, and compares. If two are the same, it knows: this person is our customer, too. That's even the purpose. Without it, the list would be useless for them. If a stranger finds the file, the hash helps only a little, because many addresses are easy to guess. And it doesn't hide the people at all from a partner who has a list of their own. I'd say it to marketing in this way: *we tell them which of their people are our customers*. Then the question is if our customers know that, and if they've said yes. Our person for data protection has to answer that, and not I alone."

**Weak answer:** "Yes, a hash can't be calculated back." (That's right, and nobody needs to.)

**Interviewer follow-up:** *And with a secret key in the hash?*

**Answer:** "Then the partner can't compare any more, and the list is worth nothing to them. You can see from that what the plain hash was for."

### Q28. You need a copy of the real system for one night, because of a difficult mistake. What do you do before you switch it on?

> **The idea:** A copy doesn't know that it's a copy. It goes on with its work.

> **Scenario:** The system sends reminders by email, it takes money from bank accounts at two in the morning, and 4,000 messages are waiting to be sent.

**A good answer:** "First I ask if I need it at all. Often it's enough to know the shape of the data. If I really need it, the order matters. *Before* the first start, I cut the way out: no email, no text messages, no bank. Only one test address is allowed. Then I start the database alone, without the app. Jobs inside the database can start with it, and that's why the way out is shut first. I stop them, and I empty the queue with the 4,000 messages. In the copy, I replace the passwords and keys with others that only work there. After that, I replace names, addresses and telephone numbers. A count has to say zero for real ones. Only then do I start the app. The copy has a name in big letters, a list of people who may use it, and an end: tomorrow at noon. I put that in my calendar *now*."

**Weak answer:** "I copy it, and I'm careful at night." (At two in the morning, the job for the bank is more careful than you. It's very punctual.)

**Interviewer follow-up:** *Why isn't it enough to replace the addresses?*

**Answer:** "Because I'll forget a column. If the way out is closed, a forgotten address is only a mistake in a copy. If it's open, it's a message to a real person at night. Two locks, for two different mistakes."

## Group 9: Out of the house

Sonu reaches for his glass of water. It rings. Sanjay puts his hand on his telephone, and then he remembers.

These questions belong to chapter 9, [Who's Radha?](#ds-exports).

### Q29. Each month, a customer gets an Excel file. A colleague takes last month's file, and deletes what the customer mustn't see. What do you change?

> **The idea:** Whoever begins with everything has to find each secret. Whoever begins with nothing doesn't.

**A good answer:** "The direction. If he begins with the full file, he has to be right each month, in each corner: hidden columns, a second sheet, a comment, a pivot table that still has the old rows inside. One day, there's a new column, and nobody thinks of it. I'd begin with an empty file. We ask the customer what they need. Then there's one view with exactly these columns. A program with its own small login reads this view and nothing else, and it writes a plain file. So a new column in the table doesn't go out by itself. We write down who gets it, what for, and until when. And once a year, we ask if anybody still opens it."

**Weak answer:** "A second person checks the file before it goes out." (That's good as an extra. But two tired people also miss a hidden sheet.)

**Interviewer follow-up:** *Why not simply a PDF?*

**Answer:** "If they only want to look at it, yes. But I make it from the small view, and not from the full file with black bars. Under a black bar, the text is often still there. If they have to calculate with it, they'll type it in again, and then there are mistakes. That's why I ask first what they do with it."

### Q30. In Power BI, each regional manager sees only her region. One of them asks if she may correct a title, so somebody makes her a Contributor. On Tuesday, she can see all regions. Why?

> **The idea:** Rules for rows are for readers. Whoever may build walks past them.

**A good answer:** "Because the row rules in the model only count for people who only read it. Admins, members and contributors of the workspace can change the model, so the rules don't stop them. Nobody has broken anything. The small right for the title was a big right for the data. I'd make her a Viewer again. Then I'd correct the title for her, that takes a minute. If she often builds pages, the model goes into a workspace of its own. There, she only gets the right to use it, and the rules count for her again. She builds her reports in a second workspace. And I'd check who else has become a Contributor in the last year, because of a title."

**Weak answer:** "The rule for her region has a mistake." (The rule is right. It just isn't asked.)

**Interviewer follow-up:** *Do you tell the other regional managers?*

**Answer:** "I'd tell our person for data protection first, and what was open from when to when. If I can, I look into the log to see if she opened or exported other regions. Perhaps she only changed the title. Then that's what we say."

### Q31. Your data is in a lake. In SQL, each branch sees only its own rows. A colleague opens the same table in a notebook, and he sees everything. Where's the mistake?

> **The idea:** The rule hangs on one door, and the house has several.

**A good answer:** "First I look at why he can open the files at all. Perhaps he may build in the workspace, or he has the right to read all the files. If he doesn't need that, I take it away today. Then I look at the plan. The rule was written in SQL, so it's only asked when somebody comes through SQL. A notebook reads the files directly. And a report that has imported the rows is a third door. So I draw all the doors first: SQL, notebooks, reports, exports, and the files themselves. Then I have two ways. Either the rule goes to the data, for example as a role in OneLake, and I test it through each door, with a normal user. Or the branches get their own table that only contains their rows. Often, that's simpler. And I check who's an Admin, a Member or a Contributor, because a role in OneLake normally doesn't stop them."

| Door | Is the rule in SQL asked? |
|---|---|
| A query through the SQL endpoint | Yes, if the endpoint uses the rules in SQL |
| A notebook that reads the files | No |
| A report that has imported the rows | No, it needs its own rule |

**Weak answer:** "I'd forbid notebooks for everybody." (Then somebody downloads the files, because the work still has to be done.)

**Interviewer follow-up:** *How do you prove to me that it's closed now?*

**Answer:** "With a table on paper. The doors are on the left, two test users are at the top, and in each box, there's the number of rows. I fill it in myself, and not from the documentation."

## Group 10: Who looked, and what goes

Downstairs, somebody drops a drum. It rolls for a long time.

These questions belong to chapter 10, [Reason: the goat](#ds-who-looked).

### Q32. "We're safe. We log every access, two million lines a day." What do you ask?

> **The idea:** A log that nobody reads protects nobody.

**A good answer:** "Three things. *Who reads it?* Nobody can read two million lines, so I'd choose the few looks that could really hurt somebody. The rest is only noise around them. *Who's in it?* If all lines have the name of the app, I still don't know which person it was. *Who can change it?* If the administrators can, it doesn't tell me anything about the administrators. Then I'd make a test. I open one certain record at 10:14 today, and I ask the team tomorrow: *who looked at it, and why?* If they need more than five minutes, we don't have a log. We have a heap. And it's a dangerous one, because such a log knows a lot about our own people, too. So it needs a last day."

**Weak answer:** "Very good, then we've got everything if something happens." (Then you have two million lines, and one afternoon.)

**Interviewer follow-up:** *What would you put on the first page of the report, for the person who reads it each week?*

**Answer:** "Only what's unusual: somebody who opened many more people than last week, looks at night, looks at people from their own team, and requests that were refused. Ten lines at most. If there are fifty each week, nobody reads them after a month."

### Q33. A customer has asked you to delete her data. You did it. Three weeks later, she gets a birthday card from you. What has happened?

> **The idea:** You've deleted a row. She was a person in many rooms.

**A good answer:** "She was still somewhere else. I follow the card backwards. Where does the card program get its list? Often from an export that marketing made in the summer, because they wanted to be quick. Nobody has deleted anything in this file. Or somebody restored a backup, and she came back with it. Or the clean table is built again each night from older files. So I need a list of all places where a customer can be, and deleting goes along this whole list. Some places, such as backups, only forget after a few weeks. We say that openly. And after each restore, the deletions have to run again. For that, I keep a very small list with only the numbers of the deleted people, and not their names."

**Weak answer:** "Strange. In our table, she's gone." (She doesn't get cards from your table.)

**Interviewer follow-up:** *Isn't your small list also data about her?*

**Answer:** "Yes, a little. That's why there's only a number in it, and it has one purpose: to keep her deleted. How long we may keep it, and what we have to keep because of other rules, I'd ask the person who's responsible for that. I wouldn't decide it alone."

### Q34. In the log, you see that a colleague has opened the record of his neighbour, fourteen times in a month. He has the right to open it. What do you do?

> **The idea:** The log shows a look. It doesn't show the reason, and it isn't a judgement.

**A good answer:** "I don't go to him, and I don't tell the team. First I check if I've read it correctly. Is it really the same person, and is it perhaps his job? Maybe the neighbour is a customer who calls every second day. If there's still a question, I pass it on to the people who are responsible, for example data protection and his boss. There should be a rule for that, written on a quiet day. They ask him, and he gets the chance to explain it. I write down what I've seen, and I open nothing else about him out of curiosity. Because now I'm the one who's looking at something private. And afterwards, I'd ask why it took a month."

**Weak answer:** "I'd take away his rights at once." (Perhaps he's the only one who helps this customer. If it's urgent, the people who are responsible decide that, quickly, but not I alone.)

**Interviewer follow-up:** *He says: "I was allowed to. The system let me in."*

**Answer:** "Both are true, and it isn't an answer. The right says that he may open records for his work. It doesn't say that everything he opens is his work. The question isn't *were you allowed to*, but *what for*."

## The last two questions

### Q35. "You live with eight people, and all of them are in your database. Tell us about the worst thing that has ever come out."

> **The idea:** They want to hear how you think. They don't need to know who it was.

Sonu has waited for this question since Saturday. He knows so many good stories! There's one about money. There's one about a letter. There's one about a green bag, and with that one, everybody always laughs. They'd remember him.

He leans forward. He opens his mouth.

In his pocket, it rings.

Stop here for a moment. What would you tell them?

He looks at the pencil, and at the empty sheet, and at the door. Behind it sits somebody who knows all eight of them by name. And these two will have lunch with her at one o'clock.

> **Sonu:** "I can't say," he says.

It's suddenly very quiet. Even the trumpets have stopped.

> **Sanjay:** "You can leave out the names."
>
> **Sonu:** "There are only nine of us. If I leave out the name, you only need one question to Shweta at lunch, and then you've got it." His ears are as pink as his shirt. "I can tell you about the hole."

Rekha puts down her pen.

**A good answer:** "I can't tell you the worst thing. It belongs to somebody who isn't in this room. But I can tell you about a hole. We had a page that gave everybody the same friendly answer, no matter if it knew a number or not. We were proud of that. But for a number that it knew, it needed two seconds longer. So a stranger with a watch could find out who's in the list. All the rights were correct, and there was no mistake in the text. We put the slow work behind the answer, and now both take the same time. Since then, I don't only read what a page says. I also look at what it does."

**Weak answer:** "There was a neighbour with money problems, and everybody saw it! But please don't tell anyone." (Now two more people know it. And they also know what you'll say about *them* one day.)

**Interviewer follow-up:** *What if we'd insisted?*

**Answer:** "Then I'd have said it once more, politely. And I'd have thought about whether I want to work here."

Rekha picks up her pen again. She writes one line, and she underlines it twice.

### Q36. "Do you have a question for us?"

> **The idea:** Ask something that you really want to know. The best question is about something that's in the room.

> **Sonu:** "Yes. I sent you two pages about myself. Who has looked at them?"

Sanjay smiles. It's a nice question. He opens his computer to answer it. He clicks once, and once more. Then he stops smiling.

> **Sanjay:** "It's in the folder *Applications*," he says slowly. "And the folder is open for …" He scrolls. "For everybody. Forty-three people. And there are old ones in it. This one is from the year before …"

He turns the screen, so that Rekha can see it. So Sonu could see it, too. He looks at the ceiling.

> **Sonu:** "You shouldn't show me that."

Sanjay shuts the computer very quickly.

> **Rekha:** "And who has opened it?" she asks.

Nobody answers. Downstairs, one single trumpet tries the three notes. The third one is wrong.

> **Rekha:** "No," she says to Sonu. "We can't tell you."

**A good answer:** "Yes, I've got one. *Who can see my application, and when is it deleted?* I'm not asking to test you. For this job, I'd like to know how you do it for yourselves. If you know the answer, I know that I can learn something here. If you don't, I know what my first week could look like."

**Weak answer:** "No, everything is clear." (You've just spent an hour with questions about other people's data. Your own is in this building.)

**Interviewer follow-up:** *And if the answer is embarrassing for us?*

**Answer:** "Then I say thank you, because you looked. Most people say that they'll check it later."

## An example without a person

In nearly every interview, somebody asks for an example from your work. Good examples are about real trouble, and real trouble belongs to real people, or to a company to which you've promised something. You can still tell it. Take out the person, and keep the hole:

| Leave out | Keep |
|---|---|
| Name, job, town, date | "In a small group", "one evening" |
| What the secret was | How it could get out |
| The customer, and the exact number | The size: "about four thousand" |
| Who made the mistake | What you've changed since then |

Then make a test, as in question 26. *How many people could it be, for somebody who knows a little?* If the listener knows your old company, "the only woman on the night shift" is a name.

If somebody insists, one friendly sentence is enough: *"I can't say that, but I can tell you what we've changed."* You'll hardly ever lose a job with this sentence. In a job with private data, it's the best example that you can give.

> **Limit:** don't hide behind it. If you answer everything with *I can't say*, nobody knows what you can do. Practise two or three examples at home until they're clear without a person in them.

## Rapid-fire round

You know most of these from the chapters. Cover the right column with your hand, and answer each one in one short sentence. But be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| What does a mask change? | What's shown. Not what's stored |
| Mask before or after the filter? | It's safer if the mask comes first. In Azure SQL, the filter comes first |
| How many questions for four digits, digit by digit? | Forty, and not ten thousand |
| What does TDE protect? | The files and the backups, not the answer of a query |
| Public or private key: which one shuts? | The public one. Only the private one opens |
| Randomized or deterministic? | Randomized, unless the database has to compare |
| What's a fingerprint of a key for? | To check that it's the right padlock |
| What makes a deleted key come back? | Soft delete, for 7 to 90 days |
| Pseudonym or anonymous? | With a pseudonym, there's a way back |
| What's a quasi-identifier? | Not a name, but together with others it works like one |
| Where do you get difficult test cases? | You invent them, from the shape of the real data |
| What travels with an embedded chart? | The whole workbook |
| Who isn't stopped by row rules in Power BI? | Everybody who may change the model |
| When is a row gone from a Delta table? | When the old files are removed, too |
| What belongs in a log of looks? | Who, when, whose, what, why. Never the content |
| Allowed or right? | The right opens the door. The purpose says if you should go in |

## Key takeaways

At ten past eleven, the door opens. At the front, Shweta is sitting behind her screen. She's typing something. The screen is black.

> **Shweta:** "And?"
>
> **Sonu:** "I can't say," he says.

She looks at him. Then she laughs so loudly that a trumpet answers from downstairs.

At half past five, his telephone rings. He's sitting in the yard, and Moti is chewing on his bag.

> **Sanjay:** "The folder is shut," says the voice. "Since 11:52. We've written to all five people who applied this time, and to the old ones, too. We told them that it was open, and for how long. You were the only one who'd asked." He clears his throat. "We need somebody who finds out what else is open. Two afternoons a week. Can you start in January?"

Sonu says yes. He says it a little too loudly.

> **Sanjay:** "And Rekha has a question. It isn't an official one. What was that with the sock?"

Sonu looks at Moti. She has four feet, and three of them ring.

> **Sonu:** "That one I can tell you," he says. "She's a goat."

- Don't count stars. Count the people who still fit.
- *Encrypted* needs a second half: against whom, and where's the key?
- A row without a name can still be one person. Count who's alone.
- A copy goes on working. Shut the way out before you switch it on.
- Begin a file with an empty sheet, and not with everything.
- A rule at one door doesn't count for the others.
- Deleting means going through all the rooms.
- Talk about the hole, and never about the person.
- Ask who has looked at your own two pages.

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. Then take the next three.
- Write down two examples from your own work, and take the people out. Read them to somebody. Can they guess who it was?
- Do it with your hands: [the lost green bag](#labs/lab-ds-masks), [the birthday that nobody has](#labs/lab-ds-test-copy) and [the visitors' book](#labs/lab-ds-who-looked).
- Go back to [part 1](#ds-interview-tier1) if you want to repeat names, rows and columns.
- More about sign-in, secrets and zero trust: [the security questions](#sec-interview-tier1).

## Sources

- Microsoft Learn: [Dynamic data masking](https://learn.microsoft.com/en-us/sql/relational-databases/security/dynamic-data-masking)
- Microsoft Learn: [Transparent data encryption](https://learn.microsoft.com/en-us/azure/azure-sql/database/transparent-data-encryption-tde-overview)
- Microsoft Learn: [Always Encrypted](https://learn.microsoft.com/en-us/sql/relational-databases/security/encryption/always-encrypted-database-engine)
- Microsoft Learn: [Soft-delete in Azure Key Vault](https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview)
- Microsoft Learn: [Roles in workspaces in Power BI](https://learn.microsoft.com/en-us/power-bi/collaborate-share/service-roles-new-workspaces)
- Microsoft Learn: [Row-level security with Power BI](https://learn.microsoft.com/en-us/fabric/security/service-admin-row-level-security)
- Microsoft Learn: [OneLake security, access control model](https://learn.microsoft.com/en-us/fabric/onelake/security/data-access-control-model)
- Microsoft Learn: [Remove unused data files with VACUUM](https://learn.microsoft.com/en-us/azure/databricks/tables/operations/vacuum)
- PostgreSQL: [pgcrypto](https://www.postgresql.org/docs/current/pgcrypto.html)
