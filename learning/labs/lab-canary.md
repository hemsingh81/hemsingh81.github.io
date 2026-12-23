---
title: Is the new version worse, or is it only chance?
kind: js
topic: Operations
level: Hard
minutes: 30
read: llmops-cicd-gates, services-deployments, sre-slos
summary: Decide with numbers and not with feelings if a new version may go on, must wait or goes back.
---

## Story

Manoj sends 5% of the users to a new version first. This is called a canary release. A script compares the errors. If the new version has a higher error rate, it goes back.

In three weeks, the script stopped eleven good versions. Once, 4 of 120 requests failed, and the old version had only 2.5%. "That was chance," says Kiran. So Manoj made the script more patient. The next version was really broken. 8 of the first 10 requests failed, but the script waited for 500 requests before it looked. The script needs a third answer: "I don't know yet."

## Your task

A version is `{ total, failed }`, the number of requests and of failed requests. The gap is the error rate of the new version minus the rate of the old one.

1. Write `noise(old, next)`, the gap that chance alone can easily make: `2 * Math.sqrt(p * (1 - p) * (1 / old.total + 1 / next.total))`. Here `p` is the error rate of both versions together.
2. Repair `decide(old, next, { maxWorse, minRequests, minFailed })`. Return `"go back"` if the gap is bigger than `maxWorse` **and** bigger than the noise, and the new version has at least `minFailed` failed requests. Don't wait for `minRequests` here.
3. Return `"go on"` if the gap plus the noise is at most `maxWorse`, and the new version has at least `minRequests` requests.
4. In all other cases, return `"wait"`. Without requests in one of the versions, also return `"wait"`.

## Starter

```js
const rate = (version) => version.failed / version.total;

function noise(old, next) {
  return 0; // your work
}

function decide(old, next, { maxWorse, minRequests, minFailed }) {
  // Manoj added this check later.
  if (next.total < minRequests) return "wait";

  // A higher error rate means: go back.
  if (rate(next) > rate(old)) return "go back";
  return "go on";
}

// The new version may be worse by 1 point at most: 0.01
const rules = { maxWorse: 0.01, minRequests: 500, minFailed: 5 };
const oldVersion = { total: 10000, failed: 250 };

console.log("4 of 120:", decide(oldVersion, { total: 120, failed: 4 }, rules));
console.log("8 of 10:", decide(oldVersion, { total: 10, failed: 8 }, rules));
console.log("126 of 5,000:", decide(oldVersion, { total: 5000, failed: 126 }, rules));
```

## Check

```js
const checkRules = { maxWorse: 0.01, minRequests: 500, minFailed: 5 };
const checkDecide = (old, next, rules = checkRules) => decide({ total: old[1], failed: old[0] }, { total: next[1], failed: next[0] }, rules);

test("The noise gets smaller when there are more requests", () => {
  const at = (n) => noise({ total: n, failed: n / 10 }, { total: n, failed: n / 10 });
  for (const [n, want] of [[100, 0.08485], [10000, 0.008485]]) {
    ok(typeof at(n) === "number" && Math.abs(at(n) - want) < 0.0001, `Both versions have ${n} requests, and 10% failed. Expected about ${want}, but got ${at(n)}.`);
  }
});

test("A good version may go on", () => {
  equal(checkDecide([250, 10000], [126, 5000]), "go on", "2.5% and 2.52%, with many requests.");
  equal(checkDecide([250, 10000], [20, 5000]), "go on", "The new version is even better.");
});

test("A bad version goes back", () => {
  equal(checkDecide([250, 10000], [300, 5000]), "go back", "2.5% before, 6% now, with many requests.");
});

test("A very bad version goes back early, but not after one single error", () => {
  equal(checkDecide([250, 10000], [8, 10]), "go back", "8 of the first 10 requests failed. Don't wait for 500 requests.");
  equal(checkDecide([250, 10000], [1, 1]), "wait", "One request, one error. minFailed is 5.");
});

test("Waits when the gap can be chance", () => {
  equal(checkDecide([500, 10000], [10, 120]), "wait", "5% and 8.3%. With only 120 requests, chance can make this gap.");
  equal(checkDecide([500, 10000], [30, 600]), "wait", "Both have 5%, and there are more than 500 requests. But the noise is about 1.8 points, so the new version can still be worse by more than 1 point.");
});

test("No errors in a few requests isn't a proof", () => {
  equal(checkDecide([100, 10000], [0, 100]), "wait", "0 errors, but only 100 requests. minRequests is 500.");
  equal(checkDecide([100, 10000], [0, 0]), "wait", "The new version has no requests yet.");
  equal(checkDecide([0, 0], [0, 600]), "wait", "There is no old version to compare with.");
});

test("A very small loss is allowed", () => {
  equal(checkDecide([10000, 1000000], [12000, 1000000]), "go on", "1.0% and 1.2%. With a million requests this isn't chance, but it is less than maxWorse.");
});
```

## Hint 1

The gap is one number, but the truth is somewhere around it: between the gap minus the noise and the gap plus the noise. "Go on" needs the bad end of this range to be fine.

## Hint 2

Write three questions one after the other: is there nothing to compare? Is it surely too bad? Is it surely good enough? Everything after that is "wait". So you don't need a special rule for unclear cases.

## Hint 3

For `noise`: `const p = (old.failed + next.failed) / (old.total + next.total);`. In `decide`, first check for a total of 0. Then `const gap = rate(next) - rate(old)` and `const chance = noise(old, next)`. Go back: `next.failed >= minFailed && gap > maxWorse && gap > chance`. Go on: `next.total >= minRequests && gap + chance <= maxWorse`.

## Solution

```js
const rate = (version) => version.failed / version.total;

function noise(old, next) {
  const p = (old.failed + next.failed) / (old.total + next.total);
  return 2 * Math.sqrt(p * (1 - p) * (1 / old.total + 1 / next.total));
}

function decide(old, next, { maxWorse, minRequests, minFailed }) {
  if (old.total === 0 || next.total === 0) return "wait";

  const gap = rate(next) - rate(old);
  const chance = noise(old, next);

  // Bad enough to hurt, and too big for chance. No need for many requests.
  if (next.failed >= minFailed && gap > maxWorse && gap > chance) return "go back";

  // Even with bad luck in the numbers, the loss is small enough.
  if (next.total >= minRequests && gap + chance <= maxWorse) return "go on";

  return "wait"; // we don't know yet
}
```

## Why it works

If two versions are equally good, their error rates still differ a little. With enough requests, chance alone makes a gap bigger than our noise in only about 5 of 100 looks. So a gap below the noise tells you nothing. Collect more.

The two mistakes have different prices. A bad version that goes on hurts all users. A good one that goes back costs a release. Waiting costs time. So each direction has its own rule.

Be careful: if you look every minute, chance gets many tries. Look at fixed times, or ask for two bad results in a row.

Tools such as Argo Rollouts and Flagger run these steps for you. You still choose the numbers. Compare with the old version of the same hour, not of yesterday.

## Try next

Add a second number, such as slow requests, and take the worse of the two decisions. Watch how often you get "wait" now. When should a person decide?
