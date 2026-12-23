---
title: The source that never said that
kind: js
topic: AI
level: Medium
minutes: 25
read: llmops-guardrails, rag-context-engineering, llmops-rag-eval
summary: Check every source of an AI answer before the customer sees it, and leave out what no document says.
---

## Story

A travel company has an AI assistant. It answers with sources, so everybody trusts it. Lata asks about a bag that came late. The assistant writes, "You get 5,000 rupees for each day," with a link to a rule. Lata opens the link. The rule is about pets.

Prakash from the legal team is worried. Nikhil already has a check: does the document exist? Yes, it does. But a real document can stand next to a wrong sentence. So Nikhil now asks the model for more. For each sentence it must also copy the words from the document that prove it. These words we can check.

## Your task

The model returns parts: `{ text, source, quote }`. `sources` is the list of documents that our search found: `{ id, text }`.

1. Repair `isProven(part, sources)`. It is `true` only if the document `part.source` is in the list and the quote stands in the text of **this** document. Ignore upper and lower case. Treat spaces and line breaks, also several together, as one space.
2. A quote needs at least 3 words. A shorter quote proves nothing.
3. Repair `buildAnswer(parts, sources)`. Use only proven parts and return `{ text, sources }`. After each text comes the number of its document, and all are joined with one space: `"Bags are free. [1] Pets need a box. [2]"`. The documents get the numbers 1, 2, 3 in the order of their first use. The same document keeps its number. `sources` is the list of the ids in this order.
4. If no part is proven, return `{ text: "I can't find this in our documents.", sources: [] }`.

## Starter

```js
function isProven(part, sources) {
  // Work here
  return sources.some((s) => s.id === part.source);
}

function buildAnswer(parts, sources) {
  const ids = [];
  const texts = [];
  for (const part of parts) {
    // isProven isn't used yet.
    ids.push(part.source);
    texts.push(part.text + " [" + ids.length + "]");
  }
  return { text: texts.join(" "), sources: ids };
}

const found = [
  { id: "bags", text: "A bag is late if it arrives after you.\nTell us within 21 days." },
  { id: "pets", text: "Small pets can travel in a box under the seat." },
];
const parts = [
  { text: "Please tell us within 21 days.", source: "bags", quote: "tell us within 21 days" },
  { text: "You get 5,000 rupees for each day.", source: "pets", quote: "5,000 rupees for each day" },
];
console.log(buildAnswer(parts, found));
```

## Check

```js
const checkDocs = [
  { id: "bags", text: "A bag is late if it arrives after you.\n  Tell us within 21 days." },
  { id: "pets", text: "Small pets can travel in a box under the seat." },
  { id: "seats", text: "You can change your seat until one day before the flight." },
];
const checkPart = (source, quote, text = "Some text.") => ({ text, source, quote });

test("A document that doesn't exist proves nothing", () => {
  equal(isProven(checkPart("money", "tell us within 21 days"), checkDocs), false, "There is no document \"money\" in the list.");
  equal(isProven(checkPart("bags", "Tell us within 21 days"), []), false, "The search found nothing at all.");
});

test("The quote must stand in the document that the part names", () => {
  equal(isProven(checkPart("pets", "in a box under the seat"), checkDocs), true, "These words are in \"pets\".");
  equal(isProven(checkPart("pets", "5,000 rupees for each day"), checkDocs), false, "\"pets\" doesn't say this.");
  equal(isProven(checkPart("pets", "Tell us within 21 days"), checkDocs), false, "These words are in \"bags\", not in \"pets\".");
});

test("Upper case, spaces and line breaks don't matter", () => {
  equal(isProven(checkPart("bags", "it arrives after you. tell us"), checkDocs), true, "In the document, there is a line break between the two sentences.");
  equal(isProven(checkPart("bags", "  TELL us\nwithin   21 days "), checkDocs), true, "The words are the same, only the spaces are different.");
});

test("An empty or very short quote proves nothing", () => {
  for (const quote of ["", "   ", "the", "a   bag"]) equal(isProven(checkPart("bags", quote), checkDocs), false, `The quote was ${JSON.stringify(quote)}.`);
  equal(isProven(checkPart("bags", "within 21 days"), checkDocs), true, "Three words are enough.");
});

test("Shows only proven parts, with the right numbers", () => {
  const parts = [
    checkPart("seats", "until one day before the flight", "You can change your seat."),
    checkPart("money", "you get some money", "You get money."),
    checkPart("bags", "tell us within 21 days", "Tell us soon."),
    checkPart("seats", "you can change your seat", "One day before is the limit."),
  ];
  equal(buildAnswer(parts, checkDocs), {
    text: "You can change your seat. [1] Tell us soon. [2] One day before is the limit. [1]",
    sources: ["seats", "bags"],
  });
});

test("Says it openly when nothing is proven", () => {
  const nothing = { text: "I can't find this in our documents.", sources: [] };
  equal(buildAnswer([checkPart("pets", "5,000 rupees for each day")], checkDocs), nothing, "The only part has no proof.");
  equal(buildAnswer([], checkDocs), nothing, "The model gave no parts.");
});
```

## Hint 1

First find the one document with `find`. Then ask: does its text contain the quote? What does JavaScript answer to `"abc".includes("")`?

## Hint 2

Make a small function that gives both texts the same form: lower case, every group of spaces and line breaks becomes one space, no space at the start and the end. The pattern for a group of spaces is `/\s+/g`.

## Hint 3

`const clean = (t) => t.toLowerCase().replace(/\s+/g, " ").trim();`. Then check `clean(quote).split(" ").length >= 3` and `clean(doc.text).includes(clean(quote))`. In `buildAnswer`, skip parts that aren't proven. Push the id only `if (!ids.includes(part.source))`. The number is `ids.indexOf(part.source) + 1`.

## Solution

```js
// The same words must look the same: small letters, single spaces
const clean = (text) => text.toLowerCase().replace(/\s+/g, " ").trim();

function isProven(part, sources) {
  const doc = sources.find((s) => s.id === part.source);
  if (!doc) return false;

  const quote = clean(part.quote);
  if (quote.split(" ").length < 3) return false; // "" is inside every text
  return clean(doc.text).includes(quote);
}

function buildAnswer(parts, sources) {
  const ids = [];
  const texts = [];

  for (const part of parts) {
    if (!isProven(part, sources)) continue;
    if (!ids.includes(part.source)) ids.push(part.source);
    texts.push(`${part.text} [${ids.indexOf(part.source) + 1}]`);
  }

  if (texts.length === 0) return { text: "I can't find this in our documents.", sources: [] };
  return { text: texts.join(" "), sources: ids };
}
```

## Why it works

A model writes a source in the same way as it writes every other word. It can invent one, or choose a real one that doesn't fit. A copied quote is different. Normal code can search for it, fast and always with the same result.

This check has a limit. It proves that the words are in the document. It doesn't prove that the sentence follows from these words. "Not allowed" and "allowed" can use nearly the same quote. For this, teams add a second check: another model compares the sentence with the quote. In Azure, the groundedness evaluators of Microsoft Foundry can do this.

Count the parts that you remove. If the number grows, look at your search first. Often the right document was never found.

## Try next

Return the number of removed parts too. If more than half of the parts are removed, show no answer at all. Think about it: is half an answer helpful or dangerous for Lata?
