---
title: The post office with the tired lamp
kind: js
topic: Data
level: Medium
minutes: 45
read: st-restart
summary: Asha writes each letter into a book, and in the middle of it, the lamp goes out. Write programs that begin again in the right place, count nothing twice, and send each message once. The page pulls the plug after every single step.
---

## Story

Asha runs a very small post office in the hills. For each letter, she writes a line into the big book. The lamp above her table is old, and several times a day, it goes out. When it's bright again, she looks at the book. *Have I already written this one down, or not?*

Last week, one letter was in the book three times. Another one wasn't in it at all, and nobody noticed for five days.

## Your task

A letter is an object like `{ id: 7, to: "Radha", express: true }`. The list of letters is always complete, so you can read it again as often as you like. What must survive the dark is in the `world`. When the lamp goes out, your function stops in the middle, and then it's called again, with the same `world`.

This is what the world can do. **After each of these steps, the lamp may go out**, but never in the middle of one:

- `world.savePlace(n)`: the next letter is number `n` in the list. `world.place()` gives it back. At the beginning, it's 0.
- `world.add(id)`: one new line in the book. If you do it twice, there are two lines.
- `world.put(id)`: a book with a key. The second time, it replaces the first one.
- `world.addAndSave(id, n)`: a new line *and* the new place, in one single step.
- `world.savePhoto({ place, count })`: a photo of the place and the counter. `world.photo()` gives the last one back. At the beginning, it's `{ place: 0, count: 0 }`.
- `world.send(number, to)`: a text message. The phone company knows each number that you've already used, and it sends nothing the second time.

Write these functions. Each one gets `(letters, world)`, and it begins at the saved place:

1. **`atLeastOnce`** uses `add` and `savePlace`. No letter may be missing in the book. One may be there twice.
2. **`atMostOnce`** uses the same two steps. No letter may be there twice. One may be missing.
3. **`withKey`** uses `put` and `savePlace`. Each letter is in the book exactly once, whenever the lamp goes out.
4. **`oneStep`** uses `addAndSave`. Again, exactly once.
5. **`countExpress(letters, world, every)`** gives back how many express letters there are. It makes a photo after every `every` letters, and only then. After the dark, it goes on from the last photo.
6. **`tellEverybody`** sends a message to each `letter.to`, with `send` and `savePlace`. Everybody gets one message for each letter. Radha may get two letters!
7. **`badMoments(run, steps, right)`** finds the weak places. `run(k)` lets the lamp go out after step `k`, and it gives back the book at the end. Try all steps from 1 to `steps`, and give back a list of the `k` where the book isn't the same as `right`.

## Starter

```js
// Look: this begins at the first letter each time. After the dark, the whole book is there twice.
function atLeastOnce(letters, world) {
  for (const letter of letters) world.add(letter.id);
}

function atMostOnce(letters, world) {
  for (const letter of letters) world.add(letter.id);
}

function withKey(letters, world) {
  for (const letter of letters) world.add(letter.id);
}

function oneStep(letters, world) {
  for (const letter of letters) world.add(letter.id);
}

function countExpress(letters, world, every) {
  let count = 0;
  for (const letter of letters) if (letter.express) count += 1;
  return count;
}

function tellEverybody(letters, world) {
  for (const letter of letters) world.send(Math.random(), letter.to);
}

function badMoments(run, steps, right) {
  return [];
}

// Try it: a world with only a book. The lamp goes out after the second step.
const book = [];
const small = { place: () => 0, savePlace: () => {}, add: (id) => { book.push(id); if (book.length === 2) throw new Error("dark"); } };
const post = [{ id: 1, to: "Radha" }, { id: 2, to: "Babu" }, { id: 3, to: "Lata" }];
try { atLeastOnce(post, small); } catch (e) { atLeastOnce(post, small); }
console.log("The book:", book.join(", "), "Letters 1 and 2 are there twice.");
```

## Check

```js
const letters = [
  { id: 1, to: "Radha", express: true }, { id: 2, to: "Babu", express: false }, { id: 3, to: "Lata", express: true },
  { id: 4, to: "Radha", express: false }, { id: 5, to: "Raju", express: true },
];
const ids = [1, 2, 3, 4, 5];

function newWorld(dark) {
  let steps = 0;
  let place = 0;
  let photo = { place: 0, count: 0 };
  const numbers = new Set();
  const step = (change) => { change(); steps += 1; if (steps === dark) throw new Error("dark"); };
  const world = {
    book: [], keys: {}, sent: [], photos: 0,
    steps: () => steps,
    place: () => place,
    savePlace: (n) => step(() => { place = n; }),
    add: (id) => step(() => { world.book.push(id); }),
    put: (id) => step(() => { world.keys[id] = true; }),
    addAndSave: (id, n) => step(() => { world.book.push(id); place = n; }),
    photo: () => ({ ...photo }),
    savePhoto: (p) => step(() => { photo = { ...p }; world.photos += 1; }),
    send: (number, to) => step(() => { if (!numbers.has(number)) { numbers.add(number); world.sent.push(to); } }),
  };
  return world;
}

// The lamp goes out after step `dark`, and then the function is called again. 0 means: a good day
function day(job, dark = 0) {
  const world = newWorld(dark);
  try { world.result = job(letters, world); } catch (e) {
    if (e.message !== "dark") throw e;
    world.result = job(letters, world);
  }
  return world;
}
const allDays = (job) => Array.from({ length: day(job).steps() + 1 }, (_, dark) => day(job, dark));
const times = (list, id) => list.filter((x) => x === id).length;

test("At least once: nothing is missing", () => {
  const days = allDays(atLeastOnce);
  equal(days[0].book, ids, "On a good day, each letter is there once.");
  equal(days.every((w) => ids.every((id) => times(w.book, id) >= 1)), true, "First write the line, and then save the place.");
  equal(days.every((w) => w.book.length <= 6), true, "One line may be there twice, but not the whole book. Begin at world.place().");
  equal(days.some((w) => w.book.length === 6), true, "At one moment, a line has to come twice. That's the price.");
});

test("At most once: nothing is there twice", () => {
  const days = allDays(atMostOnce);
  equal(days[0].book, ids, "On a good day, each letter is there once.");
  equal(days.every((w) => ids.every((id) => times(w.book, id) <= 1)), true, "First save the place, and then write the line.");
  equal(days.some((w) => w.book.length === 4), true, "At one moment, a line is missing. That's the price here.");
});

test("A key: the second time does no harm", () => {
  const days = allDays(withKey);
  equal(days.every((w) => Object.keys(w.keys).length === 5), true, "Each letter is in the book with the key, whenever the lamp goes out.");
  equal(days.every((w) => w.book.length === 0), true, "Use put here, and not add.");
  equal(days[0].place(), 5, "Save the place, too, or tomorrow you'll begin with letter 1.");
});

test("One step: the line and the place together", () => {
  const days = allDays(oneStep);
  equal(days.every((w) => JSON.stringify(w.book) === JSON.stringify(ids)), true, "Between the line and the place, there's no moment for the lamp.");
  equal(days[0].steps(), 5, "Five letters are five steps, and not ten.");
});

test("A photo keeps the place and the counter", () => {
  const job = (list, world) => countExpress(list, world, 2);
  equal(day(job).result, 3, "Letters 1, 3 and 5 are express.");
  equal(day(job).photos, 2, "With five letters, there's a photo after the second and after the fourth one.");
  equal(allDays(job).map((w) => w.result), [3, 3, 3], "After the dark, take the place and the counter from the photo. Only one of them isn't enough.");
});

test("A number that stays the same", () => {
  const days = allDays(tellEverybody);
  equal(days[0].sent, ["Radha", "Babu", "Lata", "Radha", "Raju"], "Radha has two letters, so she gets two messages. The name isn't a good number.");
  equal(days.every((w) => w.sent.length === 5), true, "The same letter must have the same number again on the second try. And no message may be missing.");
});

test("Find the weak places", () => {
  const run = (job) => (dark) => day(job, dark).book;
  equal(badMoments(run(atLeastOnce), 10, ids), [1, 3, 5, 7, 9], "After each line and before the place, the lamp does harm.");
  equal(badMoments(run(oneStep), 5, ids), [], "Here, there's no weak place.");
  equal(badMoments((k) => (k === 4 ? [1] : [1, 2]), 4, [1, 2]), [4], "Look at the last step, too.");
});

test("The list of letters stays as it is", () => {
  equal(letters.map((l) => l.id), ids, "Don't take the letters out of the list. After the dark, you need it again.");
});
```

## Hint 1

All of them have the same shape. Don't begin at 0, begin at the saved place:

`for (let n = world.place(); n < letters.length; n++) { … }`

When letter `n` is done, the next place is `n + 1`.

## Hint 2

For `countExpress`, take both things from the photo: `let { place, count } = world.photo();`. Make a new photo when `place` can be divided by `every`, after you've counted the letter.

The number for a message must belong to the letter. `letter.id` is different for each letter, and it's the same tomorrow.

## Hint 3

Two lists aren't the same with `===`, even if the same things are in them. For small lists like these, you can compare the text: `JSON.stringify(a) === JSON.stringify(b)`.

## Solution

```js
function atLeastOnce(letters, world) {
  for (let n = world.place(); n < letters.length; n++) {
    world.add(letters[n].id);
    world.savePlace(n + 1);
  }
}

function atMostOnce(letters, world) {
  for (let n = world.place(); n < letters.length; n++) {
    world.savePlace(n + 1);
    world.add(letters[n].id);
  }
}

function withKey(letters, world) {
  for (let n = world.place(); n < letters.length; n++) {
    world.put(letters[n].id);
    world.savePlace(n + 1);
  }
}

function oneStep(letters, world) {
  for (let n = world.place(); n < letters.length; n++) {
    world.addAndSave(letters[n].id, n + 1);
  }
}

function countExpress(letters, world, every) {
  let { place, count } = world.photo();
  while (place < letters.length) {
    if (letters[place].express) count += 1;
    place += 1;
    if (place % every === 0) world.savePhoto({ place, count });
  }
  return count;
}

function tellEverybody(letters, world) {
  for (let n = world.place(); n < letters.length; n++) {
    world.send(letters[n].id, letters[n].to);
    world.savePlace(n + 1);
  }
}

function badMoments(run, steps, right) {
  const bad = [];
  for (let k = 1; k <= steps; k++) {
    if (JSON.stringify(run(k)) !== JSON.stringify(right)) bad.push(k);
  }
  return bad;
}
```

## Why it works

`atLeastOnce` and `atMostOnce` have the same two lines, only in another order. One of them writes a line twice, and the other one forgets a line. There's no third order.

`withKey` has the same gap as the first one. But the second time, nothing changes, and so nobody sees the gap any more. In `oneStep`, there really is no gap.

In `countExpress`, some letters are looked at twice after the dark. The result is still right, because the counter goes back together with the place. That's what *exactly once* means.

`tellEverybody` can't take a message back. So it gives each one a number that belongs to the letter, and the phone company does the rest.

And `badMoments` is the best tool of all. You don't have to be lucky any more, and you don't have to wait for a dark evening.

## Try next

The phone company only remembers the last three numbers. Write such a `send`, and let the lamp stay out until ten more letters have been sent by a colleague. What goes wrong? How long would the company have to remember?
