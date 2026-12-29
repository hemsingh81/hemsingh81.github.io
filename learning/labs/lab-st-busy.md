---
title: Thirty parcels for one door
kind: js
topic: Data
level: Medium
minutes: 45
read: st-busy
summary: Lata has three helpers and three shelves, and still one helper has nearly all the work. Find the full shelf, calculate how late the parcels are, spread them, and split a name that's too big. The page checks each step.
---

## Story

Lata runs a small parcel depot behind the railway station. There are three shelves and three helpers, and each helper takes parcels from one shelf only. That's how each street stays in the right order. Which shelf? The name of the street decides.

It worked for years. But since the new shopping centre has opened, two helpers play cards all day, and the third one doesn't even get a glass of tea. "I need ten more helpers!" says Lata. Does she?

## Your task

A parcel is an object like `{ street: "Station Road", door: "Station Road 12", at: 615 }`. `at` is the minute of the day. The function `numberOf(text)` is there already. It makes a number out of a text, always the same one for the same text.

Write these functions:

1. **`shelfOf(key, shelves)`** gives the number of the shelf: `numberOf(key)`, divided by the number of shelves, and then what's left over.
2. **`perShelf(parcels, shelves, keyOf)`** counts the parcels for each shelf, and gives back a list like `[3, 0, 9]`. `keyOf(parcel)` tells you the key. Empty shelves are in the list, too.
3. **`waitingAfter(counts, canDo, minutes)`**: `counts` says how many parcels come in per minute, for each shelf. A helper can do `canDo` per minute. How many are waiting on each shelf after some minutes? Helpers may not help each other. Below zero doesn't exist.
4. **`minutesToCatchUp(waiting, canDo, comesIn)`** gives the full minutes until nothing is waiting any more, rounded up. If that never happens, give back `Infinity`. If nothing is waiting, it's 0.
5. **`newest(list)`**: a list of positions like `{ van: "A", at: 610, place: "bridge" }`. Give back only the newest one for each van. **A later line in the list isn't always newer.** The order of the result doesn't matter.
6. **`part(key, turn, parts)`** splits a name that's too big. For the first parcel, `turn` is 0, then 1, then 2 and so on. With three parts, they're called `"Mall#0"`, `"Mall#1"`, `"Mall#2"`, and then `"Mall#0"` again.
7. **`addUp(small)`** puts the parts together again. From `{ "Mall#0": 4, "Mall#1": 5, "Lake Road#0": 1 }` it makes `{ "Mall": 9, "Lake Road": 1 }`.
8. **`slowOne(steps)`** finds the bottleneck. The steps stand in their order, and each one is `{ name, state }`. The state is `"waits"` (it can't get rid of its parcels), `"busy"` or `"idle"`. Give back the name of the first busy one behind the last one that waits. If nobody waits, give back `null`.

## Starter

```js
// Makes a number out of a text. It's finished, you don't have to change it.
function numberOf(text) {
  let n = 7;
  for (const letter of text) n = (n * 31 + letter.charCodeAt(0)) % 1000003;
  return n;
}

function shelfOf(key, shelves) {
  return 0; // Look: everything on the first shelf
}

function perShelf(parcels, shelves, keyOf) {
  return [parcels.length];
}

function waitingAfter(counts, canDo, minutes) {
  // Look: this lets the helpers help each other. That's the mistake from the chapter.
  const all = counts.reduce((a, b) => a + b, 0);
  return [Math.max(0, all - canDo * counts.length) * minutes];
}

function minutesToCatchUp(waiting, canDo, comesIn) {
  return waiting / canDo;
}

function newest(list) {
  return list;
}

function part(key, turn, parts) {
  return key;
}

function addUp(small) {
  return small;
}

function slowOne(steps) {
  return steps[0].name;
}

// Try it: one morning in the depot
const morning = [];
for (let door = 1; door <= 30; door++) morning.push({ street: "Mall", door: "Mall " + door, at: 600 + door });
for (const street of ["Station Road", "Lake Road", "Temple Lane"]) morning.push({ street, door: street + " 1", at: 600 });
console.log("By street:", perShelf(morning, 3, (p) => p.street).join(", "));
console.log("By door:  ", perShelf(morning, 3, (p) => p.door).join(", "));
```

## Check

```js
const parcels = [];
for (let door = 1; door <= 90; door++) parcels.push({ street: "Mall", door: "Mall " + door, at: door });
for (let door = 1; door <= 10; door++) parcels.push({ street: "Lake Road", door: "Lake Road " + door, at: door });
const sum = (list) => list.reduce((a, b) => a + b, 0);

test("The same name, the same shelf", () => {
  equal(shelfOf("Mall", 3), numberOf("Mall") % 3, "Take what's left over after dividing.");
  equal(shelfOf("Lake Road", 7), numberOf("Lake Road") % 7, "It has to work with any number of shelves.");
  equal(shelfOf("Mall", 3), shelfOf("Mall", 3), "Each time, it has to be the same shelf.");
});

test("Count each shelf", () => {
  const byStreet = perShelf(parcels, 3, (p) => p.street);
  equal(byStreet.length, 3, "Three shelves are three numbers, even if one of them is empty.");
  equal(sum(byStreet), 100, "All the parcels have to be somewhere.");
  equal(byStreet[numberOf("Mall") % 3] >= 90, true, "By street, one shelf gets all the 90 from the mall.");
  const many = perShelf(parcels, 30, (p) => p.street);
  equal(Math.max(...many) >= 90, true, "Even with 30 shelves, the mall stays on one of them.");
  equal(many.filter((n) => n === 0).length >= 28, true, "And nearly all the others are empty.");
});

test("A better key", () => {
  const byDoor = perShelf(parcels, 3, (p) => p.door);
  equal(sum(byDoor), 100, "All the parcels have to be somewhere.");
  equal(Math.max(...byDoor) < 50, true, "By door, no shelf should have half of everything. Use keyOf, and not the street.");
});

test("Enough for all together, but not for one", () => {
  equal(waitingAfter([13, 14, 192], 120, 84), [0, 0, 6048], "Look at each shelf by itself. 192 come in, and 120 go out.");
  equal(waitingAfter([73, 74, 72], 120, 84), [0, 0, 0], "Spread evenly, nothing waits.");
  equal(waitingAfter([130, 10], 120, 0), [0, 0], "After no time at all, nothing is waiting.");
});

test("How long does it take to catch up?", () => {
  equal(minutesToCatchUp(6048, 120, 42), 78, "Take what's left over: 120 minus 42. Then divide, and round up.");
  equal(minutesToCatchUp(100, 50, 20), 4, "Three and a bit are four full minutes.");
  equal(minutesToCatchUp(500, 120, 120), Infinity, "Just big enough means: never.");
  equal(minutesToCatchUp(500, 100, 120), Infinity, "A number below zero isn't a time.");
  equal(minutesToCatchUp(0, 100, 120), 0, "Nothing is waiting, so it takes no time.");
});

test("Only the newest one counts", () => {
  const list = [
    { van: "A", at: 610, place: "bridge" }, { van: "B", at: 611, place: "market" },
    { van: "A", at: 615, place: "school" }, { van: "A", at: 612, place: "gate" },
  ];
  const result = newest(list).slice().sort((a, b) => (a.van < b.van ? -1 : 1));
  equal(result.map((p) => p.van), ["A", "B"], "One line for each van.");
  equal(result.map((p) => p.place), ["school", "market"], "The last line for van A is an old one. Compare the times.");
  equal(list.length, 4, "Leave the list as it is.");
  equal(newest([]), [], "No lines, no result.");
});

test("Split the big name, and put it together again", () => {
  equal([0, 1, 2, 3].map((turn) => part("Mall", turn, 3)), ["Mall#0", "Mall#1", "Mall#2", "Mall#0"], "After the last part, it begins at 0 again.");
  equal(addUp({ "Mall#0": 4, "Mall#1": 5, "Lake Road#0": 1 }), { "Mall": 9, "Lake Road": 1 }, "Everything before the # is the real name.");
  const small = {};
  for (let turn = 0; turn < 100; turn++) { const name = part("Mall", turn, 10); small[name] = (small[name] || 0) + 1; }
  equal(Object.keys(small).length, 10, "Ten parts are ten names.");
  equal(addUp(small), { "Mall": 100 }, "In the end, nothing may be missing.");
});

test("Who's the slow one?", () => {
  const line = (...states) => states.map((state, n) => ({ name: "step " + (n + 1), state }));
  equal(slowOne(line("waits", "waits", "busy", "idle")), "step 3", "The ones that wait aren't slow. The first busy one behind them is.");
  equal(slowOne(line("busy", "waits", "busy", "busy")), "step 3", "Look behind the last one that waits.");
  equal(slowOne(line("busy", "busy", "idle")), null, "If nobody has to wait, there's no bottleneck.");
});
```

## Hint 1

For `perShelf`, begin with a list of zeros: `const counts = new Array(shelves).fill(0);`. Then add 1 at the place `shelfOf(keyOf(parcel), shelves)` for each parcel.

For `waitingAfter`, use `counts.map(…)`. That way, each shelf is calculated alone.

## Hint 2

For `newest`, keep an object with one place for each van. Replace the line only if there isn't one yet, or if the new one has a larger `at`. In the end, `Object.values(…)` makes a list out of it.

For `part`, you need `turn % parts`. For `addUp`, you get the real name with `name.split("#")[0]`.

## Hint 3

For `slowOne`, first look for the last place where somebody waits. Go through all the steps and remember the number. If there's none, give back `null`. Then begin one step later, and take the first one with the state `"busy"`.

## Solution

```js
function numberOf(text) {
  let n = 7;
  for (const letter of text) n = (n * 31 + letter.charCodeAt(0)) % 1000003;
  return n;
}

function shelfOf(key, shelves) {
  return numberOf(key) % shelves;
}

function perShelf(parcels, shelves, keyOf) {
  const counts = new Array(shelves).fill(0);
  for (const parcel of parcels) counts[shelfOf(keyOf(parcel), shelves)] += 1;
  return counts;
}

function waitingAfter(counts, canDo, minutes) {
  return counts.map((comesIn) => Math.max(0, comesIn - canDo) * minutes);
}

function minutesToCatchUp(waiting, canDo, comesIn) {
  if (waiting === 0) return 0;
  if (canDo <= comesIn) return Infinity;
  return Math.ceil(waiting / (canDo - comesIn));
}

function newest(list) {
  const best = {};
  for (const line of list) {
    if (!best[line.van] || line.at > best[line.van].at) best[line.van] = line;
  }
  return Object.values(best);
}

function part(key, turn, parts) {
  return key + "#" + (turn % parts);
}

function addUp(small) {
  const total = {};
  for (const [name, count] of Object.entries(small)) {
    const real = name.split("#")[0];
    total[real] = (total[real] || 0) + count;
  }
  return total;
}

function slowOne(steps) {
  let last = -1;
  steps.forEach((step, n) => { if (step.state === "waits") last = n; });
  if (last === -1) return null;
  const slow = steps.slice(last + 1).find((step) => step.state === "busy");
  return slow ? slow.name : null;
}
```

## Why it works

`shelfOf` is the whole reason for the trouble, and it isn't wrong. The same name must always land on the same shelf, or the order breaks. That's why 30 shelves don't help the mall: it's still one name.

In `waitingAfter`, each shelf is calculated alone. The starter added everything up, and it found that there were enough helpers. That's true, and it doesn't help anybody.

`minutesToCatchUp` divides by what's *left over*. That's why a depot that's just big enough never gets rid of its pile.

`newest` compares the times and doesn't trust the order in the list. After a restart, old lines come once more.

`part` and `addUp` belong together. You may only split what you can put together again. For a number of parcels, that's easy.

And `slowOne` looks behind the ones that wait. Most people send help to the step where everything is standing still. But that one would like to work!

## Try next

Lata wants to know on the evening before if tomorrow will be hard. Write `busiestKey(parcels, keyOf)`. It gives back the name with the most parcels, and its share of all of them. From which share on would you choose another key, with three shelves? And with thirty?
