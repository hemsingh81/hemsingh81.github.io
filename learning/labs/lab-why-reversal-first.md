---
title: The money came back before it was paid
kind: sql
topic: Data
level: Hard
minutes: 30
read: why-scenarios
summary: A reversal arrives before its payment. Let it wait, and count both in every order and after a second delivery.
---

## Story

Lata pays 640 rupees for rice and oil, and cancels one minute later. So the shop sends two messages: a payment of +640 and a reversal of -640. A reversal is a new entry with a minus that takes a payment back.

Two workers read the queue, and one of them is slow. So the reversal arrives first. Ashok from finance has a clear rule: "A reversal without a payment must not change my total." The function follows this rule. But in the evening the total is 640 too high. The queue had even sent the reversal a second time, and that didn't help.

## Your task

Repair `take_message(p_event_id, p_payment_id, p_kind, p_amount)`. The kind is `payment` or `reversal`, and a reversal has a negative amount.

1. A payment changes `day_total` at once.
2. A reversal without its payment is saved, but `counted` stays false and the total doesn't change.
3. When the payment comes, it counts, and all waiting reversals of this payment count too.
4. Each `event_id` counts once, also when the message comes again. `counted` is true exactly for the entries that are in the total.

## Setup

```sql
create table payment_entry (
  event_id   text primary key,
  payment_id int  not null,               -- a reversal has the number of its payment
  kind       text not null check (kind in ('payment', 'reversal')),
  amount     int  not null,               -- negative for a reversal
  counted    boolean not null default false
);
create table day_total (amount int not null);   -- always one row
insert into day_total values (0);
```

## Starter

```sql
create function take_message(p_event_id text, p_payment_id int, p_kind text, p_amount int)
returns void language plpgsql as $$
begin
  -- Messages of the same payment go one after the other. Keep this line.
  perform pg_advisory_xact_lock(p_payment_id);

  insert into payment_entry (event_id, payment_id, kind, amount)
  values (p_event_id, p_payment_id, p_kind, p_amount)
  on conflict (event_id) do nothing;
  if not found then
    return;                               -- this message came before
  end if;

  -- Work here
  if p_kind = 'reversal' and not exists (
       select 1 from payment_entry
       where payment_id = p_payment_id and kind = 'payment') then
    return;                               -- there is no payment yet
  end if;

  update payment_entry set counted = true where event_id = p_event_id;
  update day_total set amount = amount + p_amount;
end $$;

select take_message('e2', 88, 'reversal', -640);
select take_message('e1', 88, 'payment', 640);
select take_message('e2', 88, 'reversal', -640);   -- the queue sends it again

select e.*, t.amount as day_total from payment_entry e, day_total t order by e.event_id;
```

## Check

```js
const messages = {
  pay:    "'e1', 88, 'payment', 640",
  back:   "'e2', 88, 'reversal', -640",
  part1:  "'e3', 90, 'reversal', -200",     // payment 90 is taken back in two parts
  part2:  "'e4', 90, 'reversal', -300",
  pay90:  "'e5', 90, 'payment', 500",
  other:  "'e6', 91, 'payment', 1000",
};
const start = () => fails("truncate payment_entry; delete from day_total; insert into day_total values (0)");
const send = async (...names) => {
  for (const n of names) {
    const problem = await fails(`select take_message(${messages[n]})`);
    ok(problem === "", `take_message(${messages[n]}) stopped with an error: ${problem}`);
  }
};
const total = async () => Number((await q("select amount from day_total"))[0].amount);
const waiting = async () => (await q("select event_id from payment_entry where not counted order by event_id")).map((r) => r.event_id);

test("In the normal order, the payment counts and then goes back", async () => {
  await start();
  await send("pay");
  equal(await total(), 640, "The total after the payment is wrong.");
  await send("back");
  equal([await total(), await waiting()], [0, []], "The total and the waiting messages after the reversal are wrong.");
});

test("A reversal without its payment waits and changes nothing", async () => {
  await start();
  await send("other", "back");
  equal(await total(), 1000, "Only payment 91 may be in the total.");
  equal(await waiting(), ["e2"], "These messages are saved, but not counted.");
});

test("When the payment comes, the waiting reversal counts too", async () => {
  await start();
  await send("back", "pay");
  equal([await total(), await waiting()], [0, []], "The reversal came first, then the payment. The total and the waiting messages are wrong.");
});

test("A second delivery changes nothing, in every order", async () => {
  for (const order of [["pay", "back"], ["back", "pay"]]) {
    await start();
    await send(...order, ...order, "back", "pay");
    equal([await total(), await waiting()], [0, []], `The messages came in the order ${order.join(", ")}, and then again. The total and the waiting messages are wrong.`);
  }
  await start();
  await send("back", "back", "pay");
  equal(await total(), 0, "The reversal came twice before its payment. The total is wrong.");
});

test("Two reversals for one payment both count", async () => {
  for (const order of [["part1", "part2", "pay90"], ["part1", "pay90", "part2"], ["pay90", "part2", "part1"]]) {
    await start();
    await send(...order, ...order);
    equal([await total(), await waiting()], [0, []], `500 rupees went back in two parts. The order was ${order.join(", ")}. The total and the waiting messages are wrong.`);
  }
});

test("A payment wakes up only its own reversals", async () => {
  await start();
  await send("back", "part1", "other", "pay90");
  equal(await total(), 1300, "1000 + 500 - 200 is right. Payment 88 hasn't come yet.");
  equal(await waiting(), ["e2"], "Only the reversal of payment 88 still waits. These messages wait:");
});
```

## Hint 1

Look at the reversal that came first. It is saved with `counted = false`. Which line of the function would ever look at this row again?

## Hint 2

Don't ask "What do I do with this message?" Ask a bigger question after each insert: "Which entries of this payment may count now, and aren't counted yet?" The answer can be no row, one row or several rows.

## Hint 3

Use one `update payment_entry set counted = true where payment_id = p_payment_id and not counted and (kind = 'payment' or exists ( ... the payment ... )) returning amount`. Put it into `with now_counted as ( ... )` and add `coalesce(sum(amount), 0)` to the total. Now you don't need the two early `return` lines.

## Solution

```sql
create function take_message(p_event_id text, p_payment_id int, p_kind text, p_amount int)
returns void language plpgsql as $$
begin
  -- Messages of the same payment go one after the other.
  perform pg_advisory_xact_lock(p_payment_id);

  insert into payment_entry (event_id, payment_id, kind, amount)
  values (p_event_id, p_payment_id, p_kind, p_amount)
  on conflict (event_id) do nothing;

  -- Count everything of this payment that is allowed now and isn't counted yet.
  with now_counted as (
    update payment_entry e
    set counted = true
    where e.payment_id = p_payment_id
      and not e.counted
      and (e.kind = 'payment' or exists (
            select 1 from payment_entry p
            where p.payment_id = p_payment_id and p.kind = 'payment'))
    returning e.amount
  )
  update day_total
  set amount = amount + (select coalesce(sum(n.amount), 0) from now_counted n);
end $$;

select take_message('e2', 88, 'reversal', -640);
select take_message('e1', 88, 'payment', 640);
select take_message('e2', 88, 'reversal', -640);   -- the queue sends it again

select e.*, t.amount as day_total from payment_entry e, day_total t order by e.event_id;
```

## Why it works

The function doesn't care which message woke it up. It only looks at the state: what may count now, and what is already counted? So every order gives the same end, and a repeat finds nothing to do.

The lock is important. Without it, the payment and the reversal can run in the same second. Neither sees the other, because both aren't saved yet. The payment counts itself, the reversal decides to wait, and nobody wakes it up. In SQL Server, `sp_getapplock` does this job.

If finance only needs the right total at the end, there is a simpler way: add each signed amount at once. The total can then be too low for a moment. Ask finance which rule they need.

## Try next

Add a column `arrived_at` and write a query for reversals that have waited for more than 15 minutes. A person must look at these. Why can't the function find them itself?
