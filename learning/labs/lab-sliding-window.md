---
title: 200 calls in one second, but the limit is 100
kind: js
topic: Resilience
level: Medium
minutes: 25
read: sd-coordination, sd-resilience
summary: Replace a counter that starts again each second with a sliding window, so that the limit is true at every moment.
---

## Story

A travel app asks a map partner for routes. The contract says: never more than 100 calls in any one second. Vivek wrote a counter that starts again at each full second. All tests are green.

On Friday the partner blocked the app for one hour. "You sent 200 calls in one second," says their report. Vivek looks at the log. 100 calls went out in the last 10 milliseconds of one second, and 100 more in the first 10 milliseconds of the next. His counter saw two correct seconds. The partner saw one very bad one. Please repair it.

## Your task

Repair `tryCall()` in the class `CallLimiter`. The options are `limit`, `windowMs` and `now`.

1. In any time of `windowMs` milliseconds, not only from one full second to the next, allow at most `limit` calls.
2. A call counts for exactly `windowMs`. A call from time 0 with a window of 1,000 still counts at 999, but not at 1,000.
3. Return `{ allowed: true, waitMs: 0 }`, or `{ allowed: false, waitMs }`. `waitMs` says after how many milliseconds the next place is free.
4. A refused call never left our app, so it doesn't count.

## Starter

```js
class CallLimiter {
  constructor({ limit, windowMs, now }) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;          // a function that gives the time in ms
    this.windowNumber = -1;
    this.count = 0;
  }

  tryCall() {
    const time = this.now();
    const windowNumber = Math.floor(time / this.windowMs);

    // Work here
    if (windowNumber !== this.windowNumber) {
      this.windowNumber = windowNumber;
      this.count = 0;
    }

    if (this.count >= this.limit) {
      return { allowed: false, waitMs: (windowNumber + 1) * this.windowMs - time };
    }
    this.count++;
    return { allowed: true, waitMs: 0 };
  }
}
```

## Check

```js
// A limiter with a clock that the checks move by hand
function limiterWithClock(limit, windowMs = 1000) {
  const clock = { time: 0 };
  const limiter = new CallLimiter({ limit, windowMs, now: () => clock.time });
  const askAt = (time) => { clock.time = time; return limiter.tryCall(); };
  return { askAt, allowedAt: (times) => times.filter((time) => askAt(time).allowed) };
}

test("Allows the calls up to the limit, and refuses the next one", async () => {
  const { allowedAt } = limiterWithClock(3);
  equal(allowedAt([5000, 5001, 5002, 5003]), [5000, 5001, 5002], "The limit is 3. Allowed at these times:");
});

test("Never lets 200 calls go around a full second", async () => {
  const { allowedAt } = limiterWithClock(100);
  const lateCalls = Array.from({ length: 100 }, () => 990), earlyCalls = Array.from({ length: 100 }, () => 1005);
  equal(allowedAt([...lateCalls, ...earlyCalls]).length, 100, "200 calls came in 15 milliseconds. Number of allowed calls:");
});

test("A place is free again after exactly one window", async () => {
  const { allowedAt } = limiterWithClock(3);
  equal(allowedAt([0, 400, 800, 999, 1000, 1001, 1399, 1400, 1799, 1800]), [0, 400, 800, 1000, 1400, 1800], "Limit 3, window 1,000. Allowed at these times:");
});

test("Refused calls don't count", async () => {
  const { allowedAt } = limiterWithClock(1);
  const every100 = Array.from({ length: 31 }, (_, i) => i * 100);
  equal(allowedAt(every100), [0, 1000, 2000, 3000], "Somebody asks every 100 ms, the limit is 1 per second. Allowed at these times:");
});

test("Says how long to wait, and this time is right", async () => {
  const { askAt } = limiterWithClock(2);
  askAt(100); askAt(700);
  equal(askAt(800), { allowed: false, waitMs: 300 }, "Calls went out at 100 and 700. Now it is 800.");
  equal(askAt(1100), { allowed: true, waitMs: 0 }, "After the wait, the call must go.");
  equal(askAt(1100), { allowed: false, waitMs: 600 }, "Now the calls from 700 and 1100 count.");
});

test("Is right for a long, mixed traffic", async () => {
  const { askAt } = limiterWithClock(10);
  const sent = [];
  let time = 0;
  for (let i = 0; i < 3000; i++) {
    time += (i * 7919) % 131 < 40 ? 3 : (i * 31) % 90;
    const busy = sent.filter((t) => t > time - 1000).length;
    const { allowed } = askAt(time);
    if (allowed) sent.push(time);
    ok(!(allowed && busy >= 10), `At ${time} ms, ${busy} calls went out in the last second already. One more was allowed.`);
    ok(allowed || busy >= 10, `At ${time} ms, only ${busy} calls went out in the last second. The limit is 10, but the call was refused.`);
  }
});
```

## Hint 1

A counter knows how many calls there were, but not when. What must you keep, so that you can look back exactly one second from any moment?

## Hint 2

Keep a list with the times of the allowed calls. At each question, first remove the times that are too old: `time - windowMs` or earlier. Then count what is left.

## Hint 3

The oldest time is the first in the list: `while (this.calls.length && this.calls[0] <= time - this.windowMs) this.calls.shift();`. If the list still has `limit` times, the next place is free at `this.calls[0] + this.windowMs`. Add the new time only when the call is allowed.

## Solution

```js
class CallLimiter {
  constructor({ limit, windowMs, now }) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
    this.calls = [];   // the times of the allowed calls, the oldest first
  }

  tryCall() {
    const time = this.now();

    // Forget the calls that are one full window old
    while (this.calls.length && this.calls[0] <= time - this.windowMs) this.calls.shift();

    if (this.calls.length >= this.limit) {
      // The next place is free when the oldest call leaves the window
      return { allowed: false, waitMs: this.calls[0] + this.windowMs - time };
    }
    this.calls.push(time); // only a call that really goes out
    return { allowed: true, waitMs: 0 };
  }
}
```

## Why it works

The window now moves with the clock. At every moment we look back exactly one second, so there is no border where the count starts again.

A token bucket doesn't keep this promise. A full bucket allows 100 calls at once, and new tokens come during the same second. It is good for smooth traffic, but not for a hard limit in a contract.

The price is memory: one time for each allowed call. For big limits, people cut the window into small parts and count each part. In .NET, `SlidingWindowRateLimiter` does this. It is a little less exact in time, but much smaller.

With several servers, all of them share the limit of the partner. Then the list belongs in a shared store such as Redis.

## Try next

Keep ten counters of 100 ms each, not a list of times. Run the checks again. Which ones fail now, and would the partner notice it?
