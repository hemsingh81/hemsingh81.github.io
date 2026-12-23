---
title: One slow service must not take every place
kind: js
topic: Resilience
level: Medium
minutes: 25
read: dp-resilience, arch-resilience, sd-resilience
summary: Allow only a few calls to a slow service at one time, and let the others wait or go away.
---

## Story

A shopping app shows "You may also like" on each page. These suggestions come from a separate service. On the first day of a sale this service became very slow. Hundreds of calls waited for it and used every connection of the app. So the payment page had no connection either, and nobody could pay. A small extra stopped the most important page.

Ritu, the platform engineer, wants a bulkhead. The word comes from ships: walls divide the ship into rooms, so one hole doesn't fill the whole ship with water. Only a few calls may go to the suggestions at one time.

## Your task

Finish the class `Bulkhead(maxCalls, maxWaiting)`. `run(action)` runs the action and returns its result.

1. Never run more than `maxCalls` actions at the same time.
2. If all places are taken, wait. When a place is free, the action that came first goes first.
3. If `maxWaiting` actions already wait, throw an error at once. Don't run the action.
4. Give the place back also when the action fails.

## Starter

```js
class Bulkhead {
  constructor(maxCalls, maxWaiting) {
    this.maxCalls = maxCalls;
    this.maxWaiting = maxWaiting;
    this.running = 0;   // how many actions run now
    this.waiting = [];  // one function for each waiting action; call it to wake the action up
  }

  async run(action) {
    // TODO: all places taken? Then wait, or throw an error when too many wait already.
    //
    // This is how you wait until somebody calls your function:
    //   await new Promise((wakeUp) => this.waiting.push(wakeUp));

    this.running++;
    const result = await action();
    this.running--;   // Work here
    // TODO: wake up the next one
    return result;
  }
}
```

## Check

```js
// Many short waits: on a slow device, this limit grows with everything else
const longWait = async () => { for (let i = 0; i < 40; i++) await wait(4); };
// Waits for a promise, but not for ever, so that a hanging call can't stop the checks
const endSoon = (promise) => Promise.race([
  promise.then((value) => ({ value }), (error) => ({ error })),
  longWait().then(() => ({ hangs: true })),
]);
// An action that ends only when you say so
function slowAction() {
  const a = { started: false };
  a.run = () => { a.started = true; return new Promise((resolve, reject) => { a.finish = resolve; a.fail = reject; }); };
  return a;
}

test("Never runs more than 3 actions at the same time", async () => {
  const b = new Bulkhead(3, 100);
  let now = 0, most = 0;
  const work = async () => { now++; most = Math.max(most, now); await wait(3); now--; };
  const end = await endSoon(Promise.all(Array.from({ length: 12 }, () => b.run(work))));
  ok(!end.hangs, "Not all 12 actions came to an end. Does somebody wake up the waiting ones?");
  equal(most, 3, "Most actions at one time:");
});

test("Gives every caller the right result", async () => {
  const b = new Bulkhead(2, 100);
  const end = await endSoon(Promise.all([1, 2, 3, 4, 5].map((n) => b.run(async () => { await wait(1); return n * 10; }))));
  equal(end.value, [10, 20, 30, 40, 50], "The results are wrong.");
  equal((await endSoon(b.run(async () => "later"))).value, "later", "The bulkhead must also work after a quiet time.");
});

test("Lets the first one in the line go first", async () => {
  const b = new Bulkhead(1, 100), order = [];
  const first = slowAction(), firstEnd = b.run(first.run);
  const rest = ["A", "B", "C"].map((name) => b.run(async () => { order.push(name); await wait(1); }));
  await wait(5);
  equal(order, [], "The only place is taken, so nobody else may start.");
  first.finish();
  ok(!(await endSoon(Promise.all([firstEnd, ...rest]))).hangs, "Some actions wait for ever.");
  equal(order, ["A", "B", "C"], "The order is wrong.");
});

test("Gives the place back when an action fails", async () => {
  const b = new Bulkhead(1, 100), bad = slowAction();
  const badEnd = endSoon(b.run(bad.run));
  const waiting = endSoon(b.run(async () => "my turn"));
  await wait(2);
  bad.fail(new Error("Suggestions are down"));
  equal((await badEnd).error?.message, "Suggestions are down", "The caller must get the error of the action.");
  equal((await waiting).value, "my turn", "The next action must get the place of the failed one.");
  equal((await endSoon(b.run(async () => "after"))).value, "after", "A failed action must not keep its place.");
  const a1 = slowAction(), a2 = slowAction();
  b.run(a1.run); const last = b.run(a2.run);
  await wait(2);
  ok(a1.started && !a2.started, "After an error, there must still be exactly one place.");
  a1.finish(); await wait(2); if (a2.finish) a2.finish(); await endSoon(last);
});

test("Says no at once when too many are waiting", async () => {
  const b = new Bulkhead(1, 2), slow = slowAction();
  const ends = [b.run(slow.run), b.run(async () => 2), b.run(async () => 3)];
  let ran = false;
  const extra = await endSoon(b.run(async () => { ran = true; }));
  ok(extra.error, "One runs and two wait. The next caller must get an error at once.");
  ok(!ran, "The refused action must not run.");
  slow.finish(1);
  equal((await endSoon(Promise.all(ends))).value, [1, 2, 3], "The others must still get their results.");
});
```

## Hint 1

First make the end safe. Put `await action()` in a `try`, and give the place back in a `finally` block. `finally` runs after a result and after an error.

## Hint 2

At the start there are three cases. A place is free: take it. No place, but the line is short: wait. No place and a full line: throw an error. Check the full line before you push yourself into it.

## Hint 3

The simple way is to hand the place over. In `finally`: `const next = this.waiting.shift();`. If there is a `next`, call it and leave `running` as it is, because the new action takes the same place. If not, do `this.running--`. Then the action that wakes up must not do `running++` again.

## Solution

```js
class Bulkhead {
  constructor(maxCalls, maxWaiting) {
    this.maxCalls = maxCalls;
    this.maxWaiting = maxWaiting;
    this.running = 0;
    this.waiting = [];
  }

  async run(action) {
    if (this.running < this.maxCalls) {
      this.running++; // a free place
    } else {
      if (this.waiting.length >= this.maxWaiting) throw new Error("Bulkhead is full");
      // When we wake up, the place is already ours
      await new Promise((wakeUp) => this.waiting.push(wakeUp));
    }
    try {
      return await action();
    } finally {
      const next = this.waiting.shift();
      if (next) next();     // hand our place over
      else this.running--;  // nobody waits, so the place is free
    }
  }
}
```

## Why it works

The slow service can now take only a few places. The other connections stay free for the payment page. The short line is as important as the limit: a very long line only moves the problem, because users wait and memory grows. A fast "no" lets the page show without suggestions.

In C#, `SemaphoreSlim` gives you the limit, and the concurrency limiter in Polly gives you the limit and the line. In Kubernetes you make bigger rooms: a separate deployment, node pool or database connection pool for the important work.

Choose the limit with real numbers: calls per second multiplied by the seconds that one call takes.

## Try next

Add a time limit for waiting: after 50 ms in the line, throw an error. Watch for a hidden fault: an action that went away must also leave the `waiting` list, or it will get a place that it never gives back.
