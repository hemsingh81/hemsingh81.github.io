---
title: Stop the retry storm
kind: js
topic: Resilience
level: Medium
minutes: 20
read: dp-resilience, arch-resilience, net-http-resilience
summary: Repair a retry so that it waits longer each time, spreads the load and gives up in the end.
---

## Story

At 8 in the evening, the payment service of a food app became slow for ten seconds. That is a small problem. But every phone tried again at once, and again, and again. Ten times more calls arrived, and the payment service stayed down for forty minutes.

Suresh was on call that night. He found the retry code. It waits the same short time after every error, so all phones come back together. It even repeats a call with a wrong card number, which can never work. "The retry made the problem bigger," he says. Please repair it.

## Your task

Repair `callWithRetry(call, options)`. The options are `tries`, `baseMs`, `maxMs`, `sleep` and `random`.

1. Call at most `tries` times in total. After the last try, don't wait. Throw the last error to the caller.
2. Before each new try, find the limit: `baseMs`, then two times `baseMs`, then four times, and so on, but never more than `maxMs`. Wait `random()` times this limit. (This random part is called jitter.)
3. Try again only when it can help: the error has no `status` (a network error), the status is 429, or the status is 500 or more. Throw every other error at once.

## Starter

```js
// call:   an async function. It returns a result or throws an error.
// sleep:  await sleep(ms) waits. The checks pass their own version, so nobody really waits.
// random: gives a number from 0 to 1, like Math.random

function canHelp(error) {
  // FAULT: a wrong card number (status 400) is repeated too
  return true;
}

async function callWithRetry(call, { tries, baseMs, maxMs, sleep, random }) {
  for (let n = 1; n <= tries; n++) {
    try {
      return await call();
    } catch (error) {
      // FAULT: always the same wait, and the last error is lost
      await sleep(baseMs);
    }
  }
}
```

## Check

```js
// Runs callWithRetry with a call that fails with the given errors first, then answers "paid"
async function tryRetry(errors, options = {}) {
  const seen = { calls: 0, waits: [], result: undefined, error: null };
  const call = async () => {
    const error = errors[seen.calls++];
    if (error) throw error;
    return "paid";
  };
  const all = { tries: 4, baseMs: 100, maxMs: 10000, random: () => 1, sleep: async (ms) => { seen.waits.push(Math.round(ms)); }, ...options };
  try { seen.result = await callWithRetry(call, all); } catch (error) { seen.error = error; }
  return seen;
}
const failWith = (status) => Object.assign(new Error("Status " + status), { status });

test("Gives the result when the third try works", async () => {
  const seen = await tryRetry([failWith(503), new Error("Network is down")]);
  equal(seen.result, "paid", "The result of the good call must come back.");
  equal(seen.calls, 3, "Wrong number of calls.");
});

test("Gives up after 4 tries and throws the last error", async () => {
  const last = failWith(500);
  const seen = await tryRetry([failWith(503), failWith(503), failWith(503), last]);
  equal(seen.calls, 4, "Wrong number of calls.");
  ok(seen.error === last, "The caller must get the last error. Now the caller doesn't know that the payment failed.");
  equal(seen.waits.length, 3, "4 tries have 3 waits between them.");
});

test("Waits longer each time, but never longer than maxMs", async () => {
  const errors = [1, 2, 3, 4, 5].map(() => failWith(503));
  const seen = await tryRetry(errors, { tries: 6, maxMs: 500 });
  equal(seen.waits, [100, 200, 400, 500, 500], "With random() = 1, these waits are wrong.");
});

test("Uses random, so that the phones don't come back together", async () => {
  const seen = await tryRetry([failWith(503), failWith(503)], { random: () => 0.5 });
  equal(seen.waits, [50, 100], "With random() = 0.5, these waits are wrong.");
});

test("Doesn't repeat a call that can never work", async () => {
  for (const status of [400, 404]) {
    const seen = await tryRetry([failWith(status), failWith(status), failWith(status), failWith(status)]);
    equal(seen.calls, 1, `Status ${status} says that the request is wrong. Number of calls:`);
    ok(seen.error && seen.error.status === status, "The caller must get this error.");
  }
});

test("Tries again when the service says 'too many requests' (429)", async () => {
  const seen = await tryRetry([failWith(429)]);
  equal(seen.result, "paid", "Status 429 means: come back later.");
});
```

## Hint 1

Start with the end of the story. Inside `catch`, there are two cases where you must throw the error at once: this was the last try, or a new try can't help.

## Hint 2

The limit doubles each time. In JavaScript, `2 ** 3` is 8. With `n` starting at 1, the first limit needs `2 ** 0`.

## Hint 3

In `catch`: `if (n === tries || !canHelp(error)) throw error;`. Then `const limit = Math.min(maxMs, baseMs * 2 ** (n - 1));` and `await sleep(random() * limit);`.

## Solution

```js
function canHelp(error) {
  if (error.status === undefined) return true; // network error, no answer at all
  return error.status === 429 || error.status >= 500;
}

async function callWithRetry(call, { tries, baseMs, maxMs, sleep, random }) {
  for (let n = 1; n <= tries; n++) {
    try {
      return await call();
    } catch (error) {
      if (n === tries || !canHelp(error)) throw error;
      // 100, 200, 400 ... but never more than maxMs
      const limit = Math.min(maxMs, baseMs * 2 ** (n - 1));
      await sleep(random() * limit);
    }
  }
}
```

## Why it works

A service that has too much work needs fewer calls, not more. The growing wait gives it time. The random part spreads the calls, so a thousand phones don't return in the same second. The end after 4 tries protects the user too: a clear error is better than a screen that waits for ever.

In .NET you don't write this yourself. Polly and `Microsoft.Extensions.Http.Resilience` have a retry with exponential backoff and jitter. You choose the numbers and the errors.

Be careful with a payment. The first call may have worked, and only the answer was lost. Retry a payment only with an idempotency key.

## Try next

A service can send a `Retry-After` time with a 429. Put `error.retryAfterMs` on the error and wait at least this long. Watch what happens to the jitter: is it still there?
