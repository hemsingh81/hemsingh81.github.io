---
title: Three drivers and one list
kind: sql
topic: Data
level: Medium
minutes: 30
read: ds-rows, ds-own-keys
summary: Row security is switched on, but a policy without a name lets everybody read everything. Give each driver their own boxes, and don't forget the program that nobody is thinking of.
---

## Story

Before the festival, a small sweet shop brings boxes to the whole city. Raju, Lata and Sonu drive. They all see the same list, and beside some addresses stands a note: *The key is under the flowerpot.* Yesterday, Sonu read aloud from it at a traffic light, only for fun. Asha from the office didn't laugh. She switched row security on and wrote one policy, quickly, between two telephone calls. Now the list looks exactly as before.

## Your task

The table `areas` says which driver has which part of the city. `boxes` and `signatures` are the data. All `GRANT`s are already right.

1. A driver (role `driver`) sees only the boxes in their own areas. They can change them, for example `delivered`. But they can't move a box into the area of somebody else.
2. Asha has the role `office`. She sees and changes all boxes.
3. The program `message_post` writes to the customers: "Your box comes today." It reads all boxes, and it changes nothing.
4. In `signatures`, a driver sees only the lines that belong to their own boxes. The office reads all of them.

## Setup

```sql
create table areas (area text, driver name, primary key (area, driver));
insert into areas values ('Old City', 'raju'), ('Station', 'raju'), ('Lake', 'lata'), ('Hill', 'sonu');

create table boxes (
  id        int primary key,
  street    text not null,
  area      text not null,
  note      text,
  delivered boolean not null default false
);
insert into boxes values
  (1, 'Mill Lane 4',   'Old City', null, false),
  (2, 'Bell Street 9', 'Old City', 'The key is under the flowerpot', false),
  (3, 'Track Road 1',  'Station',  null, false),
  (4, 'Boat Lane 7',   'Lake',     'Please don''t ring, the baby is asleep', false),
  (5, 'Boat Lane 12',  'Lake',     null, true),
  (6, 'Goat Path 2',   'Hill',     null, false);

create table signatures (box_id int not null references boxes, signed_by text not null);
insert into signatures values (5, 'Usha'), (1, 'Babu'), (6, 'Geeta');

create role driver;
create role office;
create role raju login;
create role lata login;
create role sonu login;
create role asha login;
create role message_post login;
grant driver to raju, lata, sonu;
grant office to asha;

grant select on areas to driver;
grant select, update on boxes to driver, office;
grant select on signatures to driver, office;
grant select on boxes to message_post;
```

## Starter

```sql
alter table boxes enable row level security;

-- Asha's policy from yesterday
create policy boxes_for_all on boxes
  using (true);

-- 1 · the drivers

-- 2 · the office

-- 3 · the program that writes to the customers

-- 4 · the signatures

-- What does Lata see?
set role lata;
select id, street, area, note from boxes order by id;
reset role;
```

## Check

```js
// Runs one question under another name
const as = async (who, sql) => { await q("reset role"); await q(`set role ${who}`); try { return await q(sql); } finally { await q("reset role"); } };
const ids = async (who, table = "boxes", col = "id") => (await as(who, `select ${col} as n from ${table} order by 1`)).map((r) => r.n);
const no = async (who, sql) => { await q("reset role"); await q(`set role ${who}`); try { return await fails(sql); } finally { await q("reset role"); } };

test("Each driver sees only their own boxes", async () => {
  equal([await ids("raju"), await ids("lata"), await ids("sonu")], [[1, 2, 3], [4, 5], [6]], "The numbers of the boxes for Raju, Lata and Sonu aren't right.");
});

test("The rule asks the table areas", async () => {
  await q("reset role");
  let r;
  await q("insert into areas values ('Hill', 'lata')");
  try { r = await ids("lata"); } finally { await q("reset role"); await q("delete from areas where area = 'Hill' and driver = 'lata'"); }
  equal(r, [4, 5, 6], "Lata got a second area, but she doesn't see its box.");
});

test("A driver can say that a box has arrived", async () => {
  await as("lata", "update boxes set delivered = true where id = 4");
  await as("lata", "update boxes set delivered = true where id = 6");
  const r = await q("select id, delivered from boxes where id in (4, 6) order by id");
  equal(r.map((x) => x.delivered), [true, false], "Lata must be able to change box 4, but not box 6.");
});

test("A driver can't move a box to somebody else", async () => {
  ok(await no("raju", "update boxes set area = 'Hill' where id = 3"), "Raju has moved box 3 into Sonu's area.");
  ok(await no("raju", "update boxes set area = 'Hill'"), "Raju has moved all his boxes into Sonu's area, with an update without where.");
});

test("Asha sees and changes all boxes", async () => {
  equal(await ids("asha"), [1, 2, 3, 4, 5, 6], "Asha doesn't see all six boxes.");
  await as("asha", "update boxes set street = 'Goat Path 3' where id = 6");
  equal((await q("select street from boxes where id = 6"))[0].street, "Goat Path 3", "Asha can't change box 6.");
});

test("The program can write to all customers", async () => {
  const over = await q("select rolname from pg_roles where rolbypassrls and rolname in ('raju', 'lata', 'sonu', 'asha', 'message_post')");
  equal(over.map((x) => x.rolname), [], "Somebody walks past all policies with bypassrls. Write a policy instead.");
  equal((await ids("message_post")).length, 6, "The program doesn't see all six boxes. No error, and some customers would hear nothing.");
});

test("Signatures: each driver sees only their own", async () => {
  let r;
  await q("reset role");
  await q("insert into signatures values (3, 'Radha')");
  try { r = [await ids("raju", "signatures", "box_id"), await ids("lata", "signatures", "box_id"), await ids("sonu", "signatures", "box_id")]; }
  finally { await q("reset role"); await q("delete from signatures where box_id = 3"); }
  equal(r, [[1, 3], [5], [6]], "Each driver should see the signatures for their own boxes, also when a new one comes in.");
});

test("Signatures: the office reads all of them", async () => {
  equal(await ids("asha", "signatures", "box_id"), [1, 5, 6], "Asha doesn't see all three signatures.");
});
```

## Hint 1

Policies add up. As long as `boxes_for_all` is there, everything is open, whatever you write after it. Which command takes a policy away? Or just delete the two lines.

## Hint 2

For the drivers, the question is: "Is there a line in `areas` with the area of this box and with my name?" In SQL, that's `exists (select 1 from areas a where a.area = boxes.area and a.driver = current_user)`. Write `to driver` in front of it. Do you see `permission denied for table areas`? Then `to driver` is missing, and the policy is also for people who may not read `areas`.

## Hint 3

The signatures have no area. But you can ask: "Can I see the box?" `exists (select 1 from boxes b where b.id = signatures.box_id)` uses the policy that you already have. And this table needs its own switch: `alter table signatures enable row level security;`. Turn it on last.

## Solution

```sql
alter table boxes enable row level security;

-- 1 · the drivers
create policy own_areas on boxes
  to driver
  using (exists (
    select 1 from areas a
    where a.area = boxes.area
      and a.driver = current_user
  ));

-- 2 · the office
create policy office_all on boxes
  to office
  using (true);

-- 3 · the program that writes to the customers
create policy post_reads_all on boxes
  for select
  to message_post
  using (true);

-- 4 · the signatures: the switch comes last
create policy own_signatures on signatures
  for select
  to driver
  using (exists (select 1 from boxes b where b.id = signatures.box_id));

create policy office_reads_signatures on signatures
  for select
  to office
  using (true);

alter table signatures enable row level security;

set role lata;
select id, street, area, note from boxes order by id;
reset role;
```

## Why it works

In the solution, Asha's old policy is gone. It had no `to`, so it was for everybody, and `using (true)` says yes to each row. Beside it, the best rule for the drivers can't close anything, because one yes is enough.

There's no `with check` in the policy of the drivers. Then PostgreSQL asks the question from `using` also about the new row. That's why Raju can change box 3, but he can't push it into Sonu's area.

The policy for the signatures doesn't know any areas. It only asks if the box is visible. So both tables always fit together.

And `message_post` is the one that people forget. Without its policy, the program reads zero boxes, writes to nobody, and says "finished".

## Try next

Lata is on holiday for a week, and Sonu takes her area. Which single line do you write, and in which table? Then give `areas` one more column, `until date`, so that such a line stops working by itself. What does the policy look like then?
