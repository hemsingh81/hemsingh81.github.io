---
title: Choose a city without a mouse
kind: js
topic: Frontend
level: Medium
minutes: 25
read: react-a11y-design-system, react-components
summary: Write the keyboard rules of a dropdown as one small function, with rows that nobody can choose.
---

## Story

Simran designed a beautiful dropdown for a bus company. Karan built it with the mouse in his hand. Shyam wants a ticket, but he can only use the keyboard. He presses the arrow down key and lands on "Goa (sold out)". He presses it again at the end of the list, and nothing is marked any more. He types P for Pune, and nothing happens.

Swati says, "The normal `select` of the browser can do all of this. If we build our own, we must build this part too." Karan wants to write the rules as one function without a page. Then he can test every key.

## Your task

Repair `nextRow(rows, active, key)`. A row is `{ label, disabled }`. `active` is the index of the marked row, or `-1` if no row is marked. Return the new index. Never return a disabled row. If there is no good row to go to, return `active`.

1. `"ArrowDown"` goes to the next enabled row, `"ArrowUp"` to the one before. At the end of the list, stay there. If `active` is `-1`, `"ArrowDown"` goes to the first enabled row and `"ArrowUp"` to the last one.
2. `"Home"` goes to the first enabled row, `"End"` to the last one.
3. A letter goes to the next enabled row that starts with it, after the active one. After the end, go on from the top. Upper and lower case are the same.
4. Every other key, such as `"Tab"` or `"Shift"`, changes nothing.

## Starter

```js
function nextRow(rows, active, key) {
  // Works nicely in the demo, where no row is sold out.
  if (key === "ArrowDown") return active + 1;
  if (key === "ArrowUp") return active - 1;
  if (key === "Home") return 0;
  if (key === "End") return rows.length - 1;

  // All other keys
  return rows.findIndex((row) => row.label.startsWith(key));
}

const cities = [
  { label: "Agra", disabled: false },
  { label: "Goa", disabled: true },
  { label: "Patna", disabled: false },
  { label: "Pune", disabled: false },
  { label: "Surat", disabled: true },
];

let active = -1;
for (const key of ["ArrowDown", "ArrowDown", "p", "End", "ArrowDown", "Tab"]) {
  active = nextRow(cities, active, key);
  console.log(key, "->", active, cities[active] ? cities[active].label : "nothing is marked");
}
```

## Check

```js
// A small x at the start means: this row is disabled
const checkRows = (...labels) => labels.map((label) => ({ label: label.replace(/^x /, ""), disabled: label.startsWith("x ") }));
const checkCities = checkRows("x Agra", "Bhopal", "x Goa", "x Indore", "Patna", "Pune", "x Surat");
// Numbers:                 0        1         2        3           4        5       6

test("The arrows jump over disabled rows", () => {
  equal(nextRow(checkCities, 1, "ArrowDown"), 4, "Goa and Indore are disabled, Patna is the next one.");
  equal(nextRow(checkCities, 4, "ArrowUp"), 1, "From Patna up to Bhopal.");
  equal(nextRow(checkCities, 4, "ArrowDown"), 5, "From Patna down to Pune.");
});

test("The arrows stay at the two ends", () => {
  equal(nextRow(checkCities, 5, "ArrowDown"), 5, "Below Pune, there is only a disabled row.");
  equal(nextRow(checkCities, 1, "ArrowUp"), 1, "Above Bhopal, there is only a disabled row.");
  const open = checkRows("Agra", "Pune");
  equal([nextRow(open, 1, "ArrowDown"), nextRow(open, 0, "ArrowUp")], [1, 0], "A list with two enabled rows, at the end and at the start.");
});

test("Home, End and the first key press find an enabled row", () => {
  equal([nextRow(checkCities, 4, "Home"), nextRow(checkCities, 1, "End")], [1, 5], "Home and End:");
  equal([nextRow(checkCities, -1, "ArrowDown"), nextRow(checkCities, -1, "ArrowUp")], [1, 5], "No row is marked yet. ArrowDown and ArrowUp:");
});

test("A letter goes to the next match, and then again to the top", () => {
  equal(nextRow(checkCities, 1, "p"), 4, "From Bhopal to Patna.");
  equal(nextRow(checkCities, 4, "P"), 5, "From Patna to Pune, with a big letter.");
  equal(nextRow(checkCities, 5, "p"), 4, "After Pune, the search starts again at the top.");
  equal(nextRow(checkCities, 5, "b"), 1, "Bhopal is above Pune.");
  equal(nextRow(checkCities, -1, "b"), 1, "No row is marked yet.");
});

test("A letter without an enabled match changes nothing", () => {
  equal(nextRow(checkCities, 4, "z"), 4, "No city starts with Z.");
  equal(nextRow(checkCities, 4, "g"), 4, "Goa is disabled.");
  equal(nextRow(checkCities, 1, "b"), 1, "Bhopal is the only city with B, and it is marked already.");
});

test("Other keys change nothing", () => {
  const names = checkRows("Tabriz", "Shift End", "Enter", "Pune");
  for (const key of ["Tab", "Shift", "Enter", "Escape", "F1"]) equal(nextRow(names, 3, key), 3, `The key "${key}" is not a letter.`);
});

test("Never gets lost when nothing can be chosen", () => {
  const closed = checkRows("x Agra", "x Pune");
  for (const key of ["ArrowDown", "ArrowUp", "Home", "End", "p"]) {
    equal(nextRow(closed, -1, key), -1, `All rows are disabled. Key: ${key}.`);
    equal(nextRow([], -1, key), -1, `The list is empty. Key: ${key}.`);
  }
});
```

## Hint 1

All keys ask the same question: "Which is the first good row, if I look at the rows in this order?" Only the order changes.

## Hint 2

First make a list of the indexes of all enabled rows, for example `[1, 4, 5]`. Now Home is the first one, End is the last one, and ArrowDown is the first one that is bigger than `active`. How do you know that a key is a letter? Look at `key.length`.

## Hint 3

`const open = rows.map((row, i) => i).filter((i) => !rows[i].disabled);`. ArrowDown is `open.find((i) => i > active) ?? active`. For a letter, build the order `[...open.filter((i) => i > active), ...open.filter((i) => i <= active)]` and take the first row whose label starts with the letter.

## Solution

```js
function nextRow(rows, active, key) {
  // The indexes of all rows that the user can choose
  const open = rows.map((row, i) => i).filter((i) => !rows[i].disabled);
  const first = open[0] ?? active;
  const last = open[open.length - 1] ?? active;

  if (key === "Home") return first;
  if (key === "End") return last;
  if (key === "ArrowDown") return open.find((i) => i > active) ?? active;
  if (key === "ArrowUp") {
    if (active === -1) return last;
    return open.filter((i) => i < active).pop() ?? active;
  }

  if (key.length !== 1) return active; // Tab, Shift, F1 ...

  // First the rows below the active one, then again from the top
  const order = [...open.filter((i) => i > active), ...open.filter((i) => i <= active)];
  const letter = key.toLowerCase();
  return order.find((i) => rows[i].label.toLowerCase().startsWith(letter)) ?? active;
}
```

## Why it works

The hard part of a dropdown isn't the look. It is the many small rules that keyboard users know from every other program. As one function without a page, each rule is one line in a test.

The function is only a part of the work. The page also needs roles such as `listbox` and `option`, and `aria-activedescendant`, so that a screen reader says the marked row. The ARIA guide of the W3C describes this pattern.

Some teams let the arrows visit disabled rows, so that a blind user hears that Goa exists. Both ways are possible. Decide it once, for all lists.

If you can, use the normal `select`. If not, take a tested library such as React Aria or the Angular CDK.

## Try next

Many lists let you type more than one letter. Keep the last keys for half a second, so that "pu" goes directly to Pune. Pass the time as a value, so that you can test it without waiting.
