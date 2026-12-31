---
title: Ch 12 · The wrong button at three
track: Python for Data, from Zero
date: 2026-12-31
summary: A program that starts by itself, every night, in Azure. Which clock it follows, for which day it works, what happens when it runs twice, and who notices when it doesn't run at all. Rahul has pressed a button at three at night. It was the wrong one.
---

Your program works. You start it, you look at the result, and everything's fine. But now it has to run every night, and you want to sleep. Then nobody sees the error, nobody types the day, and nobody starts it a second time. After this page, you can build a program that doesn't need you, choose the right place for it in Azure, and notice when it hasn't started.

## Learning objectives

After reading this page, you'll be able to:

- Read and write a cron line, and say when it really starts in your country.
- Give a program the right day, also when its computer lives in another time zone.
- Write a program that you can run twice without doing any harm.
- Notice that a program didn't run, although nobody sent you a message.
- Fetch the missing days.
- Choose between a Fabric notebook, a Databricks job, a Container Apps job and a timer in Azure Functions.

## In short

| You want to | How |
|---|---|
| Start at 03:00 in India, each night | cron `30 21 * * *`, because the clock is UTC |
| Today's date in India, also in the cloud | `datetime.now(ZoneInfo("Asia/Kolkata")).date()` |
| Run for another day | `night.py --day 2026-08-27` |
| Run twice without harm | One file for each day. Write it beside, then `replace` |
| Say that something went wrong | An exit code that isn't 0 |
| Notice silence | A second program, in another place: is yesterday's list there? |
| Fetch the missing days | Take all the days that you want, and take away the days that you have |

You'll need functions, arguments and the exit code from [Ch 8 · Forty-seven cells](#py-program), and time zones from [Ch 5 · A suit from the seventh of March](#py-dates).

## Words you need

| Word | Simple meaning |
|---|---|
| Job | A program that starts, does its work, and ends |
| Schedule | The plan that says when a job starts |
| Cron | A short line with five fields that describes such a plan |
| Container | A closed box with your program and everything that it needs. It runs the same way everywhere |
| Image | The pattern for a container. You build it once, and start it as often as you like |
| Retry | The job failed, so the platform starts it once more |
| Idempotent | You can run it twice, and the result is the same as after one time |
| Backfill | Run the job later for days that are missing |
| Alert | A message to a person, because something isn't as it should be |
| Managed identity | A name tag for your program in Azure. With it, the program may use other services, and there's no password in the code |

## The wrong button

Since Monday, all 38 rooms get one list. For each thing, it says in which town they should ask. The last bus comes in at half past two at night. It still belongs to the day before, because a trip belongs to the day on which it began. And at six, the rooms open. So the list has to be made at three. At midnight, the screens in the rooms go empty. After that, they show the list that's written in the night.

On Monday evening, Rahul started the program with a cup of tea beside him. For Tuesday's list, he got up at three at night and pressed the button.

It's Thursday, 27 August 2026, six in the morning. In 38 rooms, people look at the screen. There's nothing there. Suresh calls Rahul. He calls again and again. At a quarter to eight, Rahul picks up.

> **Rahul:** "But I was awake! The alarm clock rang, and I pressed the button."
>
> **Suresh:** "Which one?"

For a moment, it's quiet.

> **Rahul:** "The one on the alarm clock."

> **Suresh:** "Can't it start by itself?"
>
> **Rahul:** "My reports do. But this one's new. I wanted to watch it for the first few nights."

At eight, he makes the list for Wednesday by hand, and Suresh works with it all day. In the evening at half past five, Nisha comes. Rahul is on the telephone, and he's putting something into green paper. You can hear it.

> **Rahul:** "Tomorrow is Raksha Bandhan. My sister lives in Ajmer, and at half past six, my bus leaves. I'm not back before Monday."

On this day, a sister ties a thread around her brother's wrist, and he brings her a present. Nobody stays at home for a list.

> **Suresh:** "Then the night watchman presses the button. He's awake anyway."
>
> **Nisha:** "And when he's ill? And next year? From tonight on, nobody presses anything."

## Does it need twenty computers?

On Monday, the cluster read the tickets of three years. That was necessary once. But each night, only one day is new: 30,000 tickets, and about 250 things. One small computer does that in a few seconds.

Only one part needs all the years: for the village buses, nobody knows the seats. For them, the cluster has worked out where most people get out on each line. That doesn't change every night. It's a small table, `stops.csv`.

So Nisha writes a small program. The first file holds the tools. It reads one day, and finds the town for each thing:

```python
%%writefile tools.py
"""Tools for the list of all 38 rooms."""
from pathlib import Path

import pandas as pd

HERE = Path(__file__).parent

def read_day(day):
    folder = HERE / "in" / str(day)
    return pd.read_csv(folder / "things.csv"), pd.read_parquet(folder / "tickets.parquet")

def where_to_ask(things, tickets):
    seats = tickets.loc[tickets["trip"] > 0, ["trip", "seat", "got_out"]]
    stops = pd.read_csv(HERE / "stops.csv")
    found = things.merge(seats, on=["trip", "seat"], how="left", validate="m:1")
    found = found.merge(stops, on="line", how="left", validate="m:1")
    village = found["trip"] == 0
    found["got_out"] = found["got_out"].where(~village, found["likely"])
    found["how"] = village.map({True: "guess", False: "ticket"})
    return found.drop(columns="likely")
```

```text
Writing tools.py
```

You know nearly all of it. `merge` puts the ticket beside the thing, `how="left"` keeps things without a partner, and `validate="m:1"` stops if one seat has two tickets. `where` keeps the town where the condition is true. For the others, it takes the likely stop.

The second file is the job. It gets a day, and without one, it takes yesterday:

```python
%%writefile night.py
"""Write the list for one day."""
import argparse
import logging
from datetime import date, timedelta

from tools import HERE, read_day, where_to_ask

def write_list(found, target):
    for room, rows in found.groupby("room"):
        rows.to_csv(target, mode="a", header=not target.exists(), index=False)

def main():
    parser = argparse.ArgumentParser(description="Write the list for one day.")
    parser.add_argument("--day", type=date.fromisoformat, default=date.today() - timedelta(days=1))
    day = parser.parse_args().day
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    things, tickets = read_day(day)
    found = where_to_ask(things, tickets)
    write_list(found, HERE / "lists" / f"{day}.csv")
    logging.info(f"{day}: {len(things)} things in, {len(found)} things out")

if __name__ == "__main__":
    main()
```

```text
Writing night.py
```

`mode="a"` means *append*: the new rows go to the end of the file. So each room is saved as soon as it's ready. `header=not target.exists()` writes the names of the columns only once, when the file doesn't exist yet. And `--day`, with the two dashes, is an argument with a name. You may leave it out.

Before you read on: there are two mistakes in this program, and neither of them shows you an error message. Do you see one?

## A computer that nobody switches off

> **Suresh:** "Put it on my computer. It's old, but it's honest."
>
> **Nisha:** "Is it on at three at night?"
>
> **Suresh:** "Of course not. I've switched it off every evening for eleven years."
>
> **Nisha:** "And if you leave it on?"
>
> **Suresh:** "Then the electricity goes off at two, and nobody switches it on again."

It could also make the list at six, when Suresh switches it on. But at six, 38 rooms open. If Suresh's bus is late, all of them wait for him. So it has to be a computer that somebody else looks after. In Azure, there are several places that can start a program at a fixed time. You'll find the comparison further down. Tonight, one question is enough: what do we have? A small program with its files, `pyproject.toml` and `uv.lock`. It doesn't need a notebook, and it doesn't need Spark. That fits a **Container Apps job**: Azure takes a container, starts it at a fixed time, and when the program ends, the container goes away again.

A **container** is a closed box with your program and everything that it needs, also Python itself. How the box is packed stands in a small file, the `Dockerfile`:

```dockerfile
FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.14.0 /uv /uvx /bin/
ENV UV_NO_DEV=1
WORKDIR /app
COPY . /app
RUN uv sync --locked
CMD ["uv", "run", "night.py"]
```

Read it like a recipe. Take a small Linux with Python 3.12. Put `uv` into it. Copy the program. Fetch exactly the packages from the lock file, without the ones that only the tests need. And when the box is opened, start `night.py`.

The folders `in` and `lists` don't belong in the box. When the job ends, the box is gone, and everything in it, too. So they lie on a file share in Azure, and the job sees them as two normal folders. Suresh's computer and Nisha's laptop are connected to the same share. And so that `COPY` leaves them out, a small file with the name `.dockerignore` lists them: `in`, `lists` and `.venv`.

(This page can't start anything in Azure. You see the commands as they stand in Microsoft's documentation. The Python code is real, and you can run it here.)

## Three o'clock isn't three o'clock

A schedule is written as a **cron** line. It has five fields:

| Field | Here | Meaning |
|---|---|---|
| Minute | `0` | At minute 0 |
| Hour | `3` | At three |
| Day of the month | `*` | Each day |
| Month | `*` | Each month |
| Day of the week | `*` | Each weekday. `1-5` is Monday to Friday, and Sunday is 0 |

So `0 3 * * *` is three at night. But at which place? A Container Apps job always reads its line in UTC, the common clock of the world. India is five and a half hours ahead of it. A few lines of Python show what that means:

```python
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

INDIA = ZoneInfo("Asia/Kolkata")

def runs(cron, first, days):
    minute, hour, _, _, weekdays = cron.split()
    for n in range(days):
        moment = (first + timedelta(days=n)).replace(hour=int(hour), minute=int(minute))
        if weekdays == "*" or int(weekdays[0]) <= moment.isoweekday() % 7 <= int(weekdays[-1]):
            yield moment

def show(cron, first, days):
    for moment in runs(cron, first, days):
        print(f"{moment:%a %d %b %H:%M} UTC   {moment.astimezone(INDIA):%a %d %b %H:%M} in India")

thursday = datetime(2026, 8, 27, tzinfo=timezone.utc)
show("0 3 * * *", thursday, 1)
show("30 21 * * *", thursday, 1)
```

```text
Thu 27 Aug 03:00 UTC   Thu 27 Aug 08:30 in India
Thu 27 Aug 21:30 UTC   Fri 28 Aug 03:00 in India
```

- `split` cuts the line into its five fields. The two `_` mean: I don't need these. `weekdays[0]` is the first sign of the last field, and `weekdays[-1]` is its last sign.
- `yield` gives back one value and waits. When somebody wants the next one, the function goes on from there. (`return` would end it.)
- `isoweekday()` is 1 for Monday and 7 for Sunday. With `% 7`, Sunday becomes 0, as in cron.
- `astimezone` shows the same moment on another clock.

This little function only knows a star, one day, or a range like `1-5`. For all the other cron lines, take a real tool.

With `0 3`, the list comes at half past eight in the morning. The rooms have been open for a long time by then. With `30 21`, it starts at three. And look at the day: in UTC, it's still Thursday evening.

India never changes its clocks, so this line is right all year. In Paris or New York, it would be one hour wrong for half of the year. There, you need a place that knows time zones, or somebody who changes the line twice a year.

> **Nisha:** "Half past nine in the evening, UTC. Have you got a line like that, Rahul?"

Rahul is on the bus by now. Behind him, somebody's singing.

> **Rahul:** "I've got an old job that makes a report for the offices. Take that line. Thirty, twenty-one, star, star, one to five. I've used it for two years. It's always worked."

She writes it down, and she checks the next two starts. You never trust a cron line that you haven't seen on a calendar:

```python
show("30 21 * * 1-5", thursday, 2)
```

```text
Thu 27 Aug 21:30 UTC   Fri 28 Aug 03:00 in India
Fri 28 Aug 21:30 UTC   Sat 29 Aug 03:00 in India
```

Tonight at three, and tomorrow night at three. Right.

## Everything's green

First, the box has to go to Azure. This line sends the folder there, builds the box, and puts it into the *registry*, the shelf for such boxes. `night:1` is its name and its number:

```bash
az acr build --registry <your-registry> --image night:1 .
```

Now she tells Azure about the job. The head office already has a place for containers, the *environment*:

```bash
az containerapp job create \
  --name khoya-night --resource-group khoya --environment khoya-env \
  --image <your-registry>.azurecr.io/night:1 \
  --registry-server <your-registry>.azurecr.io --registry-identity system \
  --mi-system-assigned \
  --trigger-type Schedule --cron-expression "30 21 * * 1-5" \
  --replica-timeout 1800 --replica-retry-limit 1 \
  --parallelism 1 --replica-completion-count 1 \
  --cpu 1 --memory 2Gi
```

- `--replica-timeout 1800`: after 30 minutes, Azure stops the program, and then it doesn't try again, either. A job that hangs mustn't hang until the next night.
- `--replica-retry-limit 1`: if the program fails, Azure tries once more. Failing means: the exit code isn't 0.
- `--mi-system-assigned` gives the job a name tag of its own, a **managed identity**. The registry and other services know it by this name, so no password stands in the code.
- `parallelism` and `completion-count` are 1, because one container does all the work.

One thing isn't in this command: the file share. You connect it to the environment once, and then a YAML file says which folder of the share stands where in the box. Careful, a share isn't opened by the name tag of the job. Either the environment has a name tag of its own for it (that's still a preview), or you give it the key of the storage account. A key is a password, so it never belongs in the code.

Before you leave a job alone, you start it once by hand: `az containerapp job start`. It's a quarter to nine in the evening. On this page, the day is written out:

```python
!python night.py --day 2026-08-26

import pandas as pd

def room(day, name):
    table = pd.read_csv(f"lists/{day}.csv")
    return table.loc[table["room"] == name, ["number", "what", "colour", "line", "got_out", "how"]]

print(room("2026-08-26", "Jaipur").to_string(index=False))
```

```text
INFO 2026-08-26: 231 things in, 231 things out
 number      what colour line     got_out    how
  21600  slippers yellow   14       Ajmer ticket
  21601 lunch box    red  V36 Brick Works  guess
```

As many things out as in, and it's the same list that Rahul made by hand in the morning. Suresh compares it with his paper, line by line, and nods.

> **Rahul:** "Perfect. Now it only has to..."

Then you hear only the engine, and something else.

> **Suresh:** "Rahul?"
>
> **Nisha:** "He's asleep. He hasn't slept well this week. Let him sleep."

She deletes the file of the trial, so that the night begins with a clean folder:

```python
from pathlib import Path

Path("lists/2026-08-26.csv").unlink()
```

At nine, the driver calls out "Ajmer!" Rahul wakes up, grabs his bag, and jumps out. The bus goes on to Udaipur.

## A no that came too quickly

Friday, six in the morning. On 38 screens, there's a list. Nobody got up for it. In the log, there's one line, and it says that everything is fine:

```python
!python night.py --day 2026-08-26
```

```text
INFO 2026-08-26: 231 things in, 231 things out
```

(On the page, the day is written out again. At night, the program chose it by itself.)

Suresh makes himself a tea to celebrate. Then the telephone rings.

> **Rahul:** "Did it run?"
>
> **Suresh:** "Like a clock!"
>
> **Rahul:** "Good. Good. Tell me, on the list... is there something green on it? A parcel? I'm only asking."

Suresh looks at the list of all the rooms.

> **Suresh:** "Something green, yes. But no parcel. No."

He puts down the receiver. He's said no many times in his life, and this one came too quickly. He reads his own list again, slowly. Yellow slippers, line 14. He looks at his shelf. There are no slippers there. He gave them back yesterday at noon, and the man was very happy about them.

This list isn't new. It's the list from Wednesday. He calls Nisha.

## Two clocks, one moment

Everything's green, and the list is one day too old. How can that be? In the evening, the same program was right! Nisha asks both clocks for the date, once for the trial and once for the night:

```python
def dates(moment):
    print(f"UTC:   {moment.date()}, yesterday was {moment.date() - timedelta(days=1)}")
    india = moment.astimezone(INDIA)
    print(f"India: {india.date()}, yesterday was {india.date() - timedelta(days=1)}\n")

dates(datetime(2026, 8, 27, 15, 15, tzinfo=timezone.utc))    # the trial, 20:45 in India
dates(datetime(2026, 8, 27, 21, 30, tzinfo=timezone.utc))    # the night, 03:00 in India
```

```text
UTC:   2026-08-27, yesterday was 2026-08-26
India: 2026-08-27, yesterday was 2026-08-26

UTC:   2026-08-27, yesterday was 2026-08-26
India: 2026-08-28, yesterday was 2026-08-27
```

In the evening, both clocks show the same date. At three at night, it's Friday in India, but the computer in Azure still has Thursday. `date.today()` asks the clock of the computer that it runs on. Minus one day, that's Wednesday.

A trial in the evening could never find that. The mistake only exists between midnight and half past five in the morning, and that's exactly when the job runs.

It's twenty past six. The right list is needed first, and the repair can wait. Now it's good that the program has a `--day`. Nisha starts it on her laptop:

```python
!python night.py --day 2026-08-27

new = pd.read_csv("lists/2026-08-27.csv")
print(new[(new["what"] == "parcel") & (new["colour"] == "green")].to_string(index=False))
```

```text
INFO 2026-08-27: 246 things in, 246 things out
   room  number   what colour line  trip  seat got_out    how
Udaipur   21640 parcel  green   27   431    22   Ajmer ticket
```

Suresh calls Ajmer.

> **Suresh:** "Rahul, which seat did you have on the bus?"
>
> **Rahul:** "Why? There are 30,000 tickets a day."
>
> **Suresh:** "I only need one."

It takes a while until the answer comes. He's sitting in his sister's kitchen. At noon, she'll tie the thread, and he has nothing to give her. He's known it since nine o'clock last night. But he looks after the list of all the lost things, and he's lost one himself. He didn't want to say it.

> **Rahul:** "Twenty-two."
>
> **Suresh:** "And what's in it?"
>
> **Rahul:** "An alarm clock."

Suresh calls Udaipur. Yes, there's a green parcel. It rang at three o'clock at night. The man there put a cushion on it.

At seven, a bus leaves Udaipur. At noon, it's in Ajmer.

## Give the program a clock that you can set

In the evening, Nisha repairs the day. The program must ask for the date in India, no matter where its computer stands. And there's a second problem: how do you test something that only goes wrong at night? You don't wait for the night. You give the function a moment:

```python
%%writefile clock.py
"""Which day does the night work for?"""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

INDIA = ZoneInfo("Asia/Kolkata")

def yesterday(now=None):
    now = now or datetime.now(INDIA)
    return now.astimezone(INDIA).date() - timedelta(days=1)
```

```text
Writing clock.py
```

Without an argument, `yesterday()` looks at the real clock. In a test, you hand it any moment that you like. The tests from [Ch 9 · Nearly nothing](#py-tests) now show both hours, the evening and the night:

```python
%%writefile test_clock.py
from datetime import date, datetime, timezone

import pytest

from clock import yesterday

@pytest.mark.parametrize("hour, minute, right", [
    (15, 15, date(2026, 8, 26)),    # 20:45 in India, still Thursday
    (18, 29, date(2026, 8, 26)),    # one minute before midnight in India
    (18, 30, date(2026, 8, 27)),    # midnight in India, now it's Friday
    (21, 30, date(2026, 8, 27)),    # 03:00 in India, the job starts
])
def test_the_day_is_the_one_in_india(hour, minute, right):
    assert yesterday(datetime(2026, 8, 27, hour, minute, tzinfo=timezone.utc)) == right
```

```text
Writing test_clock.py
```

```python
!pytest -q test_clock.py
```

```text
....                                                                     [100%]
4 passed in 0.02s
```

In `night.py`, only one line changes: `default=yesterday()` instead of `date.today() - timedelta(days=1)`. (On Windows and in a small container, Python may not have a list of the time zones. `uv add tzdata` brings it along.)

Changing the file on her laptop isn't enough. In Azure, there's still the old box. So she builds a new one with the number 2, and tells the job to take it:

```bash
az acr build --registry <your-registry> --image night:2 .
az containerapp job update --name khoya-night --resource-group khoya \
  --image <your-registry>.azurecr.io/night:2
```

The second command is easy to forget. Without it, the job goes on with number 1, night after night.

Two more things go in. The date stands on top of each list now, in large letters. Suresh would have seen it at once. And the log says for which day it worked. It already did that, but nobody had read it. A line that nobody reads doesn't help anybody.

## Gopal calls everybody twice

Saturday, half past six in the morning. The day on the list is right. Gopal helps with the village buses, because he knows all the tea stalls. He's been on the telephone since six, and he's in a bad mood.

> **Gopal:** "At the Neem Tree, they asked me if I'm well."
>
> **Suresh:** "Why?"
>
> **Gopal:** "Because I called twice, about the same umbrella. And at the Banyan, too."

What happened? In the history of the job, the night is green. But in the log, there are two tries. In the first one, the connection to the file share broke when the program had written 19 rooms. The exit code wasn't 0, so Azure did what Nisha had told it to do: it started the program again. The second try worked. You can play that here:

```python
from night import write_list
from tools import read_day, where_to_ask

found = where_to_ask(*read_day("2026-08-28"))
rooms = sorted(found["room"].unique())
target = Path("lists/2026-08-28.csv")

write_list(found[found["room"].isin(rooms[:19])], target)    # first try, it breaks after 19 rooms
write_list(found, target)                                    # second try, from the beginning

table = pd.read_csv(target)
print(len(found), "things,", len(table), "rows in the list,", table.duplicated().sum(), "of them twice")
```

```text
284 things, 429 rows in the list, 145 of them twice
```

(The star in front of `read_day` hands over both tables, one after the other.)

The retry was right. The connection was back after a minute, and without a second try, there would've been no list. But the program wasn't made for it. `mode="a"` always adds, and it never asks what's there already.

> **Rahul:** "Then switch the retry off."
>
> **Nisha:** "No. Then a broken connection of one minute costs us the whole morning."

But she does one more thing. From now on, Azure looks into the log, and when it finds an error there, Suresh gets a mail. That's called an **alert**.

## The same result, however often it runs

A program is **idempotent** when a second run changes nothing. You know such things. When you press the button for the lift twice, the lift still comes once. A button in a shop that says "Order now" is different.

There's a simple way to do it for files: each day has exactly one file, and the program always writes it completely new. And it doesn't write into the real file, but into another one beside it. Only when everything is there does it change the name:

```python
%%writefile night.py
"""Write the list for one day. You can run it as often as you like."""
import argparse
import logging
from datetime import date

from clock import yesterday
from tools import HERE, read_day, where_to_ask

def write_list(found, target):
    beside = target.with_suffix(".part")
    found.sort_values(["room", "number"]).to_csv(beside, index=False)
    beside.replace(target)

def main():
    parser = argparse.ArgumentParser(description="Write the list for one day.")
    parser.add_argument("--day", type=date.fromisoformat, default=yesterday())
    day = parser.parse_args().day
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    things, tickets = read_day(day)
    found = where_to_ask(things, tickets)
    write_list(found, HERE / "lists" / f"{day}.csv")
    logging.info(f"{day}: {len(things)} things in, {len(found)} things out")

if __name__ == "__main__":
    main()
```

```text
Overwriting night.py
```

- `with_suffix(".part")` makes `2026-08-28.part` out of `2026-08-28.csv`.
- `replace` gives the finished file the real name. If there's an old file with this name, it's gone in the same step.

```mermaid
flowchart LR
  A["All rooms, in memory"] --> B["The .part file"]
  B -->|"new name"| C["The list of the day"]
  C --> D["38 rooms read it"]
```

So there's never half a list. If the program breaks in the middle, there's a `.part` file lying around, and nobody looks at it. The rooms see the old list or the new one, and nothing in between.

```python
!python night.py --day 2026-08-28
!python night.py --day 2026-08-28

print(len(pd.read_csv("lists/2026-08-28.csv")), "rows in the list")
```

```text
INFO 2026-08-28: 284 things in, 284 things out
INFO 2026-08-28: 284 things in, 284 things out
284 rows in the list
```

This is box number 3, and the job gets it in the same way as number 2.

In a database, it's the same idea: in one transaction, delete the rows of this day, then write them new. Or use `MERGE`, which changes a row that's there already and adds only the new ones.

## No message, no list

Sunday, 30 August, six o'clock. On Sundays, Suresh only comes in for an hour. The screen is empty. He looks for a message among his mails, and there's none.

> **Suresh:** "No list. But no message either. So nothing went wrong."

He says it to the night watchman, who's just finishing his work. Each night, the watchman walks around the yard, and at every full hour, he hits the ground three times with his stick. The people in the houses behind the yard have heard it for so long that they don't wake up any more.

> **Watchman:** "Once, in my first year, I fell asleep. On the bench there. At half past three, twenty people were standing in the yard, in slippers."
>
> **Suresh:** "What had they heard?"
>
> **Watchman:** "Nothing. That's why they woke up."

Suresh looks at his mails again. Then he calls Nisha.

A program that breaks can shout. It has an exit code and a log, and Azure can send a message. But a program that never started says nothing at all. "No message" can mean two things: everything's fine, or nobody was there. From the outside, they look the same.

In Azure, `az containerapp job execution list` shows the last runs of a job. For this night, there's none, not even a broken one. Now Nisha looks at a whole week, and not only at two days:

```python
show("30 21 * * 1-5", thursday, 7)
```

```text
Thu 27 Aug 21:30 UTC   Fri 28 Aug 03:00 in India
Fri 28 Aug 21:30 UTC   Sat 29 Aug 03:00 in India
Mon 31 Aug 21:30 UTC   Tue 01 Sep 03:00 in India
Tue 01 Sep 21:30 UTC   Wed 02 Sep 03:00 in India
Wed 02 Sep 21:30 UTC   Thu 03 Sep 03:00 in India
```

On the right, look for Sunday 30 August and Monday 31 August. They aren't there. `1-5` is Monday to Friday. For a report in an office, that's perfect. But people also lose things on a Saturday.

Rahul hadn't made a mistake. He'd given her a line that was right for his work. And she'd checked the next two starts, Thursday and Friday. The third one would've told her.

```bash
az containerapp job update --name khoya-night --resource-group khoya \
  --cron-expression "30 21 * * *"
```

## Somebody who notices the silence

The line is right now. But there are other ways to be silent. Somebody switches the job off for a test and forgets it. In Fabric, a schedule ends when the person behind it hasn't signed in for 90 days. And after about ten failures one after the other, Fabric switches it off, until somebody switches it on again. The next reason will be one that nobody has thought of.

So don't ask: did the job send an error? Ask for the thing that you want to have: **is yesterday's list there?**

```python
%%writefile look.py
"""Is the list there, and is it complete?"""
import argparse
import sys
from datetime import date

import pandas as pd

from clock import yesterday
from tools import HERE, read_day

def look(day):
    target = HERE / "lists" / f"{day}.csv"
    if not target.exists():
        newest = max((file.stem for file in target.parent.glob("*.csv")), default="none")
        return f"NO LIST for {day}. The newest one is: {newest}"
    things, _ = read_day(day)
    rows = len(pd.read_csv(target))
    if rows != len(things):
        return f"The list for {day} has {rows} rows, but there are {len(things)} things."
    return ""

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Is the list there?")
    parser.add_argument("--day", type=date.fromisoformat, default=yesterday())
    trouble = look(parser.parse_args().day)
    print(trouble or "The list is there, and it's complete.")
    sys.exit(1 if trouble else 0)
```

```text
Writing look.py
```

```python
!python look.py --day 2026-08-28
!python look.py --day 2026-08-29
print("exit code", _exit_code)
```

```text
The list is there, and it's complete.
NO LIST for 2026-08-29. The newest one is: 2026-08-28
exit code 1
```

And where does this program run? Not in the same job. A watchman who's asleep can't report that he's asleep. It also needs its own clock and its own account. If they share them, one fault stops both.

> **Suresh:** "Then take my computer. I switch it on every morning at six."

That's really a good place. It's a different computer, it has a different clock, and there's a person sitting in front of it. When it starts, `look.py` starts, too. If the list is there, there's a small green line. If not, the screen turns red, and there's a telephone number on it. And when Suresh is ill? The same program starts in all 38 rooms, on 38 computers. One of them is always on.

```mermaid
flowchart LR
  A["Schedule, 03:00"] --> B["night.py in Azure"]
  B --> C["The list of the day"]
  D["Suresh's computer, 06:00"] --> E["look.py"]
  E -->|"is it there?"| C
  E --> F["One person gets a call"]
```

Follow the two arrows to the list. One program writes it, and the other one only looks. They start in two places. But they share `clock.py`. That's why it has tests: if it's wrong, both are wrong together.

> **Why not simply an alert in Azure?** For "the job has failed", yes, and you should have that one, too. The log goes to Azure Monitor, and a rule can send a message when it finds a line with an error. But Microsoft itself writes that such log alerts work best when they look for something that's there, and not for something that's missing. For that, it recommends another kind, the *metric alert*. But that one only sees numbers about the job, too, and not your list.

Now the missing day. Nobody should have to think about which days are missing. The program can find out itself:

```python
wanted = [f"{day:%Y-%m-%d}" for day in pd.date_range("2026-08-26", "2026-08-29")]
there = {file.stem for file in Path("lists").glob("*.csv")}
missing = [day for day in wanted if day not in there]
print("missing:", missing)
```

```text
missing: ['2026-08-29']
```

```python
!python night.py --day 2026-08-29
!python look.py --day 2026-08-29
```

```text
INFO 2026-08-29: 262 things in, 262 things out
The list is there, and it's complete.
```

This is called a **backfill**. Here, it's only one day. After a holiday, it would be a loop over `missing`. It's only this easy because the program takes a day and can run as often as you like. Without the two repairs from Friday and Saturday, Sunday would be hard work.

Nisha does this on her laptop. You can also start the job in Azure once with another day, but then you have to hand over its whole description as a YAML file.

And who gets the message? One person, with a name, and each week it's another one. When a message goes to everybody, each of them thinks that somebody else is looking after it.

## Which place starts your program?

In Azure, there are four usual places for a Python program that runs each night:

| | Fabric Python notebook | Databricks job | Container Apps job | Timer in Azure Functions |
|---|---|---|---|---|
| What it starts | A notebook on one computer, 2 cores and 16 GB to begin with, up to 64 cores | A notebook or a program, also with Spark on many computers | Any program in a container, up to 4 cores and 8 GB in the normal plan | A function in an app, with up to 4 GB in the Flex plan |
| The clock | You choose days, times and a time zone in a form | A form, or another kind of cron (Quartz: seconds first, and Sunday is 1). You choose the time zone | Cron with five fields, always UTC | Cron with six fields, the first one is seconds. UTC, and with Linux in the Flex plan, you can't change that |
| Who it works as | The person who made the schedule or changed it last | The person who made the job. Better: an account for programs, a *service principal* | The managed identity of the job | The managed identity of the app |
| When it fails | A mail to the people you choose | Retries, a mail or a message in Teams, also when it takes too long | It tries again as often as you say. You build the message yourself, with an alert on the log | By itself, it waits for the next night. You can add a rule in the code that tries again |
| Take it when | The data is in Fabric already, and a notebook does the work | The work needs Spark, or it has many steps that wait for each other | You have a program with tests, and it should run anywhere | The work is short, and you have a Functions app already |

The fact that decides: **what do you have in your hands?** Is it a notebook whose data already lies in Fabric? Then leave it there. Is it work that one computer can't do in time? Then it's Databricks, or a Spark notebook in Fabric. Is it a program with a lock file and tests? Then put it into a container.

That's why Khoya Paya will soon have two. The small list stays in its container. The routes of the 500 buses come in September. One day has 35 million rows, and one strong computer could still do that. But the work needs all the days, nearly thirteen billion rows in a year, and they already lie on the cluster. So it becomes a Databricks job. The work goes to the data.

All four have three things in common. They don't know which day you mean. (Databricks can at least tell your program when it was started, and it has a button for a backfill.) Your program may run twice. And none of them tells you by itself that it was never asked. Those three stay your work, no matter which one you take.

One more thing for all of them: don't let the job run under the name of a person. People go on holiday, and they change their work. If you can't avoid it, as with a schedule in Fabric, write down whose name it is, and think of it when this person leaves. And think about who may start the job: whoever can start it with other settings can also use what its identity may open.

## Nobody at three

It's the night from Sunday to Monday, 31 August. Suresh can't sleep. At ten to three, he sits down in the yard beside the watchman. At three, the watchman gets up and hits the ground with his stick, three times. Then they wait.

Nothing happens. No light goes on. Nobody gets up. Behind the houses, a dog turns over.

> **Suresh:** "Was that it?"
>
> **Watchman:** "What did you expect?"

At six, he switches on his computer. The small line is green. But his own list is empty. There's nothing on it at all.

> **Suresh:** "It's broken."
>
> **Nisha:** "Read the first line."

On Saturday evening, she'd added one more thing. A list with no rows and a list that's missing look the same on a screen. So each room gets a line that says what the program has seen:

```python
!python night.py --day 2026-08-30

def first_line(day, name):
    table = pd.read_csv(f"lists/{day}.csv")
    rooms = pd.read_csv("rooms.csv")["room"]
    count = table["room"].value_counts().reindex(rooms, fill_value=0)
    return f"{name}, {day}: {count[name]} new things. {len(count)} rooms, {count.sum()} things."

print(first_line("2026-08-30", "Kota"))
print(first_line("2026-08-30", "Jaipur"))
```

```text
INFO 2026-08-30: 198 things in, 198 things out
Kota, 2026-08-30: 2 new things. 38 rooms, 198 things.
Jaipur, 2026-08-30: 0 new things. 38 rooms, 198 things.
```

`reindex` puts all 38 rooms into the count, and a room without a thing gets a 0. An empty list is an answer. A missing one isn't.

> **Suresh:** "Nobody's lost anything? In all of Jaipur?"
>
> **Nisha:** "Not on Sunday."

He reads the line three times. Then he turns the sign on the door to *Back soon* and goes out for a tea. He's never done that at six in the morning.

Rahul is already standing at the stall. Around his wrist, there's a red thread.

> **Suresh:** "And? What did she say?"
>
> **Rahul:** "She said: You're giving me your old alarm clock?"
>
> **Suresh:** "And you?"
>
> **Rahul:** "I said: I don't need it any more."

The watchman is drinking his last tea before he goes home. He's been thinking about something all night.

> **Watchman:** "So there are two of us now who are awake at three. The new one, does he take sugar?"

## Production checklist: before you let it run alone

- [ ] I've seen the next seven starts on a calendar, in my own time, and not only the next one.
- [ ] I know in which time zone the schedule is read, and in which one the program thinks. I've also thought of summer time.
- [ ] The day comes in as an argument. Without it, the program takes the day of the place where the people live.
- [ ] After a change, the job in Azure really uses the new box.
- [ ] I've run it twice for the same day, and the result was the same.
- [ ] It writes beside the real file, and changes the name only at the end.
- [ ] It has a time limit, and it tries again at least once.
- [ ] When something goes wrong, the exit code isn't 0.
- [ ] Another program, in another place, asks if the result is there.
- [ ] An empty result looks different from a missing one.
- [ ] It works under its own identity, not under the name of a person, and there's no password in the code.
- [ ] One person with a name gets the message, and knows what to do then.

## Interview corner

**1. A nightly job is green, but the numbers are one day old. Where do you look?**

<details>
<summary>Show answer</summary>

First I look for which day the program has worked, in the log or in the name of the file. Then I compare the clocks: in which time zone does the schedule start the job, and which date does the program get from its computer? Most cloud computers run in UTC. For a job shortly after local midnight, the UTC date is still the day before. I'd take the date in the business time zone, make the day an argument, and test it with fixed moments around midnight. Then I'd run the right day again.

</details>

**2. What does idempotent mean, and how do you get there?**

<details>
<summary>Show answer</summary>

A second run with the same input leaves the same result as the first one. That matters because platforms start jobs again after an error, and people do it, too. For files, I write one file for each day, always complete, beside the old one, and then I swap the name. For tables, I replace the rows of the day in one transaction, or I use MERGE with a key. What I avoid is adding rows without looking.

</details>

**3. How do you find out that a job didn't run at all?**

<details>
<summary>Show answer</summary>

Not from the job, because it can't speak. I check the result from outside: is there data for yesterday, and is it complete? This check runs in another place and with another clock, so that both don't fail together. It has a fixed hour by which the data must be there, and one person gets the message. An alert for failed runs is good, too, but it only sees runs that have started.

</details>

**4. Fabric notebook, Databricks job, or container: how do you decide?**

<details>
<summary>Show answer</summary>

I look at what's there. If the data lies in Fabric and a notebook does the work, I schedule the notebook. If the work needs Spark, or it has many steps, I take a Databricks job or a Spark notebook. If it's a tested program for one computer, I pack it into a container and use a Container Apps job. After that, I look at the details that hurt later: whose identity runs it, which time zone the schedule uses, how it tries again, and how I get to know about a failure.

</details>

## Check your understanding

**1. A Container Apps job should start at six in the morning in India. What are the first two fields of the cron line?**

<details>
<summary>Show answer</summary>

`30 0`. India is five and a half hours ahead of UTC, so 06:00 in India is 00:30 UTC. Here, the date is the same on both clocks, and `date.today()` wouldn't do any harm. But that's only luck.

</details>

**2. The job starts at three, needs forty minutes, and the time limit is thirty. With one retry, what happens each night?**

<details>
<summary>Show answer</summary>

The platform stops it after thirty minutes, and there's never a list. There's no second try, either: when the time limit is over, a Container Apps job doesn't try again. In another place, the second try would hit the same limit. A retry is good against trouble that goes away by itself, like a broken connection. It doesn't help against something that's always the same.

</details>

**3. Why isn't it enough when the job itself sends a message "Everything's fine" each morning?**

<details>
<summary>Show answer</summary>

It's better than nothing, because then its silence means something. But a person has to notice that the message is missing, and after three weeks, nobody does. Let a program wait for it. And "fine" should mean that the list is there and complete, and not only that the program has reached its last line.

</details>

**4. You add things to a table with `INSERT`, and the job ran twice. How do you repair the table, and how do you repair the job?**

<details>
<summary>Show answer</summary>

The table: delete the rows of this day, and run the day once more. For that, each row must know which day it belongs to. The job: do both steps in one transaction, first delete the day, then insert it. Then it doesn't matter how often it runs.

</details>

## Key takeaways

- The parcel came to Ajmer at noon. The list was wrong for one morning because two clocks had two dates.
- A schedule and a program each have a clock. Look at both, and at the weekday, too.
- Give the program the day. Then you can repeat, test and catch up.
- Somebody will run it twice. Write one file for each day, complete, and swap the name at the end.
- No message can mean that nobody was there. Ask from outside if the result is there.
- An empty result is an answer. Say so, so that nobody takes it for a missing one.
- Choose the place by what you have: a notebook in Fabric, work for Spark, or a program with tests.

## Sources

- [Azure Container Apps · Jobs](https://learn.microsoft.com/azure/container-apps/jobs)
- [Azure CLI · az containerapp job](https://learn.microsoft.com/cli/azure/containerapp/job)
- [Microsoft Fabric · Use Python experience on notebooks](https://learn.microsoft.com/fabric/data-engineering/using-python-experience-on-notebook)
- [Microsoft Fabric · Job scheduler](https://learn.microsoft.com/fabric/fundamentals/job-scheduler)
- [Azure Databricks · Lakeflow Jobs](https://learn.microsoft.com/azure/databricks/jobs/)
- [Azure Container Apps · Storage mounts](https://learn.microsoft.com/azure/container-apps/storage-mounts)
- [Azure Functions · Timer trigger](https://learn.microsoft.com/azure/azure-functions/functions-bindings-timer)
- [Azure Functions · Error handling and retries](https://learn.microsoft.com/azure/azure-functions/functions-bindings-error-pages)
- [Azure Monitor · Types of alerts](https://learn.microsoft.com/azure/azure-monitor/alerts/alerts-types)
- [uv · Using uv in Docker](https://docs.astral.sh/uv/guides/integration/docker/)
- [Python · datetime](https://docs.python.org/3/library/datetime.html)

## Next steps

- Do it yourself, here in the browser: [Bread for the wrong morning](#labs/lab-py-night). It takes 25 minutes.
- More about time zones and days: [Ch 5 · A suit from the seventh of March](#py-dates).
- When many jobs wait for each other: [Azure Data Factory](#de-adf-orchestration).
- Before this page: [Ch 11 · The last of two hundred](#py-spark).

Do you want to go on with this page on your own computer? Then you need its files. These lines make them:

<details><summary>How the files on this page are made</summary>

The page has run these lines for you before each block. They invent five days with tickets and things. The numbers come from a random generator with a fixed start, so they're the same each time.

```python
# files
from importlib.util import find_spec
from pathlib import Path
import numpy as np
import pandas as pd
import tzdata

rng = np.random.default_rng(300)
TOWNS = np.array("""Ajmer,Alwar,Anupgarh,Banswara,Baran,Barmer,Beawar,Bharatpur,Bhilwara,Bikaner,Bundi,Chittorgarh,Churu,Dausa,Dholpur,Dungarpur,Hanumangarh,Jaipur,Jaisalmer,
Jalore,Jhalawar,Jhunjhunu,Jodhpur,Karauli,Kota,Merta,Mount Abu,Nagaur,Nathdwara,Pali,Pushkar,Rajsamand,Sawai Madhopur,Sikar,Sirohi,Sri Ganganagar,Tonk,Udaipur""".replace("\n", "").split(","))
WHAT = ["umbrella", "bag", "bottle", "cap", "book", "keys", "scarf", "lunch box", "glasses", "toy"]
COLOUR = ["black", "blue", "green", "red", "brown", "white", "yellow"]
STOPS = ["Bridge", "Brick Works", "Banyan", "Mill", "Market", "Pond", "Two Rocks", "Temple", "School", "Old Well", "Neem Tree"]
JAIPUR = [t for t in range(38) if TOWNS[t] != "Jaipur"]

stops = pd.DataFrame({"line": [f"V{i}" for i in range(1, 121)], "likely": rng.choice(STOPS, 120)})
stops.loc[stops["line"] == "V12", "likely"] = "Temple"
stops.to_csv("stops.csv", index=False)
pd.DataFrame({"room": TOWNS}).to_csv("rooms.csv", index=False)
Path("lists").mkdir()

for n, (day, many) in enumerate({"2026-08-26": 231, "2026-08-27": 246, "2026-08-28": 284, "2026-08-29": 262, "2026-08-30": 198}.items()):
    folder = Path("in") / day
    folder.mkdir(parents=True)
    trip, seat = [a.ravel() for a in np.meshgrid(np.arange(1, 461), np.arange(1, 53), indexing="ij")]
    sold = rng.random(len(trip)) < 0.84
    trip, seat = trip[sold], seat[sold]
    line, end = rng.integers(1, 91, 461), rng.integers(0, 38, 461)
    got = np.where(rng.random(len(trip)) < 0.6, end[trip], rng.integers(0, 38, len(trip)))
    machine = pd.DataFrame({"line": line[trip].astype(str), "trip": trip, "seat": seat, "price": 40 + rng.integers(1, 60, len(trip)) * 10, "got_out": TOWNS[got]})
    paper = pd.DataFrame({"line": np.char.add("V", rng.integers(1, 121, 10_000).astype(str)), "trip": 0, "seat": 0, "price": rng.choice([5, 10, 15, 20, 25], 10_000), "got_out": None})
    if day == "2026-08-27":        # one seat on the evening bus to Udaipur
        mine = (machine["trip"] == 431) & (machine["seat"] != 22)
        machine = pd.concat([machine[(machine["trip"] != 431) | mine], pd.DataFrame({"line": ["27"], "trip": [431], "seat": [22], "price": [180], "got_out": ["Ajmer"]})])
        machine.loc[machine["trip"] == 431, "line"] = "27"
    seats = machine[machine["trip"] != 431].sample(many * 2 // 3, random_state=n)
    one = pd.DataFrame({"room": TOWNS[end[seats["trip"]]], "line": seats["line"].to_numpy(), "trip": seats["trip"].to_numpy(), "seat": seats["seat"].to_numpy()})
    v = rng.integers(1, 121, many - len(one))
    two = pd.DataFrame({"room": TOWNS[(v - 1) * 7 % 38], "line": np.char.add("V", v.astype(str)), "trip": 0, "seat": 0})
    things = pd.concat([one, two], ignore_index=True)
    things["what"], things["colour"] = rng.choice(WHAT, many), rng.choice(COLOUR, many)
    if day == "2026-08-26":
        things.loc[0, ["room", "line", "what", "colour"]] = ["Jaipur", "14", "slippers", "yellow"]
        machine.loc[(machine["trip"] == things.loc[0, "trip"]) & (machine["seat"] == things.loc[0, "seat"]), "got_out"] = "Ajmer"
    if day == "2026-08-27":
        things.loc[0] = ["Udaipur", "27", 431, 22, "parcel", "green"]
    if day == "2026-08-30":
        away = things["room"] == "Jaipur"
        things.loc[away, "room"] = TOWNS[rng.choice(JAIPUR, away.sum())]
    things.insert(1, "number", 21_600 + n * 40 + things.groupby("room").cumcount())
    things[["room", "number", "what", "colour", "line", "trip", "seat"]].to_csv(folder / "things.csv", index=False)
    if find_spec("pyarrow"):
        pd.concat([machine, paper], ignore_index=True).to_parquet(folder / "tickets.parquet", index=False)
```

</details>
