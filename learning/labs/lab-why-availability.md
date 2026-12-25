---
title: Which part of the shop costs us the most minutes?
kind: js
topic: Resilience
level: Medium
minutes: 25
read: why-recovery
summary: Multiply the availability of parts in a row, combine copies, turn it into minutes, and find the part that costs the most.
---

## Story

Divya, the product manager, wants to promise that the shop works 99.9% of the time. A small report reads a list of all parts and says: "The shop has 97%, and the invoices are the problem."

"But nobody waits for the invoices," says Divya. "They come later."

"True," says Arjun, the architect. "And the app is on the list with 99%, but we run three copies of it. The report doesn't know that. It takes the smallest number and calls it the result. Parts in a row are worse than the weakest one, and copies are better than one."

Divya has money to repair one part this year. Which one?

## Your task

Availability is a number from 0 to 1, so 0.999 means 99.9%.

1. `inARow(list)`: the availability of parts that must all work. An empty list gives 1.
2. `withCopies(a, copies)`: the availability of a part with several copies, when one of them is enough.
3. `minutesDown(a)`: the minutes without service in a month of 30 days.
4. `report(parts)` returns `{ availability, minutes, weakest }`. Use only parts with `needed: true`, and use the copies. `weakest` is the name of the part with the lowest availability **after** the copies, or `null` if there is no part.

## Starter

```js
function inARow(list) {
  // Work here
  return Math.min(1, ...list); // a chain is as strong as its weakest part
}

function withCopies(a, copies) {
  return 1 - (1 - a) / copies;
}

function minutesDown(a) {
  return (1 - a) * 30 * 24 * 60;
}

function report(parts) {
  const availability = inARow(parts.map((p) => p.availability));
  const weakest = [...parts].sort((a, b) => a.availability - b.availability)[0].name;
  return { availability, minutes: minutesDown(availability), weakest };
}

const shop = [
  { name: "front door", availability: 0.9999, copies: 1, needed: true },
  { name: "shop app",   availability: 0.99,   copies: 3, needed: true },
  { name: "database",   availability: 0.9995, copies: 1, needed: true },
  { name: "payment",    availability: 0.998,  copies: 1, needed: true },
  { name: "coupons",    availability: 0.995,  copies: 2, needed: true },
  { name: "invoices",   availability: 0.97,   copies: 1, needed: false }, // comes later, through a queue
];
console.log(report(shop));
```

## Check

```js
const near = (a, b, message, by = 1e-9) => ok(typeof a === "number" && Math.abs(a - b) <= by, `${message} Expected about ${b}, but got ${a}.`);
const part = (name, availability, copies = 1, needed = true) => ({ name, availability, copies, needed });

test("Parts in a row are weaker than the weakest one", () => {
  near(inARow([0.9999, 0.9999, 0.9999, 0.999]), 0.99870033, "Three parts with 99.99% and one with 99.9%.", 1e-7);
  near(inARow([0.999, 0.999, 0.999, 0.999, 0.999, 0.999]), 0.99401498, "Six parts with 99.9%.", 1e-7);
  equal(inARow([]), 1, "Nothing is needed, so nothing can fail.");
});

test("Copies fail together only rarely", () => {
  near(withCopies(0.99, 1), 0.99, "One copy with 99%.");
  near(withCopies(0.99, 2), 0.9999, "Two copies with 99%.");
  near(withCopies(0.9, 3), 0.999, "Three copies with 90%.");
});

test("The result is easy to understand in minutes", () => {
  near(minutesDown(0.999), 43.2, "99.9% in a month of 30 days.", 1e-6);
  near(minutesDown(1), 0, "100% in a month of 30 days.", 1e-6);
});

test("The report uses the copies and leaves out what isn't needed", () => {
  const r = report([part("door", 0.9999), part("app", 0.99, 2), part("mail", 0.9, 1, false)]);
  near(r.availability, 0.9998, "A door with 99.99%, an app with two copies of 99%, and mail that isn't needed.", 1e-7);
  near(r.minutes, 8.64, "The minutes of the same system.", 0.01);
});

test("The weakest part is found after the copies", () => {
  equal(report([part("coupons", 0.995, 2), part("payment", 0.998), part("database", 0.9995)]).weakest, "payment", "Coupons have the lowest number on paper, but they have two copies.");
  equal(report([part("invoices", 0.97, 1, false), part("app", 0.99, 3), part("database", 0.9995)]).weakest, "database", "An order doesn't wait for the invoices, and the app has three copies.");
});

test("A system without needed parts doesn't break the report", () => {
  equal(report([part("mail", 0.9, 1, false)]), { availability: 1, minutes: 0, weakest: null }, "Only one part, and it isn't needed.");
  const same = [part("b", 0.99), part("a", 0.95)];
  report(same);
  equal(same.map((p) => p.name), ["b", "a"], "The report changed the order of the list that it got.");
});
```

## Hint 1

Two parts work 90% of the time, each on its own. Both must work. Think of 100 hours: in 90 of them the first part works. In how many of these 90 does the second one work too?

## Hint 2

For parts in a row, multiply the availabilities. For copies, multiply the **failures**: one copy fails with `1 - a`, and all copies fail together with `(1 - a) ** copies`. The availability is 1 minus this number.

## Hint 3

In `report`, first use `filter` for `needed`. Then use `map` to make a new list with `name` and `real: withCopies(p.availability, p.copies)`. Use `real` for `inARow` and for the search of the weakest part. If the list is empty, `weakest` is `null`.

## Solution

```js
function inARow(list) {
  return list.reduce((all, a) => all * a, 1); // all must work: multiply
}

function withCopies(a, copies) {
  return 1 - (1 - a) ** copies; // all copies must fail: multiply the failures
}

function minutesDown(a) {
  return (1 - a) * 30 * 24 * 60;
}

function report(parts) {
  const real = parts
    .filter((p) => p.needed)
    .map((p) => ({ name: p.name, a: withCopies(p.availability, p.copies) }));
  const availability = inARow(real.map((p) => p.a));
  const weakest = real.reduce((low, p) => (!low || p.a < low.a ? p : low), null);
  return { availability, minutes: minutesDown(availability), weakest: weakest ? weakest.name : null };
}
```

## Why it works

Each part in a row adds its own bad minutes. The shop has about 99.74%, so it is down for about 113 minutes a month. The payment service alone gives 86 of them. The coupons look bad with 99.5%, but two copies make them 99.9975%.

There is a second way to repair a chain: make it shorter. The invoices have only 97%, and nobody notices, because they come later through a queue. This costs less than a better service.

Be careful with copies. The formula is only right when they fail independently. The same release, the same wrong setting or the same expired certificate stops all copies at once. The formula also forgets the minutes until the second copy takes over. So the real number is lower.

## Try next

Put two regions behind the front door: `inARow([0.9999, withCopies(0.997, 2)])`. Then try three regions. Why does the result never get better than 99.99%?
