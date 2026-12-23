---
title: One long visit, counted as three
kind: sql
topic: Data
level: Hard
minutes: 30
read: de-elt-medallion, de-delta-streaming
summary: Cut a long list of clicks into visits, where a new visit begins only after 30 quiet minutes.
---

## Story

Divya, the product manager, wants to know how people use the shop. How many visits are there, and how long are they? The database knows only single clicks. Nisha puts them into boxes of half an hour: 10:00 to 10:30, 10:30 to 11:00, and so on. Each box with a click is one visit. The report says that people come often and leave quickly. The team already plans a shorter start page. Then Divya opens the clicks of one customer, Asha. She was in the shop for a full hour without a pause, but the report shows three visits. The clock on the wall has cut her visit into pieces.

## Your task

1. A new visit begins with the first click of a visitor, or when **more than 30 minutes** have passed since the click before. After exactly 30 minutes, it is still the same visit.
2. Return one row for each visit: `visitor`, `visit_no` (1, 2, 3 ... for each visitor), `started_at`, `minutes` (from the first to the last click) and `clicks`.
3. A visit can be longer than 30 minutes, and it can go over midnight.

## Setup

```sql
create table clicks (
  id      int generated always as identity primary key,
  visitor text      not null,
  at      timestamp not null,
  page    text      not null
);

-- Clicks arrive mixed, and a phone can send one late.
insert into clicks (visitor, at, page) values
  ('Asha', '2026-05-04 10:20', '/'),
  ('Asha', '2026-05-04 10:35', '/lamps/7'),
  ('Lata', '2026-05-04 10:30', '/'),
  ('Asha', '2026-05-04 10:29', '/lamps'),
  ('Asha', '2026-05-04 11:20', '/cart'),        -- exactly 30 minutes after the click at 10:50
  ('Asha', '2026-05-04 10:50', '/lamps/9'),     -- this one came late
  ('Asha', '2026-05-04 12:05', '/orders'),      -- 45 minutes later
  ('Sonu', '2026-05-04 14:00', '/'),
  ('Sonu', '2026-05-04 14:25', '/chairs'),
  ('Sonu', '2026-05-04 14:50', '/chairs/3'),
  ('Sonu', '2026-05-04 15:15', '/cart'),
  ('Babu', '2026-05-04 23:50', '/'),
  ('Babu', '2026-05-05 00:10', '/tables'),      -- after midnight, but the same visit
  ('Babu', '2026-05-05 00:41', '/tables/2');    -- 31 minutes later
```

## Starter

```sql
-- Each half hour of the clock is one box.
with boxed as (
  select visitor, at,
         floor(extract(epoch from at) / 1800) as box
  from clicks
)
select visitor,
       row_number() over (partition by visitor order by box) as visit_no,
       to_char(min(at), 'YYYY-MM-DD HH24:MI') as started_at,
       (extract(epoch from max(at) - min(at)) / 60)::int as minutes,
       count(*) as clicks
from boxed
group by visitor, box
order by visitor, visit_no;
```

## Check

```js
const visits = (name) => rows.filter((r) => r.visitor === name)
  .sort((a, b) => Number(a.visit_no) - Number(b.visit_no))
  .map((r) => `visit ${Number(r.visit_no)}: ${Number(r.minutes)} minutes, ${Number(r.clicks)} clicks`);
const two = (n) => String(n).padStart(2, "0");
// True when the value shows this clock time, as a text or as a date
const isTime = (v, clock) => (v instanceof Date
  ? [`${two(v.getHours())}:${two(v.getMinutes())}`, `${two(v.getUTCHours())}:${two(v.getUTCMinutes())}`].includes(clock)
  : String(v).includes(clock));

test("Exactly 30 quiet minutes don't end a visit, 45 do", async () => {
  equal(visits("Asha"), ["visit 1: 60 minutes, 5 clicks", "visit 2: 0 minutes, 1 clicks"], "The visits of Asha are wrong.");
});

test("A visit can be much longer than 30 minutes", async () => {
  equal(visits("Sonu"), ["visit 1: 75 minutes, 4 clicks"], "The visits of Sonu are wrong.");
});

test("Midnight doesn't cut a visit, but 31 quiet minutes do", async () => {
  equal(visits("Babu"), ["visit 1: 20 minutes, 2 clicks", "visit 2: 0 minutes, 1 clicks"], "The visits of Babu are wrong.");
});

test("One single click is a visit too", async () => {
  equal(visits("Lata"), ["visit 1: 0 minutes, 1 clicks"], "The visits of Lata are wrong.");
});

test("Each visit starts at its first click", async () => {
  const start = (name, no) => rows.find((r) => r.visitor === name && Number(r.visit_no) === no)?.started_at;
  ok(isTime(start("Asha", 1), "10:20") && isTime(start("Asha", 2), "12:05"), `Asha's visits start at the wrong time: ${start("Asha", 1)} and ${start("Asha", 2)}.`);
  ok(isTime(start("Babu", 1), "23:50"), `Babu's first visit starts at the wrong time: ${start("Babu", 1)}.`);
});
```

## Hint 1

The clock on the wall isn't important. Only the distance to the click **before** is. The window function `lag(at) over (partition by visitor order by at)` gives you the time of the click before.

## Hint 2

Mark each click that begins a visit with 1, and all others with 0. The first click has no click before it, so `lag` gives NULL there. Then add up these marks from the first click to the current one. What does this sum look like?

## Hint 3

First step: `case when at - lag(at) over (...) <= interval '30 minutes' then 0 else 1 end as is_new`. NULL goes to `else`, so the first click gets a 1. Second step: `sum(is_new) over (partition by visitor order by at, id) as visit_no`. Last step: `group by visitor, visit_no`. Each step needs its own query in `with`.

## Solution

```sql
with marked as (
  select id, visitor, at,
         -- 1 = this click begins a visit. The first click has no "before" and gets 1 too.
         case when at - lag(at) over (partition by visitor order by at, id)
                   <= interval '30 minutes'
              then 0 else 1 end as is_new
  from clicks
),
numbered as (
  select visitor, at,
         sum(is_new) over (partition by visitor order by at, id) as visit_no
  from marked
)
select visitor,
       visit_no,
       to_char(min(at), 'YYYY-MM-DD HH24:MI') as started_at,
       (extract(epoch from max(at) - min(at)) / 60)::int as minutes,
       count(*) as clicks
from numbered
group by visitor, visit_no
order by visitor, visit_no;
```

## Why it works

Two small steps do the work. `lag` looks one row back and finds the pause. The running sum of the marks then stays the same during a visit and grows by one when a new visit begins.

Boxes of the clock are easy, but they cut visits at places that mean nothing to the visitor.

The 30 minutes are a decision, not a law. Many web analytics tools use this value, but a video page may need more. Write it down, because a new value changes all old reports. Streaming tools have the same idea ready to use: session windows in Azure Stream Analytics, Spark and Flink. There you must also decide how long you wait for clicks that arrive late.

## Try next

Change the pause to 20 minutes, then to 60. How does the number of visits change? Then add the first and the last page of each visit.
