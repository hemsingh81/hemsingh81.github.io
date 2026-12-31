---
title: Ch 9 · Nearly nothing
track: Python for Data, from Zero
date: 2026-12-31
summary: Test a program with pytest, repair a mistake so that it never comes back, and check the data itself. Suresh has changed the program. It runs, it's faster than he is, and it's right on every file that he has. Then Radha calls about her book.
---

A program that runs can still be wrong. Tests tell you about it before somebody's telephone rings. After this page, you can write tests with `pytest`, repair a mistake so that it never comes back, and check the files that other people send you.

## Learning objectives

After reading this page, you'll be able to:

- Say why "it runs" and "it's right" are two different things.
- Write a test: a small question with an answer that you already know.
- Read what `pytest` tells you when a test is red.
- Turn a mistake into a test first, and repair it after that.
- Test one function with many cases, and a whole program in an empty folder.
- Tell a test of the code from a check of the data, and use both.

## In short

| You want to | In code |
|---|---|
| Say what must be true | `assert waiting(table).empty` |
| Write a test | A function `test_...` in a file `test_....py` |
| Run all the tests | `uv run pytest` |
| Ask the same question with many cases | `@pytest.mark.parametrize("remark", [...])` |
| Give a test a folder of its own | An argument with the name `tmp_path` |
| Change a name for one test only | `monkeypatch.setattr("rooms.HERE", tmp_path)` |
| Expect an error | `with pytest.raises(SystemExit):` |
| Compare two tables | `pd.testing.assert_frame_equal(a, b)` |

This page goes on where [Ch 8 · Forty-seven cells](#py-program) ends. You'll meet the two files `rooms.py` and `khoya.py` again.

## Words you need

| Word | Simple meaning |
|---|---|
| Test | A small piece of code that uses your code and compares the result with an answer that you know |
| Assert | To say that something must be true. If it isn't, Python stops with an error |
| Green, red | A test has passed, a test has failed |
| Test case | One question with its answer |
| Fixture | Something that `pytest` prepares for a test, for example an empty folder |
| Regression | Something that worked before is broken again |
| Data check | Code that looks at the data each time it comes in, while the program runs |
| CI (continuous integration) | A computer that runs all the tests each time somebody changes the code |

## The hill and the telephone

It's still Wednesday, 5 August 2026. Nisha is standing on the hill in her grandmother's village, and Suresh is sitting in his room in Jaipur. Between them are two goats, a bad line, and a question.

> **Nisha:** "What else have you changed?"
>
> **Suresh:** "Nearly nothing. It was because of the green bottle."

This morning, somebody asked Kiran for a green bottle. She remembered one from yesterday's list, number 6 from Jaipur. Today, it wasn't there any more. Had somebody fetched it? Or had somebody forgotten to write it down? Kiran couldn't say. In fact, it had been fetched on Tuesday, and Suresh had taken the line out of his file. A line that's gone can't answer any question.

> **Suresh:** "So nobody deletes a line any more. We write *fetched* behind it. And the program leaves out everything that's fetched. I've told all the rooms."

Here's the evening run with his new program. `Good morning, Kiran!` is his, too. He's written a small list of names into the program, because each day, another room answers the phone:

```python
!python khoya.py 2026-08-05
```

```text
INFO Good morning, Kiran!
INFO jaipur: 14 things
INFO kota: 11 things
INFO jodhpur: 13 things
INFO udaipur: 9 things
INFO morning-2026-08-05.csv: 47 things
```

Nisha only hears about it, because the network on the hill is too weak for another photo. But you can see it. This is the new piece in `rooms.py`. With `inspect.getsource`, you can look at the code of a function without opening its file:

```python
import inspect
from rooms import waiting

print(inspect.getsource(waiting))
```

```text
def waiting(things):
    """Leave out what somebody has fetched."""
    fetched = things["remark"].str.contains("fetched")
    return things[~fetched]
```

`str.contains` is from [Ch 4 · The same book twice](#py-clean). It asks each remark if this word is in it. The sign `~` turns the answer round. So what stays are the things that still wait for their owner.

> **Suresh:** "First it stopped at Kota. They had no remarks at all, so pandas thought that it was a column of numbers. Then I read `remark` as text, like the bus. It took me an hour and two teas."

Nisha says nothing for a moment. It's a good idea, and it isn't hers.

> **Nisha:** "And how do you know that it's right?"
>
> **Suresh:** "It runs."

## It runs. Is it right?

Suresh has done more than that. He's counted. This morning, there were 48 things. Since then, only Anita's umbrella has come back to its stand. He's written *fetched* there, too, because he wants only one word for *this line is finished*. So it must be 47. The program says 47. And in the list, her line is gone:

```python
import pandas as pd

morning = pd.read_csv("morning-2026-08-05.csv")
print(len(morning), "things")
print(morning["remark"].str.contains("Anita").sum(), "with Anita's name")
print(morning.loc[morning["remark"].notna(), ["room", "number", "what", "remark"]].to_string())
```

```text
47 things
0 with Anita's name
       room  number      what                           remark
0    Jaipur       2  umbrella  stand number 5, taken on Friday
1    Jaipur       3  umbrella  stand number 5, taken on Friday
7    Jaipur       5      keys            three keys and a bell
8    Jaipur       7       bag                 two school books
12   Jaipur      11   slipper               only the right one
24  Jodhpur       9      book              songs for a wedding
25  Udaipur       1    basket            from the waiting room
43  Jodhpur      12       bag                smells of mangoes
```

> **Suresh:** "Did you hear? It's right."
>
> **Nisha:** "For today's files. And for tomorrow's?"
>
> **Suresh:** "I don't have those yet."
>
> **Nisha:** "Exactly."

That's the difference. A run shows you that the program is right for one day, if you count everything by hand. But tomorrow, there are other files. And next week, somebody changes a line again. Nobody counts 47 things by hand after each change.

There's a word in Python for "this must be true": `assert`. If it's true, nothing happens at all. If it isn't, Python stops:

```python
assert len(morning) == 47
print("still here")

assert len(morning) == 48, "Is somebody missing?"
```

```text
still here
Traceback (most recent call last):
  File "block 4", line 4, in <module>
    assert len(morning) == 48, "Is somebody missing?"
           ^^^^^^^^^^^^^^^^^^
AssertionError: Is somebody missing?
```

The text after the comma is for people. With `assert`, the computer does the comparing. But the 47 is true for one evening only. So you need a question whose answer never changes.

## A small question with a known answer

> **Nisha:** "Think of three umbrellas, written like in Jodhpur. What must come out?"
>
> **Suresh:** "Three times *umbrella*. Every child knows that."
>
> **Nisha:** "That's a test."

A **test** doesn't use the real files. It makes a tiny table by hand, gives it to your function, and compares the result with an answer that you already know. And who knows the answers? Not the computer, and in this room, not even Nisha. Suresh has been answering such questions for eleven years.

She types the first two on her phone and sends them as a message. He copies them with two fingers:

```python
%%writefile test_rooms.py
import pandas as pd

from rooms import clean, waiting

def test_three_ways_to_write_umbrella():
    table = pd.DataFrame({"what": ["umbrela", " Umbrella", "chhata"]})
    result = clean(table)
    assert result["what"].tolist() == ["umbrella", "umbrella", "umbrella"]

def test_clean_leaves_the_old_table_alone():
    table = pd.DataFrame({"what": ["Purse"]})
    copy = table.copy()
    clean(table)
    pd.testing.assert_frame_equal(table, copy)

def test_fetched_things_are_not_on_the_list():
    table = pd.DataFrame({"what": ["cap", "bag"], "remark": ["fetched", None]})
    assert waiting(table)["what"].tolist() == ["bag"]
```

```text
Writing test_rooms.py
```

The third one is Suresh's own. Nobody has sent it to him.

- Each test has three steps: prepare something small, call the function, compare.
- A test knows the answer by itself. Never run your function first and copy its result into the test. Then you'd only write down what it does, and not what it should do.
- The name says what must be true. When a test is red, the name is the first thing that you read.
- Two tables can't be compared with a simple `==`, because that gives you a whole table of answers. `assert_frame_equal` compares the values, the columns and the types.

And who runs these functions? The tool **pytest**. It looks for all files whose names begin with `test_`, and in them for all functions that begin with `test`. You don't have to write a list of them anywhere. On their own computers, they install it with one line, and start it with another one:

```bash
uv add --dev pytest
uv run pytest
```

`--dev` means: only the people who work on the program need this package. The program runs without it. In a notebook, you write it like this, and `-q` keeps the answer short. (`-v` does the opposite, and shows the name of each test.)

```python
!pytest -q
```

```text
...                                                                      [100%]
3 passed in 0.02s
```

Three dots, three green tests.

> **Suresh:** "And now I know that it's right?"
>
> **Nisha:** "Now you know three things. That's three more than *it runs*."

## Make it red

> **Nisha:** "Now break it."
>
> **Suresh:** "Break it? It took me an hour!"

A test that you've only ever seen green may be asleep. Perhaps it has a wrong name, and nobody runs it. Perhaps it compares something with itself. So break the program for a moment, and look if the test wakes up. Suresh spoils one word in the dictionary, so that *chhata* stays *chhata*. He runs the tests, and then he puts the good file back. (The semicolon at the end only keeps the notebook quiet.)

```python
from pathlib import Path

good = Path("rooms.py").read_text(encoding="utf-8")

Path("rooms.py").write_text(good.replace('"chhata": "umbrella"', '"chhata": "chhata"'))
!pytest -q
Path("rooms.py").write_text(good);
```

```text
F..                                                                      [100%]
=================================== FAILURES ===================================
______________________ test_three_ways_to_write_umbrella _______________________

    def test_three_ways_to_write_umbrella():
        table = pd.DataFrame({"what": ["umbrela", " Umbrella", "chhata"]})
        result = clean(table)
>       assert result["what"].tolist() == ["umbrella", "umbrella", "umbrella"]
E       AssertionError: assert ['umbrella', ...la', 'chhata'] == ['umbrella', ...', 'umbrella']
E
E         At index 2 diff: 'chhata' != 'umbrella'
E         Use -v to get more diff

test_rooms.py:8: AssertionError
=========================== short test summary info ============================
FAILED test_rooms.py::test_three_ways_to_write_umbrella - AssertionError: ass...
1 failed, 2 passed in 0.02s
```

That's a long answer to one word. Read it like this:

1. The last lines first: the name of the red test, and `1 failed, 2 passed`.
2. Then the line with the arrow `>`. That's the comparison that isn't true.
3. Then the lines with an `E`. They show what came out and what should have come out. `At index 2 diff` means: the third one is different, because Python counts from 0.

> **Suresh:** "It says exactly which umbrella!"
>
> **Nisha:** "It should. You'll read it in a year, and by then, you've forgotten everything."

The telephone gets worse and worse. The last thing that Nisha hears is something about tea. Then there's only the wind and the goats. On Thursday morning, the list goes out at eight. Nobody complains.

## Friday, five past eight

On Friday, it's Jaipur's turn. Suresh sits at the telephone himself, with the new list in front of him. The program has run without a warning, and an hour ago, all the tests were green:

```python
!python khoya.py 2026-08-07
```

```text
INFO Good morning, Suresh!
INFO jaipur: 15 things
INFO kota: 10 things
INFO jodhpur: 13 things
INFO udaipur: 9 things
INFO morning-2026-08-07.csv: 47 things
```

At five past eight, it rings. He knows this voice. In July, he ran through the rain to her bus, with her brown glasses in his hand.

> **Radha:** "I'm on my way to Jodhpur, to a wedding. You have my book there. It's blue, and it's full of songs."

Her cousin is getting married tomorrow. The songs are her grandmother's. She wrote them down by hand, and there's only this one book. Yesterday, Radha called, and it was Jodhpur's turn. "Yes, it's here!" they said. Now she's standing at the bus. It leaves at half past eight, and it takes six hours.

> **Radha:** "Is it still there? If not, I won't take this bus. Then I'll go to my aunt in Ajmer first. She knows half of the songs by heart, and I can write them down."

Suresh goes along the list with his ruler. Jodhpur. A bag that smells of mangoes, two caps, five umbrellas. He goes along it again. There's no book from Jodhpur.

> **Radha:** "Please don't say no. In July, you said no, too. And then my glasses were in your drawer."

He's already opening his mouth to say no. Then he remembers something. On Wednesday, he put Jodhpur's file together himself. He'd read a line about songs.

> **Suresh:** "One moment. Don't go to Ajmer yet."

This time, he doesn't ask the list. He asks the file that came from Jodhpur this morning:

```python
for line in Path("lists/2026-08-07/jodhpur.csv").read_text(encoding="utf-8").splitlines():
    if "songs" in line:
        print("in the file:", line)

morning = pd.read_csv("morning-2026-08-07.csv")
print("on the list:", morning["remark"].str.contains("songs").sum())
```

```text
in the file: 9,book,blue,66,2026-08-01,"songs for a wedding, not fetched yet, Radha comes on Friday"
on the list: 0
```

Do you see it? *Not fetched yet.* The people in Jodhpur wanted to do everything right. They'd written down that somebody is coming for it. And in "not fetched yet" stands the word "fetched".

> **Suresh:** "It's there. Number 9. Take the bus to Jodhpur!"

He hears her run. It's eleven minutes past eight, and on his screen, three tests are still green.

They haven't lied. Green means: what I've asked is right. It says nothing about the things that nobody has asked.

And the log? It said 13 things from Jodhpur. In the file, there are 14. The program counts only what's left, so nobody could see that one was gone. Suresh writes a note for himself: *The log should show both numbers.*

## First the test, then the repair

Suresh could change the line at once. But Nisha has given him a rule for this, on the hill, between two goats: **a mistake that somebody has found first becomes a test.** The test must be red. Only then do you repair the program.

Why in this order? If the test is red now and green afterwards, you know two things. The test really finds this mistake, and your repair really repairs it. And the test stays. If somebody brings the mistake back in a year, it doesn't take a wedding to notice it. That's called a **regression**, and this is the best protection against it.

```python
%%writefile test_waiting.py
import pandas as pd

from rooms import waiting

def test_radhas_book_is_on_the_list():
    table = pd.DataFrame({"remark": ["songs for a wedding, not fetched yet", None]})
    result = waiting(table)
    assert len(result) == 2
```

```text
Writing test_waiting.py
```

```python
!pytest -q
```

```text
...F                                                                     [100%]
=================================== FAILURES ===================================
_______________________ test_radhas_book_is_on_the_list ________________________

    def test_radhas_book_is_on_the_list():
        table = pd.DataFrame({"remark": ["songs for a wedding, not fetched yet", None]})
        result = waiting(table)
>       assert len(result) == 2
E       assert 1 == 2
E        +  where 1 = len(  remark\n1    NaN)

test_waiting.py:8: AssertionError
=========================== short test summary info ============================
FAILED test_waiting.py::test_radhas_book_is_on_the_list - assert 1 == 2
1 failed, 3 passed in 0.02s
```

`1 == 2` means that one row is left, and it should be two. The one that's left is the empty remark, `NaN`. The songs are gone. (`\n` is only the place where a new line begins.)

> **Suresh:** "Red. Good!"

He looks round. It's the first time that he's been happy about an error, and he hopes that nobody has heard him.

Now the repair. First, he calls the other three rooms. They agree on something: when a thing has been fetched, `fetched` is the **first** word of the remark. For that, pandas has `str.startswith`. One word changes, and he starts everything again:

```python
code = Path("rooms.py").read_text(encoding="utf-8")
Path("rooms.py").write_text(code.replace("str.contains(", "str.startswith("), encoding="utf-8")
!pytest -q
```

```text
....                                                                     [100%]
4 passed in 0.02s
```

Four green tests. The new one is green, and the three old ones, too. That's just as important: the repair hasn't broken anything else.

## Seven ways to write it

> **Suresh:** "Four people write these remarks. I know them. Each of them does it in another way."

He takes a sheet of paper and writes down everything that he can imagine. That's exactly the right question for a tester: *what will people really write?* Then he doesn't write seven tests, but one test with seven cases. `parametrize` runs the same function once for each case. Radha's remark is the last of the seven, so her test isn't lost. It only has six neighbours now:

```python
%%writefile test_waiting.py
import pandas as pd
import pytest

from rooms import waiting

@pytest.mark.parametrize("remark, stays", [
    (None, True),
    ("fetched", False),
    ("fetched on Wednesday by Lata", False),
    ("Fetched on Thursday", False),
    (" fetched", False),
    ("will be fetched on Friday", True),
    ("songs for a wedding, not fetched yet", True),
])
def test_what_still_waits(remark, stays):
    table = pd.DataFrame({"remark": [remark]}, dtype="str")
    result = waiting(table)
    assert len(result) == (1 if stays else 0)
```

```text
Overwriting test_waiting.py
```

- The line with the `@` belongs to the function below it. It tells `pytest` how to run it.
- `"remark, stays"` are the names of the two arguments. Each pair in the list is one case: a remark, and the answer that Suresh knows. `True` means that the thing still waits.
- `1 if stays else 0` is a short `if` that gives a value. One row should be left, or none.
- `dtype="str"` makes the column text, as in `read_room`. For pandas, a column that holds only `None` isn't text.

```python
!pytest -q --tb=line
```

```text
......FF..                                                               [100%]
=================================== FAILURES ===================================
E   assert 1 == 0
     +  where 1 = len(                remark\n0  Fetched on Thursday)
/work/test_waiting.py:18: assert 1 == 0
E   assert 1 == 0
     +  where 1 = len(     remark\n0   fetched)
/work/test_waiting.py:18: assert 1 == 0
=========================== short test summary info ============================
FAILED test_waiting.py::test_what_still_waits[Fetched on Thursday-False] - as...
FAILED test_waiting.py::test_what_still_waits[ fetched-False] - assert 1 == 0
2 failed, 8 passed in 0.02s
```

`--tb=line` keeps the answer short. In the square brackets stands the case: first the remark, and then the answer that he wanted. Two of his seven cases are red, and nobody had to call for that: a large F, and a space in front. The program has to clean the remark first, in the same way as the words in chapter 4:

```python
code = Path("rooms.py").read_text(encoding="utf-8")
Path("rooms.py").write_text(code.replace('.str.startswith(', '.str.strip().str.lower().str.startswith('), encoding="utf-8")
!pytest -q
```

```text
..........                                                               [100%]
10 passed in 0.02s
```

One thing is left. In four rooms, the wrong list is hanging on the wall. So he starts the program again:

```python
!python khoya.py 2026-08-07
```

```text
INFO Good morning, Suresh!
INFO jaipur: 15 things
INFO kota: 10 things
INFO jodhpur: 14 things
INFO udaipur: 9 things
INFO morning-2026-08-07.csv: 48 things
```

14 things from Jodhpur, and 48 on the list. He sends it out and writes above it: *Please throw the old one away.*

Which cases should you choose for your own tests? These have hurt many people already:

- Nothing at all: an empty field, an empty table, a file without rows.
- One. And exactly at the limit, for example the last day of the month.
- Large and small letters, spaces, letters from other languages.
- The word that you're looking for, inside another sentence.
- And always: what somebody has really sent you.

You'll never have all of them. If a remark says "fetched, but it was the wrong bag", this rule is wrong again. A column of its own for the day on which a thing was fetched would be better than any rule for text. They write that down for the time when Nisha is back.

## The whole program, in an empty folder

On Friday evening, Nisha is on the hill again. He tells her everything, also about the wedding. Then she asks for one more thing.

> **Nisha:** "Until now, you've tested the pieces. But who tests that the pieces work together?"
>
> **Suresh:** "The program does. Every morning."
>
> **Nisha:** "And if Jodhpur is missing? Do you want to wait until they have no electricity again?"

So a test must start the whole program, but it mustn't touch the real lists. For that, `pytest` prepares things. If a test has an argument with the name `tmp_path`, it gets a new, empty folder that belongs only to this test. Such a prepared thing is called a **fixture**, and you can also build your own:

```python
%%writefile test_khoya.py
import pytest

import khoya
from rooms import ROOMS

ONE_CAP = "number,what,colour,bus,found,remark\n1,cap,red,14,2026-08-01,\n"

@pytest.fixture
def folder(tmp_path, monkeypatch):
    monkeypatch.setattr("rooms.HERE", tmp_path)
    monkeypatch.setattr("khoya.HERE", tmp_path)
    return tmp_path

def start(folder, monkeypatch, day, rooms):
    lists = folder / "lists" / day
    lists.mkdir(parents=True)
    for room in rooms:
        (lists / f"{room}.csv").write_text(ONE_CAP)
    monkeypatch.setattr("sys.argv", ["khoya.py", day])
    return khoya.main()

def test_a_room_is_missing(folder, monkeypatch):
    assert start(folder, monkeypatch, "2026-08-05", ["jaipur", "kota", "udaipur"]) == 1
    assert (folder / "morning-2026-08-05-without-jodhpur.csv").exists()

def test_a_day_in_another_form(monkeypatch):
    monkeypatch.setattr("sys.argv", ["khoya.py", "05.08.2026"])
    with pytest.raises(SystemExit):
        khoya.main()
```

```text
Writing test_khoya.py
```

Take it slowly, from the top:

- `folder` is their own fixture. `monkeypatch` changes a name for the length of one test, and afterwards, everything is as before. Here, `HERE` points to the empty folder. It has to be changed in both files, because `from rooms import HERE` has given `khoya.py` its own copy of the name.
- `start` is no test, because its name doesn't begin with `test`. It writes a tiny file for each room, with one red cap in it. In `sys.argv`, Python keeps the words that somebody has typed. Then it calls `main`.
- `main` gives back 1 if a room is missing, and else 0. That's the exit code from chapter 8. Now you see why the program has its `if __name__ == "__main__"`: the test can import it, and nothing starts by accident.
- Sometimes, the right answer is an error. In chapter 8, the program said no to a day in another form. `pytest.raises` says that this error must come. If it doesn't come, the test is red. `SystemExit` is the way in which a program stops itself.

```python
!pytest -q
```

```text
............                                                             [100%]
12 passed in 0.02s
```

> **Nisha:** "And now each day of the week."
>
> **Suresh:** "Each day? It's the same program every day!"
>
> **Nisha:** "Then it's quick."

So he writes one more test under the others, with seven cases. `{d:02}` writes a number with two digits, so 3 becomes `03`. The days go from Monday, 3 August, to Sunday, 9 August:

```python
new = '''
@pytest.mark.parametrize("day", [f"2026-08-{d:02}" for d in range(3, 10)])
def test_each_day_of_the_week(folder, monkeypatch, day):
    assert start(folder, monkeypatch, day, ROOMS) == 0
'''
code = Path("test_khoya.py").read_text(encoding="utf-8")
Path("test_khoya.py").write_text(code + new, encoding="utf-8")
!pytest -q --tb=line
```

```text
........F..........                                                      [100%]
=================================== FAILURES ===================================
E   IndexError: list index out of range
/work/khoya.py:18: IndexError: list index out of range
=========================== short test summary info ============================
FAILED test_khoya.py::test_each_day_of_the_week[2026-08-09] - IndexError: lis...
1 failed, 18 passed in 0.02s
```

> **Nisha:** "Suresh? What happens on Sunday?"

He looks for the two lines with the names, and reads them to her:

```python
code = Path("khoya.py").read_text(encoding="utf-8")
for line in code.splitlines():
    if "AT_THE_PHONE" in line:
        print(line.strip())
```

```text
AT_THE_PHONE = ["Suresh", "Kavya", "Kiran", "Jodhpur", "Suresh", "Kavya"]
logging.info(f"Good morning, {AT_THE_PHONE[day.weekday()]}!")
```

`weekday()` gives a number for the day. Monday is 0, and Sunday is 6. Now count the names. There are six, so the last one has the number 5.

> **Suresh:** "On Sunday, nobody answers the phone. So I didn't write down a name."

But the buses run, and the rooms still put their files into the folder. On Sundays, Suresh comes in for an hour and makes the list. This Sunday, the program would've looked for the seventh name, found none, and stopped. No list, because of a greeting.

This one has hurt nobody. It's Friday evening, and Sunday hasn't come yet. That's the whole reason for tests.

He thinks about it for a while. Then he writes a seventh name:

```python
Path("khoya.py").write_text(code.replace('"Suresh", "Kavya"]', '"Suresh", "Kavya", "everybody"]'), encoding="utf-8")
!pytest -q
```

```text
...................                                                      [100%]
19 passed in 0.02s
```

## All green, and two things with number 12

On Saturday morning, it's Kota's turn, and Suresh makes the list before breakfast. All the tests are green. The program runs without a warning. And Kavya has two things with the number 12.

A bag and a cap. Two people in Kota wrote at the same time. If somebody calls about number 12, which one will lie on the counter?

No test could have found that. The code is right. The **file** is wrong, and it came in ten minutes ago. For that, you need something else: a **data check**. It isn't a file with `test_` that you run after a change. It's a part of the program, and it looks at every file, every morning:

```python
%%writefile checks.py
"""Look at each file before it goes into the list."""
NEEDED = {"number", "what", "colour", "bus", "found", "remark"}

def problems(table, day):
    missing = NEEDED - set(table.columns)
    if missing:
        return [f"no column {name}" for name in sorted(missing)]
    twice = table.loc[table["number"].duplicated(), "number"]
    later = table.loc[table["found"] > str(day), "number"]
    return ([f"number {n} is there twice" for n in twice]
            + [f"number {n} was found after today" for n in later])
```

```text
Writing checks.py
```

```python
from checks import problems
from rooms import ROOMS, read_room

for room in ROOMS:
    for problem in problems(read_room("2026-08-08", room), "2026-08-08"):
        print(room, "-", problem)
```

```text
kota - number 12 is there twice
udaipur - number 11 was found after today
```

- `NEEDED - set(...)` takes one set away from another. What's left are the columns that aren't there.
- `duplicated()` is from chapter 4. It gives you the second one and every later one.
- The days begin with the year, so they can be compared as text.
- Why no `assert` here? It's made for tests. If somebody starts Python with the option `-O`, every `assert` is left out. A check in a program needs a normal `if`.

The check has found a second thing, too. Nobody had noticed it. In Udaipur, Kiran has typed a 9 in place of an 8, so a slipper was found in September.

Suresh puts the same loop into `khoya.py`, with `logging.warning` in place of `print`. From now on, it's in the log. Then he makes two calls. In Kota, the cap becomes number 13. In Udaipur, the slipper goes back to August.

What should a program do with such a problem? You have three choices, and you should decide it for each check:

1. **Stop**, if the result would be wrong or useless. A file without the column `number` can't go into the list.
2. **Go on and warn**, if most of it is still useful. That's right for number 12.
3. **Put the bad rows aside**, into their own file, and go on with the good ones. You know that from [Ch 2 · Eight questions from Kota](#py-files).

And one thing is always wrong: to repair it without telling anybody.

## Who can make the mistake?

| Way | What it looks at | When it runs | It can't find |
|---|---|---|---|
| Looking and counting by hand | One result | When you think of it | Anything on the days when you're tired |
| Tests with `pytest` | Your code, with small examples | After each change of the code | A wrong file that comes in tomorrow |
| Your own data checks | The real data | Each time new data comes in | A mistake in your thinking |
| A library for data checks, like Pandera or Great Expectations | The real data, with rules that are written in one place | Each time new data comes in | The same. And it's one more tool to learn |
| CI | It runs your tests for you | Each time somebody saves a change in the shared code | Everything that you haven't written a test for |

```mermaid
flowchart LR
  A[Somebody changes the code] --> B[Tests with pytest]
  B --> C[The program]
  D[A new file comes in] --> E[Data check]
  E --> C
  C --> F[The morning list]
```

The fact that decides: **who can make the mistake?** If it's the person who changes the code, you need a test. If it's the person who sends the data, you need a data check. In most programs, it can be both.

And when is a library better than your own ten lines? When you have many tables with many rules, or when several teams have to read the same rules. For four small files and three rules, `problems` is enough.

In a team, nobody should have to remember the tests. A CI service like GitHub Actions or Azure Pipelines starts `uv run pytest` at each change. If a test is red, everybody sees it. And with one setting, the change can't go in until it's green. It's the same line that Suresh types, but the service never forgets it.

How many tests are enough? Begin with these, in this order: what would hurt somebody, what has already gone wrong once, and what you're afraid to change. Don't test pandas itself. Other people do that.

## Production checklist: before you trust a change

- [ ] Each important rule has a test, and its name says the rule.
- [ ] I've seen each test red at least once.
- [ ] The answers come from a person who knows them, not from the program.
- [ ] Every mistake that somebody has found has become a test, before the repair.
- [ ] The tests use small tables and their own folder. They never touch real files.
- [ ] One test starts the whole program, also with something missing.
- [ ] The tests are so fast that I run them after each change.
- [ ] CI runs them, too, and we've switched on that a red test stops the change.
- [ ] The program checks each file that comes in, and says what's wrong with it.
- [ ] For each data check, it's decided: stop, warn, or put aside.

## Interview corner

**1. All your tests are green, and there's still a mistake in production. How can that be?**

<details><summary>Show answer</summary>

A green test says only that this case is right. Perhaps nobody has asked about the case that went wrong, or the test compares with an answer that was already wrong. Or the code is right, and the data has changed. I find the smallest example that shows the mistake, write it down as a test, see it red, and repair the code. And I ask if a data check would have found it earlier.

</details>

**2. What do you test in a data pipeline?**

<details><summary>Show answer</summary>

Three layers. First, the functions with the rules, with tiny tables made by hand: empty fields, double rows, strange spellings. Second, one run of the whole program with small files in a temporary folder, also with a missing file. Third, checks on the real data at each run: are the columns there, are the keys unique, are the values possible, do as many rows come out as I expect? The first two run when the code changes. The third runs when the data changes.

</details>

**3. What's a fixture in `pytest`?**

<details><summary>Show answer</summary>

Something that a test needs and that `pytest` prepares, for example a small table, a temporary folder or a connection. The test asks for it by the name of an argument. Each test gets a fresh one, so the tests don't disturb each other, and their order doesn't matter.

A strong answer adds: with `scope="session"`, all the tests share one, for example a slow connection. Then no test may change it.

</details>

**4. Why should a test for a mistake be red first?**

<details><summary>Show answer</summary>

A test that I've only seen green may not test anything. If it's red before the repair and green after it, I know that it finds this mistake, and that my change is the reason for the repair. After that, it stays and protects against a regression.

</details>

## Check your understanding

**1. Suresh's program was right on Wednesday, and wrong on Friday. Nobody changed it in between. What was new?**

<details><summary>Show answer</summary>

The data. On Friday, a remark had the words "not fetched yet" for the first time. The mistake was already in the code on Wednesday, but no file had woken it up.

</details>

**2. Somebody writes a test like this: run the function, copy the result, and compare with it from now on. What does this test find, and what not?**

<details><summary>Show answer</summary>

It finds every later change of the result. That can be useful before you rebuild old code. But it doesn't know if the result was right at the beginning. If there was a mistake, the test now protects the mistake.

</details>

**3. Why does the test use `tmp_path`, and not the folder with the real lists?**

<details><summary>Show answer</summary>

It could write over real files, and it would give another result each day. In its own empty folder, it always finds the same things, and nobody is disturbed.

</details>

**4. A file comes in, and the column `bus` is called `line` today. Do you need a test or a data check?**

<details><summary>Show answer</summary>

A data check, because the sender made the change, and not the person who writes the code. It should stop this file and say which column is missing. And for the check itself, you can write a test, with a tiny table that has a wrong column.

</details>

## Key takeaways

On Saturday evening, Nisha's telephone rings on the hill. It's Suresh, but he says nothing. He only holds his telephone against another one. Radha has called him, from Jodhpur, in the middle of the wedding. Forty people are singing out of one blue book. The line is bad, and half of the notes get lost on the way. The goats stop eating.

> **Nisha:** "Is that my program?"
>
> **Suresh:** "That's number 9."

Later, the network is better for a moment, and a photo comes from Suresh. He's started the tests with `-v`. Each one has its name, and behind each name, it says *PASSED*. She goes through them. The umbrellas, the old table, the seven remarks, the seven days. Then comes one that she hasn't seen before: `test_it_says_good_morning`.

> **Nisha:** "Suresh? What's this last one?"
>
> **Suresh:** "Somebody could change the program one day. Somebody serious."

It's quiet on the hill.

> **Suresh:** "They can change what they like. But that has to stay."

- "It runs" isn't "it's right". And right today isn't right tomorrow.
- A test is a small question with an answer that you already know. The best answers come from the people who do the work.
- Look at every test once while it's red.
- A mistake first becomes a test, and then it's repaired.
- Green means that what you've asked is right. So ask what people really write.
- Tests look at the code after a change. Data checks look at the data at each run. You need both.

## Next steps

- Do it yourself, here in the browser: [Nobody stays on the shore](#labs/lab-py-tests). In this lab, you write the tests. It takes 25 minutes.
- Before this page: [Ch 8 · Forty-seven cells](#py-program).
- How a whole company agrees on rules for data: [Chapter 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance).
- Next in this track: [Ch 10 · Forty minutes for one question](#py-big), about big data on a small computer. Anita has shown the list to the head office. Now they'd like the same for every room in the state, and for the last eleven years. The first try takes forty minutes.

Do you want to go on with this page on your own computer? Then you need its files. These lines make them:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block. They write the two programs, as Suresh left them on Wednesday, and the files of three mornings.

```python
# files
from pathlib import Path
import pandas  # the tool that reads the files
Path("rooms.py").write_text('''"""Tools for the lists of the four rooms."""
from pathlib import Path

import pandas as pd

HERE = Path(__file__).parent
ROOMS = ["jaipur", "kota", "jodhpur", "udaipur"]
SPELLING = {"umbrela": "umbrella", "umbrellas": "umbrella", "chhata": "umbrella",
            "mobile": "phone", "purse": "bag"}
COLUMNS = ["room", "number", "what", "colour", "bus", "found", "remark"]

def read_room(day, room):
    file = HERE / "lists" / str(day) / f"{room}.csv"
    return pd.read_csv(file, dtype={"bus": str, "remark": str}).assign(room=room.title())

def waiting(things):
    """Leave out what somebody has fetched."""
    fetched = things["remark"].str.contains("fetched")
    return things[~fetched]

def clean(things):
    words = things["what"].str.strip().str.lower()
    return things.assign(what=words.replace(SPELLING))

def morning_list(things):
    return things.sort_values("found", kind="stable")[COLUMNS]
''', encoding="utf-8")
Path("khoya.py").write_text('''"""Write the morning list."""
import argparse
import logging
import sys
from datetime import date

import pandas as pd

from rooms import HERE, ROOMS, clean, morning_list, read_room, waiting

AT_THE_PHONE = ["Suresh", "Kavya", "Kiran", "Jodhpur", "Suresh", "Kavya"]

def main():
    parser = argparse.ArgumentParser(description="Write the morning list.")
    parser.add_argument("day", nargs="?", type=date.fromisoformat, default=date.today())
    day = parser.parse_args().day
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.info(f"Good morning, {AT_THE_PHONE[day.weekday()]}!")

    name, tables, exit_code = f"morning-{day}", [], 0
    for room in ROOMS:
        try:
            table = waiting(read_room(day, room))
        except FileNotFoundError:
            logging.warning(f"{room}: no file")
            name = f"{name}-without-{room}"
            exit_code = 1
        else:
            logging.info(f"{room}: {len(table)} things")
            tables.append(table)

    morning = morning_list(clean(pd.concat(tables, ignore_index=True)))
    morning.to_csv(HERE / f"{name}.csv", index=False)
    logging.info(f"{name}.csv: {len(morning)} things")
    return exit_code

if __name__ == "__main__":
    sys.exit(main())
''', encoding="utf-8")
# room: the lines of its file. The number in front says from which morning on a thing is there: 0 Wednesday, 1 Friday, 2 Saturday
rooms = {
"jaipur": '''0 1,umbrella,black,,2026-07-31,fetched: Anita has brought it back
0 2,umbrella,red,,2026-07-31,"stand number 5, taken on Friday"
0 3,umbrella,black,,2026-07-31,"stand number 5, taken on Friday"
0 4,cap,blue,14,2026-08-01,
0 5,keys,silver,61,2026-08-01,three keys and a bell
0 7,bag,red,14,2026-08-01,two school books
0 8,umbrella,blue,61,2026-08-01,
0 9,shawl,white,14,2026-08-01,
0 10,phone,black,61,2026-08-01,
0 11,slipper,brown,14,2026-08-01,only the right one
0 13,umbrella,black,14,2026-08-03,
0 14,book,green,61,2026-08-03,
0 15,keys,yellow,14,2026-08-04,
0 16,cap,white,61,2026-08-04,
0 17,umbrella,red,14,2026-08-04,
1 18,umbrella,green,14,2026-08-05,
1 19,bottle,blue,61,2026-08-06,
2 20,bag,black,14,2026-08-07,''',
"kota": '''0 1,umbrella,black,61,2026-07-31,
0 2,lunch box,silver,52,2026-07-31,
0 3,book,red,8,2026-08-01,
0 4,phone,blue,61,2026-08-01,
0 5,umbrella,grey,52,2026-08-01,
0 6,jacket,brown,8,2026-08-01,
0 7,keys,silver,61,2026-08-01,
0 8,bag,black,52,2026-08-03,
0 9,umbrella,green,61,2026-08-03,
0 10,slipper,blue,8,2026-08-04,
0 11,bottle,grey,61,2026-08-04,
2 12,bag,grey,52,2026-08-07,
2 12,cap,red,8,2026-08-07,''',
"jodhpur": '''0 1,Umbrella ,black,45,2026-07-31,
0 2,umbrela,blue,36,2026-07-31,
0 3,Mobile,black,45,2026-08-01,
0 4,purse,brown,66,2026-08-01,
0 5,chhata,black,45,2026-08-01,
0 6,Cap,yellow,72,2026-08-01,
0 7,UMBRELLA,red,36,2026-08-01,
0 8,keys,silver,45,2026-08-01,
0 9,book,blue,66,2026-08-01,songs for a wedding
0 10,umbrellas,black,45,2026-08-03,
0 11,bottle,blue,72,2026-08-03,
0 12,bag,yellow,45,2026-08-04,smells of mangoes
0 13,cap,red,36,2026-08-04,
1 14,shawl,green,66,2026-08-06,''',
"udaipur": '''0 1,basket,brown,,2026-08-01,from the waiting room
0 2,umbrella,grey,45,2026-08-01,
0 3,scarf,green,18,2026-08-01,
0 4,phone,silver,45,2026-08-01,
0 5,cap,black,18,2026-08-01,
0 6,umbrella,black,45,2026-08-01,
0 7,book,yellow,18,2026-08-03,
0 8,shawl,blue,45,2026-08-04,
0 9,bag,green,18,2026-08-04,
1 10,scarf,red,18,2026-08-05,
2 11,slipper,brown,45,2026-09-07,'''}
# what the rooms have written into the remarks since then
remarks = {("jaipur", "5"): (1, "fetched on Thursday"), ("kota", "4"): (1, "fetched on Thursday"), ("udaipur", "4"): (1, "fetched on Thursday"),
           ("jodhpur", "9"): (1, '"songs for a wedding, not fetched yet, Radha comes on Friday"')}
for morning, day in enumerate(["2026-08-05", "2026-08-07", "2026-08-08"]):
    folder = Path("lists") / day; folder.mkdir(parents=True)
    for room, text in rooms.items():
        lines = [l[2:] for l in text.split("\n") if int(l[0]) <= morning]
        for i, line in enumerate(lines):
            since, remark = remarks.get((room, line.split(",")[0]), (9, ""))
            if since <= morning: lines[i] = ",".join(line.split(",", 5)[:5]) + "," + remark
            if room == "jodhpur" and morning == 2 and line.startswith("9,"): lines[i] = "9,book,blue,66,2026-08-01,fetched on Friday by Radha"
        (folder / f"{room}.csv").write_text("\n".join(["number,what,colour,bus,found,remark", *lines]) + "\n", encoding="utf-8")
```

</details>

## Sources

- pytest documentation: [Get started](https://docs.pytest.org/en/stable/getting-started.html)
- pytest documentation: [How test files and functions are found](https://docs.pytest.org/en/stable/explanation/goodpractices.html)
- pytest documentation: [One test with many cases](https://docs.pytest.org/en/stable/how-to/parametrize.html)
- pytest documentation: [Temporary folders](https://docs.pytest.org/en/stable/how-to/tmp_path.html)
- pytest documentation: [monkeypatch](https://docs.pytest.org/en/stable/how-to/monkeypatch.html)
- pandas documentation: [assert_frame_equal](https://pandas.pydata.org/docs/reference/api/pandas.testing.assert_frame_equal.html)
- pandas documentation: [Series.str.contains](https://pandas.pydata.org/docs/reference/api/pandas.Series.str.contains.html)
- uv documentation: [Dependencies for development](https://docs.astral.sh/uv/concepts/projects/dependencies/)
- GitHub documentation: [About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
- Pandera documentation: [Overview](https://pandera.readthedocs.io/en/stable/)
- Great Expectations documentation: [GX Core](https://docs.greatexpectations.io/docs/core/introduction/)
