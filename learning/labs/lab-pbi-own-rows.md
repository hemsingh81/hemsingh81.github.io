---
title: Who may read which diary?
kind: sql
topic: Data
level: Medium
minutes: 35
read: pbi-sharing
summary: In a riding stable, each horse has a diary, and each family may only read the diary of its own horse. Build one view that asks who is looking. A stranger must see nothing, and nobody may see a line twice.
---

## Story

Radha runs a small riding stable. Each horse has a diary. Every evening, somebody writes in it: who rode the horse, and how the day was. The families of the horses can read the diary on their phones.

Last week, a new helper built the page. On the first evening, a man wrote to Radha. "I don't have a horse with you. I only typed any name. And now I've read that Biscuit's girl cried after her lesson."

Radha is ashamed. She switches the page off. It may only come back when a stranger sees nothing at all.

## Your task

The page tells the database who's looking, for example with `set app.person = 'raju@stable.example'`. You read this value with `current_setting('app.person', true)`.

The table `may_read` says who may read which diary. If `horse` is empty there, this person may read all diaries.

1. Repair the view `my_diary` with the columns `day`, `horse` and `note`. It shows only the lines that the person may read.
2. A stranger sees nothing. If no name is set, the view is empty, too.
3. Nobody sees a line twice, also if somebody stands in the list twice.
4. Capital letters in the address don't matter.
5. Create a view `readers` with one row for each horse: `horse`, and `how_many` *different* people may read its diary. Radha wants to look at it every Sunday.

## Setup

```sql
create table horses (horse text primary key);
insert into horses values ('Biscuit'), ('Comet'), ('Storm');

create table diary (day date not null, horse text not null references horses, note text not null);
insert into diary values
  (date '2026-06-01', 'Biscuit', 'First lesson. She cried a little, and then she laughed.'),
  (date '2026-06-01', 'Comet', 'Long ride to the lake.'),
  (date '2026-06-01', 'Storm', 'Ate the hat of a visitor.'),
  (date '2026-06-02', 'Biscuit', 'Second lesson. No tears.'),
  (date '2026-06-02', 'Storm', 'New shoes. Very proud.'),
  (date '2026-06-03', 'Comet', 'Rest day in the rain.');

create table may_read (person text not null, horse text references horses);
insert into may_read values
  ('radha@stable.example', null),
  ('raju@stable.example', 'Storm'),
  ('raju@stable.example', 'Storm'),
  ('Lata@stable.example', 'Biscuit'),
  ('lata@stable.example', 'Comet');
```

## Starter

```sql
-- Work here. Run it, and look at what a stranger may read.
create or replace view my_diary as
select d.day, d.horse, d.note
from diary d
left join may_read m
  on m.horse = d.horse
 and m.person = current_setting('app.person', true)
where m.person is not null
   or not exists (
     select 1 from may_read
     where person = current_setting('app.person', true) and horse is not null
   );

create or replace view readers as
select horse, count(*)::int as how_many
from may_read
group by horse;

set app.person = 'stranger@somewhere.example';
select * from my_diary order by day, horse;
```

## Check

```js
const see = async (who) => {
  await q(`set app.person = '${who}'`);
  const r = await q("select day::text as d, horse as h from my_diary order by day, horse");
  await q("reset app.person");
  return r.map((x) => `${x.d.slice(8)} ${x.h}`);
};

test("A stranger reads nothing. Without a name, the view is empty", async () => {
  equal(await see("stranger@somewhere.example"), [], "Somebody who isn't in the list has no rows. Don't write a rule for \"all the others\".");
  equal(await see(""), [], "No name means no rows.");
});

test("Lata reads her two horses, and Radha reads all of them", async () => {
  equal(await see("lata@stable.example"), ["01 Biscuit", "01 Comet", "02 Biscuit", "03 Comet"]);
  equal((await see("radha@stable.example")).length, 6, "In Radha's row, the horse is empty. That means all horses.");
});

test("Raju reads each line only once", async () => {
  equal(await see("raju@stable.example"), ["01 Storm", "02 Storm"], "He stands in the list twice. A join gives each line twice. Ask with exists.");
});

test("Capital letters don't matter", async () => {
  equal(await see("LATA@stable.example"), ["01 Biscuit", "01 Comet", "02 Biscuit", "03 Comet"], "Compare both sides in small letters, with lower().");
});

test("A new row in the list is enough", async () => {
  await q("insert into may_read values ('babu@stable.example', 'Comet')");
  const r = await see("babu@stable.example");
  await q("delete from may_read where person = 'babu@stable.example'");
  equal(r, ["01 Comet", "03 Comet"], "Don't write any name into the view.");
});

test("The list for Sunday", async () => {
  await q("insert into horses values ('Snow')");
  const r = await q("select horse as h, how_many::int as n from readers order by horse");
  await q("delete from horses where horse = 'Snow'");
  equal(r.map((x) => `${x.h} ${x.n}`), ["Biscuit 2", "Comet 2", "Snow 1", "Storm 2"], "Begin with the table horses. Radha counts for each horse, and Raju counts only once.");
});
```

## Hint 1

Ask the other way round. Don't write when a line is *forbidden*. Write when it's *allowed*, and nothing else gets through.

## Hint 2

`exists` answers only yes or no, so it can't double a line: `where exists (select 1 from may_read m where … )`. Inside, you need two conditions: it's this person, and it's this horse *or* an empty horse.

## Hint 3

For `readers`, begin with `from horses h left join may_read m on m.horse = h.horse or m.horse is null`. Then count with `count(distinct lower(m.person))`.

## Solution

```sql
create or replace view my_diary as
select d.day, d.horse, d.note
from diary d
where exists (
  select 1 from may_read m
  where lower(m.person) = lower(current_setting('app.person', true))
    and (m.horse = d.horse or m.horse is null)
);

drop view if exists readers;
create view readers as
select h.horse, count(distinct lower(m.person))::int as how_many
from horses h
left join may_read m on m.horse = h.horse or m.horse is null
group by h.horse;

set app.person = 'raju@stable.example';
select * from my_diary order by day, horse;
select * from readers order by horse;
```

## Why it works

- **It only says what's allowed.** The starter had a second way in: "if the person has no horse in the list, show everything". It was made for Radha. But a stranger has no horse in the list either.
- **A forgotten person sees too little, and not too much.** They'll write to Radha, and she adds one row. In the other case, nobody writes.
- **`exists` can't double anything.** It asks if there's a matching row. It doesn't matter if there's one or five.
- **"All" is a real entry.** Radha has a row with an empty horse. So you can read in the list that she may see everything. It isn't hidden in the code.
- **`readers` is the second pair of eyes.** If a number suddenly grows, somebody has got a row that they shouldn't have.
- **A view alone isn't a lock.** Whoever may read the table `diary` directly gets everything. In a real database, you give people rights only for the view, or you use row-level security in the table itself. And only the program may set `app.person`, not the reader.

## Try next

Radha wants to lend a horse for one week. Add the columns `from_day` and `until_day` to `may_read`, and let the view look at the day of the diary line. What should an empty `until_day` mean? Decide it, and write the decision down beside the column.
