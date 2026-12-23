---
title: Join two search results fairly
kind: js
topic: AI
level: Medium
minutes: 20
read: rag-hybrid-rerank, sa-m16
summary: Join keyword search and vector search with reciprocal rank fusion, because their scores can't be added.
---

## Story

Anjali works on the search of a spare parts shop. She has two searches. The keyword search finds exact words, such as a part number. The vector search finds a similar meaning. She wants the best of both, so she adds the two scores. But now the vector search has no effect at all. She looks at the numbers: keyword scores go up to 30, and vector scores are never more than 1. It is like adding kilometres and kilograms. Nikhil says, "Forget the scores. Look only at the place in each list."

## Your task

Repair `fuse(lists, k = 60)`. Each list has items `{ id, score }`, the best one first.

1. Ignore the old scores. An item at place 1 gets `1 / (k + 1)` points, at place 2 it gets `1 / (k + 2)`, and so on.
2. If an item is in more than one list, add its points.
3. Return one list of `{ id, score }`, where `score` is the sum of the points. The highest comes first, and each id comes only once.
4. It must work for any number of lists.

## Starter

```js
function fuse(lists, k = 60) {
  const points = new Map(); // id -> points

  for (const list of lists) {
    for (const item of list) {
      const before = points.get(item.id) ?? 0;
      // This part hurt us: the two scores have different scales.
      points.set(item.id, before + item.score);
    }
  }

  const result = [];
  for (const [id, score] of points) {
    result.push({ id, score });
  }
  return result.sort((a, b) => b.score - a.score);
}

const keywordHits = [
  { id: "brake-pad", score: 28.4 },
  { id: "brake-disc", score: 14.1 },
  { id: "bicycle-bell", score: 9.7 },
];
const vectorHits = [
  { id: "brake-disc", score: 0.91 },
  { id: "brake-oil", score: 0.88 },
  { id: "brake-pad", score: 0.8 },
];
console.log(fuse([keywordHits, vectorHits]));
```

## Check

```js
const checkA = [{ id: "pad", score: 28.4 }, { id: "disc", score: 14.1 }, { id: "bell", score: 9.7 }];
const checkB = [{ id: "disc", score: 0.91 }, { id: "oil", score: 0.88 }, { id: "pad", score: 0.8 }];
const checkNear = (a, b, m) => ok(typeof a === "number" && Math.abs(a - b) < 0.000001, `${m} Expected about ${b}, but got ${a}.`);

test("An item that is high in both lists comes first", () => {
  equal(fuse([checkA, checkB]).map((x) => x.id), ["disc", "pad", "oil", "bell"], "The order is wrong.");
});

test("The points come from the place in the list", () => {
  const result = fuse([checkA, checkB]);
  const find = (id) => (result.find((x) => x.id === id) || {}).score;
  checkNear(find("disc"), 1 / 62 + 1 / 61, "disc is at place 2 and at place 1.");
  checkNear(find("bell"), 1 / 63, "bell is only in one list, at place 3.");
});

test("The size of the old scores has no effect", () => {
  const big = checkB.map((x) => ({ id: x.id, score: x.score * 1000 }));
  equal(fuse([checkA, big]), fuse([checkA, checkB]), "The result changed when only the old scores changed.");
});

test("The value of k is used", () => {
  checkNear(fuse([checkA], 10)[0].score, 1 / 11, "With k = 10, the first place gets 1 / 11.");
});

test("Three lists work, and an empty list does no harm", () => {
  const result = fuse([checkA, [], checkB, [{ id: "bell", score: 5 }, { id: "pad", score: 4 }]]);
  equal(result.map((x) => x.id), ["pad", "disc", "bell", "oil"], "pad is in three lists, so it must come first.");
  equal(fuse([[], []]), [], "Two empty lists give an empty list.");
});
```

## Hint 1

You need the place of the item, not its score. A `for...of` loop doesn't give you the place. Use a normal `for` loop with an index, or `list.forEach((item, index) => ...)`.

## Hint 2

The index starts at 0, but the places start at 1. So the place is `index + 1`.

## Hint 3

Only one line really changes. Add `1 / (k + index + 1)` to `before`, and don't use `item.score` any more. The Map, the result list and the sorting can stay as they are.

## Solution

```js
function fuse(lists, k = 60) {
  const points = new Map(); // id -> points

  for (const list of lists) {
    list.forEach((item, index) => {
      const place = index + 1; // the best item has place 1
      const before = points.get(item.id) ?? 0;
      points.set(item.id, before + 1 / (k + place));
    });
  }

  return [...points]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score);
}
```

## Why it works

This method is called reciprocal rank fusion, or RRF. "Reciprocal" means 1 divided by a number. The two searches use different scales, so their scores can't be compared. Places can always be compared: first is first in every list. An item that both searches like gets points twice, so it moves up. The number `k` makes the difference between place 1 and place 2 small, so a single list can't decide alone.

Azure AI Search and Elasticsearch offer RRF for hybrid search, which means keyword and vector search together. Often a second model, called a reranker, then reads the best results again and gives them a better order.

## Try next

Call `fuse` with `k = 1` and then with `k = 60`. Print the scores and watch how much more the first place is worth when `k` is small.
