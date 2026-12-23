---
title: The right answer for the wrong phone
kind: js
topic: AI
level: Medium
minutes: 25
read: sa-m11, llmops-finops, rag-memory-security
summary: Repair a cache that finds questions with the same meaning, so that it never mixes products, shops or private answers.
---

## Story

Nikhil builds a help bot for many phone shops. To save calls to the AI model, he keeps old answers. A new question with nearly the same meaning gets the old answer. This is called a semantic cache.

On Monday, Kavya from support gets an angry call. Raju asked how to reset his phone, a Star 9. The bot explained the reset of the Star 8, and Raju lost his photos. "Let us ask for a higher score," says Nikhil. He tries it. But the two questions differ in one small number, so their score is 0.99. A real repeat with other words has only 0.93.

## Your task

A question is `{ shop, product, vector }`. `product` is `null` when the question names no product. Repair the two functions.

1. `findAnswer(cache, question, minScore)`: use an old answer only if the shop and the product are exactly the same. A question without a product fits only to an entry without a product.
2. From the entries that fit, return the answer with the highest score. The score must be at least `minScore`. If there is none, return `null`.
3. `saveAnswer(cache, question, answer, isPrivate)`: don't save an answer that is private, such as "Your parcel is in Pune".

## Starter

```js
// Gives the closeness of two meanings: 1 is the same, 0 is not close. This function is right.
function similarity(a, b) {
  let dot = 0, sizeA = 0, sizeB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    sizeA += a[i] * a[i];
    sizeB += b[i] * b[i];
  }
  return dot / Math.sqrt(sizeA * sizeB);
}

// cache is an array of { shop, product, vector, answer }
function findAnswer(cache, question, minScore) {
  // Work here: which old answer may we use?
  const hit = cache.find((entry) => similarity(entry.vector, question.vector) >= minScore);
  return hit ? hit.answer : null;
}

function saveAnswer(cache, question, answer, isPrivate) {
  cache.push({ ...question, answer });
}

// The vectors come from an embedding model. Here they are short, so that you can read them.
const cache = [];
saveAnswer(cache, { shop: "north", product: "Star 8", vector: [0.9, 0.1, 0.2] }, "Star 8: hold both buttons.", false);
saveAnswer(cache, { shop: "north", product: "Star 9", vector: [0.9, 0.5, 0.3] }, "Star 9: save your photos first.", false);

const raju = { shop: "north", product: "Star 9", vector: [0.9, 0.2, 0.2] };
for (const entry of cache) console.log(entry.product, similarity(entry.vector, raju.vector).toFixed(2));
console.log("Raju has a Star 9 and gets:", findAnswer(cache, raju, 0.9));
```

## Check

```js
// [1, 0] and [1, 0.1] are very close. [1, 0] and [1, 0.4] are a bit less close. [1, 0] and [0, 1] are different.
const checkAsk = (vector, product = "Star 9", shop = "north") => ({ shop, product, vector });
const checkCache = (...list) => {
  const made = [];
  for (const [question, answer, isPrivate = false] of list) saveAnswer(made, question, answer, isPrivate);
  return made;
};

test("The same question in other words gets the saved answer", () => {
  const made = checkCache([checkAsk([1, 0]), "nine"]);
  equal(findAnswer(made, checkAsk([1, 0.1]), 0.9), "nine", "Same shop, same product, score 0.995.");
  equal(findAnswer(made, checkAsk([0, 1]), 0.9), null, "The meaning is different, so nothing fits.");
  equal(findAnswer([], checkAsk([1, 0]), 0.9), null, "The cache is empty.");
});

test("An answer for another product is never used", () => {
  const made = checkCache([checkAsk([1, 0], "Star 8"), "eight"], [checkAsk([1, 0.4], "Star 9"), "nine"]);
  equal(findAnswer(made, checkAsk([1, 0], "Star 9"), 0.9), "nine", "The Star 8 entry is closer, but it is the wrong phone. There is a good entry for the Star 9 too.");
  equal(findAnswer(made, checkAsk([1, 0], "Star 7"), 0.9), null, "Nobody asked about the Star 7 before.");
});

test("A question without a product doesn't get the answer of one product", () => {
  const made = checkCache([checkAsk([1, 0], "Star 9"), "nine"]);
  equal(findAnswer(made, checkAsk([1, 0], null), 0.9), null, "We don't know the phone of this customer.");
  const open = checkCache([checkAsk([1, 0], null), "We open at 9."]);
  equal(findAnswer(open, checkAsk([1, 0.1], null), 0.9), "We open at 9.", "Both questions name no product, so they fit.");
  equal(findAnswer(open, checkAsk([1, 0], "Star 9"), 0.9), null, "This question names a product, the entry doesn't.");
});

test("One shop never gets the answer of another shop", () => {
  const made = checkCache([checkAsk([1, 0], "Star 9", "south"), "south answer"]);
  equal(findAnswer(made, checkAsk([1, 0], "Star 9", "north"), 0.9), null, "The entry belongs to the shop \"south\".");
});

test("The closest entry wins, not the first one", () => {
  const made = checkCache([checkAsk([1, 0.4]), "a bit close"], [checkAsk([1, 0]), "the same"], [checkAsk([1, 0.2]), "close"]);
  equal(findAnswer(made, checkAsk([1, 0]), 0.9), "the same", "More than one entry is close enough.");
});

test("A private answer isn't saved", () => {
  const made = checkCache([checkAsk([1, 0], null), "Your parcel is in Pune", true], [checkAsk([0, 1], null), "We open at 9.", false]);
  equal(findAnswer(made, checkAsk([1, 0], null), 0.9), null, "The next customer has another parcel.");
  ok(!JSON.stringify(made).includes("Pune"), "The private answer is still in the cache.");
  equal(findAnswer(made, checkAsk([0, 1], null), 0.9), "We open at 9.", "Normal answers must still be saved.");
});
```

## Hint 1

The score says how close two texts are. It can't say if a small difference is important. Which two facts must be equal, whatever the score is?

## Hint 2

The order is important. First remove all entries that don't fit in shop and product. Then look for the highest score. If you do it the other way round, a wrong phone can hide the right one.

## Hint 3

Go through the cache with a loop. Skip an entry with `if (entry.shop !== question.shop || entry.product !== question.product) continue;`. This works for `null` too. Keep `best` and `bestScore`. In `saveAnswer`, start with `if (isPrivate) return;`.

## Solution

```js
function similarity(a, b) {
  let dot = 0, sizeA = 0, sizeB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    sizeA += a[i] * a[i];
    sizeB += b[i] * b[i];
  }
  return dot / Math.sqrt(sizeA * sizeB);
}

function findAnswer(cache, question, minScore) {
  let best = null;
  let bestScore = minScore;

  for (const entry of cache) {
    // Facts first: these must be equal, a high score doesn't help.
    if (entry.shop !== question.shop || entry.product !== question.product) continue;

    const score = similarity(entry.vector, question.vector);
    if (score >= bestScore) {
      best = entry.answer;
      bestScore = score;
    }
  }
  return best;
}

function saveAnswer(cache, question, answer, isPrivate) {
  if (isPrivate) return; // this answer is only for one person
  cache.push({ ...question, answer });
}
```

## Why it works

An embedding turns a text into numbers for its meaning. "Reset my Star 8" and "Reset my Star 9" mean nearly the same, so no score can keep them apart. A fact such as the product, the shop or the language needs an exact comparison. Only after that, the score may choose.

In a real system, these facts are part of the key or a filter in the search. In Azure API Management, the policy for semantic caching has `vary-by` for this. Redis can filter by a tag before it compares vectors.

The product name must come from somewhere, for example from the open page. If you aren't sure, don't use the cache. A slow right answer is better than a fast wrong one.

## Try next

The reset steps of the Star 9 change tomorrow. Add a `version` of the help page to the question and to the entry. Watch what happens to the old answers when the version changes.
