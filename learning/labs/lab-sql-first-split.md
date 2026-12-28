---
title: The teacher with two phone numbers
kind: sql
topic: Data
level: Easy
minutes: 30
read: sql-normal-forms
summary: A dancing school keeps everything in one list, and one teacher has two phone numbers in it. Split the list into four tables, in which each fact stands only once.
---

## Story

Geeta runs a small dancing school. On Friday, the big room is under water, and she must call all her teachers. For Asha, she finds two numbers in her list. The first one belongs to a bakery. "They were very friendly," says Geeta. "But they can't dance." Asha herself is already on her way, with sixteen pairs of shoes. The number that's right is **5530**.

## Your task

Look first: `select * from signups_list order by dancer_id, course_id;`. One row is one dancer in one course, so the key is `dancer_id` and `course_id` together.

1. Create four tables:
   - `teachers` with `id`, `name`, `phone`
   - `courses` with `id`, `name`, `room`, `teacher_id`
   - `dancers` with `id`, `name`
   - `signups` with `dancer_id`, `course_id`, `fee`
2. Move all rows from the list. Each teacher, each course and each dancer must be there only once. Asha has the number 5530.
3. The fee belongs to the sign-up, because not everybody pays the same.
4. The tables must refuse nonsense: a second teacher with the name Asha, a course with a teacher who doesn't exist, and the same dancer in the same course twice.
5. Create a view `signups_report` that shows the old list again, with the columns `dancer`, `course`, `room`, `teacher`, `phone` and `fee`.

## Setup

```sql
create table signups_list (
  dancer_id     int  not null,
  dancer        text not null,
  course_id     int  not null,
  course        text not null,
  room          text not null,
  teacher       text not null,
  teacher_phone text not null,
  fee           int  not null
);

insert into signups_list values
  (1, 'Raju',  10, 'Bhangra for beginners', 'Big room',   'Asha',  '5512', 600),
  (1, 'Raju',  20, 'Kathak',                'Small room', 'Radha', '5547', 800),
  (2, 'Sonu',  10, 'Bhangra for beginners', 'Big room',   'Asha',  '5512', 600),
  (3, 'Lata',  10, 'Bhangra for beginners', 'Big room',   'Asha',  '5512', 300),
  (3, 'Lata',  30, 'Bhangra on stage',      'Big room',   'Asha',  '5530', 900),
  (4, 'Raju',  30, 'Bhangra on stage',      'Big room',   'Asha',  '5512', 900),
  (5, 'Usha',  20, 'Kathak',                'Small room', 'Radha', '5547', 800);
```

## Starter

```sql
-- Work here
create table teachers (
  id    int generated always as identity primary key,
  name  text not null,
  phone text not null
);

insert into teachers (name, phone)
select distinct teacher, teacher_phone
from signups_list;

-- How often is Asha in it?
select * from teachers order by id;
```

## Check

```js
test("Each teacher is there once, and Asha has the right number", async () => {
  const r = await q("select name, phone from teachers order by name");
  equal(r.map((x) => `${x.name} ${x.phone}`), ["Asha 5530", "Radha 5547"], "Two teachers, one number each. Repair the list before you move it.");
});

test("Three courses, each with its room and its teacher", async () => {
  const r = await q("select c.id, c.name, c.room, t.name as teacher from courses c join teachers t on t.id = c.teacher_id order by c.id");
  equal(r.map((x) => `${x.id} ${x.name}, ${x.room}, ${x.teacher}`), ["10 Bhangra for beginners, Big room, Asha", "20 Kathak, Small room, Radha", "30 Bhangra on stage, Big room, Asha"], "One row is one course. Its teacher is a number that points to the table of teachers.");
});

test("Five dancers. Two of them are called Raju", async () => {
  const r = await q("select id, name from dancers order by id");
  equal(r.map((x) => `${x.id} ${x.name}`), ["1 Raju", "2 Sonu", "3 Lata", "4 Raju", "5 Usha"], "Dancers 1 and 4 have the same name, but they are two people.");
});

test("Seven sign-ups, and each one keeps its own fee", async () => {
  const r = await q("select dancer_id, course_id, fee from signups order by dancer_id, course_id");
  equal(r.map((x) => `${x.dancer_id}-${x.course_id}: ${x.fee}`), ["1-10: 600", "1-20: 800", "2-10: 600", "3-10: 300", "3-30: 900", "4-30: 900", "5-20: 800"], "Lata pays only 300 for her first course. So the fee belongs to the pair.");
});

test("The phone number of a teacher stands in one table only", async () => {
  const n = await q("select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name in ('teachers', 'courses', 'dancers', 'signups')");
  equal(n[0].n, 4, "First, all four tables must be there.");
  const r = await q("select table_name as t from information_schema.columns where table_schema = 'public' and table_name in ('teachers', 'courses', 'dancers', 'signups') and column_name like '%phone%'");
  equal(r.map((x) => x.t), ["teachers"], "Only the teacher decides the phone number.");
});

test("Nonsense is refused", async () => {
  ok(await fails("insert into teachers (name, phone) values ('Asha', '5599')"), "Now there's a second Asha, with another number. Which rule keeps a name from being there twice?");
  ok(await fails("insert into courses (id, name, room, teacher_id) values (40, 'Tango', 'Big room', 999)"), "Teacher 999 doesn't exist. What makes a column point to another table?");
  ok(await fails("insert into signups (dancer_id, course_id, fee) values (1, 10, 600)"), "Raju is in this course already. Which two columns together name one row?");
});

test("The view shows the old list again", async () => {
  const r = await q("select dancer, course, room, teacher, phone, fee from signups_report");
  equal(r.map((x) => `${x.dancer}, ${x.course}, ${x.room}, ${x.teacher} ${x.phone}, ${x.fee}`).sort(), [
    "Lata, Bhangra for beginners, Big room, Asha 5530, 300",
    "Lata, Bhangra on stage, Big room, Asha 5530, 900",
    "Raju, Bhangra for beginners, Big room, Asha 5530, 600",
    "Raju, Bhangra on stage, Big room, Asha 5530, 900",
    "Raju, Kathak, Small room, Radha 5547, 800",
    "Sonu, Bhangra for beginners, Big room, Asha 5530, 600",
    "Usha, Kathak, Small room, Radha 5547, 800"], "Seven rows, put together again with three joins.");
});
```

## Hint 1

Ask for each column: who decides this value? The dancer decides only their own name. The course decides its name, its room and its teacher. The teacher decides the phone number. Only the fee needs the dancer **and** the course.

## Hint 2

Write `unique` behind the name of the teacher. Then `select distinct` fails, because Asha comes with two numbers. That's good. First repair the list with an `update`, and then move the rows. Don't put `unique` on the name of a dancer: there are two people called Raju.

## Hint 3

For the courses, you need the number of the teacher, and the list knows only the name. A join finds it: `select distinct l.course_id, l.course, l.room, t.id from signups_list l join teachers t on t.name = l.teacher`.

## Solution

```sql
-- first the truth, then the move
update signups_list set teacher_phone = '5530'
where teacher = 'Asha';

create table teachers (
  id    int generated always as identity primary key,
  name  text not null unique,
  phone text not null
);

create table courses (
  id         int  primary key,
  name       text not null,
  room       text not null,
  teacher_id int  not null references teachers (id)
);

create table dancers (
  id   int  primary key,
  name text not null
);

create table signups (
  dancer_id int not null references dancers (id),
  course_id int not null references courses (id),
  fee       int not null check (fee >= 0),
  primary key (dancer_id, course_id)
);

insert into teachers (name, phone)
select distinct teacher, teacher_phone from signups_list;

insert into courses (id, name, room, teacher_id)
select distinct l.course_id, l.course, l.room, t.id
from signups_list l
join teachers t on t.name = l.teacher;

insert into dancers (id, name)
select distinct dancer_id, dancer from signups_list;

insert into signups (dancer_id, course_id, fee)
select dancer_id, course_id, fee from signups_list;

create view signups_report as
select d.name as dancer, c.name as course, c.room,
       t.name as teacher, t.phone, s.fee
from signups s
join dancers d  on d.id = s.dancer_id
join courses c  on c.id = s.course_id
join teachers t on t.id = c.teacher_id;

select * from signups_report order by dancer, course;
```

## Why it works

In the old list, one row told about four things: a dancer, a course, a teacher and a sign-up. So Asha's phone number stood in five rows, and somebody had changed only one of them.

Now each value stands with the thing that decides it. The course needs only half of the old key, so it has a table of its own. That's the second normal form. The phone number doesn't belong to the course, but to the teacher. That's the third one.

And the fee? It looks as if the course decides it. But Lata pays 300, and the others pay 600. The data shows you that this idea is wrong. The fee needs the whole key, so it stays in `signups`.

## Try next

Radha gets a new phone number: 5561. Change it, and look at the view. How many rows did you touch, and in how many rows of the view does the new number stand?
