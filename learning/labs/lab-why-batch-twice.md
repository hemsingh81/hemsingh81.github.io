---
title: Fifty payments, counted two times
kind: sql
topic: Data
level: Medium
minutes: 30
read: why-scenarios
summary: A batch of payments comes again, and some batches mix old and new messages. Count each payment once.
---

## Story

In Rahul's shop, a worker takes 50 payment messages in one batch, adds them to the total of the day, and then tells the queue "done". On Friday the worker crashed after it had saved the total, but before it said "done". So the queue sent all 50 again. That is normal for a queue.

The team was ready for this. The function first asks: "Did this batch come before?" If yes, it does nothing. Friday was fine. But on Saturday the total of the bank was higher than the total of the shop. This time the batch was not the same as before: some messages were old, and some were new.

## Your task

Repair `apply_batch(p_batch)`. The messages of a batch are the rows in `message` with this `batch_no`.

1. Each `event_id` goes into `payment_entry` once, and its amount goes into `daily_total` once. It doesn't matter how often the message comes, or in which batch.
2. New messages count, also when old ones are in the same batch.
3. A batch can hold the same message twice.
4. The function returns the number of messages that were new.

## Setup

```sql
create table message (                    -- what the queue has delivered
  batch_no int  not null,
  event_id text not null,                 -- the same payment always has the same event_id
  paid_on  date not null,
  city     text not null,
  amount   int  not null
);
create table payment_entry (              -- the list of facts: one row for each payment
  event_id text primary key,
  paid_on  date not null,
  city     text not null,
  amount   int  not null
);
create table daily_total (                -- the small table that the dashboard reads
  paid_on  date,
  city     text,
  amount   int not null,
  entries  int not null,                  -- number of payments in this total
  primary key (paid_on, city)
);

create view payment as                    -- 90 different payments
select n, 'evt-' || lpad(n::text, 3, '0') as event_id, date '2026-12-18' as paid_on,
       (array['Pune', 'Kochi', 'Delhi'])[1 + n % 3] as city, 100 + n * 10 as amount
from generate_series(1, 90) as n;

insert into message select 1, event_id, paid_on, city, amount from payment where n between 1 and 50;
insert into message select 2, event_id, paid_on, city, amount from payment where n between 1 and 50;   -- all 50 again
insert into message select 3, event_id, paid_on, city, amount from payment where n between 31 and 80;  -- 20 old, 30 new
insert into message select 4, event_id, paid_on, city, amount from payment where n between 81 and 90;
insert into message select 4, event_id, paid_on, city, amount from payment where n = 85;               -- twice in one batch
```

## Starter

```sql
create function apply_batch(p_batch int)
returns int language plpgsql as $$
begin
  -- Work here
  if exists (select 1 from payment_entry e
             join message m on m.event_id = e.event_id
             where m.batch_no = p_batch) then
    return 0;                             -- this batch came before
  end if;

  insert into daily_total (paid_on, city, amount, entries)
  select paid_on, city, sum(amount), count(*)
  from message
  where batch_no = p_batch
  group by paid_on, city
  on conflict (paid_on, city) do update
  set amount  = daily_total.amount  + excluded.amount,
      entries = daily_total.entries + excluded.entries;

  insert into payment_entry (event_id, paid_on, city, amount)
  select distinct event_id, paid_on, city, amount
  from message
  where batch_no = p_batch;

  return (select count(*) from message where batch_no = p_batch);
end $$;

select apply_batch(1) as first_time, apply_batch(2) as again, apply_batch(3) as mixed;
```

## Check

```js
const empty = () => fails("truncate payment_entry, daily_total");
const run = async (batch) => {
  const problem = await fails(`select apply_batch(${batch})`);
  ok(problem === "", `apply_batch(${batch}) stopped with an error: ${problem}`);
};
const total = async () => (await q("select coalesce(sum(amount), 0)::int as amount, coalesce(sum(entries), 0)::int as payments from daily_total"))[0];
const right = async (from, to) => (await q(`select sum(amount)::int as amount, count(*)::int as payments from payment where n between ${from} and ${to}`))[0];

test("The first 50 payments are in the total", async () => {
  await empty();
  await run(1);
  equal(await total(), await right(1, 50), "The total after batch 1 is wrong.");
});

test("The same 50 messages a second time change nothing", async () => {
  await empty();
  await run(1); await run(2); await run(1);
  equal(await total(), await right(1, 50), "Batch 1 came three times. The total is wrong.");
});

test("New payments count, also when old ones are in the batch", async () => {
  await empty();
  await run(1); await run(3);
  equal(await total(), await right(1, 80), "Batch 3 has 20 old and 30 new payments. The total is wrong.");
  await run(2); await run(3);
  equal(await total(), await right(1, 80), "Then both batches came again. The total is wrong.");
});

test("A message that is twice in one batch counts once", async () => {
  await empty();
  await run(4);
  equal(await total(), await right(81, 90), "Batch 4 has 11 messages, but only 10 payments. The total is wrong.");
});

test("The total of each city is the sum of its payments", async () => {
  await empty();
  await run(3); await run(4); await run(1); await run(2);
  equal(await q("select city, amount, entries from daily_total order by city"),
    await q("select city, sum(amount)::int as amount, count(*)::int as entries from payment group by city order by city"),
    "All batches came, in the order 3, 4, 1, 2. The totals of the cities are wrong.");
  equal(Number((await q("select count(*) as n from payment_entry"))[0].n), 90, "Number of rows in payment_entry:");
});

test("The answer is the number of new messages", async () => {
  await empty();
  const n = async (batch) => Number((await q(`select apply_batch(${batch}) as n`))[0].n);
  equal([await n(1), await n(2), await n(3), await n(4), await n(99)], [50, 0, 30, 10, 0], "The batches 1, 2, 3, 4 and 99 (which is empty) returned these numbers.");
});
```

## Hint 1

"Did this batch come before?" is the wrong question. A batch is only a packet, and the queue can pack it in another way the next time. Which thing always stays the same when a message comes again?

## Hint 2

Change the order. First put the messages into `payment_entry`, and let the primary key leave out the ones that are there: `on conflict (event_id) do nothing`. Only the rows that really went in may change the total.

## Hint 3

`insert ... on conflict do nothing returning paid_on, city, amount` gives back only the new rows. Put this insert into `with fresh as ( ... )`. Then build the sums from `fresh`, not from `message`. The number of rows in `fresh` is the answer.

## Solution

```sql
create function apply_batch(p_batch int)
returns int language sql as $$
  with fresh as (                         -- only messages that we have never seen
    insert into payment_entry (event_id, paid_on, city, amount)
    select event_id, paid_on, city, amount
    from message
    where batch_no = p_batch
    on conflict (event_id) do nothing
    returning paid_on, city, amount
  ),
  added as (                              -- the total grows by the new ones, nothing else
    insert into daily_total (paid_on, city, amount, entries)
    select paid_on, city, sum(amount), count(*)
    from fresh
    group by paid_on, city
    on conflict (paid_on, city) do update
    set amount  = daily_total.amount  + excluded.amount,
        entries = daily_total.entries + excluded.entries
  )
  select count(*)::int from fresh;
$$;

select apply_batch(1) as first_time, apply_batch(2) as again, apply_batch(3) as mixed;
```

## Why it works

The unique key works for one message, not for a packet. And the total is built only from the rows that the key let in. So "I have seen this payment" and "it is in the total" are saved together, in one transaction. A crash before the commit leaves nothing behind. A crash after it is only a duplicate.

Two workers can get the same message at the same moment. Then the key makes the second one wait, and it finds the row.

Duplicate detection in Azure Service Bus doesn't help here. It drops a message that was sent twice. Here it was sent once and delivered twice. In SQL Server, `insert ... output inserted ... where not exists` does this. Tell the queue "done" only after the commit.

## Try next

Change the function so that it returns the number of messages it skipped. In a real system, watch this number. What does it tell you when it suddenly jumps from 0 to 5,000?
