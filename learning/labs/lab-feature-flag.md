---
title: The button that came and went
kind: js
topic: Architecture
level: Easy
minutes: 20
read: services-deployments, azs-observability-devops
summary: Show a new feature to a steady 10% of the users, and keep them in when you go to 25%.
---

## Story

Divya, the product manager, wants to try a new "Buy now" button with 10% of the users. If the numbers are good, 25% will see it, then everybody. A feature flag does this: a switch in the code that is on for some users.

The first day went well. Then she changed 10 to 25, and users complained: "I had the button yesterday. Now it is gone!" There was a second problem. The same users got every new feature first, always. Usha tested five half-ready features in one week, and she is tired of it.

Karan looked at the flag code. It is one short line, with two faults.

## Your task

Repair `isOn(flag, userId, percent)`. It returns `true` or `false`.

1. The same flag, user and percent always give the same answer.
2. With 10 percent, about 10% of the users have the feature. With 0 nobody has it, with 100 everybody.
3. When `percent` grows, every user who had the feature keeps it.
4. Two different flags choose different users.

`hash(text)` is ready. It turns a text into a big number, always the same one for the same text.

## Starter

```js
// Ready to use: turns a text into a number from 0 to 4294967295. Don't change it.
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function isOn(flag, userId, percent) {
  // Each user gets a number from 0 to 99. The feature is on when the number is small enough.
  // FAULT 1: what happens to this number when percent changes?
  // FAULT 2: is this number different for another flag?
  const number = hash(userId + "/" + percent) % 100;
  return number < percent;
}
```

## Check

```js
const flagUsers = Array.from({ length: 10000 }, (_, i) => "user-" + i);
const usersWith = (flag, percent) => flagUsers.filter((id) => isOn(flag, id, percent) === true);

test("Gives the same user the same answer each time", async () => {
  equal(usersWith("buy-now", 10), usersWith("buy-now", 10), "The second visit gave another answer.");
});

test("Shows the feature to about 10% of the users", async () => {
  const part = usersWith("buy-now", 10).length / 100;
  ok(part >= 8 && part <= 12, `The feature is on for ${part}% of the users.`);
});

test("0 percent is nobody and 100 percent is everybody", async () => {
  equal(usersWith("buy-now", 0).length, 0, "With 0 percent, number of users:");
  equal(usersWith("buy-now", 100).length, 10000, "With 100 percent, number of users:");
});

test("Nobody loses the feature when the percent grows", async () => {
  const steps = [1, 10, 25, 50, 100];
  for (let i = 1; i < steps.length; i++) {
    const now = new Set(usersWith("buy-now", steps[i]));
    const lost = usersWith("buy-now", steps[i - 1]).filter((id) => !now.has(id)).length;
    equal(lost, 0, `From ${steps[i - 1]}% to ${steps[i]}%: number of users who lost the button:`);
  }
});

test("Another feature goes to other users", async () => {
  const first = usersWith("buy-now", 10), second = new Set(usersWith("dark-mode", 10));
  const both = first.filter((id) => second.has(id)).length;
  ok(both < first.length * 0.3, `${both} of ${first.length} users have both new features. The same people get everything first.`);
});
```

## Hint 1

Look at what goes into `hash`. If one part of the text changes, the user gets a completely new number. Which parts may change the number, and which part must not?

## Hint 2

The number must not change when `percent` changes. So `percent` must go out of the text. It is only needed for the comparison `number < percent`.

## Hint 3

The number must be different for another flag. So the name of the flag must go into the text, together with the user id: `flag + "/" + userId`.

## Solution

```js
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function isOn(flag, userId, percent) {
  // The number belongs to this user and this flag. It never changes.
  const number = hash(flag + "/" + userId) % 100;
  return number < percent;
}
```

## Why it works

Each user has a fixed number from 0 to 99 for each flag. With 10 percent, the users with the numbers 0 to 9 are in. With 25 percent, the numbers 10 to 24 come too, and nobody goes out. You don't save anything: every server works out the same answer.

In .NET, the library `Microsoft.FeatureManagement` with Azure App Configuration has a targeting filter that works like this. It can also switch a feature on for named users or groups first.

A flag separates two things: to deploy the code, and to show the feature. If something goes wrong, set the percent to 0. Remove old flags when the feature is on for everybody, or the code becomes hard to read.

## Try next

Add a list of testers who always have the feature, also at 0 percent. Then use `% 10000` so that Divya can start with 0.5 percent.
