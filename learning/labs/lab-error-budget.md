---
title: Wake me up only when it matters
kind: js
topic: Performance
level: Medium
minutes: 25
read: sre-slos, sre-burn-rate
summary: Work out the error budget and the burn rate, and send an alert only when the budget goes down fast.
---

## Story

Suresh is on call. The payment service wakes him up 11 times in one night, each time because of one or two failed requests. In the morning he is so tired that he misses the one real problem. Kiran says, "We promised 99.9% good requests in 30 days. That is our goal, the SLO. So 1 of 1,000 requests may fail. This is our error budget. Let us spend it, and only wake up when it goes down too fast." The speed has a name too: the burn rate. At a burn rate of 1, the budget lasts exactly 30 days.

## Your task

`slo` is a number such as `0.999`. `total` and `failed` are numbers of requests.

1. `errorBudget(slo, total)`: how many requests may fail? For 0.999 and 100,000 it is 100.
2. `budgetLeft(slo, total, failed)`: the part that is left. 1 is all, 0 is nothing, and less than 0 means too much is spent.
3. `burnRate(slo, total, failed)`: the real error rate divided by the allowed error rate. Without requests it is 0.
4. `shouldPage(slo, longWindow, shortWindow)`: `true` only if the burn rate is more than 14.4 in both windows. A window is `{ total, failed }`.

## Starter

```js
function errorBudget(slo, total) {
  // Fault: this is the number of good requests that we promised.
  return total * slo;
}

function budgetLeft(slo, total, failed) {
  // Fault: this doesn't use the budget.
  return 1 - failed / total;
}

function burnRate(slo, total, failed) {
  // Not finished: this is only the real error rate.
  return failed / total;
}

function shouldPage(slo, longWindow, shortWindow) {
  // This line woke Suresh up 11 times.
  return shortWindow.failed > 0;
}

const goal = 0.999;
console.log("budget:", errorBudget(goal, 100000));
console.log("left:", budgetLeft(goal, 100000, 25));
console.log("burn rate:", burnRate(goal, 1000, 20));
console.log("wake up:", shouldPage(goal, { total: 60000, failed: 30 }, { total: 5000, failed: 2 }));
```

## Check

```js
const checkNear = (a, b, m) => ok(typeof a === "number" && Math.abs(a - b) < 0.0001, `${m} Expected about ${b}, but got ${a}.`);

test("The error budget is the number of requests that may fail", () => {
  checkNear(errorBudget(0.999, 100000), 100, "The goal is 99.9% of 100,000 requests.");
  checkNear(errorBudget(0.99, 5000), 50, "The goal is 99% of 5,000 requests.");
});

test("The budget that is left goes from 1 down, also below 0", () => {
  checkNear(budgetLeft(0.999, 100000, 0), 1, "Nothing has failed.");
  checkNear(budgetLeft(0.999, 100000, 25), 0.75, "25 of 100 allowed failures are used.");
  checkNear(budgetLeft(0.999, 100000, 150), -0.5, "150 failures, but only 100 are allowed.");
});

test("The burn rate compares the real errors with the allowed errors", () => {
  checkNear(burnRate(0.999, 100000, 100), 1, "Exactly as many errors as allowed.");
  checkNear(burnRate(0.999, 1000, 20), 20, "2% of the requests fail, but only 0.1% is allowed.");
  checkNear(burnRate(0.99, 1000, 20), 2, "2% of the requests fail, and 1% is allowed.");
});

test("A quiet hour without requests has a burn rate of 0", () => {
  equal(burnRate(0.999, 0, 0), 0, "There were no requests, so nothing burns.");
});

test("A few errors don't wake anybody up", () => {
  equal(shouldPage(0.999, { total: 60000, failed: 30 }, { total: 5000, failed: 2 }), false, "The burn rate is below 1 in both windows.");
  equal(shouldPage(0.999, { total: 0, failed: 0 }, { total: 0, failed: 0 }), false, "There were no requests.");
});

test("Wakes somebody up only when both windows burn fast", () => {
  equal(shouldPage(0.999, { total: 60000, failed: 1200 }, { total: 5000, failed: 150 }), true, "The burn rates are 20 and 30.");
  equal(shouldPage(0.999, { total: 60000, failed: 1200 }, { total: 5000, failed: 1 }), false, "The problem is already over: the short window is fine.");
  equal(shouldPage(0.999, { total: 60000, failed: 60 }, { total: 5000, failed: 150 }), false, "It is only a short peak: the long window is fine.");
});
```

## Hint 1

If 99.9% must be good, then 0.1% may be bad. In code this is `1 - slo`. You need this number in the first three functions.

## Hint 2

`budgetLeft` can use `errorBudget`: how many failures are used, compared with how many are allowed? In `burnRate`, look at `total` first, because 0 divided by 0 is `NaN`.

## Hint 3

The burn rate is `(failed / total) / (1 - slo)`. In `shouldPage`, call `burnRate` for each window and join the two checks with `&&`: both must be more than 14.4.

## Solution

```js
function errorBudget(slo, total) {
  return total * (1 - slo); // the part that may fail
}

function budgetLeft(slo, total, failed) {
  return 1 - failed / errorBudget(slo, total);
}

function burnRate(slo, total, failed) {
  if (total === 0) return 0; // no requests, no errors
  const realErrorRate = failed / total;
  const allowedErrorRate = 1 - slo;
  return realErrorRate / allowedErrorRate;
}

function shouldPage(slo, longWindow, shortWindow) {
  const fast = (w) => burnRate(slo, w.total, w.failed) > 14.4;
  return fast(longWindow) && fast(shortWindow);
}
```

## Why it works

An alert on every error doesn't look at the goal. The burn rate does. The number 14.4 comes from a simple idea: at this speed, one hour uses 2% of the budget of 30 days. That is worth a phone call at night.

The long window, for example 1 hour, shows that the problem is real and not only a short peak. The short window, for example 5 minutes, shows that it is still going on. So the alert also stops soon after the repair. Teams usually add a second, slower alert that makes a ticket and doesn't wake anybody. You can build such rules in Prometheus or Azure Monitor. When the budget is empty, many teams stop new releases and repair first.

## Try next

Change the goal from 0.999 to 0.99 and run the same windows again. Watch how the burn rate becomes ten times smaller. A stricter goal means more calls at night, so choose it with care.
