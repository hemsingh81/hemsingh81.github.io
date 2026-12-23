---
title: Type three letters, see the best products
kind: js
topic: System design
level: Medium
minutes: 25
read: sd-interview-tier2, sd-interview-framework
summary: Do the hard work at night, so that each key press needs only one short look.
---

## Story

A kitchen shop shows five suggestions while a customer types. Amit was proud of his idea. Once a night, he builds a table: for each beginning of a name, the five products to show. At each key press the app only looks into this table. It is very fast.

But Divya, the product manager, isn't happy. "I type 'mi'. I see Mint box and Mini funnel. The mixer, our best product, isn't there! And 'chocolate' doesn't find 'Dark chocolate', because this name starts with 'Dark'." The speed is right. The table is wrong. Please repair how it is built.

## Your task

Repair `buildIndex(products)`. A product is `{ name, searches }`. `suggest(index, text)` returns up to 5 names.

1. The product with the most `searches` comes first. With equal `searches`, the name comes in the order A to Z.
2. The text can match the beginning of any word in the name, and the customer can type on: "choc", "dark" and "dark cho" all find "Dark chocolate". Big and small letters are equal.
3. No product comes twice in one answer.
4. No match, or an empty text, gives `[]`.
5. `suggest` runs at each key press, so it may not go through all products. You can change `suggest` too.

## Starter

```js
// Runs once a night. It may take some time.
function buildIndex(products) {
  const index = new Map();   // the beginning of a name -> up to 5 names

  for (const { name } of products) {
    const text = name.toLowerCase();
    for (let end = 1; end <= text.length; end++) {
      const start = text.slice(0, end);
      if (!index.has(start)) index.set(start, []);
      const names = index.get(start);
      // Work here: which five names stay?
      if (names.length < 5) names.push(name);
    }
  }
  return index;
}

// Runs at each key press. It must be fast.
function suggest(index, text) {
  return index.get(text.toLowerCase()) || [];
}
```

## Check

```js
const kitchen = [
  { name: "Mint box", searches: 12 }, { name: "Mini funnel", searches: 7 }, { name: "Milk pan", searches: 340 },
  { name: "Milk jug", searches: 90 }, { name: "Mirror tray", searches: 3 }, { name: "Mixer", searches: 9800 },
  { name: "Dark chocolate", searches: 510 }, { name: "Chocolate mould", searches: 220 }, { name: "Chopping board", searches: 2100 },
  { name: "Rice cooker", searches: 700 }, { name: "Rice bowl", searches: 700 }, { name: "Rice", searches: 700 },
];
const find = (text, products = kitchen) => suggest(buildIndex(products), text);

test("Shows the best product first, and only five", async () => {
  equal(find("mi"), ["Mixer", "Milk pan", "Milk jug", "Mint box", "Mini funnel"], "The customer types 'mi'.");
});

test("Uses A to Z when two products are equally popular", async () => {
  equal(find("ri"), ["Rice", "Rice bowl", "Rice cooker"], "All three have 700 searches.");
  equal(find("ri", [...kitchen].reverse()), ["Rice", "Rice bowl", "Rice cooker"], "The same products came in another order.");
});

test("Finds every word of the name, with big and small letters", async () => {
  equal(find("cho"), ["Chopping board", "Dark chocolate", "Chocolate mould"], "The customer types 'cho'.");
  equal(find("BOWL"), ["Rice bowl"], "The customer types 'BOWL'.");
  equal(find("late"), [], "No word begins with 'late'. It is only the end of 'chocolate'.");
});

test("The customer can type on after the first word", async () => {
  equal(find("dark cho"), ["Dark chocolate"], "The customer types 'dark cho'.");
  equal(find("dark chocolate"), ["Dark chocolate"], "The customer types the full name.");
  equal(find("red pepper", [{ name: "Small red pepper mill", searches: 5 }]), ["Small red pepper mill"], "The customer starts with the second word and types on.");
});

test("Shows no product twice", async () => {
  const products = [{ name: "Tea and tea pot", searches: 50 }, { name: "Tea towel", searches: 40 }, { name: "Teapot", searches: 30 }];
  equal(find("te", products), ["Tea and tea pot", "Tea towel", "Teapot"], "One name has the word 'tea' two times.");
});

test("No text or an unknown text gives an empty list", async () => {
  equal(find(""), [], "Nothing typed:");
  equal(find("xyz"), [], "The customer types 'xyz':");
});

test("Is fast at each key press with 20,000 products", async () => {
  const parts = ["ba", "ce", "di", "fo", "gu", "ha", "je", "ki", "lo", "mu", "na", "pe", "ri", "so", "tu"];
  const word = (n) => parts[n % 15] + parts[Math.floor(n / 15) % 15] + parts[Math.floor(n / 225) % 15];
  const index = buildIndex(Array.from({ length: 20000 }, (_, i) => ({ name: word(i) + " " + word(i * 7 + 3), searches: (i * 7919) % 10007 })));
  const startedAt = Date.now();
  let answered = 0;
  while (answered < 3000 && Date.now() - startedAt < 300) { suggest(index, word(answered).slice(0, 4)); answered++; }
  equal(answered, 3000, "3,000 key presses must be answered in 0.3 seconds. Answered in this time:");
});
```

## Hint 1

The loop keeps the first five that come. You don't need to change this rule. What if the best products simply come first?

## Hint 2

Sort a copy of the products before the loop: by `searches`, and by name when they are equal. For the second fault, look for every place where a word starts: at 0, and after each space. From each of these places, take the text up to the end of the name, not only up to the end of the word.

## Hint 3

"Dark chocolate" has two word starts. Put all beginnings of `"dark chocolate"` and of `"chocolate"` into one `Set`. The `Set` removes the double ones. Then add the name once for each entry of the `Set`, if the list has fewer than five names.

## Solution

```js
// Runs once a night. It may take some time.
function buildIndex(products) {
  const best = [...products].sort((a, b) => b.searches - a.searches || a.name.localeCompare(b.name));
  const index = new Map();   // the beginning of a word -> up to 5 names, the best first

  for (const { name } of best) {
    const text = name.toLowerCase();
    const starts = new Set(); // a Set, so that one product doesn't come twice

    for (let from = 0; from < text.length; from++) {
      if (from > 0 && text[from - 1] !== " ") continue; // no word starts here
      for (let end = from + 1; end <= text.length; end++) starts.add(text.slice(from, end));
    }

    for (const start of starts) {
      if (!index.has(start)) index.set(start, []);
      const names = index.get(start);
      if (names.length < 5) names.push(name); // the best came first, so these are the best five
    }
  }
  return index;
}

// Runs at each key press. It must be fast.
function suggest(index, text) {
  return index.get(text.toLowerCase()) || [];
}
```

## Why it works

A key press must be answered in a few milliseconds, but the list of best products changes slowly. So we sort once, and read many times. Because the best products come first, "keep the first five" now means "keep the best five".

The price is memory: one name is stored under many beginnings. A trie, a tree with one letter on each step, stores the shared beginnings only once. The idea is the same: each step keeps its best five.

The second price is age. A new product isn't found before the next night. Big systems build a new table every hour or so, and switch to it when it is ready.

Don't do this by hand for a big shop. Azure AI Search has suggesters for it.

## Try next

One product becomes very popular at noon. Write `raise(index, name)` that puts it first in all its lists. Which product must leave a full list, and can it ever come back?
