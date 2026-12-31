---
title: Interview bank · Tier 1, values, files, tables, dates and joins
track: Python for Data, from Zero
date: 2026-12-31
summary: Eighteen questions about Python and pandas for your first job with data. A loop that forgets an umbrella, a file that stops in the middle, an average that leaves half of the rows out, and dates that are only wrong until the twelfth of the month. Each one has a good answer, a weak answer and a follow-up, and you can run the code.
---

Eighteen umbrellas hang on a rail, and a question is tied to each of them. The woman who wrote the questions isn't there. The man with the answers has never spoken to anybody about a job. And Neha, who would like to have this job, has come an hour too early.

After this page, you know what a good answer does before it names a function.

## Learning objectives

After reading this page, you'll be able to:

- Answer 18 common questions about values, files, tables, text, dates and joins aloud, in about one minute each.
- Find the mistake in a short piece of code that runs without an error.
- Say what one row is, before you count, join or remove anything.
- Notice when your answer comes too quickly.

## In short

This is part 1 of the interview bank: **Q1 to Q18**. It covers chapters 1 to 6, with three questions for each.

In a first interview, you often see a few lines of code, or you hear about a strange number. Then somebody asks: "What do you say?" So most of the code here runs without an error, and its result is still wrong or incomplete.

It helps if you've read chapters 1 to 6. If you haven't, this is enough: Suresh looks after a room full of lost things at a bus depot in Jaipur. Since July, Nisha, a data engineer, has written programs for it. Now 38 rooms get their list from them each night. She has only one evening a week, so the department is looking for somebody who takes care of the programs.

Press **Run it** under a block, and the code runs in your browser. The small tables are invented for the questions.

## Friday, 4 September: an hour too early

*Friday, three o'clock, at the depot in Jaipur. Ask for Suresh.* That's all it said in the letter.

It's only two o'clock. Neha comes across the yard very fast. *Khoya Paya* is written above the door, lost and found. She goes in at once.

> **Neha:** "Excuse me, I only wanted to ask..."
>
> **Suresh:** "Good afternoon. I'm Suresh. What have you lost?"

He says that to everybody who comes through this door. But Neha closes her mouth again. She looks at him, and then she looks back at the open door. She waits a moment too long.

> **Neha:** "Nothing," she says. "I'm here for the job. I'm Neha."

Suresh looks at something under his counter, and he says nothing.

Then he explains it to her. Nisha can't be here today, because her evening is Monday. So she's written eighteen questions on the back of eighteen paper labels, and Suresh has tied them to eighteen umbrellas that nobody has fetched. Neha takes one umbrella after the other, and reads the question aloud. If there's code, it's on a sheet of paper that's folded behind the label. The answers are on a list in Nisha's handwriting, and only Suresh has it.

> **Suresh:** "Most of it has happened to me. But I've never asked anybody questions for a job."
>
> **Neha:** "I've never answered any."

There's still an hour. Neha doesn't sit down. She goes along the shelf and reads the labels, once from the left and once from the right. There's a cricket bat from bus 3, a grey laptop with a sticker of a camel, in since yesterday morning with bus 40, three left shoes from three different days, and a birdcage with nobody in it.

At three, Suresh puts on his glasses and unfolds the list.

> **Suresh:** "Before the first question, it says here: *Look at her papers.*" He counts the umbrellas once more. "Eighteen. Shall we begin with them?"
>
> **Neha:** "Yes," she says. "With the umbrellas."

## What a good answer sounds like

Names of functions alone are a weak answer. In work with data, four small questions help you nearly every time:

| Ask yourself | What it sounds like |
|---|---|
| *What is one row?* | "One row is one thing that was found. It isn't one person." |
| *What do I expect to come out?* | "From 200 rows, I expect 200. If there are more, something fits twice." |
| *What does it do with the odd ones?* | "In three rows, there's no bus. My filter would leave them out, so I count them separately." |
| *How do I check it?* | "I look for one umbrella that I know." |

The *odd ones* are the rows that aren't like the others: the empty ones, the double ones, the unknown ones. Code nearly always works for the normal rows, so people want to hear what you do with the others.

Often, one of the four is enough for an answer. But say it **before** you name the function. Then everybody can hear that you think about the data first.

> **Practise it like this:** read a question, and close your eyes. Answer aloud. Then look.

## Group 1: Values, lists and small loops

The first umbrella is yellow. When Neha takes it from the rail, it opens by itself and pushes Suresh's list off the counter. After that, they're both a little less nervous.

These questions belong to chapter 1, [Nine times no](#py-first-lines).

### Q1. A colleague keeps telephone numbers and bus stops as numbers. "They only have digits," he says. What do you answer?

> **The idea:** Something that's made of digits isn't always a number.

**A good answer:** "I ask him if he'd ever add up two telephone numbers. If not, they're names made of digits, and I keep them as text. From the stop `0417`, `int` makes 417. The zero is gone, and there's no error. If there's also a stop `417`, the two are the same now. Things that I calculate with are different: a price, or a number of days. In a CSV file, everything is text. But pandas guesses the types while it reads, and then the zero is gone already. So I say it at that moment: `dtype={"stop": str}`. And I decide it for each column with one question: would I ever add it up?"

**Weak answer:** "It doesn't matter, you can always change it back." (You can make a text from 417 again. But nobody knows any more if there was a zero.)

**Interviewer follow-up:** *But as text, stop 1200 now stands before stop 88.*

**Answer:** "Yes, because text is sorted sign by sign, and 1 comes before 8. If I need the right order, I write `sorted(stops, key=int)`. Python compares the numbers, but it gives me back the texts, with all their zeros."

### Q2. A small loop removes all the umbrellas from a list. Afterwards, one umbrella is still there. Why?

> **The idea:** Don't change a list while you're walking through it.

```python
shelf = ["umbrella", "umbrella", "bag"]

for thing in shelf:
    if thing == "umbrella":
        shelf.remove(thing)

print(shelf)
```

```text
['umbrella', 'bag']
```

The method `remove` takes the first entry with this value out of the list.

**A good answer:** "The loop goes from place to place. At the first place, it finds an umbrella and takes it out. Now all the others move up. The second umbrella stands at the first place. But the loop goes on to the second place, and there's the bag. So it has never looked at the second umbrella. I'd build a new list with the things that should stay: take each thing on the shelf, if it isn't an umbrella. Then nothing moves while I'm looking. And I still have the old list, so I can count."

As code, that's `rest = [thing for thing in shelf if thing != "umbrella"]`.

**Weak answer:** "I'd let the loop run twice." (That helps here. With four umbrellas in a row, one is still there after the second time.)

**Interviewer follow-up:** *I put this loop into a function, and I hand it my list. Is my own list safe then?*

**Answer:** "No. The function gets the same list under another name, and not a copy. What it removes is gone from your list, too. So it should build a new list and return it."

### Q3. Some of your dictionaries have no label "owner". Should the program stop there, or go on?

> **The idea:** Is it normal that the label is missing, or is it a mistake?

**A good answer:** "I can choose. With square brackets, `thing["owner"]`, Python stops with a `KeyError`. With `thing.get("owner")`, it goes on, and I get `None`. It depends on what the missing label means. For many things in this room, there's no owner yet. That's normal, so I take `get`, and I count how often `None` comes back. But each thing must have a `what`. If that's missing, something went wrong earlier, and I want to know it. So there I take the square brackets, and the program may stop."

**Weak answer:** "Always `get`, then there are no errors." (There are no *messages*. Three steps later, somebody asks why a line in the report is empty.)

**Interviewer follow-up:** *You can give `get` a second value: `thing.get("owner", "nobody")`. Is that a good idea?*

**Answer:** "Only if it's true. *Nobody* sounds as if we'd asked. If nobody has asked yet, my program has invented an answer. And if I must know whether the label itself is missing, I ask `"owner" in thing`. `get` also gives me `None` when the label is there and its value is `None`."

## Group 2: Files from other people

A man comes to the counter, in the uniform of a bus driver.

> **The driver:** "My lunch box. Again."
>
> **Suresh:** "Which bus?"
>
> **The driver:** "The 7. I'm really sorry. It's the fourth time."
>
> **Suresh:** "Why sorry? If nobody lost anything, I'd have no work."

He fetches the lunch box and crosses out a line. Neha looks at the driver until he's on the other side of the yard. She opens her mouth. Then the telephone rings, and Suresh answers it. When he's finished, she's already holding the fourth umbrella.

These questions belong to chapter 2, [Eight questions from Kota](#py-files).

### Q4. Your program stops at a strange letter in a file. A colleague tells Python to ignore such errors, and now it runs. Is it repaired?

> **The idea:** The message is gone, and so is the letter.

> **Scenario:** The program reads the file with `encoding="utf-8"`. In one line, there's the name of a shop, *Café Jaipur*. Your colleague has added `errors="ignore"` to `open`.

**A good answer:** "No. Now it reads *Caf Jaipur*, and nobody notices it. The error told us something useful: this file wasn't written in UTF-8. At this moment, nothing was lost. We only had the wrong table. So I take `ignore` out again, and I ask the sender how the file is saved. If it's the old Western table, I read it with `encoding="cp1252"`. Then I look at some names, because this table hardly ever gives an error, not even for the wrong file. And how long has the program been running with `ignore`? All the files from that time have to be read again. If we haven't kept them, I ask for them once more."

**Weak answer:** "It's only one letter." (It's one letter in this line. Nobody has counted the others.)

**Interviewer follow-up:** *And with `errors="replace"`?*

**Answer:** "That's more honest. Where a byte can't be read, I get the sign `�`, so I can count these places. But the letter is still lost. I'd use it to look into a strange file once, and not in a program that runs each day."

### Q5. Each morning, your program writes a list for other people. Today, it stopped in the middle. What do they see?

> **The idea:** Half a list looks like a whole one.

> **Scenario:** The third row has no bus. (With `try`, we catch the error here, so that we can look into the file afterwards.)

```python
rows = [{"what": "umbrella", "bus": "14"}, {"what": "bag", "bus": "61"}, {"what": "hat"}]

try:
    with open("list.csv", "w", encoding="utf-8") as file:
        for row in rows:
            file.write(row["what"] + "," + row["bus"] + "\n")
except KeyError as error:
    print("Stopped, no label", error)

with open("list.csv", encoding="utf-8") as file:
    print(file.read())
```

```text
Stopped, no label 'bus'
umbrella,14
bag,61
```

**A good answer:** "They see two rows, and they think that's all. With `"w"`, Python empties the old file at once. So yesterday's list is gone, and today's isn't complete. I'd change two things. First, I prepare all the rows before I open the file. Then most errors come while the old list is still there. Second, I write into a file with another name in the same folder, for example `list.part`. When it's complete and closed, I put it in the place of the old one with `os.replace`. So people see a whole list, the old one or the new one."

**Weak answer:** "`with` closes the file, so it's safe." (It's closed properly. There are only two rows in it.)

**Interviewer follow-up:** *Then they read yesterday's list today, and they don't notice it.*

**Answer:** "That can happen. So the day must be in the file or in its name. An old list does no harm if it says that it's old."

### Q6. A JSON file holds people, and each person has a list of lost things. Somebody wants it as one flat table. How many rows will it have?

> **The idea:** Before you count rows, say what one row is.

```python
people = [
    {"name": "Radha", "lost": ["glasses", "bag"]},
    {"name": "Shyam", "lost": ["book", "hat"]},
    {"name": "Usha", "lost": []},
]
rows = []
for person in people:
    for thing in person["lost"]:
        rows.append({"name": person["name"], "what": thing})

print(len(people), "people,", len(rows), "rows")
```

```text
3 people, 4 rows
```

**A good answer:** "I ask what the table is for, because that decides what one row is. Here, it's one lost thing, so it's four rows: two for Radha, two for Shyam, and none for Usha. Her list is empty, so the inner loop does nothing. If somebody only needs the things, that's fine. If somebody wants to call all the people with this table, nobody calls Usha. Then I'd write one row for her as well, with an empty field for the thing. That makes five rows for four things, so from then on I count the filled fields and not the rows. And I'd say to the person who gets the table: *Radha is in it twice, so rows aren't people.*"

**Weak answer:** "Three people, so three rows." (Then Radha's two things are in one field, and nobody can count things any more.)

**Interviewer follow-up:** *And why not put both things into one field, with a comma between them?*

**Answer:** "If only a person reads it, that's all right. A program would have to cut it apart again. And one day, there's a comma in the name of a thing."

## Group 3: Tables with holes

It's twenty past three. Suresh has a pencil behind his ear and another one in his hand. After each answer, he compares it with his list, and he makes a small cross. He doesn't say what a cross means.

These questions belong to chapter 3, [Not one red thing in four hundred](#py-table).

### Q7. Here's one line of pandas. Please explain it to somebody who has never programmed.

> **The idea:** Two steps: first ask, then choose.

```python
import pandas as pd

things = pd.DataFrame({
    "what": ["umbrella", "bag", "hat", "umbrella"],
    "bus": ["14", "61", None, "14"],
})

print(things[things["bus"] == "14"])
```

```text
       what bus
0  umbrella  14
3  umbrella  14
```

> **Suresh:** "The last line, please. In June, I'd never seen a line of Python. Explain it as if it were still June."

**A good answer:** "I begin inside. `things["bus"]` is the column with the buses. Behind it stands a question: *is it 14?* pandas asks this in each row, and it notes the answers: yes, no, no, yes. That's step one. In step two, these answers are laid on the whole table, and only the rows with a yes come through. The table itself stays as it is. And the line doesn't tell you one thing: we don't know the bus of the hat. It got a no as well."

**Weak answer:** "It filters the DataFrame with a boolean mask." (That's right. But somebody who has never programmed knows as much as before.)

**Interviewer follow-up:** *The same line gives no rows at all, but I can see bus 14 in the table.*

**Answer:** "Then I look at the type of the column, with `info()`. Perhaps the buses are numbers there, and I'm asking for a text. On the screen, both look the same, but they're never equal. Or there's a space behind the 14. If I print the values as a list, I see it, because of the quotes."

### Q8. "On average, things are fetched after two days," says the report. What do you ask?

> **The idea:** An average doesn't tell you who's missing in it.

> **Scenario:** Six things came in. The column holds the days until somebody fetched them. For three of them, the field is empty.

```python
days = pd.Series([1, 2, 3, None, None, None])

print(days.mean(), "days on average")
print(days.count(), "of", len(days), "rows are in it")
```

```text
2.0 days on average
3 of 6 rows are in it
```

**A good answer:** "I ask how many rows are in this average. `mean` leaves out the empty fields, and it doesn't say so. Here, it's three of six. Then I ask what an empty field means. If it means *still here*, this average only knows the things that went home quickly. The others have perhaps been here for weeks. Then I'd say it in two sentences: *Half of the things have been fetched, on average after two days. The other half is still here.* If somebody only forgot to write down the day, I can't say that. And I wouldn't write a zero into the empty fields. Zero days would mean that somebody came at once."

**Weak answer:** "Two days is good, so everything's fine here." (It's good for the people who came.)

**Interviewer follow-up:** *My boss wants one number, and not two sentences.*

**Answer:** "Then I'd take one that all the things are part of: how many of ten are fetched within seven days? What's still here after seven days counts as a no. Things that came in this week are too new for this question, so I leave them out, and I say so."

### Q9. In the column "owner", 40 of 200 fields are empty. A colleague writes: "40 things have no owner." What do you say?

> **The idea:** An empty field isn't a no. It's *we don't know*.

**A good answer:** "I'd change the sentence: *for 40 things, we don't know the owner*. Perhaps nobody has asked yet. Perhaps somebody called, and it was written into another book. And perhaps there's really nobody. For the program, it's the same empty field each time. So I ask the person who fills in this column: when do you leave it empty? If the cases must be kept apart, the form needs a word for each of them, for example *not asked yet* and *asked, nobody*. And until we know it, nothing should be thrown away because a field is empty."

**Weak answer:** "I'd delete the 40 rows, they aren't complete." (The things are real. There's only one field that nobody could fill in.)

**Interviewer follow-up:** *The person who filled it in doesn't work here any more.*

**Answer:** "Then I look at what the 40 rows have in common. Are they from one room, or from one week? If they're all from one room, it was probably a habit there. I write down what I found, and how sure I am."

Suresh makes a cross. But he doesn't look at the next umbrella. He looks at Neha.

> **Suresh:** "Is anything missing?"
>
> **Neha:** "In my answer?"
>
> **Suresh:** "In general."

Neha looks at the rail with the umbrellas.

> **Neha:** "No," she says.
>
> **Suresh:** "Then it isn't an empty field," he says slowly. "Then it's a no."

He writes something on his list, but it isn't a cross.

## Group 4: Clean words and real numbers

The tenth umbrella is so old that the metal comes through the cloth in three places. Nobody has fetched it, and Neha can understand why.

These questions belong to chapter 4, [The same book twice](#py-clean).

### Q10. A column holds the names of 40 towns, written in 300 different ways. Where do you begin?

> **The idea:** First what does no harm, then what comes most often, and then a person.

**A good answer:** "I begin with what means nothing: spaces at the ends, and capital letters. I do that on a copy, and I count the different words again. Then I count how often each word comes, and I begin at the top. I ask somebody who knows the towns, and I write the answers into a dictionary. The right names go in, too, each one with itself as the answer. Otherwise they'd become empty. I don't guess, because two names that look like a typing mistake can be two towns. If a word isn't in the dictionary, its field stays empty, and the word goes onto a list. So I'll see it when somebody writes a town in a new way. And I ask if people could choose the town from a list. Then this work ends one day."

**Weak answer:** "There are tools that find the most similar word." (They can suggest one. But they compare letters. They don't know the towns.)

**Interviewer follow-up:** *Nobody has time to look at all of them.*

**Answer:** "Then we do the most frequent ones, until we have 95 of 100 rows. For the rest, the town stays empty, and I say how many rows that is."

### Q11. A table has 1,000 rows. 20 of them are exact copies of another row. What do you do?

> **The idea:** Say what you do, and how you check it.

```python
from itertools import product

kinds = ["black umbrella", "red bag", "blue bottle", "grey scarf",
         "white hat", "silver keys", "green book"]
buses = ["14", "61", "3", "7", "21"]
rows = list(product(kinds, buses, range(1, 29)))
more = [("black umbrella", "14", day) for day in range(1, 21)]

table = pd.DataFrame(rows + more, columns=["what", "bus", "day_in_august"])
table = table.sort_values("day_in_august", kind="stable", ignore_index=True)
print(len(table), "rows,", table.duplicated().sum(), "copies")
```

```text
1000 rows, 20 copies
```

(`product` puts each kind together with each bus and each of 28 days. That's 980 different rows. Then 20 more rows are added, and the table is sorted by day.)

Neha smiles. She doesn't even hang the umbrella back on the rail. She answers at once:

*"That's `drop_duplicates()`. If I say nothing else, it compares all the columns, and that's right here, because they're exact copies. If only some columns should count, I name them with `subset`. With `keep`, I say which row stays, the first or the last one. So I'd sort the table before, if one of them is better. I write the result under a new name, so that the old table is still there. And I count: 1,000 before, 20 copies, so 980 must be left."*

Every word of it is right. You can run it, and 980 rows come out. In many interviews, the next question would come now.

Suresh doesn't make a cross. He goes to the back, and he comes back with two umbrellas. They're both black. He puts them on the counter, side by side, and turns the labels round, so that she can read them. *Black umbrella, bus 14, 17 August.* And on the other one: *Black umbrella, bus 14, 17 August.*

> **Suresh:** "Which one shall I throw away?"

Don't read on yet. What do you tell him?

Neha looks at the left one, and then at the right one. It's so quiet that you can hear the buses in the yard.

> **Neha:** "Neither of them," she says at last. "On the seventeenth of August, two people got wet."

Now she sees the small numbers on the labels, too. Each umbrella has its own.

> **Neha:** "There was no number in the table."
>
> **Suresh:** "No," he says. "There wasn't."

**A good answer:** "First I ask what makes a thing the same thing. Is there a number that each thing has only once? Sometimes, that's two columns together, for example the room and the number. If they're the same, it's one thing, and one row can go. If there's no number, I can't see it. *Equal* only means that the table doesn't know the difference. So I don't delete anything yet. I look at the copies: which kind, which bus, which days? Then I ask the person who wrote the list: *how many should be double?* If it's 20, I remove them, I keep the removed rows in a file, and I check that 980 are left. If the answer is *none, it was raining*, all 1,000 stay. And I ask for a number on each thing."

So let's look at the copies. `keep=False` shows both rows of each pair:

```python
twice = table[table.duplicated(keep=False)]

print(len(twice), "rows in pairs")
print(twice["what"].unique().tolist(), "from bus", twice["bus"].unique().tolist())
print(twice["day_in_august"].nunique(), "different days")
```

```text
40 rows in pairs
['black umbrella'] from bus ['14']
20 different days
```

All of them are black umbrellas from bus 14, two on each of 20 days. They don't stand in one block, either. If a file had been loaded twice, there'd be bags and keys among them, too. So these are probably 20 more real umbrellas. The table can't prove it, but now you know what to ask.

**Weak answer:** "`drop_duplicates()`, and it's done." (The line is perfect. It just answers a question that nobody has asked yet.)

**Interviewer follow-up:** *And if the 20 rows really are one mistake, because a file was loaded twice?*

**Answer:** "Then I'd see a whole block, with all kinds of things. That's why I like a column that says which file a row came from. Then I remove the second file, and not rows that look alike."

Suresh folds his list, so that Neha can read only one line. For the other questions, there's an answer in Nisha's handwriting. Behind number 11, it only says: *She'll probably say* drop_duplicates. *I said it, too, in July. Let her finish, and then fetch the two umbrellas.* Then he makes a cross there, too.

[Two black umbrellas are two umbrellas](#py-clean/h-two-black-umbrellas-are-two-umbrellas) tells you what happened in July.

### Q12. A column with weights holds texts such as "2 kg", "500 g" and "1.5 kg". You need numbers. What do you look out for?

> **The idea:** A number without its unit is only half of the information.

```python
weight = pd.Series(["2 kg", "500 g", "1.5 kg", "3"])

number = weight.str.extract(r"([\d.]+)", expand=False).astype(float)
unit = weight.str.lower().str.extract(r"(kg|g)", expand=False)

print("The heaviest one:", number.max())
print(unit.tolist())
```

```text
The heaviest one: 500.0
['kg', 'g', 'kg', nan]
```

The first pattern takes out digits and points. The second one takes out *kg* or *g*. `astype(float)` makes numbers from the texts.

**A good answer:** "The unit. If I only take out the digits, I get 2, 500, 1.5 and 3. There's no error, and the lightest thing is now the heaviest one. So I take out two things: the number and the unit. Then I bring them all to one unit. The 500 grams become 0.5 kilos. The last one has no unit. Perhaps it's three kilos, but I don't know that. So I leave it empty, and I count it. I also look at how people write it: *Kg* with a big K, or *1,5* with a comma. My pattern could read that wrongly. Then I look at the smallest and the largest value. Could a person carry that onto a bus? And I call the new column `weight_kg`, so that nobody has to ask."

**Weak answer:** "One pattern for the digits, and it's done." (Then a scarf weighs 500, and nobody knows 500 of what.)

**Interviewer follow-up:** *And what do you do with the old column?*

**Answer:** "It stays beside the new one. Tomorrow, perhaps somebody writes *half a kilo*, and then I can still see it."

## Group 5: Days that aren't days

It's a quarter past four. Gopal comes over from the tea stall and puts three cups of tea on the counter, beside the two black umbrellas. One of the cups leaves a wet ring on label number 13.

These questions belong to chapter 5, [A suit from the seventh of March](#py-dates).

### Q13. A thing was found at half past eleven at night, and somebody fetched it one hour later. How many days was it here?

> **The idea:** Computers count hours. Rules count days on a calendar.

> **Scenario:** Found on 1 September at 23:30, fetched on 2 September at 00:30.

**A good answer:** "That depends on the rule, so I ask for the rule first. If I simply subtract, it's one hour, so 0 days. On the calendar, it was fetched one day later. And if somebody counts each day on which it was here, it's two. All three are right, for three different rules. *Older than 30 days* normally means the calendar. So I set both times to midnight with `normalize`, and I subtract after that. Otherwise, the hour decides, and nobody can explain that at the counter."

| How you count | What you write | Result |
|---|---|---|
| Full 24 hours | `(fetched - found).days` | 0 |
| Midnights in between | `(fetched.normalize() - found.normalize()).days` | 1 |
| Days on which it was here | the same, plus 1 | 2 |

**Weak answer:** "Zero, that's what pandas says." (pandas has answered. But it didn't know your question.)

**Interviewer follow-up:** *One of the two times is in UTC, and the other one is in Indian time. Neither of them says so.*

**Answer:** "Then the difference is wrong by five and a half hours, and nothing warns me. So first I ask the people who write these times: which clock is it? Then I give each time its own zone, with `tz_localize`. I bring both to the Indian clock, because that's the one on the wall in this room. And only then do I look at the day."

### Q14. On 1 January, 300 things were found. On all the other days, it's about six. What has happened?

> **The idea:** A date can be possible, and still nobody has chosen it.

**A good answer:** "I think that nobody chose this date. Perhaps the form always begins with 1 January, and people press *Save*. Or somebody only knew the year, and a program made a full date from it. pandas does that, too: from the text *2026*, it makes 1 January 2026. The day is possible, so a check for the future doesn't find it. I find it with `value_counts` on the column with the dates, and a look at the top. Then I ask the people in the room. If it was the form, about six of the 300 dates are probably right, but I can't see which. So I keep the old column, and in the new one, I leave these dates empty. The rows stay. And the form should begin with an empty date."

**Weak answer:** "That's an outlier, I'd remove it." (An outlier is a value that's far away from all the others. But the 300 things are real. Only their date isn't.)

**Interviewer follow-up:** *And if it says 1 January 1970?*

**Answer:** "Then it was probably a number, and not a date. Many computers count time from this day on. I've tried it in pandas: `pd.to_datetime(0)` gives 1 January 1970. With the number 2026, it's the same day, because pandas counts in very small steps. So I look for the place where an empty field became a 0, or where a year arrived as a number."

### Q15. Your program reads one file each day. Until 31 August, the dates looked right. Since 1 September, they've been wrong, and nobody has changed anything. What is it?

> **The idea:** The program is the same. The calendar has changed the data.

> **Scenario:** The dates look like `31/08/2026`, and the program names no format. Here are the first dates of two files:

```python
for text in ["31/08/2026", "01/09/2026"]:
    day = pd.to_datetime(pd.Series([text]))
    print(text, "->", day.dt.strftime("%d %B").iloc[0])
```

```text
block 9:2: UserWarning: Parsing dates in %d/%m/%Y format when dayfirst=False (the default) was specified. Pass `dayfirst=True` or specify a format to silence this warning.
  day = pd.to_datetime(pd.Series([text]))
31/08/2026 -> 31 August
01/09/2026 -> 09 January
```

**A good answer:** "I think of the format. The file puts the day first, but my program never says so. So pandas guesses, each day from the first date in the file. On 31 August, that's easy, because there's no month 31. There was even a warning, and the date was right. On 1 September, both ways are possible, and pandas takes the American one, the month first. So it reads 9 January. This time, there's no warning. So the program is right from the 13th on. Before that, it's wrong, except on a day such as 8 August. I name the format: `format="%d/%m/%Y"`. Then pandas doesn't guess any more. And there's one file for each day, so I also check that the dates fit the day of the file. That finds it even on the first of the month. Then I read the old files from the first twelve days of each month again. They were wrong, too, only nobody noticed it."

**Weak answer:** "I'd add `dayfirst=True`." (It helps today. But it's a wish and not a rule. If the day can't stand first, pandas turns the date round.)

**Interviewer follow-up:** *How could you have found it before September?*

**Answer:** "With a test that has a fixed date in it, and a day under 13. For example, *03/09/2026* must be the third of September."

## Group 6: Two tables, side by side

Three umbrellas are left, and it's half past four. Outside, the rain begins. Suresh drinks his tea.

> **Suresh:** "On some days, people only notice in the evening that something's gone," he says.

Neha looks into her cup.

These questions belong to chapter 6, [Nine people for one umbrella](#py-merge).

### Q16. What's the difference between an inner, a left and an outer join? Please explain it with this room.

> **The idea:** The three joins do different things with the rows that have no partner.

**A good answer:** "On the left, I have the calls of people who've lost something. On the right, I have the things on the shelf. An inner join only gives me the pairs: a call, and a thing that fits. All the others are gone, and nobody tells me. A left join gives me the pairs, and also each call that has found nothing. The fields for the thing are empty there. An outer join gives me all of it: the pairs, the calls without a thing, and the things without a call. And if one call fits two things, it's there twice, in each of the three joins. So before I join, I ask: *who mustn't get lost?* If each caller should get an answer, even if it's only *not yet*, I take the left join."

```mermaid
flowchart LR
  A["Calls"] --> C["Pairs"]
  B["Things"] --> C
  A --> D["Calls without<br/>a thing"]
  B --> E["Things without<br/>a call"]
```

**Weak answer:** "Left takes the left table, and right takes the right one." (And what happens to a row without a partner? That's the whole question.)

**Interviewer follow-up:** *There's a right join, too. When do you need it?*

**Answer:** "It keeps all the things. But I can also write the things on the left and take a left join. Then all my joins read in the same direction, and that's easier for the next person."

### Q17. Before the join, you had 200 rows. After it, you have 200 rows. Is everything all right?

> **The idea:** One row too many and one row too few look like no mistake at all.

> **Scenario:** Here it is with four calls instead of 200.

```python
calls = pd.DataFrame({"name": ["Radha", "Shyam", "Usha", "Babu"],
                      "what": ["bag", "book", "scarf", "hat"]})
things = pd.DataFrame({"number": ["1", "2", "3", "4"],
                       "what": ["bag", "bag", "book", "hat"]})

pairs = calls.merge(things, on="what")
print(len(calls), "calls in,", len(pairs), "rows out:", pairs["name"].tolist())

check = calls.merge(things, on="what", how="left", indicator=True)
print("Nothing found:", check.loc[check["_merge"] == "left_only", "name"].tolist())
print("Found twice:", check.loc[check.duplicated("name"), "name"].tolist())
```

```text
4 calls in, 4 rows out: ['Radha', 'Radha', 'Shyam', 'Babu']
Nothing found: ['Usha']
Found twice: ['Radha']
```

(Here, each name is there only once, so the name is enough. In real data, take the number of the call. One person can call twice, and two people can have the same name.)

**A good answer:** "First I ask which join it was. After a left join, 200 rows mean that no call is there twice. But I don't know how many have found nothing. After an inner join, as here, they don't even have to be the same calls. Two bags fit Radha's call, so she's there twice. Nothing fits Usha's call, so she's gone. One more and one less, and it's four again. So I take a left join with `indicator=True`, and I ask three questions. Which calls have found nothing? Which call is there more than once? And which thing is there more than once? I can't give it to two people. If each call may find only one thing, I write `validate="many_to_one"`, and then the join stops by itself."

**Weak answer:** "Yes. Nothing was lost, and nothing was added." (Ask Usha.)

**Interviewer follow-up:** *Then I don't have to count the rows any more?*

**Answer:** "I still count them. If the number is different, I know at once that something has happened. If it's the same, I still look at who's missing and who's there twice."

### Q18. After the join, three things are left over. Nobody has asked for them. What do you tell your boss?

> **The idea:** *Nobody has asked* doesn't mean that nobody misses it.

It's the last umbrella, a small blue one. Neha reads the question aloud, and she begins quickly, as before.

> **Neha:** "First I check if it's my mistake. Perhaps somebody has asked, but for a *tiffin* and not for a *lunch box*. So I bring the words into one form. Perhaps the bus was wrong. So I let the leftovers from both sides meet once more, without the bus. And if there's still nobody, I don't say that nobody wants them. There can be many reasons why somebody doesn't ask. They don't know that this room exists. Or they think that it's gone anyway. Or..."

She stops.

> **Suresh:** "Or?"
>
> **Neha:** "Or they don't like to say that they've lost something."

It's raining harder now. Suresh turns his cup round, once.

> **Suresh:** "And what do you do then?"
>
> **Neha:** "I'd ask again," she says quietly. "A little later."

**A good answer:** "First I check my own work: different words for the same thing, a space, a wrong bus. I clean the words. Then I let the rows without a partner meet again, without the bus, and I look at each pair myself. For what's left after that, I say: *for three things, we have no call.* That's all I know. I don't write *no owner*, because that's another sentence. But we can write on the list that these three are here, and look again next week."

**Weak answer:** "Three things have no owner, so they can go." (No call and no owner are two different columns.)

**Interviewer follow-up:** *How long do we have to keep them?*

**Answer:** "I can't decide that, but I can give you numbers. How many people still come after one week, after two, and after four? With that, the person who's responsible can choose a day."

## The answer that comes too quickly

In question 11, Neha's first answer had no mistake in it. She was only faster than the question.

That happens most easily with a function that you know well. Here are four quick answers that are often right, and the question that should come first:

| You hear | You want to say | Ask first |
|---|---|---|
| "There are copies" | `drop_duplicates()` | What makes two rows the same thing? |
| "There are empty fields" | `fillna(0)` | Does empty mean *none*, or *we don't know*? |
| "Some dates can't be read" | `errors="coerce"` | How many are they, and which ones? |
| "Put these two tables together" | `merge(...)` | May one row on the left find two on the right? |

You don't have to be slow. One sentence is enough: *"Before I remove them, I'd like to know how many there should be."* Then say your line of code.

And if you've already given the quick answer, say: *"Wait, I'd like to add something."* People who correct themselves are good to work with.

> **Limit:** don't answer each question with another question. If somebody asks what `subset` does, say what `subset` does. Ask back when rows could disappear, or when a number could be wrong.

## Rapid-fire round

Cover the right column with your hand, and answer each one in one short sentence. Be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| What does `len([])` give? | 0. An empty list isn't an error |
| Which rows are in `rows[:3]`? | The first three, so the positions 0, 1 and 2 |
| `KeyError: 'bus'`. What does Python tell you? | There's no label *bus* in this dictionary, or no column *bus* in this table |
| When do you open a file with `"rb"`? | When you want to see the bytes, without any table |
| Why `utf-8-sig`? | Its mark at the beginning helps Excel to read the letters |
| What becomes of `null` from a JSON file? | `None` |
| What's in `shape`? | The number of rows, and then the number of columns |
| `and` or `&`? | `and` is for one answer, and `&` is for a whole column of answers |
| Is NaN equal to NaN? | No. Ask with `isna()` |
| What does `value_counts()` leave out? | The empty fields, unless you say `dropna=False` |
| Does `strip()` also remove spaces in the middle? | No, only at both ends |
| `%m` or `%B`? | `%m` is the month as a number, and `%B` is the month as a word |
| What's `NaT`? | The empty field in a column of dates |
| `tz_convert` or `tz_localize`? | `tz_convert` moves the clock, and `tz_localize` only puts a label on it |
| `concat` or `merge`? | `concat` puts tables under each other, and `merge` puts them side by side |
| What's an anti join? | Only the rows that have no partner |

## Key takeaways

It's twenty to five. The small blue umbrella hangs on the rail again. Suresh goes through his list from the bottom to the top. Behind each number, there's a cross. Only the very first line is still open: *Look at her papers.*

He takes off his glasses.

> **Suresh:** "What have you lost?"

It's the same question as at two o'clock, in the same voice. Neha turns red, up to her ears.

> **Neha:** "A green folder," she says. "This morning, on bus 61. All my papers are in it."

Suresh bends down. Then he puts a green folder on the counter, between the tea and the two black umbrellas. In the corner, it says *Neha*.

> **Suresh:** "It's been here since noon."
>
> **Neha:** "Since noon? You had it the whole time? Why didn't you say anything?"
>
> **Suresh:** "You said: nothing. And after question nine, you said: no. I can't give it to somebody who hasn't lost it." He thinks for a moment. "I was nearly sure. But in July, I was nearly sure nine times, and then nine people stood in the rain for one umbrella. So I asked you. Three times."

Now she tells him all of it. She'd noticed it at lunch. She only wanted to ask quickly, at the lost property room, and then go to her interview. But he said that he was Suresh. So this *was* her interview.

> **Neha:** "And then I thought of the words above your door. Nobody gives a job in this room to somebody who loses things. And with each umbrella, it got harder to say."
>
> **Suresh:** "In July, a lunch box stood on this shelf. For a whole day, I walked past it, and I said nothing to anybody."
>
> **Neha:** "Whose was it?"
>
> **Suresh:** "Mine."

He reads her papers, one page after the other, and he makes the last cross.

> **Suresh:** "Nisha has written: *more than fifteen crosses, then Monday.* So, Monday, ten o'clock, at the head office. Rahul will ask you the other half."
>
> **Neha:** "So have I got the job?"
>
> **Suresh:** "I don't know. I only have the umbrellas."

She thanks him, takes an umbrella from stand number 5, and runs. She's halfway across the yard when she hears him call.

> **Suresh:** "What have you lost?"

Neha stops. The green folder is still lying on the counter. This time, she doesn't wait at all.

> **Neha:** "A folder! Green! From this room!"

- Say what one row is, before you count, join or remove anything.
- Something made of digits can be a name. Keep it as text.
- Don't change a list while you walk through it. Build a new one.
- An average doesn't tell you which rows it leaves out. Ask for them.
- An empty field isn't a no.
- Two equal rows can be two things. Ask for a number, count, ask a person, and only then remove.
- Name the format of a date, and test it with a day under 13.
- The same number of rows before and after an inner join proves nothing. Look at who's missing, at who's there twice, and at what's been promised twice.
- If you've lost something, say so. Somebody may have it under the counter.

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. Then take the next three.
- Do it with your hands: [the shoe box from the choir](#labs/lab-py-table) for empty fields, [eleven players, eight lunches](#labs/lab-py-clean) for double rows, and [a cement mixer for Sonu](#labs/lab-py-merge) for joins.
- Many of these jobs also ask for SQL: [queries, joins, groups and windows](#sql-interview-tier1).
- Go on with [part 2](#py-interview-tier2): groups, programs, tests, big tables, and jobs that run in the night. It's Monday, and Rahul speaks fast.

## Sources

- Python documentation: [More control flow tools](https://docs.python.org/3/tutorial/controlflow.html), with the part about changing a list in a loop
- Python documentation: [Dictionaries, and the method get](https://docs.python.org/3/library/stdtypes.html#dict.get)
- Python documentation: [open()](https://docs.python.org/3/library/functions.html#open)
- Python documentation: [os.replace](https://docs.python.org/3/library/os.html#os.replace)
- pandas documentation: [Indexing and selecting data](https://pandas.pydata.org/docs/user_guide/indexing.html)
- pandas documentation: [Working with missing data](https://pandas.pydata.org/docs/user_guide/missing_data.html)
- pandas documentation: [drop_duplicates](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.drop_duplicates.html)
- pandas documentation: [Series.str.extract](https://pandas.pydata.org/docs/reference/api/pandas.Series.str.extract.html)
- pandas documentation: [to_datetime](https://pandas.pydata.org/docs/reference/api/pandas.to_datetime.html)
- pandas documentation: [DataFrame.merge](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.merge.html)
