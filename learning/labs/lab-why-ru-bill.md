---
title: Error 429 in a half empty database
kind: js
topic: Data
level: Easy
minutes: 20
read: why-cosmos, db-cosmos-partitioning
summary: Calculate request units, physical partitions and the share of each one. Sometimes the storage decides, not the traffic.
---

## Story

Seema from finance asks what the new Azure Cosmos DB will need. Neha writes a calculator. You pay for request units (RU), one price for the work of each read and write. The database spreads the data over physical partitions, groups of servers. One of them can serve at most 10,000 RU a second and hold at most 50 GB.

The calculator says: "24,000 RU a second, so 3 partitions, and each customer can use up to 10,000." One week after the start, the biggest customer gets the error 429, too many requests. This customer needs only 8,000 RU a second. And the database as a whole uses only half of its RU.

## Your task

Repair `plan(load)`. The input looks like this:

`{ operations: [{ perSecond: 2000, ru: 2 }], sizeGb: 6, regions: 1, busiestKeyRu: 40 }`

The result has five values:

1. `ru`: the RU a second for all operations together.
2. `partitions`: enough for the traffic **and** enough for the size, and at least 1.
3. `share`: the RU a second that one partition gets. They are divided evenly.
4. `busiestKeyFits`: `true` if the busiest key value needs no more than one partition gets.
5. `billedRu`: every region has the full RU, so multiply by the number of regions.

## Starter

```js
const MAX_RU = 10000; // for one physical partition, in one second
const MAX_GB = 50;    // for one physical partition

function plan({ operations, sizeGb, regions, busiestKeyRu }) {
  const ru = operations.reduce((sum, o) => sum + o.perSecond * o.ru, 0);
  // Work here
  const partitions = Math.ceil(ru / MAX_RU);
  return {
    ru,
    partitions,
    share: ru / partitions,
    busiestKeyFits: busiestKeyRu <= MAX_RU,
    billedRu: ru * regions,
  };
}

// 2 million shopping carts of 3 KB: 2,000 reads and 800 writes a second
console.log("carts:", plan({
  operations: [{ perSecond: 2000, ru: 2 }, { perSecond: 800, ru: 20 }],
  sizeGb: 6, regions: 1, busiestKeyRu: 40,
}));
// The database of the story
console.log("orders:", plan({
  operations: [{ perSecond: 4000, ru: 2 }, { perSecond: 1600, ru: 10 }],
  sizeGb: 180, regions: 2, busiestKeyRu: 8000,
}));
```

## Check

```js
const loadOf = (ru, sizeGb, more = {}) => plan({ operations: [{ perSecond: ru, ru: 1 }], sizeGb, regions: 1, busiestKeyRu: 1, ...more });

test("The shopping carts need 20,000 RU a second and 2 partitions", () => {
  const p = plan({ operations: [{ perSecond: 2000, ru: 2 }, { perSecond: 800, ru: 20 }], sizeGb: 6, regions: 1, busiestKeyRu: 40 });
  equal([p.ru, p.partitions, p.share], [20000, 2, 10000], "Traffic decides here. RU, partitions and share are wrong.");
});

test("A lot of data needs more partitions than the traffic", () => {
  equal(loadOf(12600, 156).partitions, 4, "12,600 RU a second and 156 GB. Number of partitions:");
  equal(loadOf(600, 500).partitions, 10, "An old archive: only 600 RU a second, but 500 GB. Number of partitions:");
});

test("A partition is used up to its limit before a new one comes", () => {
  equal([loadOf(10000, 50).partitions, loadOf(10001, 50).partitions, loadOf(10000, 51).partitions], [1, 2, 2], "Exactly at the limit, 1 RU more, and 1 GB more. The numbers of partitions are wrong.");
});

test("More partitions make the share of each one smaller", () => {
  equal(loadOf(24000, 180).share, 6000, "24,000 RU a second and 180 GB. One partition gets:");
  equal(loadOf(12600, 156).share, 3150, "12,600 RU a second and 156 GB. One partition gets:");
});

test("The biggest customer gets a clear answer before the start", () => {
  equal(loadOf(24000, 180, { busiestKeyRu: 8000 }).busiestKeyFits, false, "This customer needs 8,000 RU a second, and got error 429 in the story. The answer is wrong.");
  equal(loadOf(24000, 180, { busiestKeyRu: 6000 }).busiestKeyFits, true, "This customer needs exactly what one partition gets. The answer is wrong.");
});

test("A small or empty database has one partition", () => {
  const p = plan({ operations: [], sizeGb: 0, regions: 1, busiestKeyRu: 0 });
  equal([p.ru, p.partitions, p.share, p.busiestKeyFits], [0, 1, 0, true], "No traffic and no data yet. RU, partitions, share and busiestKeyFits are wrong.");
});

test("Each region has the full request units", () => {
  equal(loadOf(20000, 6, { regions: 2 }).billedRu, 40000, "20,000 RU a second in two regions. On the bill are:");
});
```

## Hint 1

`sizeGb` comes into the function, but no line uses it. How many partitions do 180 GB need?

## Hint 2

Calculate two numbers of partitions, one for the traffic and one for the size. You need the larger one. Round each one up, because half a partition doesn't exist.

## Hint 3

`Math.max(1, Math.ceil(ru / MAX_RU), Math.ceil(sizeGb / MAX_GB))`. Then calculate `share` once, and compare `busiestKeyRu` with this share, not with `MAX_RU`.

## Solution

```js
const MAX_RU = 10000; // for one physical partition, in one second
const MAX_GB = 50;    // for one physical partition

function plan({ operations, sizeGb, regions, busiestKeyRu }) {
  const ru = operations.reduce((sum, o) => sum + o.perSecond * o.ru, 0);
  const partitions = Math.max(1, Math.ceil(ru / MAX_RU), Math.ceil(sizeGb / MAX_GB));
  const share = ru / partitions; // divided evenly, also when one partition is busier
  return {
    ru,
    partitions,
    share,
    busiestKeyFits: busiestKeyRu <= share, // one key value lives in one partition
    billedRu: ru * regions,
  };
}
```

## Why it works

Two limits exist, so the larger number wins. In the story, 180 GB need 4 partitions, although the traffic needs only 3. The 24,000 RU are divided by 4, so each partition gets 6,000. The big customer lives in one partition and needs 8,000. The other three partitions have time, but they can't help.

So more data makes the share of each key smaller, also when you pay the same. This is why a container can work well for a year and then show 429 errors.

This is a plan, not a promise. Cosmos DB decides itself when it splits a partition. Measure the real RU of your own requests, because each answer tells its price. Limits can change, so check the current docs.

## Try next

Add `growthGbPerMonth` to the input. In which month does the busiest customer no longer fit? Three repairs are possible: buy more RU, delete old data before it grows, or take a better partition key. What is the price of each one?
