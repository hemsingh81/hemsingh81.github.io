---
title: The job that nobody finished
kind: sql
topic: Data
level: Hard
minutes: 30
read: db-concurrency, messaging-failures
summary: Use a table as a job queue. Two workers never take the same job, and the job of a dead worker comes back.
---

## Story

Amit's service makes invoices as PDF files. The jobs are in a table, and three workers take them from there. On Monday some customers got the same invoice twice. Two workers had read the same free job in the same second. On Tuesday Suresh restarted a server during its work. The job of this server still has the status `running`, and it will have it forever. The customer is still waiting for the invoice. The team could add a message broker, but for a few thousand jobs per day a table is enough. It only needs clear rules: who has a job, until when, and who may finish it.

## Your task

Keep the names and parameters of both functions. `p_now` is the time now, given from outside, so that we can test.

1. `claim_job` gives the free job with the lowest id to the worker: status `running`, his name, and `lease_until` 5 minutes after `p_now`. It returns this one row, or no row when nothing is free.
2. A `running` job whose `lease_until` is before `p_now` is free again. Its worker is probably dead.
3. Two workers at the same moment must not get the same job, and must not wait for each other. Use `for update skip locked`.
4. `finish_job` returns `true` and sets `done` only if this worker still has the job. If not, it returns `false` and changes nothing.

## Setup

```sql
create table jobs (
  id          int primary key,
  task        text not null,
  status      text not null default 'ready' check (status in ('ready', 'running', 'done')),
  worker      text,
  lease_until timestamp             -- the worker has the job until this time
);

insert into jobs values
  (1, 'invoice 501', 'done',    'worker-a', '2026-05-04 09:30'),
  (2, 'invoice 502', 'running', 'worker-a', '2026-05-04 09:50'),   -- the server was restarted
  (3, 'invoice 503', 'ready',   null,       null),
  (4, 'invoice 504', 'running', 'worker-b', '2026-05-04 10:04'),   -- still working
  (5, 'invoice 505', 'ready',   null,       null);
```

## Starter

```sql
create function claim_job(p_worker text, p_now timestamp)
returns setof jobs language plpgsql as $$
declare
  v_id int;
begin
  -- Two workers can read the same id here, before one of them changes it.
  select id into v_id from jobs where status = 'ready' order by id limit 1;

  update jobs
  set status = 'running', worker = p_worker, lease_until = p_now + interval '5 minutes'
  where id = v_id;

  return query select * from jobs where id = v_id;
end $$;

create function finish_job(p_id int, p_worker text)
returns boolean language plpgsql as $$
begin
  update jobs set status = 'done' where id = p_id;
  return true;
end $$;

-- What does worker-c get at 10:00?
select id, task, status, worker, lease_until::text
from claim_job('worker-c', '2026-05-04 10:00');
```

## Check

```js
const start = () => fails(`truncate jobs; insert into jobs values
  (1, 'invoice 501', 'done',    'worker-a', '2026-05-04 09:30'),
  (2, 'invoice 502', 'running', 'worker-a', '2026-05-04 09:50'),
  (3, 'invoice 503', 'ready',   null,       null),
  (4, 'invoice 504', 'running', 'worker-b', '2026-05-04 10:04'),
  (5, 'invoice 505', 'ready',   null,       null);`);
const claim = async (who, time) => (await q(`select id from claim_job('${who}', '2026-05-04 ${time}')`)).map((r) => r.id);
const finish = async (id, who) => (await q(`select finish_job(${id}, '${who}') as done`))[0].done;
const job = async (id) => (await q(`select status, worker, lease_until::text as lease from jobs where id = ${id}`))[0];

test("A claimed job belongs to the worker for 5 minutes", async () => {
  await start();
  const ids = await claim("worker-c", "10:00");
  equal(ids.length, 1, "Number of jobs for one call:");
  equal(await job(ids[0]), { status: "running", worker: "worker-c", lease: "2026-05-04 10:05:00" }, "The row of the claimed job is wrong.");
});

test("The job of a dead worker comes back, and the lowest id is first", async () => {
  await start();
  equal([await claim("worker-c", "10:00"), await claim("worker-d", "10:00"), await claim("worker-e", "10:00")], [[2], [3], [5]], "Three workers ask at 10:00. They got these jobs.");
});

test("The job of a living worker stays with him, and then nothing is free", async () => {
  await start();
  for (const w of ["c", "d", "e"]) await claim(`worker-${w}`, "10:00");
  equal(await claim("worker-f", "10:01"), [], "Nothing is free at 10:01, but worker-f got a job.");
  equal((await job(4)).worker, "worker-b", "Job 4 belongs to the wrong worker.");
  equal((await job(1)).status, "done", "Job 1 was finished long ago. Its status is wrong.");
});

test("Only the worker who has the job can finish it", async () => {
  await start();
  await fails("update jobs set worker = 'worker-c', lease_until = '2026-05-04 10:05' where id = 2");
  equal(await finish(2, "worker-a"), false, "Worker-a woke up again, but job 2 now belongs to worker-c. The answer to worker-a is wrong.");
  equal((await job(2)).status, "running", "Worker-a changed the job of worker-c.");
  equal(await finish(2, "worker-c"), true, "Worker-c has job 2 and finishes it. The answer is wrong.");
  equal((await job(2)).status, "done", "Job 2 is finished.");
});

test("Workers skip a job that another worker is taking at this moment", async () => {
  const f = await q("select prosrc from pg_proc where proname = 'claim_job'");
  ok(f.length === 1, "There must be exactly one function claim_job.");
  ok(/\bfor\s+(no\s+key\s+)?update\b[\s\S]*\bskip\s+locked\b/i.test(f[0].prosrc.replace(/--.*/g, "")), "Two workers at the same moment can read the same free job, or one waits for the other.");
});
```

## Hint 1

First the free jobs. The condition has two parts with `or`: the job is `ready`, or it is `running` and its lease is over. Write brackets around the second part.

## Hint 2

"Look" and "take" must be one step. Put the `select` inside the `update`: `where id = (select id from jobs where ... order by id limit 1 for update skip locked)`. The lock holds the row, and `skip locked` lets other workers go on to the next one. `returning *` gives the row back.

## Hint 3

`finish_job` needs `where id = p_id and worker = p_worker and status = 'running'`. In plpgsql, the variable `found` is `true` when the last `update` changed a row. So the function can end with `return found;`.

## Solution

```sql
create function claim_job(p_worker text, p_now timestamp)
returns setof jobs language sql as $$
  update jobs
  set status = 'running', worker = p_worker, lease_until = p_now + interval '5 minutes'
  where id = (
    select id
    from jobs
    where status = 'ready'
       or (status = 'running' and lease_until < p_now)   -- the worker is probably dead
    order by id
    limit 1
    for update skip locked      -- lock this row, and don't wait for locked ones
  )
  returning *;
$$;

create function finish_job(p_id int, p_worker text)
returns boolean language plpgsql as $$
begin
  update jobs
  set status = 'done'
  where id = p_id and worker = p_worker and status = 'running';
  return found;                 -- true only when a row was changed
end $$;

select id, task, status, worker, lease_until::text
from claim_job('worker-c', '2026-05-04 10:00');
```

## Why it works

The row lock closes the gap between reading and writing. `skip locked` lets ten workers take ten different jobs at once. The lease is a promise with an end. When its time is over, another worker may take the job.

This has a price: a slow worker can still make the PDF a second time. So the work itself must be safe to repeat, for example with the invoice number as the file name. `finish_job` with the worker's name keeps the old worker from closing the job of the new one.

Hangfire and Quartz.NET store jobs in a database in a similar way. Azure Service Bus calls the lease a "peek lock". In SQL Server, the hints `updlock, readpast` do nearly the same.

## Try next

A job can kill each worker that takes it. Add a column `tries`, count up in `claim_job`, and don't give out a job after 3 tries.
