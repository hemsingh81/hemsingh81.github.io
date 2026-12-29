---
title: The boat for the wedding
kind: js
topic: Data
level: Medium
minutes: 40
read: st-engines
summary: Radha has to bring 45 wedding guests over a shallow river, and everybody recommends another boat. Measure the river, cross out the boats that don't fit, write down why, and find the fact that would change the choice. Then ring a bell with and without a memory.
---

## Story

Radha's sister is getting married on the other side of the river. There are 45 guests, and they all have to be there before the music begins. In the harbour, there are many boats. Her uncle recommends the *Queen*. She has 200 seats and a piano.

Radha has already paid for her. Then an old fisherman asks how deep the river is in June. Nobody knows. He goes in, and the water comes up to his belt.

## Your task

A boat is an object like `{ name: "Queen", seats: 200, minutes: 10, depth: 3, lamps: true, crew: 9 }`. `minutes` is the time for one trip, there and back. `depth` is how deep the water must be. `crew` is how many people have to work on it.

What Radha needs is `{ guests: 45, minutes: 60, depth: 1.1, lamps: false }`. `minutes` is all the time that she has, and `depth` is how deep the river *is*. If `lamps` is `true`, the boat must have lamps.

1. **`trips(guests, seats)`** gives back how often the boat has to go. For 45 guests and 20 seats, it's 3.
2. **`problems(boat, need)`** gives back a list of reasons why the boat doesn't fit, in this order: `"too deep"`, `"too slow"`, `"no lamps"`. If everything fits, the list is empty. If a number is exactly the same, it fits.
3. **`choose(boats, need)`** looks only at the boats without a problem. From them, it takes the one with the smallest crew. If two have the same crew, the first one in the list wins. It gives back the name, or `null` if nothing fits.
4. **`record(boats, need)`** is the page for later: `{ choice: "Heron", out: { Queen: ["too deep"] } }`. In `out`, there are only the boats with a problem.
5. **`changes(boats, need, news)`** answers the question "would we choose differently then?" `news` has only the new facts, for example `{ depth: 4 }`. Give back `true` or `false`.
6. **`bells(levels, size, remember)`** is a different thing: during the party, a boy watches the river. If the water is above 5 for three looks in a row, he rings the bell, *once*, at the third one. He doesn't look at the numbers one by one, but in groups of `size`. Give back how often the bell rings. If `remember` is `false`, he begins to count at zero in each group.

Don't change the objects and lists that you get.

## Starter

```js
// Look: this gives points, as in Rahul's table. The Queen wins, and she can't even leave the harbour.
const points = (boat) => boat.seats + boat.crew * 10 + (boat.lamps ? 50 : 0);

function trips(guests, seats) {
  return guests / seats;
}

function problems(boat, need) {
  return [];
}

function choose(boats, need) {
  return [...boats].sort((a, b) => points(b) - points(a))[0].name;
}

function record(boats, need) {
  return { choice: choose(boats, need), out: {} };
}

function changes(boats, need, news) {
  return true;
}

function bells(levels, size, remember) {
  return levels.filter((level) => level > 5).length;
}

// Try it: the river is 1.1 metres deep. The Queen needs 3.
const boats = [
  { name: "Queen", seats: 200, minutes: 10, depth: 3, lamps: true, crew: 9 },
  { name: "Heron", seats: 20, minutes: 15, depth: 0.5, lamps: false, crew: 2 },
];
console.log(choose(boats, { guests: 45, minutes: 60, depth: 1.1, lamps: false }), "It should be Heron.");
```

## Check

```js
const queen = { name: "Queen", seats: 200, minutes: 10, depth: 3, lamps: true, crew: 9 };
const heron = { name: "Heron", seats: 20, minutes: 15, depth: 0.5, lamps: false, crew: 2 };
const otter = { name: "Otter", seats: 4, minutes: 12, depth: 0.3, lamps: true, crew: 1 };
const moon = { name: "Moon", seats: 25, minutes: 30, depth: 1.1, lamps: true, crew: 4 };
const all = [queen, heron, otter, moon];
const need = { guests: 45, minutes: 60, depth: 1.1, lamps: false };

test("Nobody swims behind the boat", () => {
  equal(trips(45, 20), 3, "Two trips take 40 guests. The last five need a trip, too.");
  equal(trips(40, 20), 2, "Exactly full is two trips, and not three.");
});

test("What doesn't fit, and why", () => {
  equal(problems(queen, need), ["too deep"], "She has enough seats. But the river isn't deep enough.");
  equal(problems(otter, need), ["too slow"], "Twelve trips with 12 minutes are 144 minutes.");
  equal(problems(heron, need), [], "Three trips with 15 minutes are 45 minutes, and she only needs half a metre.");
});

test("Exactly the same still fits", () => {
  equal(problems(moon, need), [], "Two trips with 30 minutes are exactly 60. And 1.1 metres are exactly enough.");
});

test("All the reasons, and not only the first one", () => {
  equal(problems({ ...queen, minutes: 90, lamps: false }, { ...need, lamps: true }), ["too deep", "too slow", "no lamps"], "If somebody repairs only one thing, the others are still there.");
});

test("From what's left, take the smallest crew", () => {
  equal(choose(all, need), "Heron", "Heron and Moon fit. Heron needs two people, and Moon needs four.");
  equal(choose(all, { ...need, lamps: true }), "Moon", "In the dark, only Moon is left.");
  equal(choose([heron, { ...heron, name: "Stork" }], need), "Heron", "With the same crew, the first one in the list wins.");
  equal(choose([queen], need), null, "Sometimes, nothing fits. Say so, and don't take the best of the wrong ones.");
  equal(all.map((boat) => boat.name), ["Queen", "Heron", "Otter", "Moon"], "Don't change the order of the list that you get.");
});

test("One page for later", () => {
  equal(record(all, need), { choice: "Heron", out: { Queen: ["too deep"], Otter: ["too slow"] } }, "Moon would fit, too. So it isn't in the list of those that are out.");
});

test("What would change your mind?", () => {
  equal(changes(all, need, { lamps: true }), true, "If the party goes on until night, it's Moon.");
  equal(changes(all, need, { depth: 4 }), false, "Now the Queen would fit. But Heron still needs fewer people.");
  equal(changes(all, need, { guests: 90 }), true, "Heron would need five trips, and that's 75 minutes. Nothing small fits any more.");
  equal(need, { guests: 45, minutes: 60, depth: 1.1, lamps: false }, "Don't change what Radha needs. You're only asking.");
});

test("The bell needs a memory", () => {
  const river = [4, 6, 6, 7, 7, 8, 8, 7, 6, 4];
  equal(bells(river, 1, true), 1, "The water is high for eight looks, and the bell rings once, at the third one.");
  equal(bells(river, 5, true), 1, "In groups of five, it's still one bell. It only comes later.");
  equal(bells(river, 1, false), 0, "Without a memory, one look at a time never makes three.");
  equal(bells(river, 5, false), 2, "Without a memory, he rings again in the second group.");
  equal(bells([6, 6, 6, 4, 6, 6, 6], 3, true), 2, "The water went down in between. So it's a new flood, and a new bell.");
});
```

## Hint 1

`Math.ceil` rounds up. For `problems`, begin with an empty list, and `push` a reason for each question that says no. How long does it take in all? That's `trips(...) * boat.minutes`.

## Hint 2

In `choose`, first `filter` the boats without a problem. Then go through them, and keep the best one so far. Only a crew that's *really smaller* beats it. So the first one wins if two are the same.

`changes` doesn't need a new idea. Call `choose` twice, the second time with `{ ...need, ...news }`.

## Hint 3

For `bells`, count how many high looks there were in a row. If the water is low, the count goes back to zero. Ring when the count *becomes* three, and not when it's more than three.

`index % size === 0` is the beginning of a new group. That's the place where a boy without a memory forgets everything.

## Solution

```js
function trips(guests, seats) {
  return Math.ceil(guests / seats);
}

function problems(boat, need) {
  const found = [];
  if (boat.depth > need.depth) found.push("too deep");
  if (trips(need.guests, boat.seats) * boat.minutes > need.minutes) found.push("too slow");
  if (need.lamps && !boat.lamps) found.push("no lamps");
  return found;
}

function choose(boats, need) {
  let best = null;
  for (const boat of boats) {
    if (problems(boat, need).length > 0) continue;
    if (best === null || boat.crew < best.crew) best = boat;
  }
  return best && best.name;
}

function record(boats, need) {
  const out = {};
  for (const boat of boats) {
    const reasons = problems(boat, need);
    if (reasons.length > 0) out[boat.name] = reasons;
  }
  return { choice: choose(boats, need), out };
}

function changes(boats, need, news) {
  return choose(boats, need) !== choose(boats, { ...need, ...news });
}

function bells(levels, size, remember) {
  let row = 0;
  let rung = 0;
  levels.forEach((level, index) => {
    if (!remember && index % size === 0) row = 0;
    row = level > 5 ? row + 1 : 0;
    if (row === 3) rung += 1;
  });
  return rung;
}
```

## Why it works

`problems` asks yes or no, and it gives no points. The piano on the *Queen* can't make the river deeper.

`choose` has two steps, and the order is important: first cross out, and only then compare. The second step doesn't ask who can do the most, but who needs the fewest people.

`record` keeps the reasons. In a year, somebody will ask why Radha didn't take the *Queen*, and the answer is there.

`changes` finds the facts that matter. A deeper river sounds important, and it doesn't change anything. A longer party does.

And `bells` shows that the size of the group isn't important, as long as the boy remembers. Without a memory, the same rule rings never, or twice.

## Try next

Write a function `closest(boats, need)` for the case that nothing fits. It gives back the boats with the fewest problems. Then think about it: would you really go on board of one of them?
