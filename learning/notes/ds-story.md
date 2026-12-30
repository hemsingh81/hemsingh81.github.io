---
title: Start here · The form with ten lines
track: Who May See What, from Zero
date: 2026-12-30
summary: The map of the track. On the last evening of the year, a friendly form lies on a kitchen table, and at each line, somebody says stop. Fill it in first, in your head. Then find out who wrote a paper without a name, and see three ways out for one telephone number. At the end, you know which chapter you need today.
---

On the last afternoon of the year, Kavya puts a sheet of paper on the kitchen table. It's a form for new people, and she's proud of it. It has ten lines, and a small sun in the corner.

By midnight, three of these lines are left, and one is new. And on the same evening, a man has to paint a sign, and nobody can tell him what to write on it.

After this page, you know what the ten chapters are about, and which one you need first.

## Learning objectives

After reading this page, you'll be able to:

- Explain authentication and authorisation in one sentence each.
- Name three ways in which one telephone number can get out.
- Decide if you should lock something, or not ask for it at all.
- Find the chapter for the problem that you have today.

## In short

You store something about a person: a number, a rent, a sentence. **Who may see what** is the question that comes with it. Who needs it, for what, and until when? And who else gets it, although nobody has planned that?

Two long words belong to it:

- **Authentication** asks: are you really the person that you say you are?
- **Authorisation** asks: and what may you see and do now?

This track is about the second one. It teaches it from zero, in ten chapters:

- Chapters 1 to 3: the right person. Names, rows, and an app with many users.
- Chapters 4 to 6: what gets out, although everything is locked.
- Chapter 7: a lock against the person who builds the locks.
- Chapters 8 and 9: copies and files that leave the house.
- Chapter 10: who has looked?

After them, there are two pages with 36 interview questions.

Hardly anybody in these chapters wants to do something bad. They're in a hurry, or they want to help. **That's how most secrets get out here.**

> [!NOTE]
> The houses and the people are invented. The PostgreSQL commands in the chapters ran on a real database. We checked the rules of Azure, Power BI and Fabric in Microsoft's documentation (December 2026), but we didn't run anything there.

## Words you need

Most of these words fit a form on paper, too:

| Word | Simple meaning |
|---|---|
| Table | All the filled-in forms together |
| Row | One form, so one person |
| Column | The same line on all the forms, for example all the telephone numbers |
| Right | Somebody may do one thing with a table, for example read it |
| Role | A group of rights for one kind of work, like a ring of keys |
| Policy | A rule at the table. It decides for each row if you may see it |
| Mask | A part of the value is hidden, for example `**15` |
| Log | A book in which a system writes down what has happened |

## Thursday, 16:00: ten lines, and one is still empty

It's Thursday, 31 December 2026. In the kitchen of Neem House, it smells of carrots and sugar. Radha is stirring halwa, a sweet dish, in the biggest pot of the house. It takes hours.

**Chaabi Ghar** has three houses in Jaipur, with nine residents. *Chaabi* means key. Sunita founded it, and Kavya and Pankaj look after the houses. Now there's a fourth one. The paint is dry, the rooms are empty, and the first new people come in January.

> **Kavya:** "This is for them," she says. "I promised it for this year. So I'll print it before midnight."

This is her form:

| Line | What it says |
|---|---|
| 1 | Your name, your room, your birthday, and what you like. It's only for a list on our fridge! |
| 2 | When are you at home? It's only for the parcel man |
| 3 | Our page: sign in as *new*, with the password *welcome*. It's the same for all of you, but only for the first week |
| 4 | How much rent can you pay? We only show the total for each house |
| 5 | Your telephone number and your birthday, for the screen at the tea stall. It's only one day a year |
| 6 | Beside the telephone, there's a list with your number. It only shows the last two digits |
| 7 | A message for Sunita. Only she can read it |
| 8 | We test our page with your answers. Only without your name, of course! |
| 9 | What's your job, and what do you earn? It's only for the bank |
| 10 | *(still empty)* |

> **Lata:** "And number ten?"
>
> **Kavya:** "I haven't got one yet. But ten looks nicer than nine. Has anybody got an idea?"

Then the telephone rings in the office. Pankaj runs. All the doors are open because of the steam, so the whole kitchen hears his half of the conversation.

> **Pankaj:** "The sign? … What should be on it?" It's quiet for a while. "I can't say. … No. I really can't."

He comes back. It was the man who paints the sign for the new house. He wants to know what it's called.

That's a good question. Neem, Peepal and Mango are named after the trees in the yard. In the new yard, there's a tree as well. At the moment, it's a stick. Sunita bought it at the market on Sunday, with four leaves and a label. Moti ate both. Moti is the goat from across the road. She wears small bells, but only on three of her feet. That's [a story of its own](#ds-interview-tier1).

> **Pankaj:** "And what was on the label?"
>
> **Sunita:** "I wanted to read it at home."

Geeta is sure that it's a guava tree. Gopal has brought tea from his stall, and he hopes for lemons. Babu puts on his jacket, and he goes out to have a look himself.

> **Babu:** "I think it's a broom," he says when he's back.

## Fill it in first, in your head

Now it's your turn. Imagine that you're moving in. You don't know anybody, and somebody friendly gives you this sheet.

Go back to the form, and answer all nine lines, honestly. But do it only in your head. Please don't write it down, and not on this page, either.

At which line did you wait for a moment? And did you answer it anyway?

Perhaps you waited at line 4 or at line 9, because they're about money. But look at line 2 again. It tells a stranger when your room is empty.

Keep your form in your head. You'll need it once more.

Now each line meets somebody in this kitchen who says *stop*. They know why. Since September, each of these things has gone wrong here once.

## Lines 1 to 3: who's asking?

Radha reads line 1, and she says nothing. She puts down her spoon, goes to the fridge, and leans her back against it. Now nobody can hang anything there.

> **Kavya:** "But it's only names, rooms, birthdays and what they like! There's no rent on it. I've learned that much."
>
> **Radha:** "In September, it was only a washing plan."

Kavya crosses out line 1.

One morning in September, a list hung on this fridge. The washing plan needed three columns, and the list had eight. One of them was about Radha. That's where the story begins, in [chapter 1](#ds-own-keys).

Pankaj reads line 2 standing up, because he's listening for the telephone.

> **Pankaj:** "Please don't give me that. Somebody calls. He's friendly, he's in a hurry, and I want to help. If I know it, I'll say it one day."
>
> **Kavya:** "You? You never say anything!"
>
> **Pankaj:** "No. Because I can't see it any more."

Pankaj looks after two houses. In September, he could see the rows of all three. Then two people called, one after the other. One got no answer, and one got every answer, and it was the wrong way round. That's [chapter 2](#ds-rows).

At line 3, Lata holds up her telephone, and she speaks like Raju's page.

> **Lata:** "*Good evening, New!*" She looks round. "Who's that? Me, or the one in the next room?"
>
> **Raju:** "It was only on one evening," says Raju, and he goes a little red.

With one name for everybody, the page can't tell people apart. And behind the page, the same thing waits again. An app often signs in to its database with one single name, for all its users. That's normal. But then it has to say for whom it's asking, each time. On that evening, the page greeted Lata with somebody else's name. What she read there, she has never told anybody. That's [chapter 3](#ds-one-login).

> **Kavya:** "I know all of this!" she says. "I was there!"
>
> **Radha:** "We all were. You forget it when you want to make something nice."

## Lines 4 to 6: three small answers

Sonu pulls the sheet towards him. He asks questions all day. From Monday on, somebody will even pay him for it.

> **Sonu:** "In the first week, there'll be two new people, right? And a room costs 6,000 rupees."
>
> **Kavya:** "That's on the sign at the gate."
>
> **Sonu:** "Then make up a total for the house."
>
> **Kavya:** "9,000," she says. "You see? There's no name in it!"

Stop here for a second. You're one of the two new people, and you pay 6,000. What do you know now?

You know what the other one pays. Nobody told you. Your head simply did it.

> **Sonu:** "I once found out something like that about somebody in this kitchen."
>
> **Geeta:** "About whom?"
>
> **Sonu:** "I can't say."

Kavya was by the sea that week. She looks at him, and then at the others, and then she crosses out line 4 very quickly. That's [chapter 4](#ds-side-channels).

At line 5, it's Asha who puts down her needle.

> **Asha:** "Why are there two things in one line?"
>
> **Kavya:** "They're both short."
>
> **Asha:** "That's what the program thought, too."

In October, a small program wanted to say happy birthday to her. It found the right person. But it also took what stood beside the name. For one hour, the whole street could read it on the screen at the tea stall.

> **Asha:** "Everybody who called was very nice," she says. "That was the hard part."

That's [chapter 5](#ds-columns).

And line 6? There will be stars in front of the two digits, says Kavya. Raju had that once.

> **Raju:** "For five days."
>
> **Geeta:** "And I didn't tell the man anything! Not one digit! I only said no!"

Geeta is still a bit angry about it. How can a friendly *no* give something away? That's [chapter 6](#ds-masks).

At six, the telephone rings again.

> **Pankaj:** "No, we still don't know. … Because it hasn't got any leaves! … I can't say." He comes back. "He's mixed the paint now. Blue. It dries quickly, he says."

## Line 7: one word too many

> **Raju:** "A message for Sunita, on paper? Who puts these sheets into the folder?"
>
> **Kavya:** "I do. But I won't read them!"
>
> **Raju:** "I know. I said that, too."

There's a box for letters to Sunita on his page. In September, he wrote above it: *Only she can read it.* He really believed it. But the table with the letters belonged to him, and no right and no policy could stop him.

He takes the pencil, and he doesn't cross out the whole line. He crosses out one word. Now it says: *A message for Sunita. She can read it.*

Sunita puts her hand on the ring of keys at her belt. Between the keys, there's a small stick, like the ones for a computer. She doesn't say what it's for. That's [chapter 7](#ds-sealed).

It's quiet for a moment. Then somebody speaks who hasn't said a word since four o'clock.

> **Shyam:** "It's in all nine lines."
>
> **Kavya:** "What is?"
>
> **Shyam:** "That word."

They bend over the sheet and look for it. *Only for a list on our fridge. Only for the parcel man. Only for the first week.* He's right. It's there nine times.

*Only* isn't a lie. The person who says it believes it. But it's a promise, and the data doesn't know anything about it. The list doesn't know that it should stay on the fridge.

> **Rule:** When you hear the word *only*, ask: "And who makes sure of that?" If the answer is a person who has to remember it, you've found the place where you need a lock.

## Line 8: a paper without a name

> **Kavya:** "But line 8 is good," she says. "There's no name in it. Nobody can know who it is!"

She can even prove it. For three weeks, there's been a shoe box on the shelf: *Ideas for the new house. Please without your name!* She takes a piece of paper out of it, and she reads it aloud:

> *In our house, the warm water starts at six. But I go to work before six, and I wash with ice-cold water. There are fewer than four of us, so perhaps nobody else has noticed.*

> **Kavya:** "You see? That could be anybody."

Could it? Play along. This table shows the nine residents, with things that everybody in the kitchen knows:

| Who | House | What everybody knows |
|---|---|---|
| Geeta | Neem | Bakes cakes, and talks to everybody |
| Raju | Neem | Builds the page, mostly at night |
| Sonu | Neem | Studies, and asks questions |
| Radha | Neem | Is in the bakery at five in the morning |
| Asha | Peepal | Sews, from ten to six |
| Babu | Peepal | Is always the first one to say good night |
| Usha | Peepal | Works in a laboratory, during the day |
| Lata | Mango | Sleeps until seven |
| Shyam | Mango | Works at the post office, on the early shift |

Take your time. Who wrote it?

In the kitchen, it takes four seconds. One after the other, they all look at Shyam.

> **Shyam:** "It's only water," he says, and his ears turn red.

Here's what each sentence gives away:

| What you know | Who's left |
|---|---|
| Nothing yet | 9 people |
| There are fewer than four in the house | 5, in Peepal and Mango |
| The person goes to work before six | 2, Radha and Shyam |
| Both together | 1 |

Each sentence alone is harmless. Together, they're a name. So don't ask: "Is there a name in it?" Ask: how many people could it be? That's [chapter 8](#ds-test-copy). There, somebody tests a program late in the evening, with data without names, and nine telephones begin to ring.

Pankaj gets up. Beside the boiler in Mango House, there's a small clock, and it has always said six.

> **Pankaj:** "Three?" he asks. Shyam nods, and Pankaj goes across the yard.
>
> **Lata:** "Ice-cold? All winter?" She lives on the other side of Shyam's wall. "I thought you were singing!"
>
> **Shyam:** "That wasn't singing."

## Lines 9 and 10: under the teapot

> **Sunita:** "What does the bank do with that?" she asks at line 9.
>
> **Kavya:** "Nothing," says Kavya slowly. "It has its two numbers, and we've got the loan. I found that line on another form, and I thought it belonged there."

Many lines get into a form like that. And then they travel, in an email or behind a chart. In November, something left this house that looked quite harmless. Two people had checked it.

> **Sunita:** "One letter of the alphabet was missing," she says. She doesn't explain it.

That's [chapter 9](#ds-exports).

It's nearly nine. The halwa is ready, and Gopal wants to pour the tea. He lifts his big teapot. Under it, there's a white sheet of paper, with rings on it from wet glasses. Gopal picks it up and turns it over.

There's a sun in the corner.

Kavya has gone quite still.

> **Kavya:** "That's mine. I filled it in at three o'clock. I wanted to see if the lines were long enough."
>
> **Raju:** "With invented answers?"

She shakes her head. It's all there, in her handwriting: her birthday, what she earns, and when nobody is in her room. In line 7, there's a message for Sunita, and it isn't a short one. The sheet has been lying on this table for six hours. There are three rings, a small one, a bigger one, and one with a bit of sugar.

> **Kavya:** "Who's read this?"

Everybody looks into their glass.

Then she sees something. All three rings are on the white side. So somebody had turned the sheet over before the first glass stood on it. They didn't want the others to see it. That was kind. But who was it? And how far had they read?

Nobody says it.

Shweta has been sitting at the window all evening, with a bowl of peanuts. She looks after security for small companies, and she hasn't said a word about the form. Now she gives Kavya the pencil.

> **Shweta:** "Line 10," she says.

And Kavya writes: *Who has read this?*

Nine lines ask the new person something. This is the first one that the new person may ask the house. And you can't answer it if you only begin to write things down on the day when somebody asks. That's [chapter 10](#ds-who-looked).

## What's left of ten lines

Kavya takes a new sheet. For each line, they ask one thing: *what stops in January if we don't know it?*

The birthday? Nothing stops. The rent? If somebody can't pay all of it, they talk to Sunita, and not to a sheet of paper. The job, the hours at home, the message? Nothing.

At a quarter past nine, this is the form:

| Line | What for | Until when |
|---|---|---|
| 1. What should we call you? | The list of rooms, and your page | 200 days after you move out |
| 2. Your telephone number | The code when you sign in | The day when you move out |
| 3. Whom do we call in an emergency? | An emergency, and nothing else | The day when you move out |
| 4. What would you like to ask **us**? | This line is yours | As long as you like |

The 200 days have a reason, and it's in chapter 10. At line 3, Raju clears his throat.

> **Raju:** "Not for cakes," he says, very kindly, and Kavya turns red up to her hair. That's in chapter 10, too.

Line 4 takes up half the page. Below it, there's one sentence in small letters: *For example: who has read this?*

> **Lata:** "It looks a bit empty now."

They all look at Kavya. She worked on that form for a whole week. But she doesn't look sad.

> **Kavya:** "Yes," she says. "It looks as if somebody could fill it in."

She puts the sheet with the three rings into the stove. Then she sits down beside the peanuts.

> **Kavya:** "Why didn't you say anything? The whole evening?"
>
> **Shweta:** "In September, I'd have had to say all of it." She cracks a nut open. "Today, nobody needed me."

She looks very pleased.

And your form, the one in your head? What would you write into the last line?

## Lock it, or leave it out?

That's the choice behind the whole evening. For each thing that you'd like to know about a person, you have two ways:

| | Ask, and lock it | Don't ask |
|---|---|---|
| Work for you | Rights, tests, a log, a last day | None |
| When somebody makes a mistake | It can get out | There's nothing that could get out |
| When you need it later | It's there | You have to ask again |
| Good for | What the work really needs | "Perhaps we'll need it one day" |

> **The fact that decides:** can you name what stops, and on which day, if you don't know it? Then ask for it, say what it's for, and lock it. If you can't name anything, leave it out.

Most chapters are about the left column, because every company has data that it really needs. But in some of them, the best repair is to leave something out.

## Three ways out for one number

> **Kavya:** "A telephone number is so short," she says. "How can it get out in so many ways?"

Raju draws it for her. At the top, there's the number, and at the bottom, there's somebody who shouldn't have it:

```mermaid
flowchart TB
  A["A number<br/>on a form"] --> B["The table<br/>Who owns it? Ch 7"]
  B --> C["A person<br/>Ch 1 and 2"]
  B --> D["A page<br/>Ch 3 to 6"]
  B --> E["A copy<br/>Ch 8 and 9"]
  C --> F["Somebody who<br/>shouldn't have it"]
  D --> F
  E --> F
  F --> G["Who has looked?<br/>Ch 10"]
```

- **Through a person.** Somebody may open the table. They see more than their work needs, and one day, they print it or say it.
- **Through a page or a screen.** A program reads the number. It shows it to the wrong person, it shows too much of it, or it answers one question too many.
- **Through a copy or a file.** The locks belong to the table. The copy leaves without them.

The table itself belongs to somebody, too, and the normal locks don't stop this person. That's chapter 7. Chapter 10, at the bottom, doesn't stop anybody. But it can tell you what happened.

If you close one of the three ways, the number still has two others. **So one good lock isn't enough.**

The drawing also helps when something has already got out. Go backwards. Did the stranger hear it, was it on a screen, or was it in a file? Then you know which chapters you need.

## Ten lines, ten questions

Behind each *stop*, there's a question. It's more important than the commands, because it's the same in each database:

| The line on the form | The question behind it | The chapter, and what you can do after it |
|---|---|---|
| 1 · A list for the fridge | Who needs it for their work? | [Ch 1 · The list on the fridge](#ds-own-keys): give each person and each program a key of their own |
| 2 · When you're at home | Which rows are yours? | [Ch 2 · The mother at the gate](#ds-rows): put a rule at the table, so that no program can forget it |
| 3 · One name for all | Who's asking? | [Ch 3 · Somebody else's sugar](#ds-one-login): tell people apart behind one app |
| 4 · Only the total | What can somebody work out? | [Ch 4 · Nobody told Sonu](#ds-side-channels): find what numbers, errors, time and sums tell |
| 5 · Two things in one line | Which columns are needed? | [Ch 5 · Happy birthday from the milk van](#ds-columns): open single columns, or only an answer |
| 6 · The last two digits | How many questions may they ask? | [Ch 6 · How many times may I ask?](#ds-masks): count what a mask really hides |
| 7 · Only she can read it | Against whom, and where's the key? | [Ch 7 · Please don't tell Raju](#ds-sealed): lock a text so that even the owner can't read it |
| 8 · Without your name | How many people could it be? | [Ch 8 · Good evening, Geeta!](#ds-test-copy): make test data in which nobody is real |
| 9 · For the bank | What else is in it? | [Ch 9 · Who's Radha?](#ds-exports): send a file with only what the reader needs |
| 10 · The empty line | Who has looked, and why? | [Ch 10 · Reason: the goat](#ds-who-looked): keep a book that can answer this |

The ten chapters are one long story, from September to December. But each one explains its own problem from the start.

## What people say before it happens

At work, hardly anybody says: "I have a problem with row-level security." People say sentences like these:

| Somebody says | Read |
|---|---|
| "It's only a quick list." | [Chapter 1](#ds-own-keys) |
| "He only wanted to know if she's at home." | [Chapter 2](#ds-rows) |
| "It only happens when it's busy." | [Chapter 3](#ds-one-login) |
| "It's only a total." | [Chapter 4](#ds-side-channels) |
| "I've only added a column." | [Chapter 5](#ds-columns) |
| "You only see two digits." | [Chapter 6](#ds-masks) |
| "Only the boss can read it." | [Chapter 7](#ds-sealed) |
| "It's only a copy, for testing." | [Chapter 8](#ds-test-copy) |
| "It's only a chart." | [Chapter 9](#ds-exports) |
| "I was only looking." | [Chapter 10](#ds-who-looked) |

None of these people is lying. And there it is again, ten times: Shyam's word.

At half past nine, the telephone rings for the third time. The line is bad, so Pankaj speaks very slowly and very clearly.

> **Pankaj:** "I … can't … say." He listens. He looks surprised. Then he comes back into the kitchen, and he's happy. "He understood me at last," he says. "He's even writing it down, word for word. A very careful man."

## Where should you begin?

Choose the line that sounds like you:

| You | Read first | Then |
|---|---|---|
| **You're new.** You've never given anybody a right | [1](#ds-own-keys), [2](#ds-rows) | One after the other |
| **You build** pages or programs for other people | [1](#ds-own-keys), [2](#ds-rows), [3](#ds-one-login) | [4](#ds-side-channels), [5](#ds-columns), [8](#ds-test-copy) |
| **You pass data on**, in lists, reports and files | [1](#ds-own-keys), [9](#ds-exports) | [6](#ds-masks), [8](#ds-test-copy), [10](#ds-who-looked) |

- **Chapters 1 to 3 are one road.** Chapter 3 is hard to follow without the policies from chapter 2.
- **Chapter 7 is the hardest one**, and part of its code is JavaScript. Take it slowly.
- **Do you have an interview soon?** Use [part 1](#ds-interview-tier1) and [part 2](#ds-interview-tier2), and cover the answers. Then you see which chapter you still need.

You need a little SQL. If you can't read `SELECT name FROM residents` yet, begin with [Ask one table a question](#sql-select).

The ten chapters have 79 lessons, and most of them take 10 to 15 minutes. With one lesson a day, you need about eleven weeks.

## Practise: ten small labs

Each chapter has a lab with a small story of its own. It runs here in your browser, and you can't break anything:

| After chapter | Lab | Minutes |
|---|---|---|
| 1 | [Three keys for the school library](#labs/lab-ds-own-keys) | 20 |
| 2 | [Three drivers and one list](#labs/lab-ds-rows) | 30 |
| 3 | [The tablets at the music school](#labs/lab-ds-one-login) | 35 |
| 4 | [The hotel that says too much](#labs/lab-ds-side-channels) | 35 |
| 5 | [The school trip list](#labs/lab-ds-columns) | 30 |
| 6 | [The lost green bag](#labs/lab-ds-masks) | 35 |
| 7 | [The songs in the tin box](#labs/lab-ds-sealed) | 40 |
| 8 | [The birthday that nobody has](#labs/lab-ds-test-copy) | 35 |
| 9 | [The suitcase with a false bottom](#labs/lab-ds-exports) | 35 |
| 10 | [The visitors' book](#labs/lab-ds-who-looked) | 35 |

Do the lab on the day after the chapter. If you have to think for a moment first, you'll remember it better.

> **Watch out!** If you want to type along with the chapters, use a PostgreSQL database of your own, with invented names in it.

## What these chapters leave out

This track begins when somebody has already signed in. Other questions have their own pages here:

| Your next question | Where to go |
|---|---|
| How does somebody prove who they are? | [Tokens](#sec-tokens) and [Entra ID](#sec-entra-authz) |
| How do I keep strangers away from the whole network? | [The way in, from DNS to private networks](#why-network) |
| What do rules of law ask for? | [Privacy and consent](#hc-privacy), with health records as the example |

None of these pages is legal advice. If you work with data of real people, talk to the person who's responsible for data protection. Do it before you build, and not after.

## Check your understanding

**1. Pankaj says to a caller: "Please tell me your name, and wait at the gate. If I know the person, I'll pass it on." Where's the authentication here, and where's the authorisation?**

<details><summary>Show answer</summary>

At the gate, somebody can see who's really standing there. That's authentication: are you who you say you are? If this person may then hear the number of a room, that's authorisation. You need both, and in this order.

</details>

**2. A team of six gets a form "without names". It asks for the age, the job, and how long you've been there. Is it anonymous?**

<details><summary>Show answer</summary>

Probably not. In a team of six, one or two of these answers often fit only one person. Count how many people it could be for a colleague who knows everybody. Then leave out what you don't need, or ask in larger groups.

</details>

**3. The rights at a table are correct, and you've tested them. But a stranger has a number from it. Where do you look next?**

<details><summary>Show answer</summary>

At the other ways out. Did a page or a screen show it? Did somebody say it? Is it in a copy or in a file? The rights at the table don't travel with it. Ask where the stranger saw it, and go backwards from there.

</details>

## Key takeaways

The printer has printed thirty sheets. Kavya has filled in the first one. It took her one minute. In line 4, there's a question: *What's our new house called?*

At twenty to twelve, somebody knocks. It's the man who paints signs. He has blue paint on both hands, and under his arm, there's something big, in a blanket.

> **The man with the sign:** "I said this year," he says. "And it's still this year."

He puts it down on the table, between the halwa and the peanuts. It isn't quite dry. He takes the blanket away very carefully.

It's the most beautiful sign in the whole street. The letters are dark blue, with a thin golden line around them. He didn't know which tree it was, so on the edge, he has painted one leaf of each kind that he knows. And in the middle, it says:

> **I CAN'T SAY**

Nobody says a word. Somewhere under the table, a small bell rings.

> **The man with the sign:** "I asked three times," he says. "He told me the same thing three times. It's an unusual name. But I write it down word for word. That's my job."

They all look at Pankaj. Pankaj looks at the sign. Then his shoulders begin to shake. He's laughing. He laughs so much that he has to hold on to the fridge, and after that, nobody in this kitchen can stop.

Sunita is the first one who can speak again.

> **Sunita:** "It's lovely," she says, and she dries her eyes. "But it has to go back. That isn't a name! What will the post office say?"
>
> **Shyam:** "We'll find it," says Shyam. "There's only one."

Radha isn't laughing any more. She's standing in front of the sign, with the big spoon in her hand.

> **Radha:** "Leave it until spring," she says. "When the stick gets leaves, we'll know what it is. Until then, it's true."
>
> **Sunita:** "And the new people? They come with a suitcase, they don't know anybody, and then they read *that*?"
>
> **Radha:** "Yes." She looks at the fridge, and not at the sign. "In September, something hung in this house, and it told everybody everything about me. If I came here now, and the first thing that I read was *this*, I'd put my suitcase down."

It's quiet for a while. Then Sunita turns the sign over. She takes Kavya's pencil, and she writes on the back, in small letters: *Until the first leaf.* Everything in these houses has a last day now.

Kavya looks at her sheet, at line 4. Then she looks at the sign. It's the first question that somebody has asked the new house, and it already has an answer.

At midnight, the sky over the yard is green and red and gold. At four minutes past twelve, the telephone rings in the office. Pankaj runs. All the doors are still open.

> **Pankaj:** "Happy New Year! … Yes, that's us. … You're moving in here? In January? How nice! … For the taxi, of course. … What the house is called?"

For a moment, they hear nothing.

> **Pankaj:** "I Can't Say," he says. And then: "No, no! Please don't hang up!"

- For each thing that you store about a person, ask: who needs it, for what, and until when?
- Authentication asks who you are. Authorisation asks what you may see.
- When you hear *only*, ask who makes sure of it.
- One value has several ways out: people, pages and copies. One lock isn't enough.
- *Without a name* doesn't mean *nobody*. Count who's left.
- What you never asked for can't get out.
- Give people a line in which they may ask **you** something.
- If you buy a tree, read the label in the shop.

## Next steps

- Begin with the list with eight columns: [Ch 1 · The list on the fridge](#ds-own-keys).
- Do you know roles and policies already? Try the labs of [chapter 3](#labs/lab-ds-one-login) and [chapter 4](#labs/lab-ds-side-channels). If both are easy, begin with [chapter 5](#ds-columns).
- Do you only need a reminder? [The cheat sheet](#ds-cheatsheet) has all ten chapters on one page.
- Take a form that your own team uses. Look for the word *only*, and for the line that nobody needs.

## Sources

- Microsoft Learn: [Authentication vs. authorization](https://learn.microsoft.com/en-us/entra/identity-platform/authentication-vs-authorization)
- PostgreSQL: [Privileges](https://www.postgresql.org/docs/current/ddl-priv.html)
- PostgreSQL: [Row security policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
