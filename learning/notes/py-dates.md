---
title: Ch 5 · A suit from the seventh of March
track: Python for Data, from Zero
date: 2026-12-31
summary: Turn text into real dates with pandas, count the days between two of them, and move a time from one zone to another. Everything that's older than thirty days has to go, four rooms write their dates in their own way, and a van leaves at seven in the morning.
---

Four rooms write down when they've found something, and each one does it in its own way. By seven in the morning, somebody has to know what's older than thirty days. After this page, you can turn text into real dates without guessing. You can count the days between two dates, and you know what the letter Z at the end of a time means. And you know why a date can be wrong although no error comes.

## Learning objectives

After reading this page, you'll be able to:

- Say why dates that are only text can't be sorted or compared.
- Turn text into dates with `to_datetime`, with a format that you've checked.
- Find dates that can't be true, and say what such a check doesn't see.
- Use `NaT` and `errors="coerce"`, without losing a row.
- Move a time from UTC to Indian time, and take the day from it.
- Count the days between two dates, and write dates so that everybody reads the same day.

## In short

A **date** in a file is nearly always text. `05/07/2026` looks like a day, but for the computer it's ten signs. Only after `to_datetime` is it a real date, and then you can sort, compare and calculate:

| You want | You write |
|---|---|
| Text to date | `pd.to_datetime(column, format="%d/%m/%Y")` |
| One fixed day | `pd.Timestamp("2026-07-01")` |
| Everything before it | `day < border` |
| The days between | `(friday - day).dt.days` |
| A date as text again | `day.dt.strftime("%d %B %Y")` |
| UTC to Indian time | `time.dt.tz_convert("Asia/Kolkata")` |

pandas can also guess the format by itself. This page shows how well that works.

You should know masks and `loc` from [Ch 3 · Not one red thing in four hundred](#py-table).

## Words you need

| Word | Simple meaning |
|---|---|
| Timestamp | One point in time in pandas: a date with a clock time |
| datetime64 | The dtype of a column with real dates |
| NaT | "Not a time". The empty field in a column of dates |
| Format | A pattern that says which part of the text is the day, the month and the year |
| Parse | To read a text and make a value from it |
| Time zone | An area where all clocks show the same time, for example India |
| UTC | World time. The common clock that all time zones are measured from |
| ISO 8601 | The international way to write dates: year, month, day |

## Thirty days, and a van at seven

It's Tuesday, 28 July 2026. At twenty to twelve this morning, Shyam got his blue book. At noon, a message came from Anita, the head of the department. She writes as she speaks, without a single word too many:

> **Anita:** "What has been in a room for 30 days or less on Friday may stay. Everything older goes to the school shop. The van begins in Kota, tomorrow at seven."

Since six, Nisha and Suresh have been sitting in front of one table. Yesterday they cleaned the lists of Jodhpur and Udaipur, and today the ones of Jaipur and Kota came with them. (Shyam's book is still on it. Suresh will cross it out tomorrow.)

```python
import pandas as pd

things = pd.read_csv("things.csv", dtype={"bus": str})

print(things["room"].value_counts())
```

```text
room
Jaipur     41
Jodhpur    38
Kota       23
Udaipur    22
Name: count, dtype: int64
```

> **Suresh:** "124 things. And what's older than thirty days?"
>
> **Nisha:** "On Friday, it's 31 July. Thirty days before that, it was 1 July. So what was found on 1 July or later may stay. What was found before it goes."

That's a clear border. And in the table, there's a column `found`. Nisha has looked at `info()` already. The column is complete, but its dtype is `str`, so it's text. Here's one row from each room:

```python
print(things.loc[[6, 44, 85, 116], ["room", "number", "what", "found"]])
```

```text
        room  number      what              found
6     Jaipur       7  umbrella         05/07/2026
44      Kota       5   slipper         07/04/2026
85   Jodhpur      22  umbrella           08-07-26
116  Udaipur      18      book  2026-07-04T13:10Z
```

`loc` can also take a list of row labels, as here. Suresh writes his dates by hand, with the day first, as everybody does in this country. The room in Kota uses a program that's older than its bus station. In Jodhpur, five people take turns. And Udaipur has a new system that writes the time by itself.

> **Nisha:** "Three ways to write a day. Jaipur and Kota with slashes, Jodhpur with short lines, and Udaipur with the year first."
>
> **Suresh:** "And who needs it first?"
>
> **Nisha:** "Kota. Kavya's last bus home goes at half past eight. By then, she has to know what the van takes."

It's twenty past six.

## Sort it, and it's still in disorder

The first idea needs no new tool. If you sort the dates, the old things stand at the top:

```python
in_order = things.sort_values("found")

print(in_order[["room", "what", "found"]].head(4))
print(in_order[["room", "what", "found"]].tail(3))
```

```text
       room      what       found
82  Jodhpur  umbrella    01-07-26
64  Jodhpur       bag    02-06-26
83  Jodhpur    bottle    03-07-26
3    Jaipur  umbrella  03/07/2026
       room     what       found
2    Jaipur    scarf  29/06/2026
81  Jodhpur  glasses    30-06-26
86  Jodhpur    phone   yesterday
```

Suresh doesn't need a computer to see it.

> **Suresh:** "July, June, July, July. That's supposed to be in order?"

It is, but not in the order of the calendar. Text is sorted sign by sign, from left to right. So all the texts that begin with `01` come first, whatever month it is. Then come the ones with `02`. Udaipur's dates begin with `2026`, so they all stand after the 20th. And the last one is a word, because somebody in Jodhpur has written *yesterday*.

Text can't be compared as a date, either. Is `"30-06-26"` before `"01-07-26"`? For text the answer is no, because 3 comes after 0.

> **Rule:** Never sort, compare or subtract dates that are still text. First make real dates from them.

There's one way of writing that can be sorted as text, and Udaipur uses it. More about that at the end.

## Three errors, three more words

In pandas, one function makes dates from text. It's called `to_datetime`:

```python
day = pd.to_datetime(things["found"])
```

```text
Traceback (most recent call last):
  File "block 4", line 1, in <module>
    day = pd.to_datetime(things["found"])
ValueError: time data "24/06/2026" doesn't match format "%m/%d/%Y". You might want to try:
    - passing `format` if your strings have a consistent format;
    - passing `format='ISO8601'` if your strings are all ISO8601 but not necessarily in exactly the same format;
    - passing `format='mixed'`, and the format will be inferred for each element individually. You might want to use `dayfirst` alongside this.
```

Read it from the bottom, but this time, the last lines are advice. The important line is the one that begins with `ValueError`. pandas has looked at the first text and made a pattern from it: `%m/%d/%Y`, so month, day, year. In the second row stands `24/06/2026`, and there's no month 24. So it stops.

And it's friendly. It even tells you what you could try: `format='mixed'`. Then pandas looks at each field by itself. Nisha takes the advice, and gets the next error. She takes that advice, too:

| What pandas says | What Nisha adds |
|---|---|
| `time data "24/06/2026" doesn't match format "%m/%d/%Y"` | `format="mixed"` |
| `Unknown datetime string format, unable to parse: yesterday` | `errors="coerce"` |
| `Mixed timezones detected. Pass utc=True` | `utc=True` |

- `errors="coerce"` means: if you can't read a text, don't stop. Leave the field empty.
- `utc=True` means: put all the times on one common clock. Why Udaipur needs that comes later.

```python
day = pd.to_datetime(things["found"], format="mixed", errors="coerce", utc=True)

print(day.dtype)
print(day.isna().sum(), "couldn't be read")
```

```text
datetime64[us, UTC]
1 couldn't be read
```

Now it runs. The dtype is `datetime64`, so these are real dates. The empty field in such a column is called **NaT**, *not a time*, and `isna()` finds it. There's exactly one, and that's *yesterday*. Nisha writes it on a piece of paper: *ask Jodhpur*.

Three errors, three more words, and then it was quiet. Remember this moment. Each word took away one message, and not one of them said which number is the month.

## Found in September

Nisha doesn't believe the quiet. On Monday last week, a table looked fine, and thirty fields in it were empty. So she thinks of a question that must have the answer zero: is there anything that was found after today?

```python
today = pd.Timestamp("2026-07-28", tz="UTC")

print(things.loc[day > today, "room"].value_counts())
```

```text
room
Jaipur     9
Jodhpur    9
Name: count, dtype: int64
```

`pd.Timestamp` makes one single point in time from a text. Our column knows its time zone, so the day that we compare it with needs one, too. That's what `tz="UTC"` is for. The rest is a mask, as in chapter 3.

> **Suresh:** "I've found things that nobody has lost yet?"
>
> **Nisha:** "Yes, from August to December. You wrote 9 July, and it reads the seventh of September. If it has to guess, it takes the American way: first the month, then the day."

That can be repaired, and the documentation of pandas names the word for it. `dayfirst=True` means: the day stands first.

```python
day = pd.to_datetime(things["found"], format="mixed", errors="coerce", utc=True, dayfirst=True)

print(things.loc[day > today, "room"].value_counts())
```

```text
room
Udaipur    7
Name: count, dtype: int64
```

Jaipur and Jodhpur are right now. But Udaipur, which was fine before, has things from the future. `dayfirst` has also turned the dates that begin with the year: from `2026-07-09`, it has made the seventh of September. You wouldn't expect that. We've seen it here with pandas 3.0.2.

So Udaipur has to be read alone. Its way of writing has a name, `ISO8601`, and pandas knows it as a format:

```python
udaipur = things["room"] == "Udaipur"
day.loc[udaipur] = pd.to_datetime(things.loc[udaipur, "found"], format="ISO8601")

print((day > today).sum(), "from the future")
```

```text
0 from the future
```

Zero. She has asked a hard question three times, and she has repaired something twice. That's more than most people do.

> **Nisha:** "Now it's right."

## Nine numbers for Kota

The rest is one comparison. What was found before the border?

```python
old = day < pd.Timestamp("2026-07-01", tz="UTC")

print(old.sum(), "of", len(things), "have to go")
print(things.loc[old, "room"].value_counts())
```

```text
43 of 124 have to go
room
Jodhpur    18
Udaipur    13
Kota        9
Jaipur      3
Name: count, dtype: int64
```

Nobody looks surprised. Nine in Kota sounds like a normal number. They need these nine as a list that a person can read:

```python
things["found_on"] = day.dt.strftime("%d %B")
kota = things["room"] == "Kota"

print(things.loc[old & kota, ["number", "what", "colour", "bus", "found_on"]])
```

```text
    number       what  colour bus     found_on
41       1   umbrella   black  52   07 January
42       2  lunch box  silver  61  07 February
43       3       book     red  52     07 March
44       5    slipper    blue   8     07 April
45       6   umbrella     red   8       07 May
46       8       keys  yellow  52      07 June
47       9       suit    grey  61     07 March
48      10      shawl   white  61       07 May
49      11     jacket   brown  52      07 June
```

- `.dt` opens the tools for dates. It works on a whole column. `day.dt.year` gives the years, for example, and `day.dt.month` the months.
- `strftime` makes text from a date again. You say what it should look like: `%d` is the day, and `%B` is the month as a word.

At ten to seven, Nisha sends a message to Kota: *Please give the van the numbers 1, 2, 3, 5, 6, 8, 9, 10 and 11.* Kavya answers after a minute:

> **Kavya:** "Very good. The van has come early, it's standing in my yard already. I'll put them in at once."

Suresh prints the list of all four rooms. That's his own idea. A thing leaves only when somebody has asked for it, that's his rule. Now many things will leave, and nobody has asked. So the list should at least hang on the wall, where people can read it. He puts a pin into each corner. Then he stops at Kota.

> **Suresh:** "Funny. Kavya only finds things on the seventh."
>
> **Nisha:** "Perhaps she writes everything down once a month."

That sounds reasonable. And he puts in the last pin.

## Raju brings two bunches back

At half past seven, Raju comes in. In each hand, he has a bunch of silver keys. They came from Ajmer last week, and he was allowed to try them both.

> **Raju:** "Neither of them fits. This one goes in, but it doesn't turn."
>
> **Suresh:** "And how do you get into your flat? You called on 6 July!"
>
> **Raju:** "Through the kitchen window. The neighbours have got used to it."

Suresh looks for the right line in his book. That takes a moment, and so Raju reads the wall. He reads the list from the top to the bottom. Then he reads one line again, and he laughs a little.

> **Raju:** "Somebody's lost a grey suit on bus 61. In March. Mine's grey, too, and it was bus 61, too. But that was on the third of July."

He puts the keys on the table and turns to the door.

> **Suresh:** "What suit?"
>
> **Raju:** "Oh, nothing."
>
> **Suresh:** "Raju. You've been asking for keys for three weeks. What suit?"

It takes a while. The suit isn't even his. Sonu has lent it to him. The trousers were too long, so he took it to a tailor in Kota. On the way back, he fell asleep. In Jaipur, he got off without the bag, and the bus went back to Kota with it.

> **Raju:** "I thought you'd tell Sonu. You called him about the shoe. And you said no to my keys. I didn't want a second no."
>
> **Suresh:** "And when do you need it?"
>
> **Raju:** "On Sunday. I'm getting married in it."

Suresh looks at the wall. The third of July, the seventh of March. He says it aloud once more, and more slowly this time.

> **Suresh:** "A three and a seven. A seven and a three."

## The date that turns itself round

Nisha has the table open before he has finished. What stands in the file for the suit? And for a thing from later in the month?

```python
two = things.loc[kota & things["number"].isin([9, 12]), ["number", "what", "found"]]
two["read_as"] = day.dt.strftime("%d %B")

print(two)
```

```text
    number      what       found   read_as
47       9      suit  07/03/2026  07 March
50      12  umbrella  07/13/2026   13 July
```

She looks at it for a long time. In the first line, the program has taken `07` as the day. In the second line, it can't do that, because there's no month 13. So it has taken `07` as the month, and it hasn't said a word about it.

> **Nisha:** "It was the same column, and the same program. And it's read one line in one way, and the next line in the other."

The documentation says it openly: `dayfirst` isn't strict. If the day can't stand first, pandas reads it the other way round. Normally, a warning comes with it. With `format="mixed"`, we got none.

So this is what happened in Kota. The old program there writes the month first:

| In the file | Read with the day first | Really | Does anybody notice? |
|---|---|---|---|
| `07/03/2026` | 7 March | 3 July | No, it's a possible day |
| `07/07/2026` | 7 July | 7 July | There's nothing to notice |
| `07/09/2026` | 7 September | 9 July | Yes, it's in the future |
| `07/13/2026` | 13 July | 13 July | No, and it's right by chance |

The third line would've saved them. But Kota has no such line. From the 8th to the 12th, nothing was found there.

There's a way to ask that doesn't guess. Give pandas one exact format, and nothing else:

```python
text = things.loc[kota, "found"]
print(pd.to_datetime(text, format="%d/%m/%Y"))
```

```text
Traceback (most recent call last):
  File "block 12", line 2, in <module>
    print(pd.to_datetime(text, format="%d/%m/%Y"))
          ~~~~~~~~~~~~~~^^^^^^^^^^^^^^^^^^^^^^^^^
ValueError: time data "07/13/2026" doesn't match format "%d/%m/%Y". You might want to try:
    - passing `format` if your strings have a consistent format;
    - passing `format='ISO8601'` if your strings are all ISO8601 but not necessarily in exactly the same format;
    - passing `format='mixed'`, and the format will be inferred for each element individually. You might want to use `dayfirst` alongside this.
```

*Day first* doesn't fit. This error is worth more than all the quiet lines before it. Now the other way round:

```python
kota_day = pd.to_datetime(text, format="%m/%d/%Y")

print(kota_day.min())
print(kota_day.max())
```

```text
2026-07-01 00:00:00
2026-07-26 00:00:00
```

All 23 fit, and the oldest is from 1 July. So in Kota, not one single thing is too old.

> **Nisha:** "At twenty past six, Kota was right. Then I repaired it."

> **Rule:** A guess is made for each field, but a format holds for the whole column. Look for a number above 12. It can't be a month, so it shows you where the day stands.

## A phone rings in a locked van

It's twenty to eight. This time, Kavya answers at once.

> **Suresh:** "The nine things! Take them out of the van!"
>
> **Kavya:** "I can't. It's locked, and the driver has the key. He's sleeping at his sister's tonight, and I don't know where she lives."
>
> **Suresh:** "Then call him!"
>
> **Kavya:** "I will. Listen."

They hear her steps, and the rain. Then they hear a melody, very faint, somewhere behind metal.

> **Kavya:** "That's his phone. It's lying on the front seat."

Nisha asks about the shelves. Is there anything from March in her room?

> **Kavya:** "From March? In the last week of June, we cleared out the room, and I painted the shelves. Blue. They were empty on the first of July. Your nine numbers did surprise me. I thought it was a new rule."
>
> **Nisha:** "I only sent you numbers, and no dates."
>
> **Kavya:** "And I didn't ask. That's how Babu nearly got a hundred bells."

She also knows why nothing was found from the 8th to the 12th. The water stood over the bridge, and no bus came to Kota. And the suit wasn't on her first list, because it was still hanging on a line, together with a shawl and a jacket. She writes things down when they're dry.

The van leaves at seven in the morning, and the driver is never late. Kavya's first bus is there at five past seven. Even Anita couldn't stop him, because she'd have to call the same phone.

> **Suresh:** "Put a paper on his window!"
>
> **Kavya:** "In this rain? By seven, it'll be soup."

For a moment, nobody says anything. Then Suresh has an idea. He remembers a parcel with a hundred brass bells.

> **Suresh:** "Kavya. Do you still have tape?"
>
> **Kavya:** "How much do you need?"

## One format for each room

Kavya is busy now. And Nisha begins again with the column `found`. No `mixed`, no `dayfirst`, no guess. Instead, there's a dictionary: the room, and how it writes. The dates go into a new column, `day`. A room that hasn't had its turn yet simply stays empty there.

```python
formats = {"Jaipur": "%d/%m/%Y", "Kota": "%m/%d/%Y", "Jodhpur": "%d-%m-%y"}

for room, form in formats.items():
    rows = things["room"] == room
    things.loc[rows, "day"] = pd.to_datetime(things.loc[rows, "found"], format=form, errors="coerce")
    print(room, rows.sum(), "rows,", things.loc[rows, "day"].isna().sum(), "not read")
```

```text
Jaipur 41 rows, 0 not read
Kota 23 rows, 0 not read
Jodhpur 38 rows, 1 not read
```

| Sign | It stands for | Example |
|---|---|---|
| `%d` | The day with two digits | 03 |
| `%m` | The month with two digits | 07 |
| `%B` | The month as a word | July |
| `%Y` | The year with four digits | 2026 |
| `%y` | The year with two digits | 26 |
| `%H` and `%M` | Hours and minutes | 19 and 40 |

How does she know the formats? She hasn't guessed them. Suresh is sitting beside her. Kavya has just confirmed hers. And Jodhpur has rows such as `30-06-26`, and 30 can't be a month.

Here, `errors="coerce"` is all right, because there's one exact format, and the last number is printed. If Jodhpur changed its way of writing tomorrow, the number would jump from 1 to 38. That one is still open:

```python
near = (things["room"] == "Jodhpur") & things["number"].isin([22, 23, 24])

print(things.loc[near, ["number", "what", "found", "day"]])
```

```text
    number      what      found        day
85      22  umbrella   08-07-26 2026-07-08
86      23     phone  yesterday        NaT
87      24       bag   09-07-26 2026-07-09
```

> **Suresh:** "People write a list from the top to the bottom. The one above it is from the 8th, and the one below is from the 9th."

So number 23 was found in July, and it may stay. Nisha doesn't invent a day for it. The field stays empty, and she'll say so at the end.

> **What decides it?** Does the text come from one program? Then one strict format, and let it stop at the first strange row. Do people type it by hand? Then one strict format with `errors="coerce"`, and always print how many it couldn't read.

## Ten past one at night

Three rooms are done. Udaipur is left, and there, the dates have a time as well. `2026-07-05T09:15Z`: the T stands between the date and the time. And the Z says which clock it is. It's **UTC**, the common clock of the world. India is five and a half hours ahead of it.

> **Nisha:** "I've used it as if it were our own clock. Does that matter? It's only five hours, and we're counting days."
>
> **Suresh:** "Ask Kiran."

Kiran has had the room in Udaipur for six days. It's nearly eight, and she's still at work, because she likes it there.

> **Kiran:** "The computer here is always too early! When I open the window at nine in the morning, it says half past three."

So who comes close to the border? pandas can move the times to the Indian clock:

```python
utc = pd.to_datetime(things.loc[udaipur, "found"], format="ISO8601")
india = utc.dt.tz_convert("Asia/Kolkata")

moved = utc.dt.day != india.dt.day
print(moved.sum(), "things have another day in India")

elephant = things.loc[udaipur, "what"] == "toy elephant"
print(utc[elephant].tolist())
print(india[elephant].tolist())
```

```text
3 things have another day in India
[Timestamp('2026-06-30 19:40:00+0000', tz='UTC')]
[Timestamp('2026-07-01 01:10:00+0530', tz='Asia/Kolkata')]
```

A toy elephant. In UTC, it was handed in on 30 June at 19:40, so it's one day too old. But in Udaipur, it was already 1 July, ten past one at night. A driver had found it on the last bus. Anita's rule is about days, and she means the days on the calendar in the room. So the elephant stays, because of seventy minutes.

> **Kiran:** "Good. He's sitting at my window. I think he's never had one, either."

Two words look alike here, and they do different things:

| You write | What happens | Take it when |
|---|---|---|
| `.dt.tz_convert("Asia/Kolkata")` | The clock moves, and it's still the same moment | The time knows its zone, and you want to see it on another clock |
| `.dt.tz_localize("Asia/Kolkata")` | The clock stays, and it gets a label | The time has no zone, and you know which clock it was |
| `.dt.tz_localize(None)` | The clock stays, and the label goes | You only need the local day |

`Asia/Kolkata` is the official name for the time in all of India.

## How many days until Friday?

First, Udaipur's days go into the table, too. The label goes, and `normalize()` sets the clock to midnight, so that only the day counts. Now all four rooms are on one calendar.

When you subtract two dates, you get a length of time, and `.dt.days` takes the days from it:

```python
things.loc[udaipur, "day"] = india.dt.tz_localize(None).dt.normalize()

friday = pd.Timestamp("2026-07-31")
things["days"] = (friday - things["day"]).dt.days

goes = things["days"] > 30
stays = things["days"] <= 30
unknown = things["days"].isna()

show = things["what"].isin(["suit", "toy elephant"])
print(things.loc[show, ["room", "what", "day", "days"]])
print(len(things), "=", goes.sum(), "go +", stays.sum(), "stay +", unknown.sum(), "unknown")
print(things.loc[goes, "room"].value_counts())
```

```text
        room          what        day  days
47      Kota          suit 2026-07-03  28.0
114  Udaipur  toy elephant 2026-07-01  30.0
124 = 33 go + 90 stay + 1 unknown
room
Jodhpur    18
Udaipur    12
Jaipur      3
Name: count, dtype: int64
```

The elephant has exactly 30 days, so it may stay. (The days have a point, because one field is empty. You know that from bus 14.) And Kota isn't on the list any more.

```mermaid
flowchart LR
  A["Text from four rooms"] --> B["One strict format for each room"]
  B --> C["UTC becomes Indian time"]
  C --> D["Count the days until Friday"]
  D --> E["Go, stay or unknown"]
```

Three piles, as in Ajmer: what goes, what stays, and what nobody knows. `NaT` is like `NaN`. A comparison with it is always false, so number 23 from Jodhpur would be on no pile at all if nobody counted it.

There's one thing left to do. This list goes back to four rooms, and nobody should be able to turn a date round again. For programs, there's the ISO way: the year, the month, the day. For people, there's the month as a word:

```python
things["for_people"] = things["day"].dt.strftime("%d %B %Y")
columns = ["room", "number", "what", "day", "for_people"]

things.loc[goes, columns].to_csv("goes_on_friday.csv", index=False, encoding="utf-8-sig")

with open("goes_on_friday.csv", encoding="utf-8-sig") as file:
    for line in list(file)[:4]:
        print(line.strip())
```

```text
room,number,what,day,for_people
Jaipur,1,bag,2026-06-12,12 June 2026
Jaipur,2,book,2026-06-24,24 June 2026
Jaipur,3,scarf,2026-06-29,29 June 2026
```

`2026-06-12` can also be sorted as text, because the largest part stands first. But a CSV file only holds text. If you read this file again tomorrow, `day` is a `str` once more, and you need `to_datetime` with the format again.

Suresh takes the old list off the wall and puts up the new one. Then he goes along it with his finger, line by line. He's looking for sevens.

## A text, a date, or a point in time

"When was it found?" can be kept in three ways. Each one is right somewhere:

| How you keep it | Good at | Weak at | Take it when |
|---|---|---|---|
| Text | It keeps exactly what somebody has written, also *yesterday* | You can't sort, compare or count | It has just arrived. Keep this column until the repair is checked |
| Date without a zone | Days: birthdays, holidays, deadlines | It doesn't say whose midnight it means | Everybody reads it on the same calendar |
| Point in time with a zone | The exact order of things from many places | You have to choose a clock before you can say which day it was | Machines write it, or people in several countries |

The fact that decides: **do you mean a day on somebody's calendar, or a moment in the world?** "Thirty days in the room" is a matter of the calendar, so we needed Indian days. "Which driver handed it in first?" is a matter of moments, so UTC is right.

Keep moments in UTC, and change them to local time as late as possible, when a person reads them or a rule counts days. But don't do that with a plain day. Raju's wedding is on 2 August. If you keep it as midnight in India and change it to UTC, it's 1 August, half past six in the evening. Then a program somewhere sends the flowers one day too early.

Why the clocks themselves can be wrong is another story: [Ch 3 · The phone that didn't ring](#st-time).

## Production checklist: before you trust a date

- [ ] Each source has one written format. I asked for it, or I found a number above 12 that proves it.
- [ ] There's no `format="mixed"` and no `dayfirst` in a program that runs each day.
- [ ] I've printed how many texts couldn't be read, for each source.
- [ ] I've looked at the first and the last date of each source, and asked somebody there if that's possible.
- [ ] No date is in the future, if that can't be.
- [ ] If dates come in strange groups, for example always the 7th, I find out why.
- [ ] Times have a zone. I know which clock the rule means.
- [ ] The text from the source is still there, in its own column.
- [ ] I send dates as `2026-07-03`, or with the month as a word.
- [ ] My message shows the reason too, not only the numbers.

## Interview corner

**1. A CSV file has the date `04/05/2026`. How do you find out what it means?**

<details><summary>Show answer</summary>

From this one value, I can't. I look at the whole column. If there's a number above 12 in the first place, the day stands first. If it's in the second place, the month stands first. If there's no such number, I ask the owner of the file. Then I write the format into the code, and a value that doesn't fit gives an error.

A weak answer is: I set `dayfirst=True`. It isn't strict. Together with `format="mixed"`, it still reads `04/13/2026` as 13 April, and it doesn't say so.

</details>

**2. Why do people say "store it in UTC"? Is that always right?**

<details><summary>Show answer</summary>

It's right for moments: a log line, an order, a sensor. Then I can compare times from several countries, and there's no hour that comes twice when clocks are changed in autumn. It's wrong for a plain day, for example a birthday. If I turn midnight in India into UTC, I get the day before. So I store moments in UTC, days as days, and I keep the name of the zone if a rule needs the local day.

</details>

**3. The report by day shows too few orders for Monday in India, and too many for Sunday. What could it be?**

<details><summary>Show answer</summary>

Perhaps the days are counted in UTC. Everything between midnight and half past five in the morning in India still belongs to the day before in UTC. I take a few orders from this time and look at the raw values. The repair is to convert the time to `Asia/Kolkata` first, and to take the day after that. Then I check that the total of the week is nearly the same as before, because only the days should change.

</details>

**4. What does `errors="coerce"` do, and when is it dangerous?**

<details><summary>Show answer</summary>

It writes `NaT` where a text can't be read, and the program goes on. That's useful for a list that people type by hand. It's dangerous if nobody counts the `NaT`. If the source changes its format, nearly the whole column can become empty, and there's no error. So I print the number, and stop the program when it's higher than expected.

</details>

## Check your understanding

**1. You sort the texts `30-06-26` and `01-07-26`. Which one comes first?**

<details><summary>Show answer</summary>

`01-07-26`, because 0 comes before 3. It's later on the calendar, but text is sorted sign by sign. Make real dates first.

</details>

**2. No date in your column is in the future. Is the format right?**

<details><summary>Show answer</summary>

You don't know. The check finds only the wrong dates that jump over today. `07/03/2026` for 3 July becomes 7 March, and that's a possible day. Zero means that you haven't seen this mistake. It doesn't mean that there's none.

</details>

**3. A time is `2026-08-14T20:00Z`. Which day is it in Jaipur?**

<details><summary>Show answer</summary>

15 August, half past one at night. India is five and a half hours ahead of UTC.

</details>

**4. You want to put Indian times without a zone into a table with UTC times. Which two steps do you need?**

<details><summary>Show answer</summary>

First `tz_localize("Asia/Kolkata")`. It says which clock it was, and the numbers stay. Then `tz_convert("UTC")`. It moves the clock to world time.

</details>

## Key takeaways

On Wednesday, at five past seven, Kavya gets off the bus in Kota. The van is still there. You can't see much of it, though. There's tape over the whole front window, from the left to the right and from the top to the bottom. In the middle is a sheet of paper in a plastic bag: *Nothing from Kota leaves today!*

In front of it stands the driver. He's had half an hour with it, and now there's a hole as big as a plate. He read the paper at half past six, he says. Since then, he's been trying to see the road.

Kavya carries nine things back to her blue shelves. When she takes the suit, it makes a small noise. She puts her hand into the pocket. Three silver keys. That's where Raju put them at the tailor's, while he was trying on the trousers.

At one o'clock, bus 61 brings the suit to Jaipur, with the keys in the left pocket and a wedding card in the right one. Raju is there already. Suresh takes out the card first and reads it very slowly: *02/08/2026*.

> **Suresh:** "The eighth of February? Then you're late, Raju."

Raju turns as grey as the suit. It takes him three seconds. Suresh has never made a joke about a date before, and he's very pleased with this one.

> **Raju:** "Please don't tell Sonu."
>
> **Suresh:** "What should I tell him? He hasn't asked for anything."

Then he crosses out two lines in his book, the keys and the suit. It was one loss the whole time, and he only ever heard about half of it.

- A date in a file is text. It can only be sorted, compared and counted after `to_datetime`.
- One strict format for each source, written down. `mixed` and `dayfirst` guess for each field, and they don't say so.
- A number above 12 can't be a month. It shows you the format.
- A check with the result zero only says that it hasn't found this one mistake.
- `NaT` is the empty date. Count it, and don't invent a day.
- UTC is good for moments. For a rule about days, go to the local clock first.
- Write `2026-07-03` for programs and `3 July 2026` for people.

## Next steps

- Do it yourself, here in the browser: [The toy library and the late train](#labs/lab-py-dates). It takes 25 minutes.
- The clocks behind the times: [Ch 3 · The phone that didn't ring](#st-time).
- Before this page: [Ch 4 · The same book twice](#py-clean).
- Next in this track: [Ch 6 · Nine people for one umbrella](#py-merge). 122 things still have no owner, and in Suresh's book, there are 57 calls. Nobody has ever laid the two side by side.

Do you want to go on with this page on your own computer? Then you need its file. These lines make it:

<details><summary>How the file on this page is made</summary>

The page has run these lines for you before each block. `tzdata` is the list of all time zones. On Windows and in the browser, Python needs it as a package of its own.

```python
# files
import csv, random
import pandas, tzdata  # the tools of this page, and the list of the time zones
rnd = random.Random(61)
pick = lambda items: items[int(rnd.random() * len(items))]
kinds = {"umbrella": ["black", "black", "black", "blue", "red", "grey"], "bag": ["black", "brown", "green"],
         "phone": ["black", "silver"], "keys": ["black", "yellow"], "lunch box": ["silver"],
         "slipper": ["blue", "black"], "bottle": ["blue", "green", "silver"], "glasses": ["black", "brown"]}

def thing(share, buses):  # share: how many of ten things are umbrellas
    what = "umbrella" if rnd.random() * 10 < share else pick(list(kinds)[1:])
    return what, pick(kinds[what]), pick(buses)

jaipur = [("bag", "green", 7, "12/06/2026"), ("book", "red", 21, "24/06/2026"), ("scarf", "yellow", 3, "29/06/2026"),
          ("umbrella", "black", 3, "03/07/2026"), ("umbrella", "blue", 3, "03/07/2026"),
          ("umbrella", "black", 21, "04/07/2026"), ("umbrella", "red", 7, "05/07/2026"),
          ("umbrella", "black", 14, "06/07/2026"), ("bottle", "blue", 14, "06/07/2026")]
jaipur += [(*thing(7, [14, 3, 7, 21, 61]), f"{7 + k * 21 // 32:02}/07/2026") for k in range(32)]

kota = {1: ("umbrella", "black", 52, 1), 2: ("lunch box", "silver", 61, 2), 3: ("book", "red", 52, 3),
        5: ("slipper", "blue", 8, 4), 6: ("umbrella", "red", 8, 5), 8: ("keys", "yellow", 52, 6),
        9: ("suit", "grey", 61, 3), 10: ("shawl", "white", 61, 5), 11: ("jacket", "brown", 52, 6)}
kota |= {n: (*thing(4, [61, 52, 8]), 13 + (n - 12) * 15 // 14) for n in range(12, 26)}

june = [2, 4, 5, 6, 8, 9, 11, 12, 14, 15, 17, 19, 22, 23, 25, 27, 28, 30]
july = [1, 3, 4, 8, None, 9, 10, 11, 12, 13, 13, 14, 15, 15, 16, 17, 17, 18, 18, 19]
jodhpur = [(*thing(5, [45, 19, 33]), f"{d:02}-{m}-26" if d else "yesterday")
           for m, days in (("06", june), ("07", july)) for d in days]
jodhpur[20] = ("book", "blue", 45, jodhpur[20][3])

times = ["06-02T08:10", "06-04T13:25", "06-05T04:50", "06-08T19:05", "06-09T11:30", "06-11T06:45", "06-15T09:20",
         "06-17T14:05", "06-20T05:35", "06-23T12:15", "06-26T07:55", "06-29T10:40", "06-30T19:40", "07-02T06:20",
         "07-04T13:10", "07-05T09:15", "07-08T05:45", "07-09T11:50", "07-10T20:15", "07-11T08:30", "07-15T12:40", "07-18T07:05"]
udaipur = {n: (*thing(4, [45, 28, 40]), f"2026-{t}Z")
           for n, t in zip([n for n in range(1, 28) if n not in (7, 9, 15, 19, 22)], times)}
udaipur[16] = ("toy elephant", "grey", 45, udaipur[16][3])
udaipur[18] = ("book", "blue", 45, udaipur[18][3])
udaipur[21] = ("umbrella", "green", None, udaipur[21][3])

rows = [("Jaipur", n, *t) for n, t in enumerate(jaipur, 1)]
rows += [("Kota", n, w, c, b, f"07/{d:02}/2026") for n, (w, c, b, d) in kota.items()]
rows += [("Jodhpur", n, *t) for n, t in enumerate(jodhpur, 1)] + [("Udaipur", n, *t) for n, t in udaipur.items()]
with open("things.csv", "w", encoding="utf-8", newline="") as f:
    csv.writer(f).writerows([("room", "number", "what", "colour", "bus", "found")] + rows)
```

</details>

## Sources

- pandas documentation: [to_datetime](https://pandas.pydata.org/docs/reference/api/pandas.to_datetime.html)
- pandas documentation: [Time series and date functionality](https://pandas.pydata.org/docs/user_guide/timeseries.html)
- pandas documentation: [What's new in 3.0.0](https://pandas.pydata.org/docs/whatsnew/v3.0.0.html)
- Python documentation: [Format codes for dates](https://docs.python.org/3/library/datetime.html#format-codes)
- Python documentation: [zoneinfo, time zones and tzdata](https://docs.python.org/3/library/zoneinfo.html)
