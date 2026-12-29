---
title: The oven that calls the baker
kind: js
topic: Data
level: Medium
minutes: 40
read: st-stream-analytics
summary: Asha has three ovens and only two hands. Build a small job that calls her once when an oven gets too cool, writes its calls into a table, deals with a line that doesn't fit, and starts again after a break without calling twice.
---

## Story

Asha has a small bakery with three ovens. If an oven gets too cool, the bread stays pale. A sensor in each oven sends a temperature every minute, and a small program rings a bell.

On Monday, she moved one of the ovens to the back room and wrote a new name on it: *3 back*. Since then, the bell has been silent, for all three ovens. The program is running. It's even working very hard. It's trying to write the same line again and again.

## Your task

Build the job again, in five small parts.

1. **`before(list, i, n, other)`** gives back the value that stands `n` places before place `i`. If there's no such place, it gives back `other`.
2. **`calls(temps, limit)`** gives back the places in the list where the bell must ring: this reading and the two before it are **below** `limit`, and the one before those three wasn't. If there's no reading before those three, act as if the oven had been hot. So each cool time rings once.
3. **`write(rows, policy)`** writes rows like `{ id: "1-600", oven: 1 }`. The table only takes a whole number as `oven`. Give back `{ written, waiting, lost }`, three lists of rows. With `"retry"`, the job stops at the first line that doesn't fit: this line and everything behind it is `waiting`. With `"drop"`, such a line is `lost`, and the job goes on.
4. **`addOnce(table, rows)`** gives back a new table with the old lines and the new rows. Each `id` may only be there once. The first one stays.
5. **`health(numbers)`** looks at `{ inputs, errors, delay }` and gives back one word, in this order: `"silent"` if `inputs` is 0, `"stuck"` if `errors` isn't 0, `"slow"` if `delay` is more than 5, and otherwise `"well"`.

Don't change the lists that you get.

## Starter

```js
function before(list, i, n, other) {
  return list[i - n];
}

// Look: this bell rings every minute, as long as the oven is cool.
// Asha would pull out the plug after ten minutes.
function calls(temps, limit) {
  const places = [];
  temps.forEach((temp, i) => {
    if (temp < limit) places.push(i);
  });
  return places;
}

function write(rows, policy) {
  return { written: rows, waiting: [], lost: [] };
}

function addOnce(table, rows) {
  return [...table, ...rows];
}

function health(numbers) {
  return "well";
}

// Try it: the oven gets cool once. The bell should ring once, at place 4.
console.log(calls([210, 205, 170, 165, 160, 158, 155], 180), "It should be [4].");
```

## Check

```js
const checkRows = () => [{ id: "1-600", oven: 1 }, { id: "3-602", oven: "3 back" }, { id: "2-605", oven: 2 }];

test("Look back, also when there's nothing", () => {
  equal([before([5, 6, 7], 2, 1, 99), before([5, 6, 7], 2, 2, 99)], [6, 5], "One place before the 7 is the 6, and two places before it is the 5.");
  equal([before([5, 6, 7], 0, 1, 99), before([5, 6, 7], 1, 5, 99)], [99, 99], "There's nothing before the first place. Then it's the other value.");
});

test("One cool time, one bell", () => {
  equal(calls([210, 205, 170, 165, 160, 158, 155], 180), [4], "It rings at the third cool reading, and then it's quiet.");
  equal(calls([210, 170, 165, 205, 170, 160, 200], 180), [], "The door was open for two minutes. That's no reason to ring.");
});

test("Cool twice, two bells", () => {
  equal(calls([210, 170, 165, 160, 200, 170, 165, 160, 155], 180), [3, 7], "It got hot in between, so it's a new cool time.");
});

test("Cool since the morning", () => {
  equal(calls([150, 150, 150, 150, 150], 180), [2], "Nobody switched it on. That's the oven that needs the bell most.");
  equal(calls([210, 180, 180, 180], 180), [], "Exactly 180 isn't below 180.");
});

test("Retry: one line stops the others", () => {
  equal(write(checkRows(), "retry"), { written: [checkRows()[0]], waiting: checkRows().slice(1), lost: [] }, "\"3 back\" isn't a number. Oven 2 has to wait behind it.");
});

test("Drop: the others get through", () => {
  equal(write(checkRows(), "drop"), { written: [checkRows()[0], checkRows()[2]], waiting: [], lost: [checkRows()[1]] }, "One line is lost, and oven 2 rings.");
  equal(write([{ id: "a", oven: 1.5 }], "drop").lost.length, 1, "1.5 isn't a whole number.");
});

test("It can come twice", () => {
  const table = [{ id: "1-600", oven: 1 }];
  const rows = [{ id: "1-600", oven: 1 }, { id: "2-605", oven: 2 }, { id: "2-605", oven: 2 }];
  equal(addOnce(table, rows), [{ id: "1-600", oven: 1 }, { id: "2-605", oven: 2 }], "After a new start, some lines come again. The table takes each one once.");
  equal([table.length, rows.length], [1, 3], "Give back something new, and don't change the old lists.");
});

test("Is it running, or is it working?", () => {
  equal(["silent", "stuck", "slow", "well"], [health({ inputs: 0, errors: 0, delay: 60 }), health({ inputs: 90, errors: 41, delay: 9 }), health({ inputs: 90, errors: 0, delay: 9 }), health({ inputs: 90, errors: 0, delay: 5 })], "Go from the left to the right: does anything come in, does a line not fit, is it late?");
});
```

## Hint 1

In `before`, check first if `i - n` is smaller than 0. If you only read `list[i - n]`, you get `undefined`, and every comparison with `undefined` is false.

## Hint 2

`calls` needs four values for each place: `temps[i]`, and the ones 1, 2 and 3 places before it. For the third one, use `Infinity` as the other value. That's always hot. For the first and the second one, use it, too: then a list with only one cool reading doesn't ring.

## Hint 3

`Number.isInteger("3 back")` is false, and so is `Number.isInteger(1.5)`.

For `"retry"`, look for the first line that doesn't fit with `findIndex`. If there's none, it's -1. Then everything is written. Otherwise, `slice` cuts the list in two at this place.

For `addOnce`, a `Set` can remember the names that are already there.

## Solution

```js
function before(list, i, n, other) {
  return i - n < 0 ? other : list[i - n];
}

function calls(temps, limit) {
  const places = [];
  temps.forEach((temp, i) => {
    const cool = temp < limit && before(temps, i, 1, Infinity) < limit && before(temps, i, 2, Infinity) < limit;
    if (cool && before(temps, i, 3, Infinity) >= limit) places.push(i);
  });
  return places;
}

function write(rows, policy) {
  const fits = (row) => Number.isInteger(row.oven);
  if (policy === "drop") {
    return { written: rows.filter(fits), waiting: [], lost: rows.filter((row) => !fits(row)) };
  }
  const first = rows.findIndex((row) => !fits(row));
  if (first === -1) return { written: [...rows], waiting: [], lost: [] };
  return { written: rows.slice(0, first), waiting: rows.slice(first), lost: [] };
}

function addOnce(table, rows) {
  const names = new Set();
  return [...table, ...rows].filter((row) => {
    if (names.has(row.id)) return false;
    names.add(row.id);
    return true;
  });
}

function health(numbers) {
  if (numbers.inputs === 0) return "silent";
  if (numbers.errors !== 0) return "stuck";
  if (numbers.delay > 5) return "slow";
  return "well";
}
```

## Why it works

`calls` is the query of the job. It looks at this reading and at the ones before it, and it rings only when something changes. The value for "there's nothing before" decides what happens to an oven that was never switched on.

`write` is the output. With *retry*, no line is lost, but one stubborn line stops all three ovens. With *drop*, one line is lost, and somebody has to notice it. For a bell, the second way is better. For the bills of the bakery, the first one is.

`addOnce` makes it harmless that something comes twice. So Asha can start the job again at any time, without thinking.

`health` goes the same way as the data: first the input, then the output, then the time.

## Try next

`"3 back"` is lost with *drop*, and Asha never hears about this oven. Write a function `checkList(rows)` that puts all the lines that don't fit into a second list, with a reason. And then think about it: does the name of an oven have to be a number at all?
