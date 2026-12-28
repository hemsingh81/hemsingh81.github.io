---
title: Three tanks on one roof
kind: js
topic: Data
level: Easy
minutes: 25
read: st-first-stream
summary: Usha looks after three water tanks on the roof of a house. Write a rule with a memory that calls her once, and at the right time. It also says how old the news is, and it notices when a tank sends nothing.
---

## Story

On the roof of Usha's house, there are three water tanks, one for each family: `left`, `middle` and `right`. In each tank, a small sender measures every five minutes how full it is, in percent. If a tank gets empty, Usha must switch on the pump.

Yesterday, her phone made a sound nineteen times. When somebody fills a bucket, the water in the tank moves up and down. Then one or two readings are too low. So Usha switched the phone off. In the evening, Lata from the second floor stood in the shower, with soap in her hair. And the water was gone.

## Your task

`makeRule({ limit, inARow })` gives back an object with two functions. The program calls `onReading(event)` once for each event. You never see the whole day.

An event looks like this: `{ tank: "left", level: 18, measured: 600, arrived: 601 }`. The times are minutes since midnight, so 600 is ten o'clock.

1. **Several times in a row.** `onReading` gives back `null` as long as nothing must be done. When a tank is *below* `limit` for the `inARow`-th time in a row, it gives back a message.
2. **Each tank counts for itself.** Two low readings of `left` and one of `right` aren't three in a row.
3. **Only one message.** While the tank stays low, there's no second message. After it has been fine once, a new message is possible.
4. **Two clocks.** The message is `{ tank, since, age }`. `since` is the time when the *first* low reading of this row was measured. `age` says how many minutes the news needed: `arrived` minus `measured` of the reading that brings the message.
5. **Silence.** `silent(now, minutes)` gives back the names of all tanks that haven't sent anything for more than `minutes`. Use the time when the last event *arrived*. The names are in the order in which the tanks first sent something.

## Starter

```js
function makeRule({ limit, inARow }) {
  // Work here: what must the rule remember between two events?

  function onReading(event) {
    if (event.level < limit) {
      return { tank: event.tank, since: event.measured, age: 0 };
    }
    return null;
  }

  function silent(now, minutes) {
    return [];
  }

  return { onReading, silent };
}

// Try it: a bucket at 10:05, and a tank that really gets empty from 10:15.
const rule = makeRule({ limit: 20, inARow: 3 });
[24, 17, 23, 19, 18, 16, 15].forEach((level, i) => {
  const time = 600 + i * 5;
  console.log(level, rule.onReading({ tank: "left", level, measured: time, arrived: time }));
});
console.log("silent:", rule.silent(700, 30));
```

## Check

```js
// Sends levels of one tank, every five minutes. Each event arrives "late" minutes after it was measured.
const checkSend = (rule, tank, levels, start = 600, late = 0) =>
  levels.map((level, i) => rule.onReading({ tank, level, measured: start + i * 5, arrived: start + i * 5 + late }));

test("One bucket of water isn't a message", () => {
  const got = checkSend(makeRule({ limit: 20, inARow: 3 }), "left", [40, 17, 38, 15, 12, 39]);
  equal(got, [null, null, null, null, null, null], "One or two low readings, and then it's fine again. Usha must not hear anything.");
});

test("The third low reading in a row brings the message", () => {
  const got = checkSend(makeRule({ limit: 20, inARow: 3 }), "left", [24, 19, 18, 16]);
  equal(got.map((x) => (x ? x.tank : null)), [null, null, null, "left"], "Count the low readings, and go back to zero after a good one.");
});

test("Exactly at the limit isn't too low", () => {
  const got = checkSend(makeRule({ limit: 20, inARow: 2 }), "left", [20, 20, 20]);
  equal(got, [null, null, null], "Only a level below the limit counts.");
});

test("Each tank counts for itself", () => {
  const rule = makeRule({ limit: 20, inARow: 3 });
  const got = ["left", "right", "left", "right", "middle"].map((tank, i) => rule.onReading({ tank, level: 10, measured: 600 + i, arrived: 600 + i }));
  equal(got, [null, null, null, null, null], "No tank has three low readings yet. You need one counter for each tank.");
  equal(rule.onReading({ tank: "left", level: 9, measured: 610, arrived: 610 })?.tank, "left", "This is the third low reading of left.");
});

test("While the tank stays low, there's only one message", () => {
  const got = checkSend(makeRule({ limit: 20, inARow: 2 }), "left", [15, 14, 13, 12, 60, 15, 14]);
  equal(got.map((x) => !!x), [false, true, false, false, false, false, true], "One message when the row is long enough. After a good reading, a new row can begin.");
});

test("The message says since when, and how old the news is", () => {
  const rule = makeRule({ limit: 20, inARow: 3 });
  const got = checkSend(rule, "right", [30, 15, 14, 13], 600, 0);
  equal(got[3], { tank: "right", since: 605, age: 0 }, "The row began at 605 with the first low reading.");
  const late = checkSend(makeRule({ limit: 20, inARow: 2 }), "middle", [15, 14], 700, 12);
  equal(late[1], { tank: "middle", since: 700, age: 12 }, "It was measured at 705, and it arrived at 717. So the news is 12 minutes old.");
});

test("A tank that sends nothing is noticed", () => {
  const rule = makeRule({ limit: 20, inARow: 3 });
  checkSend(rule, "left", [50, 50], 600);
  checkSend(rule, "middle", [50, 50, 50, 50], 600);
  checkSend(rule, "right", [50], 600, 20);
  equal(rule.silent(620, 15), [], "At 620, all of them have sent something in the last 15 minutes. Exactly 15 minutes isn't more than 15.");
  equal(rule.silent(621, 10), ["left"], "left was last heard at 605. The reading of right was old, but it arrived at 620.");
  equal(rule.silent(700, 10), ["left", "middle", "right"], "Now, nobody has sent anything for a long time.");
});
```

## Hint 1

What must the rule remember for each tank? Three things are enough: how many low readings there were in a row, when this row began, and when the last event arrived. Keep them outside of `onReading`, or they're gone after each call.

## Hint 2

A `Map` with the name of the tank as its key fits well. If a tank isn't in it yet, add it with a count of zero. A `Map` also keeps the order in which the tanks came.

## Hint 3

At the first low reading of a row, the count is still zero. That's the moment to write down `since`. And the message comes when the count is *equal* to `inARow`, not when it's greater or equal.

## Solution

```js
function makeRule({ limit, inARow }) {
  const tanks = new Map(); // the state: tank -> { low, since, heard }

  function onReading({ tank, level, measured, arrived }) {
    if (!tanks.has(tank)) tanks.set(tank, { low: 0, since: null, heard: null });
    const state = tanks.get(tank);
    state.heard = arrived;

    if (level >= limit) {
      state.low = 0; // fine again: begin at zero
      return null;
    }
    if (state.low === 0) state.since = measured;
    state.low += 1;
    return state.low === inARow ? { tank, since: state.since, age: arrived - measured } : null;
  }

  function silent(now, minutes) {
    return [...tanks].filter(([, state]) => now - state.heard > minutes).map(([tank]) => tank);
  }

  return { onReading, silent };
}
```

## Why it works

The rule sees each event only once, and it never keeps the day. It remembers three small values for each tank. That's its state. A thousand days later, the state is still just as small.

For the row of low readings, you use the time when it was *measured*. For the silence, you use the time when it *arrived*. These are two different questions: "What happened in the tank?" and "Can I still hear the tank?"

There's one hole left. A tank that has *never* sent anything isn't in the `Map`, so `silent` doesn't know it. In real life, you need a list of all the tanks that should be there.

## Try next

Late readings can also come in the wrong order: the reading of 10:10 before the one of 10:05. What does your rule do then? Send such a pair, and look at `since`. How to handle that is the subject of a later chapter.
