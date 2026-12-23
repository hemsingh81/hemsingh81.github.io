---
title: Old news now, fresh news soon
kind: js
topic: System design
level: Medium
minutes: 25
read: sd-caching, react-server-state
summary: Give the old value at once and load the new one in the background.
---

## Story

A news site keeps its front page in a cache for one minute. To make a new page takes three seconds. So once a minute, some unlucky readers look at an empty screen for three seconds. And when the page builder has a problem, all readers see an error, although a good page from one minute ago was there.

Divya, the product manager, asks: "Does a reader really care if the page is 70 seconds old?" No. So show the old page at once, and make the new one in the background. Only a very old page isn't good enough.

## Your task

Repair `get()` in `createPageCache({ load, freshMs, maxMs, now })`. The age of a page is the time since it was saved.

1. Age up to `freshMs`: return the saved page. Don't load.
2. Older, but not older than `maxMs`: return the old page **at once** and load a new one in the background. Only one background load may run at a time.
3. If the background load fails, keep the old page. The reader sees no error, and a later `get` tries again.
4. No page yet, or older than `maxMs`: wait for the new page.

## Starter

```js
function createPageCache({ load, freshMs, maxMs, now }) {
  let page = null;          // the saved page
  let savedAt = 0;          // the time when we saved it
  let refreshing = false;   // true while a background load runs (not used yet)

  // Loads a new page and saves it
  async function refresh() {
    const newPage = await load();
    page = newPage;
    savedAt = now();
    return page;
  }

  return {
    async get() {
      const age = now() - savedAt;
      if (page !== null && age <= freshMs) return page;

      // FAULT: every reader waits here, also when we have a page that is only a little old
      return await refresh();
    },
  };
}
```

## Check

```js
// A cache with its own clock. "mode" says what the page builder does: "ok", "fails" or "slow" (never ends)
function pageSetup() {
  const s = { time: 100000, loads: 0, mode: "ok" };
  s.cache = createPageCache({
    freshMs: 1000, maxMs: 10000, now: () => s.time,
    load: async () => {
      const n = ++s.loads;
      if (s.mode === "slow") await new Promise(() => {});
      await wait(2);
      if (s.mode === "fails") throw new Error("Page builder is down");
      return "page " + n;
    },
  });
  // Waits for the page, but not for ever
  s.read = () => Promise.race([s.cache.get().catch((error) => "ERROR " + error.message), wait(100).then(() => "still waiting")]);
  return s;
}

test("Loads the first page and keeps it while it is fresh", async () => {
  const s = pageSetup();
  equal(await s.read(), "page 1", "The first reader must get the first page.");
  s.time += 900;
  equal(await s.read(), "page 1", "The page is still fresh.");
  equal(s.loads, 1, "Number of loads:");
});

test("Shows the old page at once, also when the new one takes long", async () => {
  const s = pageSetup();
  await s.read();
  s.time += 2000; s.mode = "slow";
  equal(await s.read(), "page 1", "The page is a little old, but the reader must not wait.");
  equal(s.loads, 2, "A new load must start in the background. Number of loads:");
});

test("Shows the new page to the next reader", async () => {
  const s = pageSetup();
  await s.read();
  s.time += 2000;
  equal(await s.read(), "page 1", "This reader gets the old page.");
  await wait(10);
  equal(await s.read(), "page 2", "The background load is ready, so this reader gets the new page.");
  equal(s.loads, 2, "Number of loads:");
});

test("Runs only one background load for many readers", async () => {
  const s = pageSetup();
  await s.read();
  s.time += 2000;
  await Promise.all(Array.from({ length: 50 }, () => s.read()));
  await wait(10);
  equal(s.loads, 2, "One first load and one background load. Number of loads:");
});

test("Keeps the old page when the page builder is down, and tries again later", async () => {
  const s = pageSetup();
  await s.read();
  s.time += 2000; s.mode = "fails";
  equal(await s.read(), "page 1", "The reader must not see this error.");
  await wait(10);
  equal(await s.read(), "page 1", "The background load failed, but the old page is still good.");
  await wait(10);
  s.mode = "ok";
  await s.read(); await wait(10);
  const now = await s.read();
  ok(now !== "page 1" && now.startsWith("page "), "The page builder works again, but the reader still gets: " + now);
});

test("Doesn't show a page that is too old", async () => {
  const s = pageSetup();
  await s.read();
  s.time += 20000;
  equal(await s.read(), "page 2", "This page is older than maxMs, so the reader must wait for a new one.");
});
```

## Hint 1

There are three cases now: fresh, a little old, and too old. The starter knows only two. Add the case in the middle.

## Hint 2

To do work in the background, call the async function **without** `await`. In C# you know this as "fire and forget". But then nobody catches its error, so add `.catch(...)`.

## Hint 3

In the middle case: if `refreshing` is false, set it to true, then call `refresh().catch(() => {}).finally(() => { refreshing = false; })` without `await`. Then return `page`.

## Solution

```js
function createPageCache({ load, freshMs, maxMs, now }) {
  let page = null;
  let savedAt = 0;
  let refreshing = false;

  async function refresh() {
    const newPage = await load();
    page = newPage;
    savedAt = now();
    return page;
  }

  function refreshInBackground() {
    if (refreshing) return;
    refreshing = true;
    refresh()                              // no await: the reader goes on
      .catch(() => {})                     // keep the old page; write a log line here
      .finally(() => { refreshing = false; });
  }

  return {
    async get() {
      const age = now() - savedAt;
      if (page !== null && age <= freshMs) return page;
      if (page !== null && age <= maxMs) {
        refreshInBackground();
        return page;
      }
      return await refresh();
    },
  };
}
```

## Why it works

There are two different questions. "When should I look for something new?" and "When is it too old to show?" A normal cache has one time for both. Here `freshMs` answers the first and `maxMs` the second. Between them, readers get speed, and the page builder gets time. A short failure isn't visible at all.

HTTP has this idea: `Cache-Control: max-age=60, stale-while-revalidate=600`. Many CDNs support it; check the current docs of yours. TanStack Query does the same in a React app.

Don't use it where an old value is wrong: a bank balance at the moment of payment, or the last free seat in a train.

## Try next

Let 50 readers come when the page is too old. Watch the number of loads: each reader starts one. Repair this with one shared promise, as in the lab about the thousand requests.
