---
title: The swing in the park
kind: js
topic: Data
level: Medium
minutes: 30
read: st-windows
summary: A swing in a park sends a message each time it moves. How busy is it in each hour? Is somebody on it for too long? Cut the stream in four ways, and find the ride that a table with hours can't see.
---

## Story

Radha looks after a small park. There's only one swing, and forty children. So there's a rule: nobody stays on it longer than 15 minutes.

The swing has a sensor. It sends the time whenever the swing moves. Radha has a table with hours. Yesterday, it shows 10 minutes just before four o'clock, and 10 minutes just after it. Both are less than 15, so she thinks that everything is fine. But the children in the line are angry.

You already know where to look. Four o'clock is a border.

## Your task

The stream is a list of times, for example `[235, 236, 240]`. Each number is a minute of the day, and it means: the swing moved. The list is sorted. Don't change it.

1. **`tumbling(times, size, offset)`** counts the moves in pieces that lie side by side. It gives back an object: the beginning of the piece, and the number of moves in it. A move that lies exactly on a border belongs to the **new** piece. With `offset`, all the borders move. With a size of 60 and an offset of 30, the pieces begin at 30, 90, 150 and so on. Without an offset, it's 0. Leave out the empty pieces.
2. **`hopping(times, size, hop)`** does the same, but a new piece begins every `hop` minutes: at 0, at `hop`, at two times `hop`, and so on. So one move can be in several pieces. A move on a border belongs to the piece that begins there, and not to the one that ends there.
3. **`firstAlarm(times, size, many)`** counts moves. It looks at the last `size` minutes, seen from each move. It gives back the time of the first move at which there are at least `many` moves within these minutes. A move that's exactly `size` minutes old is already out. If it never happens, the answer is `null`.
4. **`rides(times, gap, max)`** cuts where there's a pause. If the next move comes within `gap` minutes, it's the same ride. But if a ride would get longer than `max` minutes, a new one begins. The length of a ride is `to` minus `from`. Each ride looks like this: `{ from, to, moves }`.
5. **`average(parts)`** gets pieces like `{ sum: 30, count: 10 }`. It gives back the average over all of them together, or `null` if there's nothing to count.

## Starter

```js
// Look: this is Radha's table. It only knows full hours.
function tumbling(times, size, offset = 0) {
  const result = {};
  for (const time of times) {
    const start = Math.floor(time / 60) * 60;
    result[start] = (result[start] || 0) + 1;
  }
  return result;
}

function hopping(times, size, hop) {
  return {};
}

function firstAlarm(times, size, many) {
  return null;
}

function rides(times, gap, max) {
  return [];
}

function average(parts) {
  return 0;
}

// Try it: somebody was on the swing from 230 to 249, and four o'clock is minute 240.
const long = Array.from({ length: 20 }, (_, i) => 230 + i);
console.log(tumbling(long, 60));
```

## Check

```js
const checkRide = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test("Tumbling: each move is in exactly one piece", () => {
  equal(tumbling(checkRide(230, 249), 60), { 180: 10, 240: 10 }, "Twenty moves in a row, but the border at 240 cuts them in two.");
  equal(tumbling([10, 14, 15, 29, 30], 15), { 0: 2, 15: 2, 30: 1 }, "The size is 15 here. 15 and 30 lie on a border, so they belong to the new piece.");
});

test("Tumbling: the borders can move", () => {
  equal(tumbling(checkRide(230, 249), 60, 30), { 210: 20 }, "The pieces begin at 30, 90, 150, 210. Now the ride is in one piece.");
  equal(tumbling([209, 210, 269, 270], 60, 30), { 150: 1, 210: 2, 270: 1 }, "Look at the moves on the borders again.");
});

test("Hopping: one move is in several pieces", () => {
  equal(hopping([125], 60, 20), { 80: 1, 100: 1, 120: 1 }, "60 divided by 20 is 3, so it's in three pieces.");
  equal(hopping([120], 60, 20), { 80: 1, 100: 1, 120: 1 }, "A piece from 60 to 120 doesn't have the move at 120 any more.");
  equal(Math.max(...Object.values(hopping(checkRide(230, 249), 60, 10))), 20, "One of the pieces must hold the whole ride.");
  equal(hopping([125, 200], 60, 60), tumbling([125, 200], 60), "If the hop is as large as the size, it's a tumbling window.");
});

test("Sliding: the alarm comes at once", () => {
  equal(firstAlarm(checkRide(230, 249), 20, 16), 245, "The 16th move in a row is at 245. That's 15 minutes after the first one, so the time is up. You don't have to wait for the end of the hour.");
  equal(firstAlarm([100, 105, 110], 10, 3), null, "At 110, the move from 100 is exactly 10 minutes old. It's out.");
  equal(firstAlarm([100, 105, 109], 10, 3), 109, "Now all three are within ten minutes.");
});

test("Session: a ride ends with a pause", () => {
  equal(rides([100, 101, 103, 110, 111], 2, 60), [{ from: 100, to: 103, moves: 3 }, { from: 110, to: 111, moves: 2 }], "From 101 to 103 it's exactly 2 minutes. That's still the same ride.");
  equal(rides(checkRide(230, 249), 2, 60), [{ from: 230, to: 249, moves: 20 }], "There it is: one ride, right across four o'clock.");
  equal(rides([], 2, 60), [], "Nobody was there.");
});

test("Session: a ride can't last forever", () => {
  equal(rides(checkRide(0, 25), 2, 10), [{ from: 0, to: 10, moves: 11 }, { from: 11, to: 21, moves: 11 }, { from: 22, to: 25, moves: 4 }], "From 0 to 10 it's exactly 10 minutes. The move at 11 begins a new piece.");
});

test("Averages can't be added", () => {
  equal(average([{ sum: -480, count: 30 }, { sum: -100, count: 10 }]), -14.5, "The averages are -16 and -10. But the first one has three times as many readings.");
  equal(average([{ sum: 0, count: 0 }]), null, "Nothing divided by nothing isn't zero.");
  equal(average([]), null, "No pieces at all.");
});

test("The stream stays as it is", () => {
  const times = [100, 101, 110];
  tumbling(times, 60);
  hopping(times, 60, 10);
  firstAlarm(times, 10, 2);
  rides(times, 2, 60);
  equal(times, [100, 101, 110], "Cut the stream with your eyes, and not with a knife.");
});
```

## Hint 1

The beginning of a tumbling piece is the time, rounded down: `Math.floor(time / size) * size`. For the offset, take it away first, and add it again at the end.

## Hint 2

For a hopping window, begin with the newest piece that can hold the move: `Math.floor(time / hop) * hop`. Then go back, one hop after the other, as long as the piece still reaches the move: `start > time - size`.

## Hint 3

For `firstAlarm`, count for each move how many moves aren't older than the window: `other > time - size && other <= time`.

For `rides`, only look at the last ride. Either the move makes it longer, or it begins a new one. Two things must be true to go on: the pause is short enough, and the ride isn't too long.

## Solution

```js
function tumbling(times, size, offset = 0) {
  const result = {};
  for (const time of times) {
    const start = Math.floor((time - offset) / size) * size + offset;
    result[start] = (result[start] || 0) + 1;
  }
  return result;
}

function hopping(times, size, hop) {
  const result = {};
  for (const time of times) {
    for (let start = Math.floor(time / hop) * hop; start > time - size; start -= hop) {
      result[start] = (result[start] || 0) + 1;
    }
  }
  return result;
}

function firstAlarm(times, size, many) {
  const time = times.find((now) => times.filter((other) => other > now - size && other <= now).length >= many);
  return time === undefined ? null : time;
}

function rides(times, gap, max) {
  const result = [];
  for (const time of times) {
    const last = result[result.length - 1];
    if (last && time - last.to <= gap && time - last.from <= max) {
      last.to = time;
      last.moves += 1;
    } else {
      result.push({ from: time, to: time, moves: 1 });
    }
  }
  return result;
}

function average(parts) {
  const sum = parts.reduce((total, part) => total + part.sum, 0);
  const count = parts.reduce((total, part) => total + part.count, 0);
  return count ? sum / count : null;
}
```

## Why it works

All four windows look at the same moves. They only ask different questions. The tumbling window says how busy the hour was, and it's right. But it can't say how long somebody was on the swing, because it cuts at four o'clock. `rides` never looks at the clock on the wall. It only looks for a pause.

`firstAlarm` can help Radha while it's happening. `rides` can only tell her afterwards. A real session window waits until the pause is over, because only then does it know that nobody will come any more.

And `average` keeps the sum and the count. With these two, you can make a large piece out of small ones, at any time.

## Try next

The list was sorted. What happens if the move at 101 arrives after the move at 110? `rides` would add it to the last ride, and this ride would end before it began! And what if there are the rides 100 to 103 and 107 to 109, and then the missing move at 105 comes in? Two rides become one! Try to write `rides` so that the order doesn't matter.
