---
title: A thousand requests, one database query
kind: js
topic: System design
level: Medium
minutes: 20
read: sd-caching, sc-s1-c3, sa-m11
summary: When many users miss the cache together, load the value only once.
---

## Story

A cricket site shows the score from a cache. The database query for the score is heavy, but it runs only when the cache is empty. On a normal day this is perfect.

During the final, the cache entry ended at 9:15. In this moment 1,000 people asked for the score. All of them saw an empty cache, and all of them started the same heavy query. The database stopped for six minutes. This is called a cache stampede.

Rahul looks after the database. "They all want the same answer," he says. "One query is enough. The others can wait for it." Please repair the cache.

## Your task

Repair `createCache(load)`. `load(key)` is the slow query. It returns a promise.

1. `get(key)` returns the value from the cache, if it is there.
2. If many callers ask for the same missing key together, run `load` once. All callers get this one answer.
3. Different keys don't wait for each other.
4. If `load` fails, all waiting callers get the error. The error isn't saved: the next `get` tries again.

## Starter

```js
function createCache(load) {
  const values = new Map();    // key -> the value
  const running = new Map();   // key -> the promise of a load that runs now (not used yet)

  return {
    async get(key) {
      if (values.has(key)) return values.get(key);

      // FAULT: while we wait here, 999 others come to this line too
      const value = await load(key);

      values.set(key, value);
      return value;
    },
  };
}
```

## Check

```js
// Waits for a promise, but not for ever, so that a hanging call can't stop the checks
const answerOf = (promise) => Promise.race([
  promise.then((value) => ({ value }), (error) => ({ error: error.message })),
  wait(150).then(() => ({ hangs: true })),
]);

test("1,000 callers start only one query", async () => {
  let loads = 0;
  const cache = createCache(async (key) => { loads++; await wait(5); return `${key}: 241/6`; });
  const all = await answerOf(Promise.all(Array.from({ length: 1000 }, () => cache.get("final"))));
  equal(loads, 1, "Number of queries:");
  ok(all.value && all.value.length === 1000 && all.value.every((v) => v === "final: 241/6"), "Every caller must get the score.");
});

test("A caller who comes a little later joins the running query", async () => {
  let loads = 0;
  const cache = createCache(async () => { loads++; await wait(15); return "241/6"; });
  const first = cache.get("final");
  await wait(4);
  equal((await answerOf(Promise.all([first, cache.get("final")]))).value, ["241/6", "241/6"], "Both must get the score.");
  equal(loads, 1, "Number of queries:");
});

test("Takes the value from the cache afterwards", async () => {
  let loads = 0;
  const cache = createCache(async () => { loads++; return "241/6"; });
  await cache.get("final"); await cache.get("final");
  equal(await cache.get("final"), "241/6", "The value must stay in the cache.");
  equal(loads, 1, "Number of queries:");
});

test("Different keys don't wait for each other", async () => {
  const cache = createCache((key) => (key === "slow" ? new Promise(() => {}) : Promise.resolve("score of " + key)));
  cache.get("slow");
  equal(await answerOf(cache.get("semi-final")), { value: "score of semi-final" }, "The query for another match is slow, but this one is fast.");
});

test("All callers get the error, and the next one tries again", async () => {
  let loads = 0;
  const cache = createCache(async () => { loads++; await wait(3); if (loads === 1) throw new Error("Database is down"); return "241/6"; });
  const down = { error: "Database is down" };
  equal(await Promise.all([1, 2, 3].map(() => answerOf(cache.get("final")))), [down, down, down], "The three callers must know about the error.");
  equal(loads, 1, "Three callers together, number of queries:");
  await wait(2);
  equal(await answerOf(cache.get("final")), { value: "241/6" }, "The database is healthy again, so this must work.");
  equal(loads, 2, "Number of queries after the second try:");
});
```

## Hint 1

A promise is a value like any other value. You can put it into a `Map` and give the same promise to many callers. Each of them can `await` it.

## Hint 2

Before you start `load`, look into `running`. If there is a promise for this key, return it. If not, start `load`, and put the promise into `running` **without** an `await` before it.

## Hint 3

Remove the key from `running` when the load ends, good or bad. A small async function with `try` and `finally` does this well: in `try`, load and save the value; in `finally`, `running.delete(key)`.

## Solution

```js
function createCache(load) {
  const values = new Map();    // key -> the value
  const running = new Map();   // key -> the promise of a load that runs now

  async function loadAndSave(key) {
    try {
      const value = await load(key);
      values.set(key, value);
      return value;
    } finally {
      running.delete(key); // also after an error, so the next caller can try again
    }
  }

  return {
    async get(key) {
      if (values.has(key)) return values.get(key);
      // No await between this look and the set, so nobody can come in between
      if (!running.has(key)) running.set(key, loadAndSave(key));
      return running.get(key);
    },
  };
}
```

## Why it works

The fault was the time between "the cache is empty" and "the value is saved". During this time, every caller started the same work. Now the first caller leaves a note: "this is on its way". The others wait for the same promise. This is often called single flight or request coalescing.

JavaScript runs one piece of code at a time, so a `Map` is enough. In C#, many threads run together, so you need a `SemaphoreSlim` for each key, or `HybridCache`, which does this for you.

This works inside one server. With ten servers you can have ten queries, and that is usually fine. If one query is still too heavy, use a short lock in Redis.

## Try next

Give each value an end time, so that the cache becomes empty after one second. Then give many keys the same end time and watch how many loads start together. A small random part in the end time spreads them.
