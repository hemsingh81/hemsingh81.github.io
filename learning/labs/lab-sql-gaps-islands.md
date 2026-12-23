---
title: Three short breakdowns, or one long one?
kind: sql
topic: Data
level: Hard
minutes: 30
read: db-interview-tier3, sre-kql
summary: Find the longest time a machine was down without a break, from a list of single checks.
---

## Story

A factory of the client James pays a service team for its machines. The contract says: when a machine is down for more than 60 minutes **without a break**, the team pays money back. A sensor checks each machine from time to time and writes "ok" or "not ok". For the press, the report shows a breakdown of 195 minutes. The service team is angry. "The press was down three times, but it worked in between!" Both sides look at the same checks. Rahul sees that the query takes the first and the last bad check of the day and ignores everything between them.

## Your task

1. For each machine that was down, return its **longest** breakdown: `machine`, `down_from`, `down_to` (both as a time) and `minutes`.
2. A breakdown starts at the first bad check. It ends at the next good check of the same machine.
3. When no good check follows, it ends at the last check of this machine.
4. When two breakdowns are equally long, take the earlier one. A machine that was never down doesn't appear.

## Setup

```sql
create table checks (
  id      int generated always as identity primary key,
  machine text      not null,
  at      timestamp not null,
  ok      boolean   not null
);

-- The checks of all machines arrive mixed, and not at regular times.
insert into checks (machine, at, ok)
select machine, timestamp '2026-05-04' + clock::interval, ok
from (values
  ('press', '08:00', true),  ('press', '08:05', false), ('press', '08:10', false), ('press', '08:15', true),
  ('press', '09:00', true),  ('press', '09:05', false), ('press', '09:20', false), ('press', '09:50', false),
  ('press', '10:10', true),  ('press', '11:00', false), ('press', '11:05', false), ('press', '11:10', false),
  ('press', '11:15', false), ('press', '11:20', false), ('press', '11:25', true),
  ('oven',  '08:00', false), ('oven',  '08:05', false), ('oven',  '08:30', true),  ('oven',  '09:00', false),
  ('oven',  '09:30', true),
  ('belt',  '08:00', true),  ('belt',  '09:00', true),  ('belt',  '10:00', true),
  ('robot', '08:00', true),  ('robot', '09:00', false), ('robot', '09:10', true),  ('robot', '10:00', false),
  ('robot', '10:20', false), ('robot', '10:45', false)
) as v (machine, clock, ok)
order by clock, machine;
```

## Starter

```sql
-- Takes the first and the last bad check of the whole day.
select machine,
       min(at)::time as down_from,
       max(at)::time as down_to,
       (extract(epoch from max(at) - min(at)) / 60)::int as minutes
from checks
where not ok
group by machine
order by machine;
```

## Check

```js
// True when the value shows this clock time, as a text or as a date
const two = (n) => String(n).padStart(2, "0");
const isTime = (v, clock) => (v instanceof Date
  ? [`${two(v.getHours())}:${two(v.getMinutes())}`, `${two(v.getUTCHours())}:${two(v.getUTCMinutes())}`].includes(clock)
  : String(v).includes(clock));
const check = (machine, from, to, minutes) => {
  const r = rows.filter((x) => x.machine === machine);
  equal(r.length, 1, `Number of rows for ${machine}.`);
  equal(Number(r[0].minutes), minutes, `Minutes of the longest breakdown of ${machine}.`);
  ok(isTime(r[0].down_from, from) && isTime(r[0].down_to, to), `The times of ${machine} are wrong: ${r[0].down_from} to ${r[0].down_to}. Look at its checks again.`);
};

test("Good checks in between cut the day into several breakdowns", async () => {
  check("press", "09:05", "10:10", 65);
});

test("With two equal breakdowns, the earlier one is shown", async () => {
  check("oven", "08:00", "08:30", 30);
});

test("A machine that is still down counts until its last check", async () => {
  check("robot", "10:00", "10:45", 45);
});

test("A machine that was never down isn't in the list", async () => {
  equal(rows.map((r) => r.machine).sort(), ["oven", "press", "robot"], "The machines in your result are wrong.");
});
```

## Hint 1

You need a group number for each breakdown. Look at the press and count, for each bad check, how many **good** checks came before it. What do you see for the checks at 09:05, 09:20 and 09:50?

## Hint 2

All bad checks of one breakdown have the same number of good checks before them. A window function can count this: `count(*) filter (where ok) over (partition by machine order by at) as good_before`. For the end you also need `lead(at) over (partition by machine order by at) as next_at`.

## Hint 3

Take only the bad checks and group by `machine, good_before`. The start is `min(at)`, the end is `max(coalesce(next_at, at))`. Then keep the longest one for each machine with `distinct on (machine)` and `order by machine, down_to - down_from desc, down_from`.

## Solution

```sql
with numbered as (
  select machine, at, ok,
         -- the same number for all bad checks of one breakdown
         count(*) filter (where ok) over (partition by machine order by at) as good_before,
         lead(at) over (partition by machine order by at) as next_at
  from checks
),
breakdowns as (
  select machine,
         min(at) as down_from,
         max(coalesce(next_at, at)) as down_to    -- the next good check, or the last one
  from numbered
  where not ok
  group by machine, good_before
)
select distinct on (machine)
       machine,
       down_from::time as down_from,
       down_to::time   as down_to,
       (extract(epoch from down_to - down_from) / 60)::int as minutes
from breakdowns
order by machine, breakdowns.down_to - breakdowns.down_from desc, breakdowns.down_from;
```

## Why it works

The breakdowns have no number in the data, so you make one. The count of good checks only grows when the machine works. During a breakdown it stands still, and this makes it a perfect group number. The name of this task is "gaps and islands".

Three details decide if the report is fair. The end is the next good check, not the last bad one. Two bad checks at 08:00 and 08:05 say nothing about 08:20. And the longest breakdown isn't always the one with the most checks.

You need the same pattern for days in a row with a login, for free seats next to each other, and for the time a pod wasn't ready. In Azure Data Explorer, look at `row_window_session`.

## Try next

Show all breakdowns longer than 20 minutes, and add up the minutes for each machine. Which machine is the worst now?
