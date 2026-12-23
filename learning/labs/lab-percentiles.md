---
title: The average that hides the pain
kind: js
topic: Performance
level: Easy
minutes: 20
read: sre-slos, perf-m07
summary: Work out p50, p95 and p99, and see why a good average can hide very slow requests.
---

## Story

The dashboard is green. The average answer time of the ticket shop is 385 ms, and the limit is 500 ms. But customers write angry messages: "I waited for ages!" Kiran is on call and looks at the single times. 90 of 100 requests need only 95 ms, but 10 of 100 need 3,000 ms. The average mixes both groups and shows a time that nobody really has. She wants percentiles. The p95 is a time such that 95% of all requests are as fast or faster. A percentile function is already there, but it gives strange numbers.

## Your task

1. Repair `percentile(times, p)`. Sort the times from small to big and take the one at place `p * times.length / 100`, rounded up. The first place is 1.
2. For an empty list, return `null`.
3. Don't change the list `times`.
4. Repair `isHealthy(times, limitMs)`: return `true` when the p95 is not more than the limit. An empty list is healthy.

## Starter

```js
function percentile(times, p) {
  // Two faults: look at the order of the sorted numbers,
  // and look at what happens to the list of the caller.
  times.sort();

  // Is this the right place in the list? Remember that an index starts at 0.
  const index = Math.floor((p * times.length) / 100);
  return times[index];
}

function average(times) {
  return times.reduce((sum, time) => sum + time, 0) / times.length;
}

function isHealthy(times, limitMs) {
  // This line keeps the dashboard green.
  return average(times) <= limitMs;
}

const lastMinute = [...Array(90).fill(95), ...Array(10).fill(3000)];
console.log("average:", average(lastMinute));
console.log("p50:", percentile(lastMinute, 50));
console.log("p95:", percentile(lastMinute, 95));
console.log("healthy:", isHealthy(lastMinute, 500));
```

## Check

```js
const checkFill = (n, value) => Array(n).fill(value);
// The numbers 1 to 100, mixed, but the same every time.
const checkMixed = () => Array.from({ length: 100 }, (_, i) => ((i * 37) % 100) + 1);

test("Numbers are sorted as numbers", () => {
  equal(percentile([900, 1000, 95, 200, 30], 50), 200, "The times are 30, 95, 200, 900 and 1000. The one in the middle is 200.");
});

test("p50, p95 and p99 take the right place", () => {
  equal([50, 95, 99].map((p) => percentile(checkMixed(), p)), [50, 95, 99], "The list has the numbers 1 to 100.");
  equal(percentile([10, 20, 30], 50), 20, "3 times: place 1.5 is rounded up to 2.");
});

test("The edges work: one time, p100 and an empty list", () => {
  equal(percentile([42], 95), 42, "There is only one time.");
  equal(percentile(checkMixed(), 100), 100, "p100 is the slowest time.");
  equal(percentile([], 95), null, "Without times there is no percentile.");
});

test("The list of the caller keeps its order", () => {
  const times = [300, 100, 200];
  percentile(times, 50);
  equal(times, [300, 100, 200], "percentile changed the list that it got.");
});

test("10 slow requests of 100 are not healthy", () => {
  const times = [...checkFill(90, 95), ...checkFill(10, 3000)];
  equal(isHealthy(times, 500), false, "The average is fine, but 10 customers waited for 3 seconds.");
});

test("One slow request of 100 is still healthy", () => {
  equal(isHealthy([...checkFill(99, 95), 60000], 500), true, "The p95 is 95 ms. One very slow request makes only the average bad.");
  equal(isHealthy([], 500), true, "No requests, no problem.");
});
```

## Hint 1

In JavaScript, `sort()` without a function compares the values as text. Then 1000 comes before 200, because "1" comes before "2". In C# this doesn't happen. How can you tell `sort` to compare numbers?

## Hint 2

Use `(a, b) => a - b` as the compare function. And make a copy first with `[...times]`, because `sort` changes the list itself.

## Hint 3

`Math.ceil(p * sorted.length / 100)` gives the place, and the first place is 1. The index starts at 0, so take 1 away. In `isHealthy`, use `percentile(times, 95)`. In JavaScript `null <= 500` is `true`, but an extra line for the empty list is easier to read.

## Solution

```js
function percentile(times, p) {
  if (times.length === 0) return null;

  const sorted = [...times].sort((a, b) => a - b); // a copy, sorted as numbers
  const place = Math.ceil((p * sorted.length) / 100); // the first place is 1
  return sorted[place - 1];
}

function isHealthy(times, limitMs) {
  if (times.length === 0) return true;
  return percentile(times, 95) <= limitMs;
}
```

## Why it works

An average mixes fast and slow requests into one number. Percentiles keep them apart. The p50 is the normal customer. The p95 and the p99 show the customers with pain. If one page makes 20 calls, many visitors meet at least one slow call, so the slow end matters more than you think.

In a real system you don't keep every time. Tools such as Prometheus count the times in groups, and Azure Monitor has `percentile()` in its query language. The result is then often a close guess. One warning: never take the average of the p95 of five servers. That number has no meaning. Put the raw data or the groups together first.

## Try next

Make 6 slow requests of 100, then 5, then 4. Watch p95 and p99. When does p95 become good, and what does p99 still show you?
