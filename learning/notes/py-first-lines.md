---
title: Ch 1 · Nine times no
track: Python for Data, from Zero
date: 2026-12-30
summary: Write your first Python and run it here on the page. Names, lists, dictionaries, loops, conditions and functions, all for one question in a lost property room. Suresh said no to nine people this morning. By the evening, two of the answers are wrong, and one bus leaves at half past seven.
---

On Monday morning, Suresh says no to nine people. Each no is true. Ten hours later, two of them are wrong, and nobody has lied. After this page, you can write a small Python program that asks an old question again. And you know when to trust its answer.

## Learning objectives

After reading this page, you'll be able to:

- Give a value a name, and say what kind of value it is.
- Keep many things in a list, and the details of one thing in a dictionary.
- Go through a list with `for`, and decide something with `if`.
- Explain why a program can miss what a tired person sees at once.
- Write a function that gives an answer back, and use it twice.
- Notice when two names stand for the same list.

## In short

**Python** is a language for telling a computer what to do, step by step. It's easy to read, and there are many free tools for data. That's why it's popular for this work.

This page needs only six ideas:

1. A **name** holds a value: `colour = "brown"`.
2. A **list** holds many values in a row.
3. A **dictionary** holds the details of one thing, each with a label.
4. `for` does the same step for each thing in a list.
5. `if` does a step only when something is true.
6. A **function** is a piece of work with a name. You write it once and use it often.

You don't need to know any programming. And you don't have to install anything: press **Run it** under a block, and the code runs in your browser. The first time takes a few seconds, because Python has to be loaded.

The blocks belong together. When you change one, the blocks below use your change, too. If something looks strange, press **Back to the first version**.

## Words you need

| Word | Simple meaning |
|---|---|
| Value | One piece of data, for example a text or a number |
| Name, variable | A label that you put on a value |
| String | Python's word for text. It stands in quotes |
| List | Many values in a fixed order, in square brackets |
| Dictionary | Values with labels, in curly brackets |
| Loop | A step that is repeated, once for each thing |
| Condition | A question with the answer true or false |
| Function | A piece of work with a name |
| Return | What a function gives back to you |
| Error message | Python stops and tells you where and why |

## Monday, 8:10: "No, I'm sorry"

**Khoya Paya** is one room at a bus depot in Jaipur. The name means "lost and found". When somebody forgets something on a bus, it comes here.

Suresh has looked after the room for eleven years. He doesn't need labels. He knows each thing by its story: this one from the lady with the two goats, that one from the day when the bridge was closed.

It's Monday, 6 July 2026. It has rained since Friday, and so the shelf is full of umbrellas. The phone rings.

> **Radha:** "I've lost my glasses. A brown pair, on Saturday evening. I have an exam in Ajmer tomorrow at nine, and my bus goes tonight. Without them, I can't read the questions."

Suresh looks at the shelf. There are seven things on it. He doesn't need long.

> **Suresh:** "No, I'm sorry. We don't have any glasses."

He writes three words and her phone number on a sheet of paper: *Radha, glasses, brown*. Then the phone rings again. Between eight and nine, he says no nine times. And each time, it's true.

At twenty past nine, the driver of bus 14 comes in, wet to the knees. He puts a sack on the table. It's been standing behind his seat since Saturday. Five things are in it. The first one is a pair of brown glasses.

Suresh puts them into the top drawer, so that nobody sits on them. He puts the rest on the shelf. Then somebody wants to know when the next bus goes, and he answers that, too.

He doesn't think of the sheet of paper. Would you?

## A true answer can get old

At six in the evening, Nisha comes. She's a data engineer, and from today she's here one evening a week. Anita, who is responsible for the depot, has asked her to help. From next week, four other depots will send their lists here, too. And on the door hangs a letter:

> *On 31 July 2026, this room becomes smaller. What has no owner by then will be given away.*

That's in 25 days.

Nisha looks at the shelf, and at the sheet with the nine names.

> **Nisha:** "These nine people. Did they get their things?"
>
> **Suresh:** "No. I told them that we don't have them."
>
> **Nisha:** "And when did the sack come?"

Suresh looks at the sack. Then at the sheet. He sits down.

A search gives an answer for **one moment**. When something new comes, the old answers aren't lies, but they may be wrong. So somebody would have to ask all the old questions again, after each new sack. That's nine questions for each of twelve things. It isn't hard work. But it never ends, and so nobody does it.

> **What decides it?** Ask: "Will I have to do it again tomorrow, in the same way?" If yes, let a program do it.

They agree on a race. Suresh takes a pencil and compares the two lists by hand. Nisha opens her laptop and writes a program. The rule: nobody says anything before both have finished.

## Give a value a name

The first line of nearly every Python course prints something on the screen. So does Nisha's:

```python
print("Nine people called today.")
```

```text
Nine people called today.
```

`print` shows what's in the brackets. The text stands in quotes. Python calls a text a **string**.

Now she writes down what Radha said this morning. For that, she gives names to values:

```python
what = "glasses"
colour = "brown"
calls_today = 9

print(colour, what)
print(calls_today + 1)
```

```text
brown glasses
10
```

- With a comma, `print` shows several things. Python puts a space between them.
- `colour = "brown"` means: from now on, `colour` stands for this text. It's like a label that you tie to a thing.
- `9` has no quotes. It's a number, so Python can calculate with it.
- The number itself hasn't changed. `calls_today` is still 9.

One sign `=` gives a name. Two signs `==` ask a question. Nearly every beginner mixes them up once:

```python
print(colour == "brown")
print(calls_today > 10)
```

```text
True
False
```

`True` and `False` are values, too. A question like this has only these two answers.

> **Rule:** Choose names that a colleague understands without asking. `colour` is good. `c` saves five letters and costs you ten minutes next month.

## A bus number isn't a number

Suresh looks up from his paper. He's at the first caller.

> **Suresh:** "Write down the bus, too. The buses are important."
>
> **Nisha:** "Important for what?"
>
> **Suresh:** "I don't know yet. But they are."

Nisha types it, and then she does something wrong on purpose:

```python
bus = "14"
print(bus + 1)
```

Python stops. You'll see a few lines. Today, look only at the last one:

```text
TypeError: can only concatenate str (not "int") to str
```

- `str` is short for string, a text. `int` is a whole number.
- *Concatenate* means: put two texts together. So Python says, "I can join a text only with a text, and you gave me a number."

With `bus + "1"`, Python is happy. The answer is `141`. Jaipur has no such bus.

Why does the bus have quotes at all, if it looks like a number? Because nobody calculates with it. There's no bus "14 plus 1". It's a **name** made of digits, like a phone number or a postcode.

> **What decides it?** Ask: "Would I ever add it up?" If not, keep it as text. Think of a bus stop with the number `"0417"`. As a number, the zero at the front would be gone.

An error looks unfriendly, but it's on your side. Nothing is broken. The lines above the mistake did run, and the rest didn't. In the next chapter, we'll read the whole message, from the bottom to the top.

## Seven things on a shelf

One name for one value is fine for one pair of glasses. But a shelf holds many things. Nisha begins with the shelf as it was at eight this morning, before the sack came. Suresh tells her what stood there.

For many things, there's the **list**. It stands in square brackets:

```python
things = ["umbrella", "umbrella", "bag", "umbrella", "scarf", "book", "umbrella"]

print(len(things))
print(things[0])
print(things[2])
print(things[-1])
```

```text
7
umbrella
bag
umbrella
```

- `len` is short for *length*. It counts.
- Python begins to count at **zero**. So `things[0]` is the first thing, and `things[2]` is the third.
- `-1` is the last one. You don't need to know how long the list is.

Why zero? Think of the number as a distance from the beginning. The first thing is zero steps away.

This list has a weak place, though. It says "umbrella" four times. Which one belongs to whom?

> **Suresh:** "Four umbrellas aren't four times the same umbrella! The blue one has a wooden handle."

He's right. A thing is more than one word.

## One thing with three labels

For the details of one thing, Python has the **dictionary**, often called *dict*. Each value gets a label, and the labels stand before the colons:

```python
first = {"what": "umbrella", "colour": "black", "bus": "3"}

print(first["colour"])
print(first)
```

```text
black
{'what': 'umbrella', 'colour': 'black', 'bus': '3'}
```

(Python shows texts in single quotes. Both kinds mean the same.)

You ask a list by position: "Give me the third one." You ask a dictionary by label: "Give me the colour." The label is called a **key**.

If you ask for a label that isn't there, Python stops with a `KeyError`. American readers know this one well: they type `first["color"]`, and there's no such key.

Don't forget the quotes, either. Without them, `first[colour]` looks for a label called "brown", because our name `colour` still holds this text.

Now put both together. The shelf is a list, and each thing on it is a dictionary:

```python
shelf = [
    {"what": "umbrella", "colour": "black",  "bus": "3"},
    {"what": "umbrella", "colour": "blue",   "bus": "3"},
    {"what": "bag",      "colour": "green",  "bus": "7"},
    {"what": "umbrella", "colour": "black",  "bus": "21"},
    {"what": "scarf",    "colour": "yellow", "bus": "3"},
    {"what": "book",     "colour": "red",    "bus": "21"},
    {"what": "umbrella", "colour": "red",    "bus": "7"},
]
morning = shelf

print(len(shelf))
print(shelf[2]["colour"])
```

```text
7
green
```

Read `shelf[2]["colour"]` from left to right: take the shelf, take the third thing, take its colour. Inside the brackets of a list, you can use as many lines and spaces as you like. Here, they only make it nice to read.

A list of dictionaries is a small **table**. Each dictionary is a row, and the labels are the columns. That's the most important picture on this page. Later in this track, a tool called pandas makes such tables comfortable. The idea stays the same.

Nisha also keeps the shelf of this morning under a second name, `morning`. "Maybe we'll need it," she says. Remember this line.

## The nine calls

The sheet of paper becomes a list, too:

```python
calls = [
    {"name": "Raju",  "what": "keys",     "colour": "silver"},
    {"name": "Radha", "what": "glasses",  "colour": "brown"},
    {"name": "Geeta", "what": "bag",      "colour": "black"},
    {"name": "Sonu",  "what": "shoe",     "colour": "red"},
    {"name": "Lata",  "what": "umbrella", "colour": "green"},
    {"name": "Babu",  "what": "phone",    "colour": "black"},
    {"name": "Asha",  "what": "bottle",   "colour": "green"},
    {"name": "Shyam", "what": "book",     "colour": "blue"},
    {"name": "Usha",  "what": "scarf",    "colour": "red"},
]
print(len(calls))
```

```text
9
```

Three words for each person. The phone numbers stay on the paper, because the program doesn't need them. What the paper doesn't say is that Radha has an exam, and that Sonu wasn't calling for himself. His daughter has come home with one shoe. Suresh knows that. The list doesn't.

## Do it for each of them

At the second name, Suresh smiles and makes a big cross. He says nothing. A race is a race. At the third name, the phone rings, and he answers it. Nisha types on.

A **loop** does the same step for each thing in a list:

```python
for thing in shelf:
    print(thing["colour"], thing["what"])
```

```text
black umbrella
blue umbrella
green bag
black umbrella
yellow scarf
red book
red umbrella
```

- `for thing in shelf:` means: take the things one after the other, and call each one `thing` for a moment.
- The colon at the end says: now comes what belongs to it.
- The line below begins with four spaces. These spaces aren't decoration. They tell Python **what belongs to the loop**.
- When the spaces stop, the loop is over.

With `if`, the step happens only when a question is answered with `True`. How many umbrellas are there?

```python
umbrellas = 0
for thing in shelf:
    if thing["what"] == "umbrella":
        umbrellas = umbrellas + 1
print(umbrellas)
```

```text
4
```

- We begin at zero, because nothing is counted yet.
- `umbrellas = umbrellas + 1` isn't strange maths. Python first calculates the right side: the old number plus 1. Then the name gets the new number.

Look at the last line. It begins at the left edge, so it runs once, after the loop. What happens if it belongs to the loop? Press **Change it**, put four spaces before `print`, and run it. Now you see seven numbers: 1, 2, 2, 3, 3, 3, 4.

> **Rule:** In Python, the space at the beginning of a line has a meaning. When a program does something once instead of seven times, or seven times instead of once, look at the spaces first.

## Then the sack comes

At twenty past nine, five more things came in. A second list holds them, and `append` puts each one at the end of the shelf:

```python
sack = [
    {"what": "Glasses",   "colour": "brown",  "bus": "14"},
    {"what": "lunch box", "colour": "silver", "bus": "14"},
    {"what": "umbrella",  "colour": "black",  "bus": "14"},
    {"what": "shoe",      "colour": "red",    "bus": "14"},
    {"what": "bottle",    "colour": "blue",   "bus": "14"},
]
for thing in sack:
    shelf.append(thing)

print(len(shelf))
```

```text
12
```

The dot in `shelf.append(thing)` means: this belongs to the shelf. The shelf itself is changed, and you don't need `shelf =` in front of it.

Now each call has to meet each thing. That's a loop inside a loop:

```mermaid
flowchart TB
  A["Nine calls"] --> B["Take one call"]
  B --> C["Take one thing"]
  C --> D["Same thing and same colour?"]
  D -->|"yes"| E["Call this person"]
  D -->|"no"| F["Next thing"]
  E --> F
  F -->|"one is left"| C
  F -->|"shelf is done"| G["Next call"]
  G --> B
```

It's what Suresh does with his pencil. He takes Raju, and goes along the whole shelf. Then he takes Radha, and begins again on the left.

```python
checks = 0
for call in calls:
    for thing in shelf:
        checks = checks + 1
        if call["what"] == thing["what"] and call["colour"] == thing["colour"]:
            print("Call", call["name"], "about the", thing["colour"], thing["what"])
print(checks, "checks")
```

```text
Call Sonu about the red shoe
108 checks
```

Nine times twelve is 108. The computer is faster than you can blink.

And look at the word `and`. **Both** questions must be true. With `or`, one of them would be enough: Geeta would get a call about a green bag, because it's a bag. She's lost a black one.

It's twenty past seven now. People have come in, the phone has rung, and Suresh had to begin again twice. But he's finished, too.

> **Nisha:** "I have one. Sonu, a red shoe."
>
> **Suresh:** "Sonu? He isn't on my paper. Wait. I was at Geeta when the phone rang. And then I went on with Lata."

Between Geeta and Lata, there's Sonu. The pencil has jumped over him.

## The glasses in the drawer

But Suresh has one, too. He turns his paper round, with the big cross on it.

> **Suresh:** "Radha! Your program has forgotten Radha. The glasses are here. I put them into this drawer with my own hands."

He opens the drawer. There they are. For a person, it's clear at once. So why did 108 checks not find them?

Nisha asks Python the smallest question that she can think of:

```python
print("Glasses" == "glasses")
print("Glasses".lower())
print("Glasses".lower() == "glasses")
```

```text
False
glasses
True
```

The glasses were the first line of the new list, and so she'd typed a big G. For us, that's the same word. For `==`, two texts are equal only when **every single letter** is equal. A big letter counts, and so does a space.

- `.lower()` gives back the text in small letters.
- Here's the dot again. Something that belongs to a value, like `append` or `lower`, is called a **method**.
- There's a difference, though. `append` changes the list. `lower` changes nothing, and gives you a new text.

The repair makes both sides small before they're compared:

```python
for call in calls:
    for thing in shelf:
        if call["what"].lower() == thing["what"].lower() and call["colour"] == thing["colour"]:
            print("Call", call["name"], "about the", thing["colour"], thing["what"])
```

```text
Call Radha about the brown Glasses
Call Sonu about the red shoe
```

Two of the nine answers are wrong now. The man found one, and the machine found the other. Neither of them had both.

> **What decides it?** When a program doesn't find something, there are two possible reasons. It isn't there, or your question was too narrow. So look for one thing that you **know** is there. If the program can't find it, repair the program.

## 19:24, stand number 5

Suresh dials Radha's number. It rings. Nobody answers.

> **Nisha:** "Then try tomorrow morning."
>
> **Suresh:** "Tomorrow morning, she's sitting in her exam. In Ajmer!"

He looks at the clock over the door. It says 19:24. The last bus to Ajmer goes at half past seven, from stand number 5, across the yard. In the race, he'd forgotten that. And it isn't in the list, either.

He takes the glasses and runs. He hasn't run like this since the day when the two goats got out.

He doesn't know what Radha looks like. He knows only her voice. So he climbs into the bus, wet to the skin, holds up the glasses, and calls:

> **Suresh:** "Glasses! Brown!"

Four people touch their noses, just to be sure. The fifth is a young woman in the third row. She's holding a sheet of paper very close to her eyes.

> **Radha:** "My phone rang just now. But I couldn't read who it was, and I don't talk to strangers."

She puts the glasses on. She looks at him, at the water that runs out of his sleeves, at the driver who's tapping his watch. And then she says what Suresh will think about all evening:

> **Radha:** "But this morning, you said you didn't have them."

## A piece of work with a name

While Suresh is running, Nisha tidies up. The long line with the two questions is hard to read, and next Monday she'll need it again. So she gives it a name. That's a **function**:

```python
def fits(call, thing):
    same_thing = call["what"].lower() == thing["what"].lower()
    same_colour = call["colour"].lower() == thing["colour"].lower()
    return same_thing and same_colour

print(fits(calls[1], shelf[7]))
print(fits(calls[2], shelf[2]))
```

```text
True
False
```

- `def` is short for *define*. It makes the function, but it doesn't run it.
- `call` and `thing` in the brackets are the **parameters**: the function's own names for what you hand over. You could also call them `a` and `b`.
- `return` gives the answer back, and the function is finished.

`calls[1]` is Radha, and `shelf[7]` is the eighth thing, the glasses. `calls[2]` is Geeta with her black bag, and `shelf[2]` is the green one.

A second function uses the first one:

```python
def who_to_call(calls, shelf):
    names = []
    for call in calls:
        for thing in shelf:
            if fits(call, thing):
                names.append(call["name"])
    return names

print(who_to_call(calls, shelf))
```

```text
['Radha', 'Sonu']
```

- `names = []` is an empty list, like an empty sheet of paper.
- Each time something fits, `append` writes one name on it.
- `return names` has only four spaces. So it stands **after** both loops. Inside them, the function would stop after the first look, and the answer would be empty.

Now the whole work of this evening is one line: `who_to_call(calls, shelf)`. After the next sack, she only has to say it again.

## Showing isn't giving back

Here's a mistake that nearly everybody makes once. This function looks fine, and it even shows the right number:

```python
def count_red(shelf):
    red = 0
    for thing in shelf:
        if thing["colour"] == "red":
            red = red + 1
    print(red)

answer = count_red(shelf)
print("The answer is", answer)
```

```text
3
The answer is None
```

The function **prints** the 3, but it doesn't **give it back**. There's no `return`. So `answer` holds `None`, Python's word for "nothing here".

You ask two colleagues for a number. One writes it on a piece of paper and hands it to you. The other shouts it across the yard. That one is Suresh. Now everybody at the depot knows the number, but you have nothing in your hand.

> **Rule:** `print` is for people, `return` is for the program. If you want to calculate with an answer, or test it, the function must return it.

## "But this morning, you said no"

Suresh comes back at twenty to eight. He's left a small lake at the door, and he isn't happy.

> **Suresh:** "She thinks I didn't look. The glasses came later, that's clear. But the others? Nine times no, in one hour. Did I really look nine times?"
>
> **Nisha:** "We can ask. I kept the shelf of this morning."

She asks how many things were there:

```python
print(len(morning))
print(who_to_call(calls, morning))
```

```text
12
['Radha', 'Sonu']
```

> **Suresh:** "Radha? At ten past eight? Never! The sack came at twenty past nine. Your program is wrong."
>
> **Nisha:** "It is. Twelve things? This morning, there were seven."

He knew one thing for sure, and that's how he caught the mistake. It hides in a harmless line from before: `morning = shelf`. It doesn't make a second list. It ties a **second label to the same list**. When the sack came, five things were added, and both names see them.

```mermaid
flowchart LR
  A["shelf"] --> C["One list, 12 things"]
  B["morning"] --> C
```

A small example shows the difference:

```python
shelf_a = ["bag", "book"]
same_list = shelf_a
own_list = shelf_a.copy()

shelf_a.append("shoe")
print(len(same_list), len(own_list))
```

```text
3 2
```

`copy` makes a new list. Whatever happens to the first one, the copy stays as it is. (It copies only the list. The dictionaries inside are still the same ones. You'll need that later, and then we'll talk about it.)

The morning can still be saved, because new things were always added at the end. So the first seven are the ones from before the sack:

```python
morning = shelf[:7]

print(len(morning))
print(who_to_call(calls, morning))
```

```text
7
[]
```

`shelf[:7]` is a **slice**. It takes the first seven things, so the positions 0 to 6. Position 7 isn't in it. That's the glasses. And `[]` is an empty list. At ten past eight, there was nobody to call.

> **Nisha:** "You looked. Nine times no, and nine times it was true."

Suresh doesn't say anything. But he takes his wet shoes off.

> **Rule:** `b = a` never copies a list. If you want to keep an old state, make a copy **before** you change something.

## The short way to write a loop

Small loops that build a list are so common that Python has a short form. It's called a **list comprehension**:

```python
umbrella_colours = [thing["colour"] for thing in shelf if thing["what"] == "umbrella"]
print(umbrella_colours)
print(len(umbrella_colours))
```

```text
['black', 'blue', 'black', 'red', 'black']
5
```

Read it like a sentence: *the colour, for each thing on the shelf, if it's an umbrella*.

It does the same as four lines with `for`, `if` and `append`. Use it when the sentence is short. If you have to read it twice, write the long loop. Nobody gets a prize for few lines.

## Paper, spreadsheet, SQL or Python

Suresh asks a good question while his socks dry.

> **Suresh:** "Couldn't I do that with my pencil? I found Radha, after all."

Tonight, yes. With twelve things and nine calls, a pencil is fine. This table shows when each tool is the right one:

| Tool | Good at | Weak at | Take it when |
|---|---|---|---|
| Pencil and paper | You see things that no list knows | It jumps over a line when the phone rings | There are only a few things, and you do it once |
| Spreadsheet | You see all the data, and change it by hand | Changes by hand are hard to follow later | One person looks, plans and tries out |
| SQL | Asks very big tables, and many people can ask at once | The data must be in a database first | The data is already in a database |
| Python | Many steps after each other: read files, clean, compare, write | You have to write it, and test it | The same steps come back, and the data comes from many places |

The fact that decides: **where is the data, and how often does the work come back?** At Khoya Paya, there's no database. There are sheets of paper, and from next week files from four depots. And the work comes back with each sack. So it's Python.

If the calls and the shelf were two tables in a database, one `JOIN` would do the same: [Ch 2 · Join two tables](#sql-joins). Many teams use both. SQL fetches the rows, and Python does the rest.

> [!NOTE]
> Where do people write Python? For small steps with data, often in a **notebook**: a page with blocks like this one, where each answer stands below its block. A program that runs each night is a normal text file that ends with `.py`. Chapter 8 shows how one becomes the other.

## A silver lunch box

At eight in the evening, Suresh calls Sonu. "The shoe?" says Sonu. In the background, somebody small is hopping through the flat. Since Saturday, she hasn't put on any other shoes. The red one was coming back. She was sure of it.

Three things from the sack still have no owner: an umbrella, a blue bottle, and a silver lunch box. Nisha takes the lunch box in her hand.

> **Nisha:** "There's an S on the lid. Who's that?"

Suresh looks out of the window for a long time.

> **Suresh:** "I left it on bus 14. On Friday."
>
> **Nisha:** "It's been here since this morning! Why didn't you take it?"
>
> **Suresh:** "A thing leaves this room only when somebody has asked for it. That's my own rule."
>
> **Nisha:** "Then ask."
>
> **Suresh:** "Who should I ask? I'm the one who says no."

So Nisha turns the laptop round. Suresh types his first two lines of Python, with one finger:

```python
calls.append({"name": "Suresh", "what": "lunch box", "colour": "silver"})
print(who_to_call(calls, shelf))
```

```text
['Radha', 'Sonu', 'Suresh']
```

> **Suresh:** "It's found me."

Nothing in the functions has changed. There's one more line of data, and the same question.

## Production checklist: before you trust the first answer

Go through these points, also for a program with ten lines:

- [ ] I can say in one sentence what the program asks.
- [ ] I looked for one thing that I know is there, and the program found it.
- [ ] I looked for one thing that isn't there, and the program said so.
- [ ] Before I compare texts, both sides have the same form, for example small letters.
- [ ] Numbers that nobody adds up, like a bus or a phone number, are text.
- [ ] A function that calculates something returns it. It doesn't only print it.
- [ ] If I need the old state later, I made a copy before the change.
- [ ] The names in the code are words that a colleague understands.

## Interview corner

These questions come up in many first interviews for data jobs.

**1. What's the difference between a list and a dictionary?**

<details><summary>Show answer</summary>

You ask a list by position: `shelf[2]`. You ask a dictionary by key: `thing["colour"]`. Take a list for many things of the same kind, and a dictionary for the details of one thing.

A strong answer adds: to **find a value** in a list, Python has to look at one after the other. Finding a key in a dictionary stays fast, also with a million entries. And since Python 3.7, a dictionary keeps the order in which you added the keys.

</details>

**2. What does this print: `a = [1, 2]`, `b = a`, `b.append(3)`, `print(a)`?**

<details><summary>Show answer</summary>

`[1, 2, 3]`. Both names stand for the same list. A second list needs `b = a.copy()`.

A weak answer says "that's a bug in Python". It's how names work: `=` ties a label, and it never copies.

</details>

**3. A function shows the right number on the screen, but the caller gets `None`. Why?**

<details><summary>Show answer</summary>

It prints the result and doesn't return it. A function without `return` gives back `None`. Replace `print` with `return`, and print the answer outside.

</details>

**4. Your program compares two lists and finds nothing. What do you do before you report "no matches"?**

<details><summary>Show answer</summary>

I look for a pair that I know is there. If the program misses it, I print both values and compare them letter by letter: big letters, spaces at the end, a number against a text. Then I count how many comparisons were made, to be sure that it looked at all.

</details>

## Check your understanding

**1. The list `things` has seven entries. What is `things[7]`?**

<details><summary>Show answer</summary>

An error: `IndexError: list index out of range`. Counting begins at zero, so the last one is `things[6]`, or simply `things[-1]`.

</details>

**2. You write `if thing["colour"] = "red":`. What happens?**

<details><summary>Show answer</summary>

Python doesn't even start. You get a `SyntaxError`, and it asks if you meant `==`. One sign gives a name, two signs ask a question.

</details>

**3. In the search with `and`, Asha doesn't get a call, although there's a bottle. Why?**

<details><summary>Show answer</summary>

She's lost a green bottle, and the one on the shelf is blue. With `and`, thing and colour must both fit.

</details>

**4. Tomorrow, somebody writes `"glasses "` with a space at the end. Does `fits` still find it?**

<details><summary>Show answer</summary>

No. `.lower()` changes only big letters. A space counts, too, just like a letter. `.strip()` removes spaces at both ends, so `.strip().lower()` handles both.

</details>

## Key takeaways

On Tuesday morning, a girl comes to the door of Khoya Paya on one foot. She leaves on two.

- `=` gives a name, `==` asks a question.
- A list holds many things in order, and counting begins at zero. A dictionary holds the details of one thing.
- The spaces at the beginning of a line say what belongs to a loop, an `if` or a function.
- `==` sees each letter. Bring both sides into the same form first.
- A function gives an answer back with `return`. `print` only shows it.
- `b = a` ties a second label to the same list. `copy` makes a new one.
- An answer is true for one moment. When new data comes, ask again.

## Next steps

- Do it yourself, here in the browser: [The bicycle with the wrong bell](#labs/lab-py-first-lines). It takes 25 minutes, and the page checks your code.
- The same question in another language: [Ch 1 · Ask one table a question](#sql-select).
- What happens when each new event has to be checked at once: [Ch 1 · The report that was never late](#st-first-stream).
- Next in this track: [Ch 2 · Eight questions from Kota](#py-files). Next Monday, the first list from another depot comes as a file, and half of it is question marks.

## Sources

- Python documentation: [An informal introduction to Python](https://docs.python.org/3/tutorial/introduction.html)
- Python documentation: [Data structures](https://docs.python.org/3/tutorial/datastructures.html)
- Python documentation: [More control flow tools](https://docs.python.org/3/tutorial/controlflow.html)
- Python documentation: [Built-in types, string methods](https://docs.python.org/3/builtins/stdtypes.html)
- Python documentation: [Why does changing list y also change list x?](https://docs.python.org/3/faq/programming.html)
- Pyodide documentation: [Python in the browser](https://pyodide.org/en/stable/)
