---
title: The kite in the window
kind: js
topic: Data
level: Medium
minutes: 40
read: st-cdc
summary: Shyam sells kites, and the list in his window shows a red dragon that was sold days ago. Build a copy from a photo and a list of changes, take out what's gone, choose what the street may read, and count without counting twice.
---

## Story

Shyam makes kites in a workshop behind his shop. In the workshop, there's a table with each kind of kite and how many there are. In the window, there's a screen with the same list, so that people in the street can see it.

Once a minute, a small program asks the table what's new. On Friday, a girl stood in front of the window for ten minutes. Then she came in and wanted the red dragon. It was the last one, and it had been sold on Tuesday. Shyam had taken it out of the table. But nobody had told the window.

## Your task

A change is an event like `{ op: "u", place: 7, before: { kite: "owl", pieces: 5 }, after: { kite: "owl", pieces: 4 } }`. `place` is its place in the book. With `op: "c"` and `"r"`, `before` is `null`. With `op: "d"`, `after` is `null`.

A copy is an object with the name as the key: `{ owl: 5, star: 2 }`.

1. **`apply(copy, event)`** gives back a new copy. If there's an `after`, the name gets its `pieces`. If there's none, the name from `before` is taken out.
2. **`build(photo, photoPlace, changes)`** builds the copy for a new window. `photo` is a list of rows like `{ kite: "owl", pieces: 5 }`, taken at the place `photoPlace`. Begin with the photo, and then apply all the changes whose `place` is **larger** than `photoPlace`, in the order in which they come.
3. **`differences(old, now)`** compares two copies and gives back what's different, as a list of texts: `"new: star"`, `"changed: owl"`, `"gone: dragon"`. Sort the list by the alphabet.
4. **`only(event, columns)`** gives back a new event. In `before` and `after`, only the columns from the list are left. `null` stays `null`, and `op` and `place` stay as they are.
5. **`wentOut(events)`** adds up how many kites went out. Only `"u"` counts, and only if there are fewer pieces after it than before. An event can come twice: for each kite, skip an event if its `place` isn't larger than the last one that you've counted for this kite.

Don't change the objects and lists that you get.

## Starter

```js
// Look: this copy only learns new things. It never forgets anything.
// The red dragon stays in the window forever.
function apply(copy, event) {
  if (!event.after) return copy;
  return { ...copy, [event.after.kite]: event.after.pieces };
}

function build(photo, photoPlace, changes) {
  return changes.reduce(apply, {});
}

function differences(old, now) {
  return [];
}

function only(event, columns) {
  return event;
}

function wentOut(events) {
  return events.reduce((sum, event) => sum + event.before.pieces - event.after.pieces, 0);
}

// Try it: the last dragon is sold. It should be gone.
console.log(apply({ owl: 5, dragon: 1 }, { op: "d", place: 8, before: { kite: "dragon", pieces: 1 }, after: null }), "It should be { owl: 5 }.");
```

## Check

```js
const row = (kite, pieces) => ({ kite, pieces });
const change = (place, op, before, after) => ({ op, place, before, after });

test("A new number, and a new kite", () => {
  equal(apply({ owl: 5 }, change(1, "u", row("owl", 5), row("owl", 4))), { owl: 4 }, "The new number replaces the old one.");
  equal(apply({ owl: 5 }, change(1, "c", null, row("star", 2))), { owl: 5, star: 2 }, "A new row comes into the copy.");
});

test("What's gone is gone", () => {
  const copy = { owl: 5, dragon: 1 };
  const event = change(8, "d", row("dragon", 1), null);
  equal(apply(copy, event), { owl: 5 }, "An empty after is a message, too.");
  equal(copy, { owl: 5, dragon: 1 }, "Give back a new copy, and don't change the old one.");
  equal(apply({ owl: 5 }, event), { owl: 5 }, "If the delete comes twice, nothing happens.");
});

test("First the photo", () => {
  equal(build([row("owl", 5), row("star", 2)], 10, []), { owl: 5, star: 2 }, "Nothing has changed yet, but the window isn't empty.");
});

test("Then the changes, from the right place", () => {
  const changes = [change(9, "u", row("owl", 7), row("owl", 6)), change(10, "u", row("owl", 6), row("owl", 5)), change(11, "u", row("star", 2), row("star", 1)), change(12, "d", row("star", 1), null)];
  equal(build([row("owl", 5), row("star", 2)], 10, changes), { owl: 5 }, "The changes 9 and 10 are in the photo already. Star was sold after it.");
  equal(build([row("owl", 5)], 8, changes), { owl: 5 }, "If some changes come once more, the end is the same.");
});

test("Two photos side by side", () => {
  equal(differences({ owl: 5, dragon: 1, moon: 3 }, { owl: 4, star: 2, moon: 3 }), ["changed: owl", "gone: dragon", "new: star"], "Moon is the same, so nobody has to talk about it.");
  equal(differences({ owl: 0 }, { owl: 0 }), [], "Zero pieces is a number, too. The owl isn't gone.");
});

test("Not everything is for the street", () => {
  const event = change(3, "u", { kite: "owl", pieces: 5, note: "the tail is crooked" }, { kite: "owl", pieces: 4, note: "the tail is crooked" });
  equal(only(event, ["kite", "pieces"]), change(3, "u", row("owl", 5), row("owl", 4)), "The note stays in the workshop.");
  equal(event.before.note, "the tail is crooked", "Don't change the event that you get.");
  equal(only(change(4, "d", { kite: "owl", note: "sold" }, null), ["kite"]), change(4, "d", { kite: "owl" }, null), "An empty after stays empty.");
});

test("Count what went out", () => {
  equal(wentOut([change(1, "u", row("owl", 5), row("owl", 3)), change(2, "u", row("owl", 3), row("owl", 8)), change(3, "c", null, row("star", 2)), change(4, "u", row("star", 2), row("star", 1)), change(5, "d", row("dragon", 1), null)]), 3, "Two owls and one star. New kites came in, too, but they don't count. And a row that's gone doesn't say why.");
});

test("Twice doesn't count twice", () => {
  const five = change(5, "u", row("owl", 8), row("owl", 6));
  const six = change(6, "u", row("star", 4), row("star", 3));
  equal(wentOut([five, six, five, six]), 3, "After a restart, two events come once more.");
  equal(wentOut([six, five]), 3, "Each kite has its own last place. The star doesn't speak for the owl.");
});
```

## Hint 1

In `apply`, you need a copy without one name. Make a new object with `{ ...copy }`, and then use `delete` on the new one.

## Hint 2

`build` has two steps. First, turn the photo into an object, for example with `Object.fromEntries(photo.map((row) => [row.kite, row.pieces]))`. Then `filter` the changes by their place, and give them to `reduce(apply, start)`.

For `differences`, ask with `name in old`, and not with `old[name]`. Zero pieces would look like "not there".

## Hint 3

For `only`, write a small helper that takes one row: if it's `null`, give back `null`. Otherwise, keep only the columns that are in the list.

For `wentOut`, an object `last` can keep the last place for each kite. At the first event of a kite, there's nothing in it yet.

## Solution

```js
function apply(copy, event) {
  const next = { ...copy };
  if (event.after) next[event.after.kite] = event.after.pieces;
  else delete next[event.before.kite];
  return next;
}

function build(photo, photoPlace, changes) {
  const start = Object.fromEntries(photo.map((row) => [row.kite, row.pieces]));
  return changes.filter((event) => event.place > photoPlace).reduce(apply, start);
}

function differences(old, now) {
  const found = [];
  for (const name of Object.keys(now)) {
    if (!(name in old)) found.push(`new: ${name}`);
    else if (old[name] !== now[name]) found.push(`changed: ${name}`);
  }
  for (const name of Object.keys(old)) {
    if (!(name in now)) found.push(`gone: ${name}`);
  }
  return found.sort();
}

function only(event, columns) {
  const cut = (row) => row && Object.fromEntries(Object.entries(row).filter(([name]) => columns.includes(name)));
  return { ...event, before: cut(event.before), after: cut(event.after) };
}

function wentOut(events) {
  const last = {};
  let sum = 0;
  for (const event of events) {
    const name = (event.after ?? event.before).kite;
    if (event.place <= (last[name] ?? 0)) continue;
    last[name] = event.place;
    if (event.op === "u" && event.after.pieces < event.before.pieces) sum += event.before.pieces - event.after.pieces;
  }
  return sum;
}
```

## Why it works

`apply` writes down how it *is*, and it doesn't calculate. So it doesn't matter if an event comes twice. And with an empty `after`, the copy can forget something at last.

`build` closes the gap at the beginning. The photo knows what was there before, and the place in the book says where to go on.

`differences` is the other way: two photos, without a book. It finds what's gone, because it looks at *both* photos. But it doesn't know what happened in between, and for a large table, it's a lot of work.

`only` is a small door between the workshop and the street. And `wentOut` shows that counting is harder than copying: here, the place in the book is really needed.

## Try next

The girl comes back on Saturday and asks: "Was the red dragon *sold*, or is it only being repaired?" The event can't answer that. Write a function `goodbye(kite, reason)` that gives back an event with a meaning, and think about who has to call it.
