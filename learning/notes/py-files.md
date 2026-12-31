---
title: Ch 2 · Eight questions from Kota
track: Python for Data, from Zero
date: 2026-12-30
summary: Read a file with Python, and find out why half of it is question marks. Text and encoding, CSV and JSON, and error messages from the bottom to the top. Suresh has answered the question marks, one by one. Now Babu sits in a bus to Kota, on the way to the wrong parcel, and nobody can call him.
---

A list comes from another depot, and half of it is question marks. Suresh is polite, so he answers them. After this page, you can open a file that somebody else has made, and say what's wrong with it. You can read a long error message without fear. And you know which mistakes a program can repair, and which it can't.

## Learning objectives

After reading this page, you'll be able to:

- Open a file, read it, and be sure that it's closed again.
- Say what an encoding is, and tell lost letters from wrongly read ones.
- Read a CSV file into a list of dictionaries, also when there are commas in the text.
- Read an error message from the bottom to the top.
- Read and write JSON, and choose between CSV and JSON.
- Catch one error on purpose, without losing a row.

## In short

A **file** holds no letters. It holds numbers, and somebody has to say which number means which letter. That agreement is called an **encoding**. If the writer and the reader use two different ones, the text breaks.

It can break in three ways, and each one tells you what to do:

| What you see | What has happened | What helps |
|---|---|---|
| `????` | The writer had no place for these letters. They're gone | Ask for the file again |
| `à¤›à¤¾` | Nearly always, the letters are there, and you read them with the wrong table | Read it again with the right encoding |
| An error with *can't decode* | Your table doesn't know these numbers | Read it again with the right encoding |

The rest of the page is about what comes after that: rows, columns, error messages, and words that nobody has taught the program.

This page is easier after [Ch 1 · Nine times no](#py-first-lines). You should know lists, dictionaries, `for`, `if` and functions. As before, press **Run it** under a block. The files are there already. If you want to know how they're made, look at the end of the page, but read the story first.

## Words you need

| Word | Simple meaning |
|---|---|
| File | Data with a name, kept on a disk |
| Byte | A number from 0 to 255. Every file is a row of them |
| Encoding | The table that says which bytes mean which letter |
| UTF-8 | The encoding that knows nearly all letters of the world. Most files today use it |
| CSV | A table as plain text. A comma stands between the columns |
| JSON | Text with labels, for data that has more data inside |
| Exception | Python's word for an error while the program runs. It stops the program, unless you catch it |
| Traceback | The long message that shows where the error came from |

## Eight question marks, eight answers

It's Monday, 13 July 2026, six in the evening. A week ago, there was one shelf and one sheet of paper. Now four other depots send their lists here, and today the first one has come, from Kota. In 18 days, this room becomes smaller.

Nisha puts down her umbrella. Suresh is in a very good mood.

> **Suresh:** "Kavya in Kota is very nice. But her list asks and asks. I've answered it all."

He shows her the list. He's printed it, and he's written beside each line with his pencil:

| The list from Kota | Suresh's pencil |
|---|---|
| 1, ????, black | Yes |
| 2, ??????, silver | I think so, too |
| 4, ?????, black | **A phone! I asked** |
| 5, ?????, blue | Better ask somebody else |

Nisha reads it twice. She needs a moment before she speaks.

> **Nisha:** "How do you know that number 4 is a phone?"
>
> **Suresh:** "I called Kavya in Kota at noon. I said, tell me about number 4. She said: it's black, and it rings. All night, she said. Each time a truck goes by."
>
> **Nisha:** "And then?"
>
> **Suresh:** "Black, and it rings! Babu has lost a black phone. So I called him at once, at Gopal's tea stall. He took the bus at twenty past two. He'll be in Kota at ten to eight, and Kavya is packing number 4 for him."

He's proud of it. Last week, he said no nine times. Today, he's said yes.

> **Nisha:** "Suresh, a phone that was lost more than a week ago. Does it still ring?"

It's very quiet in the room. You can hear the rain.

> **Suresh:** "Call him!"
>
> **Nisha:** "On which phone?"

## A file has no letters in it

Nisha sits down and opens the file. For that, Python has `open`:

```python
with open("kota_1.csv", encoding="utf-8") as file:
    text = file.read()

print(text)
```

```text
number,what,colour,bus,remark
1,????,black,52,
2,??????,silver,61,
3,?????,red,52,"????, ????? 9"
4,?????,black,61,"????, ???? ??"
5,?????,blue,8,?????? ?????
6,????,red,8,
7,??????,black,61,????? ?????
8,????,yellow,52,
```

- `open` needs the name of the file, and it should also get the encoding. In a moment, you'll see why.
- `as file` gives the open file a name.
- `file.read()` fetches everything as one long text.
- `with` closes the file when the lines with the four spaces are finished, even when there's an error in them.

The colours are there, and so are the buses. In Kota, you choose them from a list with English words. But *what* and *remark* are written by hand, and in Kota they write Hindi.

What does a Hindi word look like in a file? Take the word for umbrella, *chhata*:

```python
word = "छाता"
data = word.encode("utf-8")

print(len(word))
print(len(data), data)
print(data.decode("utf-8"))
```

```text
4
12 b'\xe0\xa4\x9b\xe0\xa4\xbe\xe0\xa4\xa4\xe0\xa4\xbe'
छाता
```

Python counts four signs in this word, because the two small strokes count as well. In the file, there are twelve **bytes**. `encode` makes bytes from text, for writing. `decode` makes text from bytes, for reading. The `b` in front of the quotes says: these are bytes, not letters. Each `\x` with the two signs after it is one byte.

> **Rule:** Always write `encoding=` when you open a text file. Since Python 3.15 from October 2026, UTF-8 is used if you say nothing. Before that, it depended on the computer. So the same program could work on your laptop and break on your colleague's. Many computers still have an older Python, so write it anyway.

## A question mark can't be repaired

Now Nisha does what the computer in Kota has probably done. It's an old table, called `cp1252`. It was made for Western Europe, and it has room for only about 250 signs. There's no Hindi in it:

```python
print(word.encode("cp1252", errors="replace"))
```

```text
b'????'
```

For each sign that it doesn't know, the old table writes a question mark. And that's what was saved. The file doesn't hold a hidden umbrella. It holds four real question marks.

> **Suresh:** "Then how do I get the words back?"
>
> **Nisha:** "You don't. All that's left is how long they were."

It's different when the bytes are good and only the reader takes the wrong table:

```python
print(data.decode("cp1252"))
```

```text
à¤›à¤¾à¤¤à¤¾
```

This looks much worse. But all twelve bytes are still there. Read them again as UTF-8, and you have your umbrella back.

> **What decides it?** Real question marks in the file: the **writer** has lost the letters, so ask for a new file. Strange letters: nearly always, the **reader** has the wrong table, so change your program. And if you see the sign `�`, some reader has already replaced a byte that it couldn't read. Then go back to the first file. Don't begin to repair anything before you know which one it is.

So Nisha calls Kota. Kavya is still there, and she's kind about it.

> **Kavya:** "Question marks? Here, it looks fine!"
>
> **Nisha:** "It is fine on your side. It breaks when it's saved. Do you see another choice under *Save as*?"
>
> **Kavya:** "Lots of them. There's one with *Unicode* in its name. I'll take that. It'll be a few minutes, I'm still looking for tape."
>
> **Nisha:** "And number 4? What is it, exactly?"

But Kavya has already put the phone down. Nisha dials again, and the line is busy. "Then we'll read it in the file," she says.

If you use Excel yourself, take *CSV UTF-8 (Comma delimited)*, not the plain *CSV (Comma delimited)*.

## A comma that doesn't separate anything

While they wait, Nisha writes the rest of the program. The broken file is good enough for that, because its rows and columns are fine. A CSV file is a table as text, so the first idea is easy: cut each line at the commas.

```python
lines = text.splitlines()

for line in lines[:5]:
    print(len(line.split(",")), "|", line)
```

```text
5 | number,what,colour,bus,remark
5 | 1,????,black,52,
5 | 2,??????,silver,61,
6 | 3,?????,red,52,"????, ????? 9"
6 | 4,?????,black,61,"????, ???? ??"
```

`splitlines` makes a list with one entry for each line. `split(",")` cuts a text at each comma. There are five columns, but two lines have six pieces. Somebody has written a comma into the remark. That's why it stands in quotes: inside the quotes, a comma is only a comma.

Your own `split` doesn't know this rule, but the module `csv` does. A **module** is a box of ready-made tools, and `import` opens it. This one comes with Python:

```python
import csv

with open("kota_1.csv", encoding="utf-8", newline="") as file:
    rows = list(csv.DictReader(file))

print(len(rows))
print(rows[3])
```

```text
8
{'number': '4', 'what': '?????', 'colour': 'black', 'bus': '61', 'remark': '????, ???? ??'}
```

`DictReader` takes the first line as labels, and makes one dictionary from each of the others. So you have a list of dictionaries again. It's the same small table as last Monday, but this time nobody had to type it.

- `newline=""` belongs to `csv`. It leaves the line ends to the module, so a remark may even have two lines.
- Everything is **text**, also `'4'` and `'61'`. A CSV file can't say what's a number. For a bus, that's just right. If you want to calculate, you have to write `int(row["number"])`.

> **Rule:** Never cut a CSV file with `split(",")`. It works in the test, and it breaks on the first day when somebody writes a comma.

## Read an error from the bottom

It's twenty to seven when the new file comes. Reading a file will be needed often, so Nisha has made a function from it, and a second one that counts. Suresh may type the name of the file.

```python
def load(name, encoding="utf-8"):
    with open(name, encoding=encoding, newline="") as file:
        return list(csv.DictReader(file))

def count_things(name):
    rows = load(name)
    return len(rows)

print(count_things("kota2.txt"))
```

```text
Traceback (most recent call last):
  File "block 7", line 9, in <module>
    print(count_things("kota2.txt"))
          ~~~~~~~~~~~~^^^^^^^^^^^^^
  File "block 7", line 6, in count_things
    rows = load(name)
  File "block 7", line 2, in load
    with open(name, encoding=encoding, newline="") as file:
         ~~~~^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
FileNotFoundError: [Errno 44] No such file or directory: 'kota2.txt'
```

`encoding="utf-8"` in the first line is a **default**. If you don't name an encoding, the function takes this one. And in `encoding=encoding`, the left word belongs to `open`, and the right one is our own.

> **Suresh:** "I've broken it!"
>
> **Nisha:** "No. You've asked for something that isn't there, and Python tells you so. It even shows you three places. Begin at the bottom."

This long message is called a **traceback**. It shows the way that the program went before it stopped. Read it in three steps:

1. **The last line says what happened.** `FileNotFoundError`: there's no file with this name. And there's the name, too: `kota2.txt`.
2. **The lines above say where.** The lowest place is where it broke: line 2, in `load`. (`block 7` is the code box on this page. On your computer, the name of your file stands there.)
3. **Go up from there, and ask at each place: is that my mistake?** `open` in `load` is right. `load(name)` in `count_things` is right. At the top, `"kota2.txt"` is wrong. The file is called `kota_2.txt`.

```mermaid
flowchart LR
  A["Line 9 calls count_things"] --> B["count_things calls load"]
  B --> C["load opens the file"]
  C --> D["No such file"]
```

The error came up in the last box. The mistake was in the first one. That's quite normal. The water drips into the kitchen, but the hole is in the roof.

> [!NOTE]
> On your own computer, there are often more lines, from files that you've never seen. These are Python's own tools. Skip them, and look for the lowest line with **your** file name. The number in square brackets can differ, too. This page runs in a browser, where it's 44. On your own computer, it's 2.

## The new file can't be opened, either

Now with the right name:

```python
rows = load("kota_2.txt")
```

```text
Traceback (most recent call last):
  File "block 8", line 1, in <module>
    rows = load("kota_2.txt")
  File "block 7", line 3, in load
    return list(csv.DictReader(file))
UnicodeDecodeError: 'utf-8' codec can't decode byte 0xff in position 0: invalid start byte
```

From the bottom: `UnicodeDecodeError`. The table `utf-8` can't do anything with the first byte, `0xff`. That's 255, the highest number that fits into a byte. This error is a good one. No letter has been lost, and Python doesn't guess. It only needs another table. But which?

Some files say it themselves, in their first bytes. If there's no mark, ask the sender. With `"rb"`, you read the raw bytes, without any table:

```python
with open("kota_2.txt", "rb") as file:
    start = file.read(8)

print(start)
```

```text
b'\xff\xfen\x00u\x00m\x00'
```

First come two bytes, `\xff` and `\xfe`. That's the mark of **UTF-16**. Then comes an `n`, then a zero, then a `u`, then a zero. It's the beginning of *number*, and each letter takes two bytes. That's what *Unicode* means in Kavya's menu.

```python
rows = load("kota_2.txt", "utf-16")

print(rows[0])
```

```text
{'number\twhat\tcolour\tbus\tremark': '1\tछाता\tblack\t52\t'}
```

> **Suresh:** "An umbrella! I can read it!"

He can. But the output has more to say.

## One key instead of five

Look at the row again. That's a dictionary with only **one** key, and the key is the whole first line. The columns haven't been separated. Between them, there's `\t`, and that's a tab. Kavya's choice writes tabs instead of commas. So `load` gets one more parameter:

```python
def load(name, encoding="utf-8", delimiter=","):
    with open(name, encoding=encoding, newline="") as file:
        return list(csv.DictReader(file, delimiter=delimiter))

kota = load("kota_2.txt", "utf-16", "\t")

for row in kota:
    print(row["number"], row["what"], row["colour"], row["bus"], row["remark"], sep=" | ")
```

```text
1 | छाता | black | 52 | 
2 | टिफ़िन | silver | 61 | 
3 | किताब | red | 52 | गणित, कक्षा 9
4 | पोटली | black | 61 | छोटी, बजती है
5 | चप्पल | blue | 8 | सिर्फ़ बायीं
6 | छाता | red | 8 | 
7 | मोबाइल | black | 61 | बैटरी ख़त्म
8 | चाबी | yellow | 52 | 
```

With `sep`, you choose what `print` puts between the values, instead of a space.

> **Rule:** When you read a new file, look at one complete row before you do anything else. No error doesn't mean that it was read correctly.

It's five past seven. Suresh reads the list slowly, with his finger on the screen. At number 4, he stops.

> **Suresh:** "That isn't a phone."

He grabs the telephone and calls Kota. It rings and rings. Nobody answers.

> **Nisha:** "Then we'll write it down for her. We need it in a file anyway, with the right numbers and the right names."

Suresh keeps the telephone on his knees. Every five minutes, he tries again.

## JSON: what Suresh knows goes into a file

Nisha has written her list in English, and Kota writes in Hindi. The program can't compare them. It needs a dictionary, a real one this time. Suresh says the ten words that he hears most often on the phone. Nisha types them, and saves them in a file, `words.json`.

**JSON** looks nearly like Python. It has lists, dictionaries, texts and numbers, and you can put one into another. Here's the beginning of the second file, with the open calls:

```json
{
  "day": "2026-07-13",
  "open": [
    { "name": "Raju", "what": "keys", "colour": "silver", "called": 1, "reach": null }
  ]
}
```

One day, and inside it a list, and inside it people. A CSV file couldn't hold that without tricks, because it has only rows and columns.

```python
import json

with open("words.json", encoding="utf-8") as file:
    words = json.load(file)
with open("calls.json", encoding="utf-8") as file:
    calls = json.load(file)

print(len(words), words["छाता"])
print(calls["day"], len(calls["open"]))
print(calls["open"][3])
```

```text
10 umbrella
2026-07-13 7
{'name': 'Babu', 'what': 'phone', 'colour': 'black', 'called': 3, 'reach': "Gopal's tea stall"}
```

- `json.load` gives you normal lists and dictionaries. There's nothing new to learn.
- `called` is a real number, without quotes. JSON knows the difference between a number and a text. CSV doesn't.
- `null` in JSON becomes `None` in Python.

> **Nisha:** "Geeta has called eight times?"
>
> **Suresh:** "Each morning at half past eight. She asks for her black bag, and I say *not yet*. I asked her what's in it. She said: 'You'll hear it.'"

He stops again. But Nisha is already typing.

## Catch an error, but don't lose the word

Now each Hindi word gets its English one:

```python
def translate(rows):
    things = []
    for row in rows:
        thing = row.copy()
        thing["what"] = words[row["what"]]
        things.append(thing)
    return things

things = translate(kota)
```

```text
Traceback (most recent call last):
  File "block 13", line 9, in <module>
    things = translate(kota)
  File "block 13", line 5, in translate
    thing["what"] = words[row["what"]]
                    ~~~~~^^^^^^^^^^^^^
KeyError: 'पोटली'
```

From the bottom: a `KeyError`. The program looked for a word that isn't in `words`. It's the word on line 4.

It's a quarter past seven, and they have no time for an error. There's a way to make it quiet. `try` means: try this. `except KeyError` means: if there's a `KeyError`, do the lines below this one. And `pass` means: do nothing.

```python
def translate(rows):
    things = []
    for row in rows:
        thing = row.copy()
        try:
            thing["what"] = words[row["what"]]
            things.append(thing)
        except KeyError:
            pass
    return things

things = translate(kota)
print(len(things), "things from Kota")
```

```text
7 things from Kota
```

No error. It looks finished. Many programs in the world look like this, and they're wrong.

> **Suresh:** "Seven? The list has eight."

He's right again. The program has met a thing that it doesn't know, and it's thrown it away. It hasn't told anybody. And it's number 4, the one that Babu is travelling for.

So an unknown word mustn't disappear. It goes onto a second list:

```python
def translate(rows):
    things, unknown = [], []
    for row in rows:
        thing = row.copy()
        try:
            thing["what"] = words[row["what"]]
        except KeyError:
            unknown.append(row)
        else:
            things.append(thing)
    return things, unknown

things, unknown = translate(kota)
print(len(kota), "in,", len(things), "translated,", len(unknown), "to ask about")
print(unknown[0]["number"], unknown[0]["what"], unknown[0]["remark"])
```

```text
8 in, 7 translated, 1 to ask about
4 पोटली छोटी, बजती है
```

- `else` runs when there was no error.
- A function can return two things at once. `things, unknown =` gives each of them its own name.
- Eight in, seven plus one out. Now the count is right, and the program says itself what it doesn't know.

> **Rule:** Catch only the error that you expect, and let every other one stop the program. And whatever you catch must appear somewhere: in a list, in a file or on the screen. Never write `except: pass`.

> **Nisha:** "*Potli?* I'd just have typed *bag*."
>
> **Suresh:** "A potli is a small bag of cloth. You close it with a string. My grandmother kept her money in one."

A bag. A black one. He looks at the remark again. *Small, it rings.* This time, he hears Geeta's voice.

> **Suresh:** "*You'll hear it.*"

## Two black things from bus 61

Suresh teaches the program one more word, and Nisha lets it compare:

```python
words["पोटली"] = "bag"
things, unknown = translate(kota)

answer = []
for call in calls["open"]:
    for thing in things:
        if call["what"] == thing["what"] and call["colour"] == thing["colour"]:
            answer.append({"number": thing["number"], "give_to": call["name"],
                           "what": thing["what"], "bus": thing["bus"]})

for line in answer:
    print(line)
```

```text
{'number': '4', 'give_to': 'Geeta', 'what': 'bag', 'bus': '61'}
{'number': '7', 'give_to': 'Babu', 'what': 'phone', 'bus': '61'}
```

There are two black things from bus 61. Number 4 rings, and it fits Geeta. Number 7 has an empty battery, and it fits Babu. He can look at it himself before he takes it. He's on the way to the right city, but for the wrong number.

> **Suresh:** "Bus 61 goes from here to Kota. So what people lose on it can be found at either end. I told you, the buses are important."

It's 19:32. In 18 minutes, Babu will be in Kota. His bus back is the last one, and it leaves at eight.

> **Nisha:** "What exactly did you tell Kavya?"
>
> **Suresh:** "Pack number 4 for Babu."
>
> **Nisha:** "Did you say that it's a phone?"
>
> **Suresh:** "Why should I? She has it in her hand!"

So Kavya knows that it's a small bag, and Suresh thought that it was a phone. Neither of them has said it. Kavya is wrapping a present for Babu, and she wonders a little.

## Write it so that Kota can read it

This time, the file goes the other way. It should open well on Kavya's computer, with a double click:

```python
words_back = {english: hindi for hindi, english in words.items()}

with open("for_kota.csv", "w", encoding="utf-8-sig", newline="") as file:
    writer = csv.DictWriter(file, fieldnames=["number", "give_to", "what", "bus"])
    writer.writeheader()
    for line in answer:
        line["what"] = words_back[line["what"]]
        writer.writerow(line)

print(load("for_kota.csv", "utf-8-sig")[1])
```

```text
{'number': '7', 'give_to': 'Babu', 'what': 'मोबाइल', 'bus': '61'}
```

- `"w"` means *write*. Be careful: if the file exists already, Python empties it at once, before you've written anything.
- `DictWriter` is the opposite of `DictReader`: it makes lines from dictionaries. `fieldnames` gives the columns and their order. `writeheader` writes the first line, and `writerow` writes one row.
- `newline=""` is needed for writing, too. Without it, there are often empty lines between the rows on Windows.
- `words.items()` gives each word with its translation. The first line turns the dictionary round, from English to Hindi.
- `utf-8-sig` is UTF-8 with a small mark at the beginning. With a double click, Excel needs this mark to know that it's UTF-8. Without it, Kavya would probably see the strange letters from before.
- The last line reads the file again. That's the cheapest test there is.

*Bag* is there twice in the dictionary now, as *thaila* and as *potli*. When it's turned round, the later one wins. Today, that's the right one. Next time, it may not be. It's safer to keep Kota's own word in each row, so that nobody has to translate it back. Try it with **Change it**.

And the new word is saved, too, so that the program knows it next Monday:

```python
with open("words.json", "w", encoding="utf-8") as file:
    json.dump(words, file, ensure_ascii=False, indent=2)

with open("words.json", encoding="utf-8") as file:
    print(len(json.load(file)), "words")
```

```text
11 words
```

`dump` writes, and `load` reads. `indent=2` puts each entry on its own line, so that people can read it. Without `ensure_ascii=False`, JSON writes each Hindi letter as a code like `\u091b`. The program can read that, but Suresh can't.

At 19:38, the file goes to Kota. Suresh dials for the seventh time. Now Kavya answers, a little out of breath. She's been out to buy tape.

> **Suresh:** "Number 4 isn't for Babu! It's for Geeta!"
>
> **Kavya:** "I've just wrapped it. With tape. With a lot of tape. Do you know how it sounds when you wrap a thing like that?"
>
> **Suresh:** "Write Geeta's name on it, and give it to Babu. He's coming back here anyway. And for him, there's number 7."
>
> **Kavya:** "The phone? Why didn't you say that at noon?"

Suresh looks at the printed list with the question marks. At number 4, there's his own answer, in pencil. He rubs it out.

> **Suresh:** "I was so happy that I knew something."

## CSV, JSON, Excel or a database

Nisha has used two kinds of files this evening. Why not only one?

| Format | Good at | Weak at | Take it when |
|---|---|---|---|
| CSV | Every program can open it, also a very old one | Everything is text, and nobody says which encoding | You have one flat table, and you don't know who will read it |
| JSON | Things inside things, and a number is really a number | Large and slow for millions of rows, and hard to edit by hand | The data has several levels, or two programs talk to each other |
| Excel file | People see and change it, and Hindi is safe in it | Several sheets, colours and merged cells confuse a program | A person works with it, and the program only fetches it |
| Database | Many people write at the same time, and it checks the types | Somebody has to look after it | The data is used every day, by more than one person |

The fact that decides: **is it one flat table, or is there something inside something?** The list from Kota is flat, so it's CSV. A day with its calls has two levels, so it's JSON. If people work in it by hand, take Excel. If many people change it every day, take a database.

And why not ask Kota for the Excel file itself? That would work, too, and no letter would be lost. In the next chapter, you'll meet a tool that reads it. But four depots use four different programs, and all of them can write a CSV file. For very large tables, there's one more format, Parquet. It comes in chapter 10.

> **What decides it for the encoding?** Between programs, always UTF-8. If a person will open the CSV file in Excel, `utf-8-sig`. Read any other encoding only because a file arrives like that, and don't pass it on.

## Production checklist: before you trust a file from somebody else

- [ ] I open text files with `encoding=`, always.
- [ ] I looked for `?`, and for strange letters, before I wrote any repair.
- [ ] I looked at one complete row, not only at the number of rows.
- [ ] A module reads the CSV file, not my own `split`.
- [ ] Rows in = rows out + rows on the list of problems. The program prints all three numbers.
- [ ] Each `except` names one error, and nothing disappears in it.
- [ ] Before I write with `"w"`, I know that the old file isn't needed any more.
- [ ] I read my own file again after writing it.
- [ ] The sender knows which format I expect. Best with a small example file.

## Interview corner

**1. A CSV file shows question marks instead of names. What do you do?**

<details><summary>Show answer</summary>

First I open the file with `"rb"` and look at the bytes. If there are question marks, too, the letters were lost when the file was saved. No encoding brings them back, so I ask for a new export in UTF-8. If the bytes are fine, only my reader is wrong, and I open the file with the right encoding.

A weak answer tries one encoding after the other until the error is gone. `latin-1` never gives an error, because it has a sign for each byte. That doesn't mean that it's right.

</details>

**2. What does `with` do when you open a file?**

<details><summary>Show answer</summary>

It closes the file at the end of the block, also when an error happens inside. Without it, a written file may stay incomplete, because the last part is still waiting in memory. And if hundreds of files stay open, the system may refuse to open the next one.

</details>

**3. What's wrong with `except Exception: pass`?**

<details><summary>Show answer</summary>

It catches nearly everything, also my own typing mistakes, and it tells nobody. The program goes on with missing data, and the wrong number is found weeks later. I catch the one error that I expect, I count these rows, and I write them somewhere. All other errors may stop the program.

</details>

**4. CSV or JSON for the exchange between two systems?**

<details><summary>Show answer</summary>

It depends on the shape. For one flat table, CSV is small and everybody can open it, but both sides must agree on the encoding, the separator and the types. For data with several levels, JSON fits better, and it keeps numbers and texts apart. For large tables between data tools, I'd rather take Parquet, because it carries the types in the file.

</details>

## Check your understanding

**1. The first key of your row is `'\ufeffnumber'`, and `row["number"]` gives a `KeyError`. What has happened?**

<details><summary>Show answer</summary>

The file begins with the small mark for UTF-8, and you opened it with `utf-8`. So the mark became part of the first column name. Open it with `utf-8-sig`. That works with and without the mark.

</details>

**2. A traceback has three places. In which one do you begin to read?**

<details><summary>Show answer</summary>

At the very bottom. The last line says what happened, and the place above it says where. Then go up until you find the line that gave the wrong value.

</details>

**3. You read a CSV file, and `row["called"] + 1` gives a `TypeError`. Why?**

<details><summary>Show answer</summary>

Everything from a CSV file is text. Write `int(row["called"]) + 1`. If the field is empty, `int("")` gives a `ValueError`. With JSON, the number would already be a number.

</details>

**4. A program says "1,000 rows loaded". The file has 1,003 lines with one header. Is that fine?**

<details><summary>Show answer</summary>

Not yet. 1,002 rows should have come, so two are missing. Perhaps two remarks have a line break inside, or two lines are empty, and `DictReader` skips those. Then it's right. Perhaps two rows were caught and dropped. You have to look before you say yes.

</details>

## Key takeaways

On Tuesday, at half past one at night, forty tired people get off the bus from Kota. Nobody has slept. At each hole in the road, it rang. Babu has his phone, but the battery is empty. So he couldn't even tell anybody at home why he was so late.

At half past eight, Geeta doesn't call. She comes. It takes her some time to get through the tape. Then she unties the string, and on Suresh's table lie a hundred small brass bells, for the feet of a dancer.

> **Suresh:** "For your granddaughter?"
>
> **Geeta:** "For me. I'm on stage on Saturday."

- A file holds bytes, and the encoding says which letters they are. Always name it.
- Question marks are lost letters. Strange letters are wrongly read ones.
- `csv.DictReader` makes a list of dictionaries from a CSV file. All the values are text.
- Read a traceback from the bottom: first what, then where, then go up to the mistake.
- JSON holds things inside things, and it knows numbers.
- Catch one error, and let nothing disappear. Rows in = rows out + rows to ask about.
- Before you act, say aloud what you think it is. The other side may have it in their hands.

## Next steps

- Do it yourself, here in the browser: [The mango tree for the third floor](#labs/lab-py-files). It takes 25 minutes.
- Files that arrive each night, and what can go wrong with them: [Data contracts and data quality](#de-quality-governance).
- The same cleaning by clicks: [Ch 2 · The book that three people typed](#pbi-power-query).
- Next in this track: [Ch 3 · Not one red thing in four hundred](#py-table). Next Monday, three lists come at once, and one of them has 400 rows.

Do you want to go on with this page on your own computer? Then you need its files. These lines make them:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block.

```python
# files
import json
rows = '''number,what,colour,bus,remark
1,छाता,black,52,
2,टिफ़िन,silver,61,
3,किताब,red,52,"गणित, कक्षा 9"
4,पोटली,black,61,"छोटी, बजती है"
5,चप्पल,blue,8,सिर्फ़ बायीं
6,छाता,red,8,
7,मोबाइल,black,61,बैटरी ख़त्म
8,चाबी,yellow,52,
'''
with open("kota_1.csv", "w", encoding="cp1252", errors="replace") as f:
    f.write(rows)
tabs = rows.replace(', ', '\0').replace(',', '\t').replace('\0', ', ')
with open("kota_2.txt", "w", encoding="utf-16") as f:
    f.write(tabs)
words = {"छाता": "umbrella", "टिफ़िन": "lunch box", "किताब": "book",
         "चप्पल": "slipper", "मोबाइल": "phone", "चाबी": "keys",
         "थैला": "bag", "चश्मा": "glasses", "दुपट्टा": "scarf", "बोतल": "bottle"}
with open("words.json", "w", encoding="utf-8") as f:
    json.dump(words, f, ensure_ascii=False, indent=2)
people = [("Raju", "keys", "silver", 1), ("Geeta", "bag", "black", 8),
          ("Lata", "umbrella", "green", 2), ("Babu", "phone", "black", 3),
          ("Asha", "bottle", "green", 1), ("Shyam", "book", "blue", 1),
          ("Usha", "scarf", "red", 2)]
calls = {"day": "2026-07-13", "open": [
    {"name": n, "what": w, "colour": c, "called": k, "reach": None}
    for n, w, c, k in people]}
calls["open"][3]["reach"] = "Gopal's tea stall"
with open("calls.json", "w", encoding="utf-8") as f:
    json.dump(calls, f, ensure_ascii=False, indent=2)
```

</details>

## Sources

- Python documentation: [open()](https://docs.python.org/3/library/functions.html#open)
- Python documentation: [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html)
- Python documentation: [Unicode HOWTO](https://docs.python.org/3/howto/unicode.html)
- Python documentation: [csv, CSV file reading and writing](https://docs.python.org/3/library/csv.html)
- Python documentation: [json, JSON encoder and decoder](https://docs.python.org/3/library/json.html)
- Python documentation: [Errors and exceptions](https://docs.python.org/3/tutorial/errors.html)
- Microsoft Support: [Opening CSV UTF-8 files correctly in Excel](https://support.microsoft.com/en-us/office/opening-csv-utf-8-files-correctly-in-excel-8a935af5-3416-4edd-ba7e-3dfd2bc4a032)
