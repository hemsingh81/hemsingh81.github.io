---
title: The circuit breaker that never closed
kind: js
topic: Resilience
level: Medium
minutes: 25
read: dp-resilience, arch-resilience, sd-resilience
summary: Repair a circuit breaker so that it opens, tests the service again and closes.
---

## Story

A travel app asks a weather service for each trip. One day the weather service was down. Every trip page waited for it, and soon the whole app was slow. So Amit added a circuit breaker: after three errors, the app stops calling the weather service and shows the page without weather.

It worked, but too well. The weather service was healthy again after two minutes. The app still showed no weather the next morning, until somebody started it again. Kiran, who is on call, asks you for a breaker that can also close.

## Your task

Repair the class `CircuitBreaker`. The time comes from `this.now()` in milliseconds.

1. Open the breaker after `maxFailures` errors **in a row**. A good call sets the count back to 0.
2. While it is open, `call` throws an error at once and doesn't run the action.
3. When `openMs` have passed, let **one** test call through. Other calls that come while the test call runs still get the error.
4. If the test call works, close the breaker. If it fails, keep it open for a full new `openMs`.

## Starter

```js
class CircuitBreaker {
  constructor({ maxFailures, openMs, now }) {
    this.maxFailures = maxFailures;
    this.openMs = openMs;
    this.now = now;         // a function that gives the time in ms
    this.failures = 0;
    this.openedAt = null;   // null means: the breaker is closed
    this.testing = false;   // true while one test call runs
  }

  async call(action) {
    if (this.openedAt !== null) {
      // FAULT: nobody looks at the time, so it stays open for ever
      throw new Error("Circuit is open");
    }
    try {
      // FAULT: a good call changes nothing here
      return await action();
    } catch (error) {
      this.failures++;
      if (this.failures >= this.maxFailures) this.openedAt = this.now();
      throw error;
    }
  }
}
```

## Check

```js
// A breaker with its own clock, and an action that counts how often it runs
function breakerSetup() {
  const s = { time: 5000, runs: 0 };
  s.breaker = new CircuitBreaker({ maxFailures: 3, openMs: 1000, now: () => s.time });
  s.good = async () => { s.runs++; return "sunny"; };
  s.bad = async () => { s.runs++; throw new Error("Weather is down"); };
  s.send = async (action) => { try { return await s.breaker.call(action); } catch (error) { return "error"; } };
  s.open = async () => { for (let i = 0; i < 3; i++) await s.send(s.bad); s.runs = 0; };
  return s;
}

test("Opens after 3 errors and then leaves the service alone", async () => {
  const s = breakerSetup();
  for (let i = 0; i < 3; i++) await s.send(s.bad);
  equal(s.runs, 3, "The first 3 calls must reach the service.");
  s.time += 900;
  equal(await s.send(s.good), "error", "An open breaker must throw an error.");
  equal(s.runs, 3, "An open breaker must not run the action.");
});

test("Counts only errors in a row", async () => {
  const s = breakerSetup();
  for (const action of [s.bad, s.bad, s.good, s.bad, s.bad]) await s.send(action);
  equal(await s.send(s.good), "sunny", "There were never 3 errors in a row, so the breaker must be closed.");
});

test("Closes again when the service is healthy", async () => {
  const s = breakerSetup();
  await s.open();
  s.time += 1001;
  equal(await s.send(s.good), "sunny", "After openMs, one test call must reach the service.");
  equal(await s.send(s.good), "sunny", "After a good test call, the breaker must be closed.");
  await s.send(s.bad);
  equal(await s.send(s.good), "sunny", "One new error must not open the breaker again.");
});

test("Stays open for a full new time when the test call fails", async () => {
  const s = breakerSetup();
  await s.open();
  s.time += 1001;
  await s.send(s.bad);
  equal(s.runs, 1, "One test call must reach the service.");
  s.time += 900;
  equal(await s.send(s.good), "error", "Only 900 ms have passed since the test call failed.");
  s.time += 101;
  equal(await s.send(s.good), "sunny", "Now a new test call must be allowed.");
});

test("Sends only one test call at a time", async () => {
  const s = breakerSetup();
  await s.open();
  s.time += 1001;
  let finish;
  const slow = () => { s.runs++; return new Promise((resolve) => { finish = resolve; }); };
  const first = s.send(slow);
  const others = [s.send(s.good), s.send(s.good)];
  await wait(5);
  equal(s.runs, 1, "The service is perhaps still weak. Number of calls that reached it:");
  finish("rain");
  equal(await first, "rain", "The test call must give its result.");
  equal(await Promise.all(others), ["error", "error"], "The other calls must get the error at once.");
});
```

## Hint 1

The breaker has three states. Closed: `openedAt` is null. Open: too little time has passed. Half-open: enough time has passed, and one test call may go. Write down what must change when a call works and when it fails.

## Hint 2

In the first `if`, throw only when `this.now() - this.openedAt` is less than `openMs`, or when a test call is already running. Otherwise set `this.testing = true` and go on.

## Hint 3

After a good call: `failures = 0` and `openedAt = null`. After an error, set `openedAt` to the time now when there are too many errors **or** when the breaker was already open. Set `testing` back to false in a `finally` block, so that it happens in both cases.

## Solution

```js
class CircuitBreaker {
  constructor({ maxFailures, openMs, now }) {
    this.maxFailures = maxFailures;
    this.openMs = openMs;
    this.now = now;
    this.failures = 0;
    this.openedAt = null;
    this.testing = false;
  }

  async call(action) {
    const wasOpen = this.openedAt !== null;
    if (wasOpen) {
      const tooEarly = this.now() - this.openedAt < this.openMs;
      if (tooEarly || this.testing) throw new Error("Circuit is open");
      this.testing = true; // this call is the one test call
    }
    try {
      const result = await action();
      this.failures = 0;
      this.openedAt = null; // closed
      return result;
    } catch (error) {
      this.failures++;
      if (wasOpen || this.failures >= this.maxFailures) this.openedAt = this.now();
      throw error;
    } finally {
      if (wasOpen) this.testing = false;
    }
  }
}
```

## Why it works

An open breaker helps both sides. Your app answers fast, because it doesn't wait for a service that is down. The weak service gets quiet time to become healthy. The single test call is important: if all waiting users came back in the same moment, the service could fail again.

In .NET, Polly gives you a circuit breaker. A service mesh such as Istio can do a similar job outside your code. Most libraries look at the share of errors in a time window, not only at errors in a row. That is better with many calls.

Always decide what the user sees while the breaker is open: an older value, or the page without this part.

## Try next

Ask for two good test calls before the breaker closes. Watch how long the breaker now stays open when the service works only half of the time.
