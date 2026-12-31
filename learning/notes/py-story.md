---
title: Start here · A cake that can't wait until three
track: Python for Data, from Zero
date: 2026-12-31
summary: The map of the track. The first bus brings a cake, and nobody knows whose it is. The program that could find its owner only starts at three at night. So two people do its work by hand, for one single row, through all twelve chapters. Find the owner before they do. At the end, you know which chapter you need first.
---

At twenty past six in the morning, a bus driver puts a cardboard box on a counter. There's a cake in it. Nobody knows whose it is, and by six in the evening, it has to be gone.

There's a program that looks for the owners of lost things. But it starts at three at night, and a cake can't wait that long.

After this page, you know what the twelve chapters are about, and which one you need first. And perhaps you know whose cake it is before the people in the story do. Everything that you need for it is on this page.

## Learning objectives

After reading this page, you'll be able to:

- Say in one sentence what Python is good for when you work with data.
- Follow one row through twelve stops, from a sheet of paper to a program in the night.
- Name places where a row gets lost, and no error tells you.
- Decide when a telephone is better than a program.
- Find the chapter for the problem that you have today.

## In short

**Python** is a language for telling a computer what to do, step by step. People who work with data use it to read files, to clean and compare tables, and to do the same work again tomorrow without doing it by hand.

This track teaches it from zero. It has twelve chapters:

- Chapters 1 and 2: Python itself, and files.
- Chapters 3 to 7: everything that you do with tables.
- Chapters 8 and 9: turn it into a program that you can trust.
- Chapters 10 to 12: big tables, many computers, and every night without you.

After them, there are two pages with 36 interview questions, and a cheat sheet.

**The whole track is about one row in a table, and about all the places where it can get lost.** At most of these places, the program doesn't stop. It looks finished, and the row is gone.

You don't need to know any programming. This page has six small pieces of code, and each one is explained. Press **Run it**, and the code runs in your browser. The first time takes a few seconds. You don't have to understand every sign today.

The people and the bus depot are invented. Chapters 11 and 12 need many computers and a cloud. A browser has neither, so they tell you what you can run here, and what you can only read.

## Words you need

| Word | Simple meaning |
|---|---|
| Program | Steps that you write down once. The computer does them as often as you like |
| Row | One line in a table. Here, it's one lost thing |
| Column | The same detail of all the rows, for example all the colours |
| Empty field | A place in the table where nobody has written anything |
| File | Data with a name, kept on a computer, so that you can send it |
| Join | Put two tables side by side, and look which rows fit together |
| Test | A small question to your program. You know the right answer already |
| Job | A program that starts by itself, for example each night |

## Thursday, 6:20: a box from the village

It's Thursday, 10 September 2026. At the bus depot in Jaipur, there's a room with the name **Khoya Paya**. That means "lost and found". When somebody forgets something on a bus, it comes here.

Suresh has looked after this room for eleven years. Since July, he's been learning Python here. He types with two fingers. And beside him sits Neha. She writes programs, but she hasn't done it for long. It's her first day, and she's been here since six o'clock.

The first bus from the villages comes in. It's line V31. The driver brings a box, and he holds it very straight.

> **Driver:** "It was on a seat near the door. Forty people got in and out this morning, and I look at the road."

Then he has to go. V31 leaves again in five minutes.

Suresh opens the box. The lid sticks a little, so he has to pull. In the box stands a cake, white all over. The white layer on the top is icing, sugar with a bit of water. Once, there was something written on it, in brown chocolate letters. But the road from the villages has many holes. Now it's only a brown cloud.

> **Neha:** "Can you read it?"
>
> **Suresh:** "No. That's gone. Perhaps it was *Happy birthday*."
>
> **Neha:** "Perhaps isn't a name."

She wants to put the lid on again, because of the flies.

> **Suresh:** "Not that one. It's sticky. It'll only make it worse."

He pushes the lid onto the shelf under the counter, beside Neha's knees. Then he fetches the smallest umbrella that he has. It's for a child, with yellow fish on it. He opens it over the cake.

An umbrella can wait here for weeks. A cake can't.

> **Suresh:** "A thing leaves this room only when somebody has asked for it. Only food can't wait. Food stays until six in the evening."
>
> **Neha:** "And then?"
>
> **Suresh:** "Then I take it home. I have two goats there."

There are 38 rooms like this one in the state. Each night at three, a program writes one list for all of them. It says what has come in, and where somebody should ask for the owner. Suresh has built it with Nisha, a data engineer. She works on the other side of the city, and she's here one evening a week. This week, she wants to come today, at six, to see how Neha's first day was. Up to now, the two of them have only written to each other.

> **Neha:** "So the cake will be on the list."
>
> **Suresh:** "Tomorrow, at three in the morning. By then, it's in the goats."

Neha thinks about it.

> **Neha:** "What does the program do, exactly?"
>
> **Suresh:** "Twelve things. It took me two months to learn them."
>
> **Neha:** "Then let's do them by hand. Today, before six. It's only one row."

Suresh likes that. He takes his own telephone out of his pocket, and puts it into the top drawer.

> **Suresh:** "My own one stays in there while I work. On Thursdays, Jodhpur answers for all the rooms. But whoever has lost something on a bus from here still calls this one." He points at the big old telephone on the counter. It has a cable, and it can do nothing but ring. "And today, you answer it. It's your first day."

## Stops 1 and 2: write it down, and send it

**Stop 1: write it down.** Suresh opens his book, and Neha opens her laptop. This is how one lost thing looks in Python:

```python
cake = {"what": "Cake", "colour": "white", "bus": "V31", "remark": None}

print(cake["what"], "from bus", cake["bus"])
print(cake["remark"])
```

```text
Cake from bus V31
None
```

- The curly brackets hold one thing with its details. Each detail has a label, for example `colour`. Python calls this a **dictionary**. For us, it's one row.
- `cake["bus"]` means: take the cake, and give me what stands behind the label `bus`.
- `print` shows it on the screen.
- `None` is Python's word for "nothing here". Neha doesn't know anything more about the cake.

What can go wrong here? Nobody writes anything down. *I'll remember that*, people say. Then the telephone rings, and somebody else sits at the counter. For them, there's no cake.

How do you write down a whole shelf, and ask it a question? And how can a no be true in the morning and wrong in the evening? That's [chapter 1](#py-first-lines).

**Stop 2: send it.** The owner may ask in another town. So Suresh sends the row to the other 37 rooms, as a file. Some of them work in Hindi, so he writes the word in Hindi, too. And that's where a row can break. In a file, there are only numbers, and somebody has to know which number means which letter. *Cake* in Hindi is केक. Here are two ways to break it. This is the strangest block of the page. Don't read the code. Only look at the two lines that come out:

```python
word = "केक"

print(word.encode("cp1252", errors="replace"))
print(word.encode("utf-8").decode("cp1252"))
```

```text
b'???'
à¤•à¥‡à¤•
```

- `encode` makes the numbers for a file from the letters. `decode` makes letters again from the numbers.
- In the first line, the word is saved with an old list of letters. It's called `cp1252`, and it doesn't know any Hindi, so it writes question marks. (The `b` in front only says: that's what is in the file. There are three question marks, because the small sign above the first letter counts, too.)
- In the second line, the word is saved well, with a newer list, `utf-8`. Only the reader takes the wrong list.

> **Neha:** "Both look broken."
>
> **Suresh:** "But they aren't the same. With a question mark, the letter is gone from the file. You can only ask the other side to send it again. The strange signs look worse, but everything's still there. It's only read in the wrong way."

He looks at the brown cloud on the cake.

> **Suresh:** "And this here is a question mark."

*It looks fine on my computer*, people say. In [chapter 2](#py-files), somebody answers eight question marks, very politely. Because of that, a man sits in a bus, on his way to the wrong parcel.

At ten past eight, the big telephone rings for the first time. Neha has practised her sentence all the way to work.

> **Neha:** "Lost property, this is Neha!"

For a moment, she hears nothing. Then a woman says, "Oh. Sorry, wrong number," and she's gone.

> **Suresh:** "Write it down."
>
> **Neha:** "What? That nobody wanted anything?"
>
> **Suresh:** "That somebody called."

So she writes a row: 8:10, a woman. Under *what's missing*, she leaves the field empty.

## Stops 3 to 5: one table, one word, one day

**Stop 3: look at all of it.** By nine, two more things have come in. Rows with the same labels are a table. The best-known Python tool for tables is **pandas**:

```python
import pandas as pd

today = pd.DataFrame([
    cake,
    {"what": "umbrella", "colour": "black", "bus": "14", "remark": "wooden handle"},
    {"what": "cap", "colour": "blue", "bus": "3", "remark": None},
])
print(today)
```

```text
       what colour  bus         remark
0      Cake  white  V31            NaN
1  umbrella  black   14  wooden handle
2       cap   blue    3            NaN
```

- `import` fetches a tool. `as pd` gives it a short name.
- `pd.DataFrame` makes a table. The first row is our `cake` from before.
- pandas puts a number in front of each row, and it begins at 0.
- `NaN` is how pandas shows an empty field. (An older pandas on your own computer may write `None` here.)

> **Neha:** "So there's nothing special about the cake."
>
> **Suresh:** "Who says that?"
>
> **Neha:** "The field is empty."
>
> **Suresh:** "An empty field isn't a no. It means: *we don't know*. Has anybody looked?"

So they look. Gopal helps them. He sells tea in the yard, and he has a clean tray. They lift the cake onto it, and Neha turns the box round and round. There's no name on it, no address, and no shop. Under the cake, there's nothing, either.

> **Neha:** "Now we've looked at everything."

*There's nothing in that field*, people say, and they go on. In [chapter 3](#py-table), somebody asks four hundred rows for a red thing, and the table says that there's none.

**Stop 4: one word for one thing.** Neha asks the table for the cake:

```python
print((today["what"] == "cake").sum())

today["what"] = today["what"].str.lower()
print((today["what"] == "cake").sum())
```

```text
0
1
```

- `today["what"]` is one whole column. The two signs `==` ask each row: are you equal to `cake`? `sum()` counts how often the answer is yes.
- The first answer is 0. In the table, it says `Cake`, with a big C. For a computer, that's another word.
- `.str.lower()` writes the whole column in small letters. Then the cake is there.

Before that, Neha would've said on the telephone: no, we have no cake. And it's standing one metre away from her. *But I searched for it!* That's how it sounds in [chapter 4](#py-clean). There, seven spellings of one word are waiting, and a train that leaves at six in the morning.

**Stop 5: which day?** In his book, Suresh writes the day as he's always done: *10/09/2026*. In India, that's the tenth of September. In the USA, the same signs mean the ninth of October. If an American program reads his book, the cake only comes in a month from now. So there's no hurry, and there's no error, either. *The date is there, look*, people say. In [chapter 5](#py-dates), four rooms write their dates in four ways, and a van leaves at seven in the morning. It takes everything that's too old.

At twenty-five past nine, Neha is out in the yard, so Suresh answers the telephone himself. He's a loud man, and on the telephone, he says everything twice.

> **Suresh:** "A CAP? A BLUE CAP? FOR A SMALL HEAD?"

At the other end of the yard, a man takes off his own cap and looks at it.

## Stops 6 and 7: find a partner, and count

**Stop 6: put the two sides together.** At half past twelve, the big telephone rings again. "Lost property, this is Neha." It's a woman. "Sorry," she says, very quickly. "Wrong number."

> **Suresh:** "The same one?"
>
> **Neha:** "I don't know. People only say three words when it's the wrong number."

She'd like to call back. But this telephone doesn't show who's calling. It's older than she is.

Now there are three things and four calls. Neha lets the computer lay them side by side:

```python
calls = pd.DataFrame([
    {"time": "08:10", "what": None, "note": "wrong number"},
    {"time": "09:25", "what": "cap", "note": "for a small head"},
    {"time": "11:40", "what": "umbrella", "note": "left in the rain"},
    {"time": "12:30", "what": None, "note": "wrong number"},
])
both = today.merge(calls, on="what", how="outer", indicator=True)
print(both[["what", "time", "note", "_merge"]])
```

```text
       what   time              note      _merge
0      cake    NaN               NaN   left_only
1       cap  09:25  for a small head        both
2  umbrella  11:40  left in the rain        both
3       NaN  08:10      wrong number  right_only
4       NaN  12:30      wrong number  right_only
```

- `calls` is a second table, made in the same way as `today`. Two pairs of square brackets mean: show me only these columns.
- `merge` puts a thing and a call into one row when the word in `what` is the same. That's a **join**.
- `how="outer"` means: also keep the rows that have no partner.
- `indicator=True` adds the last column. `left_only` is a thing without a call. `right_only` is a call without a thing.

The cap and the umbrella have found somebody. But something is left over on both sides.

> **Neha:** "One cake that nobody is missing. And two people who aren't missing anything."
>
> **Suresh:** "Did they say that?"
>
> **Neha:** "They said *wrong number*."
>
> **Suresh:** "That's another sentence."

Neha looks at the two empty fields. Then a bus comes in with eleven umbrellas, and she has to run.

With a normal join, pandas only shows the pairs. Then the cake isn't in the result any more, and nobody says a word about it. *They're all in there*, people say. In [chapter 6](#py-merge), it's the other way round. Nine people have been told, "We have your umbrella!" In the evening, they're all standing in the rain, and it's the same one.

**Stop 7: count, but count the right thing.** After lunch, Neha gets sad.

> **Neha:** "How many things are ever fetched?"
>
> **Suresh:** "Fewer than half."
>
> **Neha:** "Then nobody's coming."
>
> **Suresh:** "That's umbrellas and slippers and everything. How many *cakes* are fetched?" He counts on his fingers. "Five cakes in eleven years. Four were fetched on the same day."
>
> **Neha:** "And the fifth?"
>
> **Suresh:** "The goats were very happy that day."

With one number for everything, they'd stop now. The number for cakes alone tells another story. But five cakes aren't many. So always say both: four, and out of how many. That's what groups are for. *On average, it's not worth it*, people say. Then ask: the average of what? In [chapter 7](#py-groups), four rooms get one number each, and the worst one has to close.

## Stops 8 and 9: the same every time, and right

**Stop 8: write down the steps, too.** Neha is writing down everything that they do. Tomorrow, somebody else may sit here.

> **Neha:** "Is that all? Open it, write it down, look at it from all sides?"
>
> **Suresh:** "With lunch boxes, I look at the lid first. People write their name there."
>
> **Neha:** "Where does it say that?"
>
> **Suresh:** "Here." He puts a finger to his head.

She writes it down: *lunch boxes, look at the lid*. If a step is only in one head, it's gone on the day when this head is on holiday. *Just ask her, she knows how it works*, people say. In [chapter 8](#py-program), the work has 47 steps, one person knows the order, and her train leaves tonight.

**Stop 9: does it work, or is it right?** By two o'clock, the row is written, sent, cleaned, dated and compared. There's no error anywhere.

> **Suresh:** "It works."
>
> **Neha:** "I'll be the customer." She holds a banana to her ear. "Hello? I've lost a *chocolate* cake."

Suresh looks at the screen. Under *colour*, it says white.

> **Suresh:** "No, I'm sorry, we only have …" Then he looks at the cake. Where the icing is broken, it's brown inside. "Oh."

That was a test. She asked something, and she knew what the answer had to be. The program would've said no to the right person. So they write a remark into the empty field: *white outside, brown inside*. *It runs*, people say, and that's true. In [chapter 9](#py-tests), Suresh has changed a program. Only a little, he says. Nearly nothing.

## Stops 10 and 11: in time, and for all the buses

**Stop 10: before it's too late.** Perhaps the owner has asked in one of the other rooms. In all 38 of them together, there are 2,400 open calls. Suresh takes his pencil and begins at the top.

> **Neha:** "Wait. How many can you do in a minute?"

He tries it. It's ten. So he needs 240 minutes, and that's four hours.

> **Suresh:** "Then I'm finished at six."
>
> **Neha:** "And so is the cake."

She lays the two tables side by side, all at once. That's one line, like at stop 6. After a few seconds, there's an answer. In 38 rooms, nobody has asked for a cake.

A right answer that comes too late doesn't help anybody. *It's still running*, people say, and they fetch a tea. In [chapter 10](#py-big), Suresh's program needs forty minutes. He has one more question, and he doesn't want to ask it.

**Stop 11: ask where the buses go.** On the long lines, each ticket has a seat and a town. So the program knows where somebody got out. On the village buses, you only get a small piece of paper, and there's no town on it. What can a program do then? That's a question for chapter 11. Today, they have Gopal.

> **Gopal:** "I sell tea," he says. "I know people who sell tea."
>
> **Suresh:** "But take your own telephone. Ours has to stay free, so that the owner can reach us."

He's been doing that since noon. Before that, the whole yard wanted its morning tea. This bus only has five stalls. But tea sellers like to talk. Each of them asked a few others, and they all called Gopal back. By now, forty tea stalls are speaking about a cake, and his line has been busy for hours.

At ten to four, the big telephone rings for the third time. This time, Neha is ready.

> **Neha:** "Lost property, this is Neha! Please don't hang up! Are you missing …"
>
> **A woman:** "Sorry! Wrong number!"

It clicks. Neha writes a third row with an empty field. In the top drawer, something hums.

> **Suresh:** "That's only mine. In 38 rooms, they say good morning to each other. It takes all day."

At half past four, Gopal comes across the yard with news. A stall in one of the villages knows something.

> **Gopal:** "At twenty to six, a woman got in there. It was still dark. In one hand, she had a box, and under her arm, a pile of plates."
>
> **Neha:** "Plates? And who is she?"
>
> **Gopal:** "He doesn't know. She isn't from there. And I've asked the driver. He remembers the plates, too."

On a big table, the work is cut into pieces, for many computers. If one piece doesn't come to an end, nothing is finished. *It's nearly ready, there's only one piece left*, people say, for hours. In [chapter 11](#py-spark), it's 199 of 200, and in the room, there's a box that says *peep*.

## Stop 12: at three, nobody's there

It's a quarter past five. They've done eleven things for one row, and it's taken them eleven hours.

> **Neha:** "And tonight, the program does that for all the rooms?"
>
> **Suresh:** "Most of it. For about 250 things, in a few seconds. It doesn't hold a banana to its ear. And I'm asleep."
>
> **Neha:** "And if it doesn't start?"
>
> **Suresh:** "Then this screen here turns red at six. It has to. In August, it didn't do that yet. There was no list one morning, and it was just very quiet. That's how it sounds when everything's fine, too."

That's the last place where a cake can get lost. The program is right, it's quick, and it hasn't started. A program that doesn't run can't tell anybody. So somebody else has to look. *I haven't heard anything, so it's all right*, people say. In [chapter 12](#py-night), somebody gets up at three at night to press a button. He presses a button. It's the wrong one.

## Half past five: a tray for five glasses

Suresh has already found a bag for the cake. Neha doesn't say much. It's her first day, and it'll end with two happy goats.

Gopal comes with his brass kettle, for the last tea of the day. It's as bright as a mirror. There are five glasses to carry, and his tray is under the cake.

> **Gopal:** "Have you got something flat?"

Neha reaches down beside her knees, and gives him the lid of the box. She doesn't even look at it.

He holds it up beside the kettle, and he blows the crumbs away. Neha looks over his shoulder. She only wants to see if there's still tea in the kettle. In the brass, she sees her own face, small and round, and beside it the white inside of the lid.

And on the lid, there's writing. It's tiny, and it bends round the kettle like a road round a hill. She can read it.

> **Neha:** "Don't move," she says. "Gopal, please don't move."
>
> **Gopal:** "Is it hot?"
>
> **Neha:** "In your kettle, it says WELCOME NEHA."

Suresh takes the lid and looks at it. He only sees brown lines, and they don't look like any letters that he knows. Then he holds it beside the kettle again, and there they are.

The writing was never gone. On the bad road, the cake jumped up against the lid, and the chocolate letters stuck to it. Like that, they stand the wrong way round, as on a stamp. A mirror turns them round once more. This is how the row on the lid runs, and how you read it from the other side:

```python
on_the_lid = "AHEN EMOCLEW"

print(on_the_lid[::-1])
```

```text
WELCOME NEHA
```

`[::-1]` means: take the whole text, but go backwards. (On the real lid, each single letter is turned round, too. Python only changes the order.)

> **Suresh:** "I said that it's a question mark," he says slowly. "But it was the other one. All the letters were there. We've only read them from the wrong side."
>
> **Neha:** "We haven't read them at all. *Look at the lid.* I wrote it down myself!"
>
> **Suresh:** "Only for lunch boxes."
>
> **Gopal:** "There are many Nehas in this city."
>
> **Suresh:** "But how many of them are new somewhere today?"

All day, they've looked for somebody. And she's been sitting beside the cake since the morning, with the lid at her knees.

Neha puts out both hands. But Suresh stands in front of the umbrella with the yellow fish.

> **Suresh:** "A thing leaves this room only when somebody has asked for it."

So she goes round the counter, to the side where the customers stand.

> **Neha:** "Good evening. I'm missing a cake. White outside, brown inside. It has my name on it."
>
> **Suresh:** "Since when have you been missing it?"
>
> **Neha:** "Since just now."

He writes it into his book. Then he puts the bag for the goats away.

But who has made it?

> **Suresh:** "Who knows that today is your first day?"
>
> **Neha:** "You. My mother. The head office. And Nisha. But she works until five, on the other side of the city."

In the table, there are still some empty fields. You have everything now that they have. **Do you know who it is?** Stop here for a moment, before you go on.

## Six o'clock: eight plates

At six, the door opens. It's Nisha. Under her arm, she has eight plates, and she looks like somebody who has lost something.

> **Nisha:** "You must be Neha," she says. "I wanted to bring you something. But I have to tell you that …"

Then she sees the umbrella with the yellow fish, and what's under it. She puts the plates down very slowly.

> **Nisha:** "Where did you get that?"

Neha has never seen this woman before. But she's heard her. Three times, and three words each time.

> **Neha:** "You're the wrong number."
>
> **Nisha:** "I baked it at my aunt's, in the village. Her oven is so much bigger than mine. This morning, I got out near my office, with the laptop and the plates. And then the bus was gone, and I had to work until five."
>
> **Suresh:** "You called three times! Why didn't you say anything?"
>
> **Nisha:** "It was a surprise! And each time, you answered, Neha."
>
> **Neha:** "But I didn't know your voice. You could've just said: I've lost a cake."
>
> **Nisha:** "And then you would've asked me what's written on it."

> **Suresh:** "You could've asked for me."
>
> **Nisha:** "And what would you have said on the telephone?"

He thinks about it. Then he says it, a bit more quietly than usual: "A CAKE? FOR NEHA?" In the yard, two people turn round.

> **Nisha:** "At noon, I thought of Gopal. But from then on, his line was busy."
>
> **Gopal:** "Of course it was. I was looking for you!"
>
> **Nisha:** "And you, Suresh, I've written to you. Five times."

Suresh opens the top drawer. There are five messages on his telephone. The first one is from ten past seven: *Have you got my cake? Please don't say anything to Neha.*

Then he goes back to the list with the calls. Three rows are waiting there, and each has an empty field. He writes *cake* into it, three times.

Then they cut it. Neha gets the piece with the most brown cloud on it. One piece is left over. She puts it on a plate for the night watchman, under the umbrella with the fish, and beside it a note: *For the one who's awake at three.*

> **Suresh:** "You should write that more clearly. At three, the program is awake, too."

## A telephone or a program?

Eleven hours for one row, with three people and forty tea stalls. Was that a good idea?

To be honest: the telephones didn't find her. A lid and a kettle did. But a program would've started nine hours after the goats. So for one cake, by hand was still the better way.

| | By hand, with a telephone | With a program |
|---|---|---|
| One cake | Quicker | You have to write it and test it first |
| 250 things, each night | Nobody can do it | A few seconds |
| Something that no column has room for | You may see it, if you look | It never looks |
| When you're ill | The work stops | It goes on, if somebody notices when it doesn't |

> **The fact that decides:** will you have to do the same work again tomorrow? If yes, write a program. If it's one cake, pick up the telephone.

And the lid? The program would've written: *cake, white, V31*. That's right. But there's no column for a lid, so it would never have looked there.

## The way of one row

Here's the way of the cake, as a map of the track:

```mermaid
flowchart TB
  A["A cake on a bus"] --> B["Write it, send it<br/>Ch 1 and 2"]
  B --> C["Look, clean, date<br/>Ch 3 to 5"]
  C --> D["Join and count<br/>Ch 6 and 7"]
  D --> E["Make it a program<br/>Ch 8 and 9"]
  E --> F["For all the buses<br/>Ch 10 and 11"]
  F --> G["Each night, alone<br/>Ch 12"]
```

Nearly each box needs the ones before it. If the word is wrong in the third box, the join in the fourth finds nothing. **So when a result is wrong, go backwards along the map**, and ask at each box: was the row still there?

Behind each stop, there's a question. You can ask it about your own data, too:

| Stop | The question behind it | The chapter, and what you can do after it |
|---|---|---|
| 1 | Is it written down? | [Ch 1 · Nine times no](#py-first-lines): keep things in lists and dictionaries, and write a function |
| 2 | Can the other side read it? | [Ch 2 · Eight questions from Kota](#py-files): open a file, and read an error message without fear |
| 3 | What do the empty fields mean? | [Ch 3 · Not one red thing in four hundred](#py-table): ask a whole table a question |
| 4 | Is it the same word? | [Ch 4 · The same book twice](#py-clean): clean text, and find double rows |
| 5 | Which day is it, really? | [Ch 5 · A suit from the seventh of March](#py-dates): turn text into dates, without guessing |
| 6 | Who has no partner? | [Ch 6 · Nine people for one umbrella](#py-merge): join two tables, and check the number of rows |
| 7 | The average of what? | [Ch 7 · The worst room of the four](#py-groups): compare groups in a fair way, and draw a chart |
| 8 | Can somebody else do it? | [Ch 8 · Forty-seven cells](#py-program): turn loose steps into a program |
| 9 | How do you know that it's right? | [Ch 9 · Nearly nothing](#py-tests): write tests, and check the data itself |
| 10 | Does the answer come in time? | [Ch 10 · Forty minutes for one question](#py-big): find the slow place, and make it quick |
| 11 | Is it a fact or a guess? | [Ch 11 · The last of two hundred](#py-spark): share out the work to many computers |
| 12 | Who notices when it doesn't run? | [Ch 12 · The wrong button at three](#py-night): let it run each night without you |

## Where should you begin?

Choose the line that sounds like you:

| You | Read first | Then |
|---|---|---|
| **You're new.** You've never written a line of code | [Chapter 1](#py-first-lines), and nothing else today | Then chapter 2, and so on |
| **You work with Excel**, and the lists get too long | [1](#py-first-lines), [3](#py-table), [4](#py-clean) | [5](#py-dates), [6](#py-merge), [7](#py-groups) |
| **You know SQL**, but no Python | [1](#py-first-lines), [3](#py-table), [6](#py-merge) | [7](#py-groups), [8](#py-program), [10](#py-big) |
| **You write notebooks**, and other people need the results | [8](#py-program), [9](#py-tests) | [10](#py-big), [12](#py-night) |
| **Your jobs run at night**, and sometimes they don't | [5](#py-dates), [8](#py-program), [12](#py-night) | [9](#py-tests) |

- **If Python is new for you, chapters 1 to 3 are one road.** If your files open without trouble, chapter 2 can wait.
- **Chapters 8 and 9 belong together.** The tests look at the program from chapter 8.
- **Chapter 11 can wait**, if your tables aren't very large. You don't need it for chapter 12.
- **Do you have an interview soon?** Use [part 1](#py-interview-tier1) and [part 2](#py-interview-tier2), and cover the answers. Then you see which chapter you still need.

The twelve chapters have 96 lessons, and most of them take 10 to 15 minutes. With one lesson a day, you need about fourteen weeks.

## Practise: twelve small labs

Each chapter has a lab with a small story of its own. It runs here in your browser, the page checks your code, and it takes about 25 minutes:

| After chapter | Lab |
|---|---|
| 1 | [The bicycle with the wrong bell](#labs/lab-py-first-lines) |
| 2 | [The mango tree for the third floor](#labs/lab-py-files) |
| 3 | [The shoe box from the choir](#labs/lab-py-table) |
| 4 | [Eleven players, eight lunches](#labs/lab-py-clean) |
| 5 | [The toy library and the late train](#labs/lab-py-dates) |
| 6 | [A cement mixer for Sonu](#labs/lab-py-merge) |
| 7 | [The man who dropped the most balls](#labs/lab-py-groups) |
| 8 | [The dance school and the last costume](#labs/lab-py-program) |
| 9 | [Nobody stays on the shore](#labs/lab-py-tests) |
| 10 | [A red light for the school](#labs/lab-py-big) |
| 11 | [Fourteen hundred photos for Shyam](#labs/lab-py-spark) |
| 12 | [Bread for the wrong morning](#labs/lab-py-night) |

Labs 1 to 4 are the easy ones.

## What these chapters leave out

Other questions have their own pages here:

| Your next question | Where to go |
|---|---|
| The data is in a database. How do I ask it? | [Ask one table a question](#sql-select) |
| How do I build a report that people can click on? | [Your first report in Power BI](#pbi-first-report) |
| What if I have to know it at once, and not tomorrow morning? | [The report that was never late](#st-first-stream) |

Python is also used for websites and for machine learning. They aren't in this track.

## Check your understanding

**1. In a list with 30 calls, two have no text under "what's missing". A colleague wants to delete them, because there's nothing in them. What do you say?**

<details><summary>Show answer</summary>

Please keep them. An empty field means that we don't know. Somebody did call, and there's still a time. Put these rows on a list of their own, and ask the person who took the calls.

</details>

**2. You search a table for a thing. It's lying in front of you, but the program finds nothing, and there's no error. Name three places where the row can have got lost.**

<details><summary>Show answer</summary>

For example: the word is spelled in another way (stop 4). The date was read with month and day the wrong way round, so the row is outside your days (stop 5). Or an earlier join has only kept the pairs (stop 6). Perhaps nobody has written it down (stop 1). Go backwards, step by step, until you see it again.

</details>

## Key takeaways

On Friday morning, the watchman's plate is empty and washed. On the back of the note, somebody has written with a pencil:

> *I waited for the program until half past three. It didn't want any.*

- In data work, one row is one thing. The work is to not lose it.
- Most rows get lost without an error. So ask at each step: is it still there?
- An empty field isn't a no. It's *we don't know*.
- Question marks are lost letters. Strange signs are only read in the wrong way.
- What's left over on both sides of a join is worth a second look.
- If the same work comes back tomorrow, write a program. For one cake, take the telephone.
- And look at the lid.

## Next steps

- Are you new? Begin with [Ch 1 · Nine times no](#py-first-lines).
- Do you know some Python already? Try the labs of chapters 1 and 3. If both are easy, begin with [chapter 4](#py-clean).
- Do you only need a reminder? [The cheat sheet](#py-cheatsheet) has all twelve chapters on one page.
- Take a list that you use at work, and follow one row of it. Where does it come from, and at which stop could it get lost?

## Sources

- Python documentation: [An informal introduction to Python](https://docs.python.org/3/tutorial/introduction.html)
- Python documentation: [Data structures, dictionaries](https://docs.python.org/3/tutorial/datastructures.html)
- Python documentation: [Unicode](https://docs.python.org/3/howto/unicode.html)
- pandas documentation: [10 minutes to pandas](https://pandas.pydata.org/docs/user_guide/10min.html)
- pandas documentation: [Merge, join, concatenate and compare](https://pandas.pydata.org/docs/user_guide/merging.html)
