---
title: The sparrow count
kind: js
topic: Data
level: Medium
minutes: 35
read: st-late
summary: Five villages count sparrows, and one of them lies in a valley without a signal. Build a watermark, close the hours, and see what happens to the messages that come too late.
---

## Story

On one Sunday each year, five villages count their sparrows. In each village, somebody sits under a tree and sends a message for each group of birds. Asha has the big table, and she reads out the result for each hour on the radio.

Four villages have a good signal. The fifth one, Nala, lies in a valley. Its messages come late, and then all at once. Last year, Asha said on the radio: "Nala has no sparrows." The people of Nala still talk about it.

## Your task

A message looks like this: `{ village: "Nala", time: 95, birds: 4 }`. `time` is the minute when the birds were seen. The messages are in the order in which they **came in**, so the times aren't always sorted. An hour has 60 minutes: hour 0 is from 0 to 59, and hour 1 begins at 60.

1. **`watermarks(messages, wait)`** gives back one number for each message: the watermark after this message. That's the newest time so far, minus `wait`. It never goes down.
2. **`count(messages, wait)`** counts the birds for each hour, with one watermark for all villages. For each message, move the watermark first. An hour is closed as soon as the watermark has reached its end. A message whose hour is already closed is too late. Give back `{ hours, late }`. `hours` is an object with the hour and the number of birds, and `late` is a list of the messages that came too late.
3. **`countEach(messages, wait)`** does the same, but each village has its own watermark. `hours` now has one entry for each village and hour, with a name like `"Nala 1"`.
4. **`slowest(newest, now, limit)`** finds the time that everybody has reached. `newest` is an object with the newest time of each village. Take the smallest one. But leave out a village that has been silent for more than `limit` minutes, seen from `now`. If nobody is left, the answer is `now`.
5. **`latest(results)`** cleans up a table with corrections. Each result looks like `{ village, hour, birds }`, and they're in the order in which they were given out. If there are several for the same village and hour, only the last one counts. Give back the total number of birds.

Don't change the list of messages.

## Starter

```js
// Look: this is last year's program. It believes that the time never goes back.
function watermarks(messages, wait) {
  return messages.map((message) => message.time - wait);
}

function count(messages, wait) {
  return { hours: {}, late: [] };
}

function countEach(messages, wait) {
  return { hours: {}, late: [] };
}

function slowest(newest, now, limit) {
  return Math.min(...Object.values(newest));
}

function latest(results) {
  return results.reduce((total, result) => total + result.birds, 0);
}

// Try it: Nala's message from minute 50 comes in after the one from minute 61.
const messages = [
  { village: "Amla", time: 40, birds: 3 },
  { village: "Amla", time: 61, birds: 2 },
  { village: "Nala", time: 50, birds: 9 },
];
console.log(watermarks(messages, 0));
```

## Check

```js
const checkSay = (village, time, birds) => ({ village, time, birds });
const checkDay = () => [checkSay("Amla", 40, 3), checkSay("Nala", 45, 1), checkSay("Amla", 61, 2), checkSay("Nala", 50, 9), checkSay("Amla", 70, 4), checkSay("Nala", 72, 5)];

test("The watermark never goes back", () => {
  equal(watermarks(checkDay(), 0), [40, 45, 61, 61, 70, 72], "The message from minute 50 comes after the one from 61. The line stays at 61.");
  equal(watermarks(checkDay(), 10), [30, 35, 51, 51, 60, 62], "With a wait of 10, the line is always 10 lower.");
  equal(watermarks([], 5), [], "No messages, no watermarks.");
});

test("Without waiting, Nala loses its birds", () => {
  equal(count(checkDay(), 0), { hours: { 0: 4, 1: 11 }, late: [checkSay("Nala", 50, 9)] }, "At 61, hour 0 is closed. So the nine birds are too late.");
});

test("With a wait of 10, nobody is late", () => {
  equal(count(checkDay(), 10), { hours: { 0: 13, 1: 11 }, late: [] }, "At 61, the watermark is only at 51. Hour 0 is still open.");
});

test("Closed means: the watermark has reached the end", () => {
  equal(count([checkSay("Amla", 60, 1), checkSay("Nala", 59, 1)], 0).late.length, 1, "The newest time is 60, and that's the end of hour 0. It's closed.");
  equal(count([checkSay("Amla", 69, 1), checkSay("Nala", 59, 1)], 10).late.length, 0, "69 minus 10 is 59. Hour 0 is still open.");
  equal(count([checkSay("Amla", 70, 1), checkSay("Nala", 59, 1)], 10).late.length, 1, "70 minus 10 is 60. Now it's closed.");
});

test("Each village has its own hour", () => {
  equal(countEach(checkDay(), 0), { hours: { "Amla 0": 3, "Nala 0": 10, "Amla 1": 6, "Nala 1": 5 }, late: [] }, "Nobody waits, and still nobody is late. Amla's messages don't close Nala's hour.");
  equal(countEach([checkSay("Nala", 65, 2), checkSay("Nala", 58, 7)], 0).late.length, 1, "Inside one village, an old message can still come too late.");
});

test("One silent village can't stop everybody", () => {
  equal(slowest({ Amla: 118, Nala: 95, Kheda: 117 }, 120, 30), 95, "Nala is 25 minutes behind. That's allowed.");
  equal(slowest({ Amla: 118, Nala: 95, Kheda: 20 }, 120, 30), 95, "In Kheda, they've gone home. Don't wait for them.");
  equal(slowest({ Amla: 90 }, 120, 30), 90, "Exactly 30 minutes isn't more than 30.");
  equal(slowest({ Amla: 10 }, 120, 30), 120, "Nobody is left. Then nothing holds you up.");
});

test("A correction replaces the old line", () => {
  equal(latest([{ village: "Nala", hour: 0, birds: 1 }, { village: "Amla", hour: 0, birds: 3 }, { village: "Nala", hour: 0, birds: 10 }]), 13, "Nala's 1 was only the first answer. 10 replaces it.");
  equal(latest([{ village: "Nala", hour: 0, birds: 1 }, { village: "Nala", hour: 1, birds: 5 }]), 6, "Two different hours are two different lines.");
  equal(latest([]), 0, "No results, no birds.");
});

test("The messages stay as they are", () => {
  const day = checkDay();
  watermarks(day, 5);
  count(day, 5);
  countEach(day, 5);
  equal(day, checkDay(), "Don't sort the list. In a real stream, you can't sort it either: the next message isn't there yet.");
});
```

## Hint 1

Remember the newest time in a variable that begins at `-Infinity`. For each message: `newest = Math.max(newest, message.time)`. The watermark is `newest - wait`.

## Hint 2

You don't need to close the hours one by one. Only ask for each message: `const end = (hour + 1) * 60`. If `end <= watermark`, its hour is already closed, and the message goes into `late`.

## Hint 3

For `countEach`, the newest time isn't one number any more. It's an object with one number for each village.

For `latest`, build an object with a name for each line, for example the village and the hour. If the same name comes again, the new number takes the place of the old one. Add everything up at the very end.

## Solution

```js
function watermarks(messages, wait) {
  let newest = -Infinity;
  return messages.map((message) => {
    newest = Math.max(newest, message.time);
    return newest - wait;
  });
}

function collect(messages, wait, lineOf, nameOf) {
  const newest = {}, hours = {}, late = [];
  for (const message of messages) {
    const line = lineOf(message), hour = Math.floor(message.time / 60);
    newest[line] = Math.max(newest[line] ?? -Infinity, message.time);
    if ((hour + 1) * 60 <= newest[line] - wait) {
      late.push(message);
    } else {
      const name = nameOf(message, hour);
      hours[name] = (hours[name] || 0) + message.birds;
    }
  }
  return { hours, late };
}

function count(messages, wait) {
  return collect(messages, wait, () => "all", (message, hour) => hour);
}

function countEach(messages, wait) {
  return collect(messages, wait, (message) => message.village, (message, hour) => `${message.village} ${hour}`);
}

function slowest(newest, now, limit) {
  const awake = Object.values(newest).filter((time) => now - time <= limit);
  return awake.length ? Math.min(...awake) : now;
}

function latest(results) {
  const table = {};
  for (const { village, hour, birds } of results) table[`${village} ${hour}`] = birds;
  return Object.values(table).reduce((total, birds) => total + birds, 0);
}
```

## Why it works

The program can't know if a message is still on its way. It can only draw a line and say: I don't expect anything older. `count` draws one line for everybody. So a quick village closes the hour for a slow one. With `wait`, you can make it fairer, but then all five villages get their result later.

`countEach` needs no waiting at all. Nala's messages are late compared with the others. But they aren't late compared with Nala. Inside one village, they come in the right order.

And `slowest` and `latest` are the two safety belts. The first one makes sure that a village that has gone home doesn't stop the radio. The second one makes sure that a corrected number isn't counted twice.

## Try next

Asha doesn't want to say "Nala has no sparrows" ever again. Write a function that gets the results of `countEach`, a list of all five villages and an hour. It gives back the villages that are missing. On the radio, she can then say: "From Nala, we haven't heard anything yet." That's something different from zero.
