---
title: One big customer, and everybody else waits
kind: js
topic: Resilience
level: Medium
minutes: 25
read: atl-c11, services-messaging
summary: Replace one line for all with a queue where the customers take turns.
---

## Story

A billing service makes PDF invoices for 300 companies. All jobs wait in one line: first come, first served. It sounds fair.

On the first of the month, one big company sends 80,000 invoices at 9:00. At 9:01 a small bakery sends one. It waits behind all 80,000 and gets its PDF in the evening. Pankaj in support has the same call all day: "Is your system down?" It isn't down. It is busy with one customer.

More servers help only until the next big customer comes. Pankaj asks: "Can't they take turns?" Please build it.

## Your task

Repair the class `FairQueue`. A customer company is called a tenant here.

1. `add(tenant, job)` puts a job into the queue.
2. `next()` takes one job out and returns it. The tenants with waiting jobs take turns: one job each, then the next round.
3. The jobs of one tenant stay in their order. No job is lost.
4. A tenant that has no job left, and later adds a new one, waits for its turn like the others. It doesn't get an extra turn.
5. When no job waits, `next()` returns `null`.

## Starter

```js
class FairQueue {
  constructor() {
    this.jobs = [];   // all jobs of all tenants, in one line
  }

  add(tenant, job) {
    this.jobs.push({ tenant, job });
  }

  next() {
    if (this.jobs.length === 0) return null;
    // Work here: whose turn is it?
    return this.jobs.shift().job;
  }
}
```

## Check

```js
// Jobs look like "bakery-3": the tenant and a number
const addJobs = (queue, tenant, from, to) => { for (let n = from; n <= to; n++) queue.add(tenant, `${tenant}-${n}`); };
const takeJobs = (queue, count) => Array.from({ length: count }, () => queue.next());
const tenantOf = (job) => String(job).split("-")[0];

test("The bakery doesn't wait behind the big company", async () => {
  const queue = new FairQueue();
  addJobs(queue, "big", 1, 2000);
  addJobs(queue, "bakery", 1, 1);
  const first = takeJobs(queue, 2);
  ok(first.includes("bakery-1"), `Two tenants wait, so one of the first two jobs must be from the bakery. The first two were: ${first.join(", ")}.`);
});

test("Every tenant gets one job in each round", async () => {
  const queue = new FairQueue();
  addJobs(queue, "big", 1, 50); addJobs(queue, "bakery", 1, 3); addJobs(queue, "school", 1, 3);
  for (let round = 1; round <= 3; round++) {
    const jobs = takeJobs(queue, 3);
    equal(jobs.map(tenantOf).sort(), ["bakery", "big", "school"], `Round ${round} gave the jobs ${jobs.join(", ")}. The tenants in this round:`);
  }
});

test("Keeps the order inside one tenant, and loses nothing", async () => {
  const queue = new FairQueue();
  addJobs(queue, "big", 1, 6); addJobs(queue, "bakery", 1, 1); addJobs(queue, "school", 1, 3);
  const all = takeJobs(queue, 10);
  equal(all.filter((job) => tenantOf(job) === "big"), ["big-1", "big-2", "big-3", "big-4", "big-5", "big-6"], "Jobs of the big company:");
  equal(all.filter((job) => tenantOf(job) === "school"), ["school-1", "school-2", "school-3"], "Jobs of the school:");
  equal(all.filter((job) => tenantOf(job) === "bakery"), ["bakery-1"], "Jobs of the bakery:");
});

test("A tenant that comes back again and again gets no extra turn", async () => {
  const queue = new FairQueue();
  addJobs(queue, "clever", 1, 1); addJobs(queue, "bakery", 1, 4); addJobs(queue, "school", 1, 4);
  const order = [];
  let number = 1;
  for (let i = 0; i < 12; i++) {
    const job = queue.next();
    order.push(tenantOf(job));
    // This tenant always has only one job, and adds the next one at once
    if (tenantOf(job) === "clever") queue.add("clever", `clever-${++number}`);
  }
  for (const tenant of ["bakery", "school"]) {
    equal(order.filter((t) => t === tenant).length, 4, `The order was ${order.join(", ")}. Turns of the ${tenant} in 12 turns:`);
  }
});

test("Nobody waits longer than one round, also when tenants come and go", async () => {
  const queue = new FairQueue(), open = {}, waited = {};
  const put = (tenant, n) => { for (let i = 0; i < n; i++) queue.add(tenant, `${tenant}-${i}`); if (!open[tenant]) waited[tenant] = 0; open[tenant] = (open[tenant] || 0) + n; };
  put("a", 60);
  for (let step = 0; step < 150; step++) {
    if (step % 5 === 0) put("b", 1);
    if (step % 7 === 0) put("c", 2);
    if (step % 11 === 0) put("d", 1);
    const waiting = Object.keys(open).filter((t) => open[t] > 0);
    if (!waiting.length) continue;
    const tenant = tenantOf(queue.next());
    ok(waiting.includes(tenant), "next() must return a waiting job.");
    open[tenant]--; waited[tenant] = 0;
    for (const other of waiting) if (other !== tenant) {
      waited[other]++;
      ok(waited[other] <= 3, `There are 4 tenants, but tenant "${other}" waited while ${waited[other]} jobs of others went first.`);
    }
  }
});

test("Returns null when no job waits, and works again afterwards", async () => {
  const queue = new FairQueue();
  equal(queue.next(), null, "An empty queue:");
  queue.add("bakery", "bakery-1");
  equal(takeJobs(queue, 2), ["bakery-1", null], "One job, two questions:");
  queue.add("bakery", "bakery-2");
  equal(queue.next(), "bakery-2", "A new job after the queue was empty:");
});
```

## Hint 1

One line can't be fair, because it doesn't know whose job it is. Give each tenant its own small line. Then you need a second thing: who has the next turn?

## Hint 2

Keep a `Map` from the tenant to its list of jobs, and a list `turns` with the tenants that have waiting jobs. `next()` takes the first tenant of `turns`. If this tenant still has jobs afterwards, where in `turns` does it go?

## Hint 3

In `next()`: take the tenant with `turns.shift()`, and its job with `jobs.shift()`. If jobs are left, `turns.push(tenant)`. If not, delete the tenant from the `Map`. In `add()`: put the tenant at the end of `turns` only when it isn't in the `Map` yet.

## Solution

```js
class FairQueue {
  constructor() {
    this.lines = new Map();   // tenant -> its waiting jobs
    this.turns = [];          // the tenants with waiting jobs; the first one is next
  }

  add(tenant, job) {
    if (!this.lines.has(tenant)) {
      this.lines.set(tenant, []);
      this.turns.push(tenant); // a new tenant, or one that comes back, goes to the end
    }
    this.lines.get(tenant).push(job);
  }

  next() {
    if (this.turns.length === 0) return null;
    const tenant = this.turns.shift();
    const jobs = this.lines.get(tenant);
    const job = jobs.shift();

    if (jobs.length > 0) this.turns.push(tenant); // one job, then back to the end
    else this.lines.delete(tenant);
    return job;
  }
}
```

## Why it works

The wait of the bakery now depends on the number of tenants, not on the number of jobs. With 300 tenants, at most 299 other jobs go first, also when one company sends 80,000.

Nothing is wasted. When only the big company has work, it gets every turn. A hard limit for each tenant is different: machines can stand still while work waits.

This is called round robin. In a message broker, you often do it with one queue or one session for each tenant, and workers that move between them.

Taking turns counts jobs, not minutes. If one tenant has very long jobs, also limit how many of them run at the same time.

## Try next

Some customers pay for more speed. Give each tenant a weight: weight 3 means three jobs in each round. Watch how long the bakery waits then.
