---
title: The rate limiter with a hole
kind: js
topic: Resilience
level: Medium
minutes: 25
read: sd-resilience, sd-case-url-shortener
summary: Replace a limiter that opens fully once a second with a token bucket that fills slowly.
---

## Story

A train ticket site gives each customer 5 quick searches and then 2 searches per second. The code looks right, and all its tests pass. But Manoj sees something strange in the graphs: some customers send 5 calls, wait for the next second, and send 5 again. They get more than two times the agreed speed, and the search database suffers every second.

The limiter opens completely once a second. Manoj wants a token bucket. Think of a small bucket with 5 coins. Each search costs one coin, and new coins drop in slowly, all the time.

## Your task

Repair `allow(customer)` in the class `RateLimiter`. It returns `true` when the search may go, and `false` when not.

1. A new customer starts with a full bucket of `capacity` tokens. Each allowed search takes one token.
2. New tokens come steadily: `perSecond` tokens for each second that passed. Half a second gives half of them.
3. Parts of a token are not lost. The bucket never holds more than `capacity`.
4. Each customer has an own bucket.

## Starter

```js
class RateLimiter {
  constructor({ capacity, perSecond, now }) {
    this.capacity = capacity;
    this.perSecond = perSecond;
    this.now = now;             // a function that gives the time in ms
    this.buckets = new Map();   // customer -> { tokens, lastTime }
  }

  allow(customer) {
    const time = this.now();
    let bucket = this.buckets.get(customer);
    if (!bucket) {
      bucket = { tokens: this.capacity, lastTime: time };
      this.buckets.set(customer, bucket);
    }

    // FAULT: after one second the bucket is full again, all at once
    if (time - bucket.lastTime >= 1000) {
      bucket.tokens = this.capacity;
      bucket.lastTime = time;
    }

    if (bucket.tokens < 1) return false;
    bucket.tokens -= 1;
    return true;
  }
}
```

## Check

```js
function limiterSetup() {
  const s = { time: 50000 };
  s.limiter = new RateLimiter({ capacity: 5, perSecond: 2, now: () => s.time });
  // Asks n times at the same moment and counts how often the answer is yes
  s.ask = (n, customer = "Raju") => { let yes = 0; for (let i = 0; i < n; i++) if (s.limiter.allow(customer)) yes++; return yes; };
  return s;
}

test("Allows 5 quick searches and then stops", async () => {
  const s = limiterSetup();
  equal(s.ask(8), 5, "Allowed searches in the first moment:");
  equal(s.limiter.allow("Raju"), false, "An empty bucket must answer false.");
});

test("Gives only 2 new searches after one second", async () => {
  const s = limiterSetup();
  s.ask(5);
  s.time += 1000;
  equal(s.ask(8), 2, "Allowed searches after one second:");
});

test("Fills slowly, not once a second", async () => {
  const s = limiterSetup();
  s.ask(5);
  s.time += 500;
  equal(s.ask(8), 1, "Allowed searches after half a second:");
});

test("Keeps the parts of a token", async () => {
  const s = limiterSetup();
  s.ask(5);
  let yes = 0;
  for (let i = 0; i < 8; i++) { s.time += 250; yes += s.ask(1); }
  equal(yes, 4, "One question every 250 ms for 2 seconds. Allowed searches:");
});

test("Never holds more than 5 tokens", async () => {
  const s = limiterSetup();
  s.ask(2);
  s.time += 3600000;
  equal(s.ask(20), 5, "Allowed searches after one quiet hour:");
});

test("Has an own bucket for each customer", async () => {
  const s = limiterSetup();
  s.ask(8, "Raju");
  equal(s.ask(8, "Geeta"), 5, "Raju used his searches, but Geeta is new. Allowed searches for Geeta:");
  s.time += 1000;
  equal([s.ask(8, "Raju"), s.ask(8, "Geeta")], [2, 2], "Both wait one second. Allowed searches:");
});
```

## Hint 1

You don't need a timer that drops tokens in. It is enough to work out, at each question, how many tokens came since the last question.

## Hint 2

The time that passed is `time - bucket.lastTime` in milliseconds. Divide it by 1000 and multiply it by `perSecond`. Tokens can be 0.5, and that is fine. Don't round.

## Hint 3

Replace the whole `if` with three steps: work out `newTokens`, set `bucket.tokens = Math.min(this.capacity, bucket.tokens + newTokens)`, and set `bucket.lastTime = time`. Do this at every question, also when the answer is false.

## Solution

```js
class RateLimiter {
  constructor({ capacity, perSecond, now }) {
    this.capacity = capacity;
    this.perSecond = perSecond;
    this.now = now;
    this.buckets = new Map();
  }

  allow(customer) {
    const time = this.now();
    let bucket = this.buckets.get(customer);
    if (!bucket) {
      bucket = { tokens: this.capacity, lastTime: time };
      this.buckets.set(customer, bucket);
    }

    // How many tokens came since the last question? 0.5 is fine.
    const newTokens = ((time - bucket.lastTime) / 1000) * this.perSecond;
    bucket.tokens = Math.min(this.capacity, bucket.tokens + newTokens);
    bucket.lastTime = time;

    if (bucket.tokens < 1) return false;
    bucket.tokens -= 1;
    return true;
  }
}
```

## Why it works

The bucket has two numbers with two jobs. The capacity allows a short burst, because real people click quickly for a moment. The fill rate sets the speed over a long time. There is no border between two seconds where the full limit opens again.

It is also cheap: two numbers for each customer, and no timer. In ASP.NET Core you get this as `TokenBucketRateLimiter`. API gateways have rate limits too.

With several servers, each server has its own buckets, so a customer can get more than you planned. Then the two numbers live in a shared store such as Redis, and one small script reads and changes them in one step. Answer a refused call with status 429.

## Try next

Return the waiting time too: how many milliseconds until the next token? An API sends this as `Retry-After`. Watch the value go down when you ask again after 100 ms.
