---
title: Five huts and five wrong clocks
kind: js
topic: Data
level: Medium
minutes: 30
read: st-time
summary: Five tea huts on a mountain send their numbers to the valley. Every hut has its own clock, and none of them can be trusted. Repair the times, find out what's wrong with each clock, and build a screen that doesn't lie.
---

## Story

Five small huts stand on the way up the mountain. Walkers drink tea there. Every now and then, a hut counts its cups and sends the number down to Shyam in the valley. Shyam decides which hut gets new milk.

The huts have old clocks. One was never set. One is in the wrong time zone. And when there's fog, a hut has no signal, and its messages wait. Yesterday, Shyam sent the milk to a hut that had been closed since noon. His screen had shown the wrong number.

Nobody will climb the mountain to set five clocks. So you repair the times down here.

## Your task

A message looks like this: `{ hut: "Pine", measured: 600, sent: 615, arrived: 1015, cups: 12 }`. All times are in minutes. `measured` and `sent` come from the clock in the hut. `arrived` comes from the good clock in the valley. Don't change the messages that you get.

1. **`happenedAt(message)`** gives back `{ time, sure }`. The time is on the clock of the valley: *arrived*, minus how long the message waited in the hut. If it waited less than 0 minutes or more than 1,440 (one day), the clock has jumped. Then take the arrival time, and `sure` is `false`.
2. **`clockIs(message)`** compares `sent` with `arrived`. Up to 2 minutes of difference is `"good"`. If the difference is exactly a number of half hours, and at most 840 minutes, it's `"wrong zone"`. Everything else is `"wrong"`.
3. **`screen(messages)`** gives back an object with one entry for each hut: `{ cups, time }` from the message that **happened** last. The messages can come in any order.
4. **`silent(huts, messages, now, limit)`** gives back the huts from which nothing has **arrived** for more than `limit` minutes. A hut that has never sent anything is silent, too.
5. **`cupsBetween(messages, from, to)`** adds up the cups that happened from `from` on, and before `to`.

## Starter

```js
// Look: this program believes every clock in the huts.
function happenedAt(message) {
  return { time: message.measured, sure: true };
}

function clockIs(message) {
  return "good";
}

function screen(messages) {
  const result = {};
  for (const message of messages) {
    const old = result[message.hut];
    if (!old || message.measured > old.time) result[message.hut] = { cups: message.cups, time: message.measured };
  }
  return result;
}

function silent(huts, messages, now, limit) {
  return [];
}

function cupsBetween(messages, from, to) {
  return 0;
}

// Try it: the clock of Pine is 400 minutes behind, and the message waited for 15 minutes.
console.log(happenedAt({ hut: "Pine", measured: 600, sent: 615, arrived: 1015, cups: 12 }));
```

## Check

```js
const checkMsg = (hut, measured, sent, arrived, cups = 1) => ({ hut, measured, sent, arrived, cups });

test("A wrong clock can still say how long a message waited", () => {
  equal(happenedAt(checkMsg("Pine", 600, 615, 1015)), { time: 1000, sure: true }, "It waited 15 minutes. So it happened 15 minutes before it arrived.");
  equal(happenedAt(checkMsg("Rock", 5000, 5000, 1015)), { time: 1015, sure: true }, "It didn't wait at all. The clock of the hut is far ahead, but that doesn't matter.");
  equal(happenedAt(checkMsg("Lake", 100, 1540, 3000)), { time: 1560, sure: true }, "It waited 1,440 minutes. That's exactly one day, and it's still possible.");
});

test("If the clock has jumped, say that you aren't sure", () => {
  equal(happenedAt(checkMsg("Pine", 600, 2, 1015)), { time: 1015, sure: false }, "It was sent before it was measured! Take the arrival time.");
  equal(happenedAt(checkMsg("Pine", 2, 6000, 7000)), { time: 7000, sure: false }, "It waited for more than a day. That can't be true.");
});

test("The difference tells you what's wrong with a clock", () => {
  equal(clockIs(checkMsg("Pine", 0, 1002, 1000)), "good", "Two minutes are fine.");
  equal(clockIs(checkMsg("Pine", 0, 998, 1000)), "good", "Two minutes behind is fine, too.");
  equal(clockIs(checkMsg("Lake", 0, 1330, 1000)), "wrong zone", "330 minutes are eleven half hours: exactly five and a half hours ahead.");
  equal(clockIs(checkMsg("Lake", 0, 400, 1000)), "wrong zone", "600 minutes behind are twenty half hours.");
  equal(clockIs(checkMsg("Rock", 0, 1007, 1000)), "wrong", "Seven minutes aren't a time zone.");
  equal(clockIs(checkMsg("Hill", 0, 100, 1000)), "wrong", "900 minutes are more than any time zone. The limit is 840.");
});

test("The screen shows what happened last", () => {
  const messages = [
    checkMsg("Pine", 900, 900, 1000, 20), // happened at 1000
    checkMsg("Pine", 5, 6, 1101, 30), // new battery, happened at 1100
    checkMsg("Lake", 1000, 1000, 1000, 7), // happened at 1000
    checkMsg("Lake", 950, 1050, 1050, 3), // waited in the fog, happened at 950
  ];
  equal(screen(messages), { Pine: { cups: 30, time: 1100 }, Lake: { cups: 7, time: 1000 } }, "Pine has a new battery, so its newest message looks old. Lake sent an old number late.");
  equal(screen([...messages].reverse()), { Pine: { cups: 30, time: 1100 }, Lake: { cups: 7, time: 1000 } }, "The same messages in another order must give the same screen.");
});

test("Silence is about the arrival", () => {
  const messages = [checkMsg("Pine", 5, 6, 1100), checkMsg("Rock", 9000, 9000, 500), checkMsg("Lake", 700, 1090, 1090)];
  equal(silent(["Pine", "Rock", "Lake", "Hill"], messages, 1110, 60), ["Rock", "Hill"], "Rock says that it's from the future, but nothing has come in for 610 minutes. Hill has never sent anything.");
  equal(silent(["Pine"], messages, 1160, 60), [], "Exactly 60 minutes isn't more than 60.");
});

test("Each cup counts at the time when it was drunk", () => {
  const messages = [checkMsg("Pine", 5, 6, 1101, 30), checkMsg("Lake", 950, 1050, 1050, 3), checkMsg("Rock", 1200, 1200, 1200, 8)];
  equal(cupsBetween(messages, 900, 1100), 3, "Only Lake happened in this time, at 950. Pine happened at exactly 1100, so it isn't in it any more.");
  equal(cupsBetween(messages, 1100, 1300), 38, "Pine at 1100 and Rock at 1200.");
});

test("The messages stay as they came in", () => {
  const messages = [checkMsg("Pine", 600, 615, 1015, 12)];
  screen(messages);
  cupsBetween(messages, 0, 2000);
  equal(messages, [checkMsg("Pine", 600, 615, 1015, 12)], "Never write over the raw times. If your repair has a mistake, you'll need them again.");
});
```

## Hint 1

The clock in the hut doesn't know *when* it is. But it knows *how long* something took. So use `sent - measured`, and nothing else from this clock. The *when* comes from `arrived`.

## Hint 2

For `clockIs`, take the size of the difference without its sign: `Math.abs(sent - arrived)`. Check the small differences first. `difference % 30 === 0` is true for all full half hours.

## Hint 3

`screen` and `cupsBetween` ask when something happened. So they both call `happenedAt`. `silent` asks when you last heard something. It never looks at the clock in the hut.

## Solution

```js
const DAY = 1440;

function happenedAt({ measured, sent, arrived }) {
  const waited = sent - measured; // both from the same clock
  const sure = waited >= 0 && waited <= DAY;
  return { time: sure ? arrived - waited : arrived, sure };
}

function clockIs({ sent, arrived }) {
  const difference = Math.abs(sent - arrived);
  if (difference <= 2) return "good";
  return difference % 30 === 0 && difference <= 840 ? "wrong zone" : "wrong";
}

function screen(messages) {
  const result = {};
  for (const message of messages) {
    const { time } = happenedAt(message);
    const old = result[message.hut];
    if (!old || time > old.time) result[message.hut] = { cups: message.cups, time };
  }
  return result;
}

function silent(huts, messages, now, limit) {
  return huts.filter((hut) => !messages.some((message) => message.hut === hut && now - message.arrived <= limit));
}

function cupsBetween(messages, from, to) {
  return messages
    .map((message) => ({ cups: message.cups, time: happenedAt(message).time }))
    .filter(({ time }) => time >= from && time < to)
    .reduce((sum, { cups }) => sum + cups, 0);
}
```

## Why it works

Each clock only has to say what it really knows. The hut knows how long a message waited. The valley knows when it came in. Together, they know when it happened.

`silent` is different on purpose. Rock's clock is far ahead, so its last message looks brand new. But nothing has come in for ten hours. If you want to know whether somebody is still there, look at your own clock.

And there's one place for the repair. `screen` and `cupsBetween` both ask `happenedAt`. If you find a mistake in it, you repair it once. Nobody corrects a time for the second time.

## Try next

A hut sends three messages before its battery is changed, and three after it. All of them wait in the fog, and they come in together. The first three aren't sure. But you know their order, and how far apart they are! Can you give them a better time than the arrival? Think of the last one before the change.
