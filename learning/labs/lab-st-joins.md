---
title: The bike that didn't come back
kind: js
topic: Data
level: Medium
minutes: 40
read: st-joins
summary: Radha rents out bikes at a lake. Put the names and prices of a table beside each event, find the right price for the right day, bring "taken" and "returned" together, and notice the bike that nobody has brought back.
---

## Story

Radha rents out twelve bikes at a lake. When somebody takes a bike, a small box at the stand sends an event. When the bike is back, it sends another one. The price of each bike is in a table, and from time to time Radha changes it.

In the evening, one stand was empty, and Radha only saw it when she locked up. The bike was found the next morning, behind the ice cream shop. The program had received all the events, and it hadn't said a word. Nothing wrong had come in. Something just hadn't come.

## Your task

An event looks like this: `{ id: 1, bike: "B1", time: 600 }`. `time` is the minute of the day. `id` is the number of the ride. "Taken" and "returned" are two lists, and both events of a ride have the same `id`.

1. **`withName(events, table)`** puts the name beside each event. `table` is an object like `{ "B1": "Red" }`. Give back new events with the field `name`. If a bike isn't in the table, the event must **stay**, and `name` is `null`.
2. **`priceAt(prices, bike, day)`** gives back the price that was valid on this day. A line looks like `{ bike: "B1", price: 40, from: 1, to: 10 }`. `from` belongs to it, and `to` doesn't. If `to` is `null`, the line is still valid. If there's no line, give back `null`.
3. **`pairs(taken, returned, limit)`** brings the two events of each ride together: `{ id, minutes }`. `minutes` is how long the ride was. A pair only counts if the bike came back at the same time or later, and after at most `limit` minutes.
4. **`missing(taken, returned, limit, now)`** gives back the `id` of each ride that has no pair, but only if you can already **know** it: at the time `now`, more than `limit` minutes have gone by since the bike was taken.
5. **`forget(waiting, limit, now)`** keeps the memory small. `waiting` is a list of events that are waiting for their partner. Give back only those for which a partner may still come: at most `limit` minutes have gone by.

Don't change the lists that you get.

## Starter

```js
// Look: this program brings together what has the same BIKE.
// But a bike is taken more than once a day.
function pairs(taken, returned, limit) {
  const result = [];
  for (const start of taken) {
    for (const end of returned) {
      if (start.bike === end.bike) result.push({ id: start.id, minutes: end.time - start.time });
    }
  }
  return result;
}

function withName(events, table) {
  return events;
}

function priceAt(prices, bike, day) {
  return null;
}

function missing(taken, returned, limit, now) {
  return [];
}

function forget(waiting, limit, now) {
  return waiting;
}

// Try it: the red bike was taken twice today, and it came back twice.
const taken = [{ id: 1, bike: "B1", time: 600 }, { id: 2, bike: "B1", time: 700 }];
const returned = [{ id: 1, bike: "B1", time: 650 }, { id: 2, bike: "B1", time: 730 }];
console.log(pairs(taken, returned, 120).length, "rides. It should be 2.");
```

## Check

```js
const checkTaken = () => [{ id: 1, bike: "B1", time: 600 }, { id: 2, bike: "B2", time: 610 }, { id: 3, bike: "B1", time: 700 }, { id: 4, bike: "B9", time: 720 }];
const checkReturned = () => [{ id: 1, bike: "B1", time: 650 }, { id: 3, bike: "B1", time: 730 }, { id: 4, bike: "B9", time: 900 }];

test("Each event gets its name, and none disappears", () => {
  const result = withName(checkTaken(), { B1: "Red", B2: "Blue" });
  equal(result.map((e) => e.name), ["Red", "Blue", "Red", null], "B9 isn't in the table. The event stays, with the name null.");
  equal(result[0], { id: 1, bike: "B1", time: 600, name: "Red" }, "All the other fields are still there.");
});

test("The price of that day", () => {
  const prices = [{ bike: "B1", price: 40, from: 1, to: 10 }, { bike: "B1", price: 55, from: 10, to: null }, { bike: "B2", price: 30, from: 5, to: 8 }];
  equal([priceAt(prices, "B1", 1), priceAt(prices, "B1", 9), priceAt(prices, "B1", 10), priceAt(prices, "B1", 300)], [40, 40, 55, 55], "Day 10 belongs to the new price.");
  equal([priceAt(prices, "B2", 4), priceAt(prices, "B2", 8), priceAt(prices, "B7", 5)], [null, null, null], "Before the first day, after the last day, and an unknown bike.");
});

test("One ride, one pair", () => {
  equal(pairs(checkTaken(), checkReturned(), 120), [{ id: 1, minutes: 50 }, { id: 3, minutes: 30 }], "Ride 2 has no partner, and ride 4 took 180 minutes.");
  equal(pairs(checkTaken(), checkReturned(), 180).length, 3, "Exactly 180 minutes is still inside a limit of 180.");
});

test("Nobody comes back before leaving", () => {
  equal(pairs([{ id: 1, bike: "B1", time: 600 }], [{ id: 1, bike: "B1", time: 590 }], 60), [], "The clock of one box is wrong. That isn't a ride of minus ten minutes.");
  equal(pairs([{ id: 1, bike: "B1", time: 600 }], [{ id: 1, bike: "B1", time: 600 }], 60), [{ id: 1, minutes: 0 }], "The same minute is fine.");
});

test("Who is missing?", () => {
  equal(missing(checkTaken(), checkReturned(), 120, 1000), [2, 4], "Ride 2 never came back. Ride 4 came back too late.");
  equal(missing(checkTaken(), [], 600, 700), [], "Everything is still in time. Nobody is missing yet.");
});

test("Not a minute too early", () => {
  const one = [{ id: 7, bike: "B3", time: 600 }];
  equal(missing(one, [], 60, 660), [], "After exactly 60 minutes, the bike may still come back in this minute.");
  equal(missing(one, [], 60, 661), [7], "Now it's over.");
});

test("The memory stays small", () => {
  equal(forget(checkTaken(), 60, 700).map((e) => e.id), [3, 4], "Rides 1 and 2 are older than 60 minutes. Nobody has to wait for them any more.");
  equal(forget(checkTaken(), 100, 700).map((e) => e.id), [1, 2, 3, 4], "Exactly 100 minutes is still inside the limit.");
});

test("The lists stay as they are", () => {
  const start = checkTaken(), end = checkReturned();
  withName(start, { B1: "Red" });
  pairs(start, end, 120);
  forget(start, 1, 900);
  equal([start, end], [checkTaken(), checkReturned()], "Give back something new, and don't change the old lists.");
});
```

## Hint 1

`{ ...event, name: something }` makes a new event with one more field. `table[event.bike]` is `undefined` if there's no such bike. With `?? null`, you turn it into `null`.

## Hint 2

For `priceAt`, use `prices.find(...)` with three conditions: the bike is the same, `from <= day`, and `to === null || day < to`.

For `pairs`, compare the `id`. Then calculate `end.time - start.time`. It must be at least 0 and at most `limit`.

## Hint 3

`missing` can use `pairs`. First collect the ids of all rides that have a pair. What's left on the left side has no partner. But it's only missing if its time is over: `now - time > limit`.

`forget` asks the opposite: `now - time <= limit`.

## Solution

```js
function withName(events, table) {
  return events.map((event) => ({ ...event, name: table[event.bike] ?? null }));
}

function priceAt(prices, bike, day) {
  const line = prices.find((p) => p.bike === bike && p.from <= day && (p.to === null || day < p.to));
  return line ? line.price : null;
}

function pairs(taken, returned, limit) {
  const result = [];
  for (const start of taken) {
    for (const end of returned) {
      const minutes = end.time - start.time;
      if (start.id === end.id && minutes >= 0 && minutes <= limit) result.push({ id: start.id, minutes });
    }
  }
  return result;
}

function missing(taken, returned, limit, now) {
  const found = new Set(pairs(taken, returned, limit).map((pair) => pair.id));
  return taken.filter((start) => !found.has(start.id) && now - start.time > limit).map((start) => start.id);
}

function forget(waiting, limit, now) {
  return waiting.filter((event) => now - event.time <= limit);
}
```

## Why it works

`withName` and `priceAt` are two ways to ask a table. The first one only knows the line of today. The second one asks for a day, and then it finds the line that was true at that time.

`pairs` brings two events together. The common number says who belongs together, and the limit says how long you wait. With the bike alone, the first ride would also be joined to the end of the second one.

`missing` is the interesting one. It doesn't find an event. It finds a place that has stayed empty. That's why it needs `now`: without a clock, "not yet" and "never" look the same.

## Try next

Ride 4 came back after 180 minutes. At the limit of 120, your program had already told Radha that the bike is missing. Write a function `lateReturns(taken, returned, limit)` that finds these rides, so that Radha can stop looking for the bike.
