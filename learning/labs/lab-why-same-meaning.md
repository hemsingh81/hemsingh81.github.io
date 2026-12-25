---
title: The nearest page isn't always near
kind: js
topic: AI
level: Medium
minutes: 25
read: why-short, why-ai
summary: Find the handbook piece with the same meaning, look only at pieces that the user may read, and say honestly when nothing fits.
---

## Story

HR at Mango Basket wants an assistant for the handbook. Nikhil has turned each piece into a vector, a list of numbers that stands for its meaning. "How long can a mother stay at home?" must find "Maternity leave duration", without one common word.

Rohan writes the search, and three testers call. The first one asks about maternity leave and gets the parking rules. Neha asks, "When do I get my salary?" and gets nothing, although the handbook has a page about it. The third one asks about the weather and gets a page too. "It is the nearest one," says Rohan. "But is it near?" asks Nikhil.

## Your task

Small vectors with three numbers are enough here. No vector has only zeros.

1. Repair `similarity(a, b)`: it must be the cosine. Multiply number by number and add everything. Then divide by the length of `a` and by the length of `b`. A length is the square root of the sum of the squares.
2. Repair `findPieces({ question, pieces, user, k, minScore })`. It returns the titles of the best `k` pieces, the best one first.
3. Only pieces that the user may read take part: one group must be in both `user.groups` and `piece.groups`. Never calculate with the vector of a forbidden piece. A piece without `groups` is closed for everybody.
4. A piece below `minScore` isn't an answer. If nothing is left, return an empty list.

## Starter

```js
function similarity(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  // Work here
  return sum / a.length;
}

function findPieces({ question, pieces, user, k = 1, minScore = 0.8 }) {
  // Work here
  return pieces
    .map((piece) => ({ piece, score: similarity(question, piece.vector) }))
    .sort((x, y) => y.score - x.score)
    .slice(0, k)
    .filter(({ piece }) => piece.groups.some((group) => user.groups.includes(group)))
    .map(({ piece }) => piece.title);
}

// Think of the three numbers as: family, money, building.
// In a real model there are hundreds of numbers, and none of them has a name.
const handbook = [
  { title: "Maternity leave duration", groups: ["staff"], vector: [0.9, 0.2, 0.1] },
  { title: "Payday and payslip", groups: ["staff"], vector: [0.1, 0.8, 0.3] },
  { title: "Salary list of all employees", groups: ["payroll"], vector: [0.1, 0.9, 0.1] },
  { title: "Parking rules", groups: ["staff"], vector: [1, 0, 9] },
];
const neha = { groups: ["staff"] };
const ask = (text, question) => console.log(text, findPieces({ question, pieces: handbook, user: neha }));

ask("How long can a mother stay at home?", [0.8, 0.1, 0.1]);
ask("When do I get my salary?", [0, 1, 0.1]);
ask("Will it rain tomorrow?", [-0.7, 0.1, 0.4]);
```

## Check

```js
const near = (actual, expected, message) =>
  ok(typeof actual === "number" && Math.abs(actual - expected) < 0.0001, `${message} Expected about ${expected}, but got ${actual}.`);
const pages = () => [
  { title: "Parking rules", groups: ["staff"], vector: [1, 0, 9] },
  { title: "Salary list", groups: ["payroll"], vector: [0.1, 0.9, 0.1] },
  { title: "Bonus of the directors", groups: ["payroll", "board"], vector: [0.05, 0.9, 0.1] },
  { title: "Payday and payslip", groups: ["staff"], vector: [0.1, 0.8, 0.3] },
  { title: "Maternity leave duration", groups: ["staff", "partners"], vector: [0.9, 0.2, 0.1] },
  { title: "Advance on your pay", groups: ["staff"], vector: [0.3, 0.8, 0.1] },
];
const mother = [0.8, 0.1, 0.1], salary = [0, 1, 0.1], weather = [-0.7, 0.1, 0.4];
const find = (question, groups, more = {}) =>
  findPieces({ question, pieces: pages(), user: { groups }, k: 1, minScore: 0.8, ...more });

test("The similarity is the cosine of the two vectors", () => {
  near(similarity([3, 4], [4, 3]), 0.96, "Vectors [3, 4] and [4, 3].");
  near(similarity([1, 2, 2], [10, 20, 20]), 1, "Same direction, but ten times longer.");
  near(similarity([3, 4], [4, -3]), 0, "Nothing in common.");
});

test("The question about a mother finds the page about maternity leave", () => {
  equal(find(mother, ["staff"]), ["Maternity leave duration"], "The two texts share no word, but their vectors point in nearly the same direction.");
});

test("Forbidden pages don't take the place of allowed ones", () => {
  equal(find(salary, ["staff"]), ["Payday and payslip"], "Neha may read a page that answers the question.");
  equal(find(salary, ["staff"], { k: 2 }), ["Payday and payslip", "Advance on your pay"], "She asks for the best two pages.");
});

test("Somebody from payroll gets the salary list", () => {
  equal(find(salary, ["payroll"], { k: 5 }), ["Bonus of the directors", "Salary list"], "Payroll may read two pages, and both are near.");
});

test("A question that fits nothing gets an empty list", () => {
  equal(find(weather, ["staff"]), [], "One page is always the nearest. This one is far away.");
  equal(find(mother, ["staff"], { k: 5 }), ["Maternity leave duration"], "Only one page is near enough, also when five are wanted.");
  equal(find(salary, ["partners"]), [], "A partner may read one page, and it has nothing to do with the question.");
});

test("The vector of a forbidden page is never used", () => {
  const used = [];
  const watched = pages().concat({ title: "Page without groups", vector: salary }).map((page) => {
    const { vector, ...rest } = page;
    return Object.defineProperty(rest, "vector", { enumerable: true, get: () => { used.push(page.title); return vector; } });
  });
  const result = findPieces({ question: salary, pieces: watched, user: { groups: ["staff"] }, k: 9, minScore: 0.8 });
  ok(!result.includes("Page without groups"), "Nobody has written down who may read \"Page without groups\", but it is in the result.");
  const forbidden = ["Salary list", "Bonus of the directors", "Page without groups"].filter((title) => used.includes(title));
  equal(forbidden, [], "The search has calculated with these forbidden pages:");
});
```

## Hint 1

Start with `similarity`. The parking page has a 9 in its vector. Which score does it get with `[0.8, 0.1, 0.1]`, only because its numbers are large? The cosine divides by both lengths, so size doesn't count any more.

## Hint 2

Now follow Neha's question by hand. Which page has the first place? What does `slice(0, 1)` keep, and what is left after the rights are checked? The order of the steps is wrong.

## Hint 3

Use this order: `filter` by groups, `map` to the score, `filter` with `score >= minScore`, `sort`, `slice`, `map` to the title. For a page without groups, `(piece.groups ?? []).some(...)` gives `false`.

## Solution

```js
function similarity(a, b) {
  let sum = 0, squaresA = 0, squaresB = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
    squaresA += a[i] * a[i];
    squaresB += b[i] * b[i];
  }
  return sum / (Math.sqrt(squaresA) * Math.sqrt(squaresB));
}

function findPieces({ question, pieces, user, k = 1, minScore = 0.8 }) {
  const mayRead = (piece) => (piece.groups ?? []).some((group) => user.groups.includes(group));

  return pieces
    .filter(mayRead) // rights first
    .map((piece) => ({ title: piece.title, score: similarity(question, piece.vector) }))
    .filter(({ score }) => score >= minScore) // the nearest one can still be far away
    .sort((x, y) => y.score - x.score)
    .slice(0, k)
    .map(({ title }) => title);
}
```

## Why it works

A search by meaning always has a nearest piece, also for a question about the weather. If this piece goes to the model, the model may build a wrong answer from it. An empty list lets the assistant say, "I found nothing about this."

It is the same sentence for a forbidden page and for a missing one. So nobody learns that a salary list exists.

In Azure AI Search, you send the groups as a filter with the query, and they come from the login, never from the question. The number 0.8 fits only these small vectors. Each model has its own scale, so find the limit with real questions. And a high score means a similar topic, not a correct answer.

## Try next

Set `minScore` to 0.97 and ask the question about the salary again. Then try 0.3 and ask about the rain. Which mistake is worse for an HR assistant: no answer, or a page that doesn't fit?
