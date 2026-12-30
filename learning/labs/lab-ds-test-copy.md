---
title: The birthday that nobody has
kind: js
topic: Data
level: Medium
minutes: 35
read: ds-test-copy, ds-masks
summary: A real guest list has to become test data. Give each guest a new number in every table, find the people who are recognised without a name, and build a guard that finds everything real.
---

## Story

Radha bakes cakes for birthday parties, and she's got a list of all the guests: name, street, birthday, telephone, and what they can't eat. Now Sonu wants to build a page for it, so he needs test data.

"I've already taken the names out," says Radha.

Sonu looks at the list for ten seconds. "The 29th of February, in Mill Street. That's Usha!" he says. "I didn't know that she can't eat nuts."

## Your task

Write four functions:

1. **`alone(rows, columns)`** finds the rows that can be recognised. `columns` is a list of column names, such as `["street", "birthday"]`. Give back all the rows whose values in these columns exist only **once**.
2. **`disguise(guests, orders)`** makes a masked copy of both tables: `{ guests, orders }`.
   - Each guest gets a new `id` and the name `"Guest "` plus this new id. An old id may never be used again as a new one.
   - In `orders`, `guestId` has to fit the new ids.
   - The new ids mustn't follow the old order, so mix the guests first with `shuffle`.
   - Telephone numbers are invented. They begin with `"00"`, they've got four digits, and each guest has a different one.
   - `street` and `birthday` don't come with it. `cantEat` stays.
   - Don't change the original lists.
3. **`guard(testGuests, realGuests)`** gives back a list of all the names and telephone numbers in the test data that also exist in the real data, each one once. An empty list means that the test may start. Don't be fooled by capital letters, or by spaces and lines in a number: `44-05` and `4405` are the same.
4. **`invent(count, random)`** makes `count` guests with nobody's data: `{ id, name, phone, birthday }`. `random()` gives a number from 0 to 1, as `Math.random()` does. With the same `random`, the same guests must come out. The list must always contain these cases (`count` is at least 5):
   - two guests with the same name,
   - a name with an apostrophe (`'`),
   - a name with more than 30 characters,
   - a birthday on `"29 Feb"`.
   Each `id` and each `phone` exists only once, and each phone begins with `"00"`. `count` is never more than 100.

## Starter

```js
// ---- Finished: the real lists (keep them safe!) ----
const GUESTS = [
  { id: 1, name: "Usha",  street: "Mill Street", birthday: "29 Feb", phone: "4471", cantEat: "nuts" },
  { id: 2, name: "Shyam",  street: "Mill Street", birthday: "3 May",  phone: "4472", cantEat: "" },
  { id: 3, name: "Lata",  street: "Mill Street", birthday: "3 May",  phone: "4473", cantEat: "milk" },
  { id: 4, name: "Babu", street: "Lake Road",  birthday: "3 May",  phone: "4474", cantEat: "" },
];
const ORDERS = [
  { guestId: 1, cake: "Lemon" }, { guestId: 3, cake: "Mango" }, { guestId: 1, cake: "Rose" },
];

function shuffle(list) {                           // gives back a new, mixed list
  const mixed = [...list];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

// ---- Your part ----
function alone(rows, columns) {
  return [];                                       // "There's no name in it, so it's fine."
}

function disguise(guests, orders) {
  for (const g of guests) delete g.name;           // Look: whose list is this?
  return { guests, orders };
}

function guard(testGuests, realGuests) {
  return testGuests.filter((t) => realGuests.some((r) => r.phone === t.phone)).map((t) => t.phone);
}

function invent(count, random) {
  return [];
}

console.log("Recognised:", alone(GUESTS, ["street", "birthday"]).map((g) => g.cantEat || "-"));
```

## Check

```js
const people = () => [
  { id: 1, name: "Usha",  street: "Mill Street", birthday: "29 Feb", phone: "4471", cantEat: "nuts" },
  { id: 2, name: "Shyam",  street: "Mill Street", birthday: "3 May",  phone: "4472", cantEat: "" },
  { id: 3, name: "Lata",  street: "Mill Street", birthday: "3 May",  phone: "4473", cantEat: "milk" },
  { id: 4, name: "Babu", street: "Lake Road",  birthday: "3 May",  phone: "4474", cantEat: "" },
];
const cakes = () => [{ guestId: 1, cake: "Lemon" }, { guestId: 3, cake: "Mango" }, { guestId: 1, cake: "Rose" }];
const many = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: "Real " + (i + 1), street: "S", birthday: "1 Jan", phone: String(4000 + i), cantEat: "food " + i }));
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("People without a name are recognised", () => {
  equal(alone(people(), ["street", "birthday"]).map((g) => g.id), [1, 4], "Two rows are alone: the 29th of February in Mill Street, and Lake Road.");
  equal(alone(people(), ["street"]).map((g) => g.id), [4], "If you only look at the street, just one guest is alone.");
  equal(alone([{ a: "x", b: "yz" }, { a: "xy", b: "z" }], ["a", "b"]).length, 2, "'x' and 'yz' aren't the same as 'xy' and 'z'. Don't just stick the values together.");
});

test("Both tables still fit together", () => {
  const t = disguise(people(), cakes());
  const eats = t.orders.map((o) => [o.cake, (t.guests.find((g) => g.id === o.guestId) || {}).cantEat]);
  equal(eats, [["Lemon", "nuts"], ["Mango", "milk"], ["Rose", "nuts"]], "The lemon cake belongs to the guest who can't eat nuts, in the copy, too. Use the same new id in both tables.");
});

test("Nothing real is left in the copy", () => {
  const t = disguise(people(), cakes());
  equal(t.guests.length, 4, "All the guests must be in the copy.");
  equal(t.guests.every((g) => g.name === "Guest " + g.id), true, "The name is 'Guest ' and the new id.");
  equal(t.guests.some((g) => "street" in g || "birthday" in g), false, "Street and birthday recognise people. They stay at home.");
  equal(t.guests.some((g) => [1, 2, 3, 4].includes(g.id)), false, "An old id is in the copy. Whoever has the old list finds the person at once.");
  equal(t.guests.every((g) => !!String(g.phone).match(/^00\d\d$/)), true, "Invented numbers have four digits and begin with 00.");
  equal(new Set(t.guests.map((g) => g.phone)).size, 4, "Two guests have the same number.");
});

test("The new ids don't tell the old order", () => {
  const orders = new Set();
  for (let i = 0; i < 12; i++) {
    const t = disguise(many(20), []);
    orders.add([...t.guests].sort((a, b) => a.id - b.id).map((g) => g.cantEat).join());
  }
  equal(orders.size > 1, true, "The smallest new id always belongs to the first guest. Mix the guests before you give out numbers.");
});

test("The original isn't touched", () => {
  const g = people(), o = cakes();
  disguise(g, o);
  equal(g, people(), "You've changed the real guest list. Build new objects.");
  equal(o, cakes(), "You've changed the real orders. Build new objects.");
});

test("The guard finds everything real", () => {
  const real = people();
  equal(guard([{ name: "Guest 9", phone: "0009" }], real), [], "Nothing real is in here, so the list must be empty.");
  equal(guard([{ name: "Guest 9", phone: "4472" }], real), ["4472"], "This telephone would ring at night.");
  equal(guard([{ name: "usha", phone: "0009" }], real), ["usha"], "Small letters don't make a person unreal.");
  equal(guard([{ name: " Lata ", phone: "44-73" }], real).length, 2, "Take away spaces and lines before you compare.");
  equal(guard([{ name: "Shyam", phone: "0001" }, { name: "Shyam", phone: "0002" }], real), ["Shyam"], "Say each value only once.");
});

test("Invented guests bring the difficult cases", () => {
  for (const [n, seed] of [[5, 7], [5, 99], [60, 3]]) {
    const list = invent(n, dice(seed)), names = list.map((g) => g.name);
    equal(list.length, n, "There must be exactly as many guests as somebody asks for.");
    equal(new Set(names).size < names.length, true, "Two guests with the same name are missing.");
    equal(names.some((x) => x.includes("'")), true, "A name with an apostrophe is missing.");
    equal(names.some((x) => x.length > 30), true, "A very long name is missing.");
    equal(list.some((g) => g.birthday === "29 Feb"), true, "Nobody has a birthday on the 29th of February.");
    equal(new Set(list.map((g) => g.id)).size, n, "Each id may exist only once.");
    equal(new Set(list.map((g) => g.phone)).size, n, "Each telephone number may exist only once.");
    equal(list.every((g) => !!String(g.phone).match(/^00\d\d$/)), true, "Invented numbers have four digits and begin with 00.");
  }
});

test("The same chance gives the same guests", () => {
  equal(invent(30, dice(5)), invent(30, dice(5)), "A red test must be red again tomorrow. Use only the random that you're given.");
  equal(JSON.stringify(invent(30, dice(5))) === JSON.stringify(invent(30, dice(6))), false, "Another chance should give other guests.");
});
```

## Hint 1

For `alone`, build one key for each row: `JSON.stringify(columns.map((c) => row[c]))`. Count the keys in a `Map`. Then keep the rows whose key you've counted once.

## Hint 2

For `disguise`, make a `Map` from the old id to the new one: go through `shuffle(guests)` and give out numbers that begin after the largest old id. You use this `Map` for the guests **and** for the orders. At the end of the function, it's gone, and that's good.

## Hint 3

For `invent`, begin with a fixed list of five difficult guests. Then add as many others as you need. For the birthday, use `1 + Math.floor(random() * 28)`. The telephone number can come from the id: `String(id).padStart(4, "0")`, if the ids begin with 0.

## Solution

```js
// ---- Finished: the real lists (keep them safe!) ----
const GUESTS = [
  { id: 1, name: "Usha",  street: "Mill Street", birthday: "29 Feb", phone: "4471", cantEat: "nuts" },
  { id: 2, name: "Shyam",  street: "Mill Street", birthday: "3 May",  phone: "4472", cantEat: "" },
  { id: 3, name: "Lata",  street: "Mill Street", birthday: "3 May",  phone: "4473", cantEat: "milk" },
  { id: 4, name: "Babu", street: "Lake Road",  birthday: "3 May",  phone: "4474", cantEat: "" },
];
const ORDERS = [
  { guestId: 1, cake: "Lemon" }, { guestId: 3, cake: "Mango" }, { guestId: 1, cake: "Rose" },
];

function shuffle(list) {                           // gives back a new, mixed list
  const mixed = [...list];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

const fourDigits = (n) => String(n).padStart(4, "0");

function alone(rows, columns) {
  const key = (row) => JSON.stringify(columns.map((c) => row[c]));
  const seen = new Map();
  for (const row of rows) seen.set(key(row), (seen.get(key(row)) || 0) + 1);
  return rows.filter((row) => seen.get(key(row)) === 1);
}

function disguise(guests, orders) {
  const start = Math.max(0, ...guests.map((g) => g.id)) + 1;
  const newId = new Map(shuffle(guests).map((g, i) => [g.id, start + i]));
  const copy = guests.map((g) => {
    const id = newId.get(g.id);
    return { id, name: "Guest " + id, phone: fourDigits(id - start), cantEat: g.cantEat };
  });
  return {
    guests: copy.sort((a, b) => a.id - b.id),      // the old order would tell something, too
    orders: orders.map((o) => ({ ...o, guestId: newId.get(o.guestId) })),
  };
}

function guard(testGuests, realGuests) {
  const name = (x) => x.trim().toLowerCase();
  const phone = (x) => x.replace(/\D/g, "");
  const names = new Set(realGuests.map((g) => name(g.name)));
  const phones = new Set(realGuests.map((g) => phone(g.phone)));
  const found = new Set();
  for (const t of testGuests) {
    if (names.has(name(t.name))) found.add(t.name);
    if (phones.has(phone(t.phone))) found.add(t.phone);
  }
  return [...found];
}

function invent(count, random) {
  const months = ["Jan", "Mar", "May", "Jul", "Sep", "Dec"];
  const day = () => 1 + Math.floor(random() * 28) + " " + months[Math.floor(random() * months.length)];
  const names = ["Spoon", "Spoon", "O'Ladle", "The Blue Teapot With The Broken Handle", "Kettle"];
  return Array.from({ length: count }, (_, id) => ({
    id,
    name: names[id] || "Cup " + id,
    phone: fourDigits(id),
    birthday: id === 4 ? "29 Feb" : day(),
  }));
}

console.log("Recognised:", alone(GUESTS, ["street", "birthday"]).map((g) => g.cantEat || "-"));
const copy = disguise(GUESTS, ORDERS);
console.log("Copy:", copy);
console.log("The guard says:", guard(copy.guests, GUESTS));
console.log("Invented:", invent(6, Math.random));
```

## Why it works

`alone` asks the right question. It doesn't look for names. It looks for rows that could only be one person.

In `disguise`, the `Map` is the dangerous list: whoever has it can turn everything back. Here, it only lives as long as the function runs. And the same `Map` for both tables keeps the lemon cake with the right guest.

The copy still isn't anonymous. *Can't eat nuts* is about a real person, and if only one guest in town can't eat nuts, everybody knows who it is. That's why `invent` is the better way for most tests. Nobody is in there, and the difficult cases come on purpose, not by luck.

## Try next

Let `guard` look into free text, too. A note says: *Please ring Usha, 44 71*. How do you find both of them? And what does your guard do if a cake is called *Usha's Dream*?
