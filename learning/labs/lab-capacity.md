---
title: How many servers for the big day?
kind: js
topic: System design
level: Easy
minutes: 20
read: sd-numbers, sd-interview-framework
summary: Turn user numbers into requests per second, servers, storage and network with five small formulas.
---

## Story

A photo app expects a big festival. Sandeep, the head of the department, asks the team: how many servers, how much storage, how much network? Rohan made a small calculator, and the team ordered what it said.

On the test day the servers were too few. Rohan's calculator uses the average of the whole day, but people don't come evenly. In the evening there are many more requests than at 4 in the morning. The storage number was also wrong, because the system keeps three copies of each photo.

Arjun, the architect, says: "The idea is good. Repair the five formulas."

## Your task

Repair the function `plan(app)`. It must return these five numbers:

1. `averagePerSecond`: requests per second as an average of the day. A day has 86,400 seconds.
2. `peakPerSecond`: the busiest time. It is the average multiplied by `peakFactor`.
3. `servers`: enough for the peak, when each server is used only up to `maxLoad` (0.5 means 50%). Round up, then add 1 spare server.
4. `storageTB`: for one year of 365 days, with all copies. 1 TB is 1,000,000 MB.
5. `networkGbps`: gigabits per second at the peak. 1 byte is 8 bits, and 1 gigabit is 1,000,000 kilobits.

## Starter

```js
// app looks like this:
// {
//   usersPerDay: 4320000,       people who open the app on one day
//   requestsPerUser: 10,        requests of one person on one day
//   peakFactor: 12,             the busiest time has 12 times the average
//   requestsPerServer: 500,     requests per second that one server can do at 100% load
//   maxLoad: 0.5,               we use a server only up to 50%
//   responseKB: 50,             size of one answer
//   photosPerDay: 200000,       new photos on one day
//   photoMB: 2,                 size of one photo
//   copies: 3,                  how often we save each photo
// }

function plan(app) {
  const averagePerSecond = (app.usersPerDay * app.requestsPerUser) / 86400;

  // FAULT: this is not the busiest time
  const peakPerSecond = averagePerSecond;

  // FAULT: a server at 100% is slow, and there is no spare one
  const servers = Math.round(peakPerSecond / app.requestsPerServer);

  // FAULT: something is missing here
  const storageTB = (app.photosPerDay * app.photoMB * 365) / 1000000;

  // FAULT: this gives gigabytes, not gigabits
  const networkGbps = (peakPerSecond * app.responseKB) / 1000000;

  return { averagePerSecond, peakPerSecond, servers, storageTB, networkGbps };
}
```

## Check

```js
const photoApp = { usersPerDay: 4320000, requestsPerUser: 10, peakFactor: 12, requestsPerServer: 500, maxLoad: 0.5, responseKB: 50, photosPerDay: 200000, photoMB: 2, copies: 3 };
const smallApp = { usersPerDay: 864000, requestsPerUser: 5, peakFactor: 4, requestsPerServer: 100, maxLoad: 0.75, responseKB: 200, photosPerDay: 1000, photoMB: 5, copies: 2 };
// Accepts very small differences, because computers round numbers
const near = (actual, expected, name) => ok(typeof actual === "number" && Math.abs(actual - expected) <= expected * 0.001, `${name} is ${actual}, and that is not right.`);

test("Finds the average and the peak", async () => {
  near(plan(photoApp).averagePerSecond, 500, "averagePerSecond");
  near(plan(photoApp).peakPerSecond, 6000, "peakPerSecond");
  near(plan(smallApp).averagePerSecond, 50, "averagePerSecond of a small app");
  near(plan(smallApp).peakPerSecond, 200, "peakPerSecond of a small app");
});

test("Orders enough servers for the peak, and one more", async () => {
  equal(plan(photoApp).servers, 25, "The servers for the photo app are wrong.");
});

test("Rounds the servers up, never down", async () => {
  equal(plan(smallApp).servers, 4, "A small app has 200 requests per second at the peak, and a server may take 75.");
  equal(plan({ ...smallApp, peakFactor: 3 }).servers, 3, "Now the small app has 150 requests per second at the peak.");
});

test("Counts all copies in the storage", async () => {
  near(plan(photoApp).storageTB, 438, "storageTB");
  near(plan(smallApp).storageTB, 3.65, "storageTB of a small app");
});

test("Gives the network in gigabits, at the peak", async () => {
  near(plan(photoApp).networkGbps, 2.4, "networkGbps");
  near(plan(smallApp).networkGbps, 0.32, "networkGbps of a small app");
});
```

## Hint 1

Repair the formulas from top to bottom. The servers and the network both use `peakPerSecond`, so a wrong peak makes three wrong numbers.

## Hint 2

One server does 500 requests per second at 100%. With a `maxLoad` of 0.5, count only 250 for it. `Math.ceil` rounds up: `Math.ceil(2.1)` is 3.

## Hint 3

`servers` is `Math.ceil(peakPerSecond / (app.requestsPerServer * app.maxLoad)) + 1`. For the storage, multiply by `app.copies`. For the network, multiply by 8.

## Solution

```js
function plan(app) {
  const averagePerSecond = (app.usersPerDay * app.requestsPerUser) / 86400;
  const peakPerSecond = averagePerSecond * app.peakFactor;

  // What one server can do without becoming slow
  const perServer = app.requestsPerServer * app.maxLoad;
  const servers = Math.ceil(peakPerSecond / perServer) + 1; // 1 spare

  const mbPerDay = app.photosPerDay * app.photoMB * app.copies;
  const storageTB = (mbPerDay * 365) / 1000000;

  const kilobitsPerSecond = peakPerSecond * app.responseKB * 8;
  const networkGbps = kilobitsPerSecond / 1000000;

  return { averagePerSecond, peakPerSecond, servers, storageTB, networkGbps };
}
```

## Why it works

Systems fail at the busiest minute, not on an average day. So you plan for the peak. You also leave free room on each server, because the waiting time grows quickly when a server is almost full. The spare server lets one die, or lets you update one, without trouble.

The numbers don't have to be exact. In an interview, use 100,000 seconds for a day and say it aloud. What counts is the size: 25 servers or 250? 4 TB or 400?

In the cloud, autoscaling adds servers for you, but it needs some minutes. For a known big day, add them before. And measure `requestsPerServer` with a load test. Don't guess it.

## Try next

Set `maxLoad` to 0.9 and see how much you save. Then take away two servers in your head: what is the load of the others now?
