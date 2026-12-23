---
title: Find the text with the nearest meaning
kind: js
topic: AI
level: Easy
minutes: 20
read: azure-semantic-search, rag-embeddings-indexes
summary: Write cosine similarity and return the best k results, so that long texts don't always win.
---

## Story

Nikhil adds a search by meaning to a help page. An AI model turns each article into a vector, which is a list of numbers that stands for its meaning. Texts with a similar meaning get vectors that point in a similar direction. But one article, "All terms and conditions", comes first for every question. Even "How do I reset my password?" shows it. Kavya from support gets angry calls. Nikhil looks closer: the vector of this article has very big numbers, and his score gets bigger when the numbers get bigger. The direction should count, not the size.

## Your task

1. Repair `cosineSimilarity(a, b)`: divide the dot product by the length of `a` and by the length of `b`. The length is the square root of the sum of all squares.
2. If one of the vectors has only zeros, return `0`.
3. Repair `topK(queryVector, docs, k)`: return the best `k` results as `{ id, score }`, the highest score first.
4. `topK` must not change the order of the list `docs`.

## Starter

```js
function cosineSimilarity(a, b) {
  // The dot product: multiply number by number and add everything.
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }

  // Something is missing here: big vectors get a big score.
  return dot;
}

function topK(queryVector, docs, k) {
  // Two problems: no scores in the result, and "docs" itself gets sorted.
  docs.sort((x, y) => cosineSimilarity(queryVector, y.vector) - cosineSimilarity(queryVector, x.vector));
  return docs.slice(0, k);
}

// Real vectors have hundreds of numbers. Three are enough to see the idea.
const articles = [
  { id: "terms", vector: [9, 9, 9] },
  { id: "reset-password", vector: [1, 0.1, 0] },
  { id: "delivery-time", vector: [0, 1, 0.2] },
];
console.log(topK([1, 0, 0], articles, 2));
```

## Check

```js
const checkNear = (a, b, m) => ok(typeof a === "number" && Math.abs(a - b) < 0.0001, `${m} Expected about ${b}, but got ${a}.`);
const checkDocs = () => [
  { id: "terms", vector: [9, 9, 9] },
  { id: "delivery", vector: [0, 1, 0.2] },
  { id: "login", vector: [0.8, 0.3, 0.1] },
  { id: "password", vector: [1, 0.1, 0] },
];

test("The same direction gives 1, also when one vector is much longer", () => {
  checkNear(cosineSimilarity([1, 2, 3], [1, 2, 3]), 1, "Same vector.");
  checkNear(cosineSimilarity([1, 2, 3], [10, 20, 30]), 1, "Same direction, ten times longer.");
});

test("Other directions give the right number", () => {
  checkNear(cosineSimilarity([1, 0], [0, 5]), 0, "Nothing in common.");
  checkNear(cosineSimilarity([3, 0], [-2, 0]), -1, "Opposite directions.");
  checkNear(cosineSimilarity([3, 4], [4, 3]), 0.96, "Vectors [3, 4] and [4, 3].");
});

test("A vector with only zeros gives 0, not NaN", () => {
  equal(cosineSimilarity([0, 0, 0], [1, 2, 3]), 0, "Look at the first vector.");
  equal(cosineSimilarity([1, 2, 3], [0, 0, 0]), 0, "Look at the second vector.");
});

test("The password article comes first, not the long terms article", () => {
  equal(topK([1, 0, 0], checkDocs(), 2).map((r) => r.id), ["password", "login"], "The two best articles are wrong.");
});

test("Every result has its score", () => {
  const best = topK([1, 0, 0], checkDocs(), 1)[0];
  checkNear(best.score, 0.995037, "The score of the best article.");
});

test("The list of articles keeps its order", () => {
  const docs = checkDocs();
  topK([1, 0, 0], docs, 2);
  equal(docs.map((d) => d.id), ["terms", "delivery", "login", "password"], "topK changed the list that it got.");
});
```

## Hint 1

In the loop you can also add up `a[i] * a[i]` and `b[i] * b[i]`. After the loop, `Math.sqrt` of these sums gives the two lengths.

## Hint 2

0 divided by 0 is `NaN` in JavaScript, and there is no error. So check for a length of 0 before you divide.

## Hint 3

In C#, `OrderBy` gives you a new sequence. In JavaScript, `sort` changes the list itself. Use `map` first: `docs.map((doc) => ({ id: doc.id, score: ... }))` makes a new list. Then you can safely use `.sort((x, y) => y.score - x.score)` and `.slice(0, k)`.

## Solution

```js
function cosineSimilarity(a, b) {
  let dot = 0;
  let sumA = 0;
  let sumB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    sumA += a[i] * a[i];
    sumB += b[i] * b[i];
  }

  // A vector with only zeros has no direction.
  if (sumA === 0 || sumB === 0) return 0;
  return dot / (Math.sqrt(sumA) * Math.sqrt(sumB));
}

function topK(queryVector, docs, k) {
  return docs
    .map((doc) => ({ id: doc.id, score: cosineSimilarity(queryVector, doc.vector) })) // a new list
    .sort((x, y) => y.score - x.score)
    .slice(0, k);
}
```

## Why it works

Cosine similarity looks only at the angle between two vectors. 1 means the same direction, 0 means nothing in common, and -1 means opposite. When you divide by the lengths, a vector with big numbers has no advantage any more.

Your `topK` compares the question with every article. That is fine for a few thousand. With millions of vectors it is too slow, so vector databases use a special index, for example HNSW. It checks only a small part of the vectors and finds almost always the best ones. pgvector for PostgreSQL and Azure AI Search work this way. Many embedding models already return vectors of length 1. Then the simple dot product gives the same result.

## Try next

Add a smallest allowed score, for example 0.8, and drop every result below it. Then search with `[0, 0, 1]`. Watch that an empty list is sometimes the honest answer.
