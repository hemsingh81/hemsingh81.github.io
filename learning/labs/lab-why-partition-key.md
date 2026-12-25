---
title: Two million values, and still the wrong key
kind: js
topic: Data
level: Medium
minutes: 30
read: why-cosmos, db-cosmos-partitioning
summary: Measure three partition keys on real requests, find the hot one and the slow one, and let a function choose.
---

## Story

The orders of a shop move to Azure Cosmos DB. This database spreads the data over several partitions (groups of servers). One field, the partition key, decides where each order lives. The key can't be changed in place later, so the team wants to be sure.

Rohan wrote a function that compares three keys. It says: "`orderId` is the best, because it has the most different values." Kavita looks at the list of requests. "Most of them say *show my orders*. They know the customer, but not the order number. Where does the database look then?" Rohan thinks. "Everywhere?"

## Your task

`requests` is what the app does in one busy second. Each one has a price in request units (`ru`) and the fields that it knows: `{ ru: 7, knows: { customerId: "c4", city: "Pune" } }`.

1. `measure(requests, key, partitions)` returns `{ hottest, fanOut }`.
2. `hottest` is the RU of the busiest single key value. Only requests that know the key count here.
3. `fanOut` is the average number of partitions that a request asks: 1 if it knows the key, or else all `partitions`.
4. `chooseKey(requests, keys, partitions, limit)` leaves out each key with `hottest` above `limit`. From the rest, it returns the key with the smallest `fanOut`, and if two are equal, the one with the smaller `hottest`. If no key is left, it returns `null`.

## Starter

```js
function measure(requests, key, partitions) {
  const perValue = new Map(); // key value -> how busy it is
  for (const request of requests) {
    // Work here
    const value = request.knows[key];
    perValue.set(value, (perValue.get(value) || 0) + 1);
  }
  return { values: perValue.size, hottest: Math.max(...perValue.values()), fanOut: 1 };
}

function chooseKey(requests, keys, partitions, limit) {
  // The key with the most different values spreads best
  return keys
    .map((key) => ({ key, ...measure(requests, key, partitions) }))
    .sort((a, b) => b.values - a.values)[0].key;
}

// One busy second of the shop
const requests = [];
for (let i = 0; i < 40; i++) requests.push({ ru: 3, knows: { customerId: "c" + (i % 20), city: i % 3 ? "Mumbai" : "Pune" } });               // show my orders
for (let i = 0; i < 10; i++) requests.push({ ru: 20, knows: { orderId: "o" + i, customerId: "c" + i, city: i % 3 ? "Mumbai" : "Pune" } }); // save an order
for (let i = 0; i < 5; i++) requests.push({ ru: 1, knows: { orderId: "o" + i } });                                                         // look up one order

for (const key of ["orderId", "customerId", "city"]) console.log(key, measure(requests, key, 4));
console.log("best key:", chooseKey(requests, ["orderId", "customerId", "city"], 4, 100));
```

## Check

```js
const near = (a, b, message) => ok(Math.abs(a - b) < 0.001, `${message} Expected ${b}, but got ${a}.`);
// Three kinds of requests: [how many, ru, which fields they know]
const shop = [];
const add = (n, ru, make) => { for (let i = 0; i < n; i++) shop.push({ ru, knows: make(i) }); };
add(60, 3, (i) => ({ customerId: "c" + (i % 30), city: i % 4 ? "Mumbai" : "Kochi" }));                    // show my orders
add(20, 20, (i) => ({ orderId: "o" + i, customerId: "c" + i, city: i % 4 ? "Mumbai" : "Kochi" }));        // save an order
add(20, 1, (i) => ({ orderId: "o" + i }));                                                                // support looks up one order

test("The busiest value is measured in request units, not in requests", () => {
  const list = [{ ru: 1, knows: { city: "Pune" } }, { ru: 1, knows: { city: "Pune" } }, { ru: 1, knows: { city: "Pune" } }, { ru: 20, knows: { city: "Delhi" } }];
  equal(measure(list, "city", 4).hottest, 20, "Pune has three small reads, Delhi has one write for 20 RU. The value of hottest is wrong.");
  equal(measure(shop, "city", 4).hottest, 435, "Mumbai in the big list: hottest is wrong.");
});

test("A request that doesn't know the key asks all partitions", () => {
  near(measure(shop, "city", 4).fanOut, 1.6, "20 of 100 requests don't know the city, and there are 4 partitions.");
  near(measure(shop, "orderId", 10).fanOut, 6.4, "60 of 100 requests don't know the order number, and there are 10 partitions.");
  near(measure(shop.slice(0, 60), "customerId", 10).fanOut, 1, "All these requests know the customer.");
});

test("Requests without the key are not a busy value", () => {
  equal(measure(shop, "orderId", 4).hottest, 21, "One order gets a write (20 RU) and a read (1 RU). The value of hottest is wrong.");
  const none = measure(shop.slice(0, 60), "orderId", 4);
  equal(none.hottest, 0, "No request knows the order number, so no value is busy. The value of hottest is wrong.");
  near(none.fanOut, 4, "No request knows the order number.");
});

test("The best key is one that most requests know and that isn't too busy", () => {
  equal(chooseKey(shop, ["orderId", "customerId", "city"], 4, 100), "customerId", "The limit for one value is 100 RU.");
  equal(chooseKey(shop, ["city", "orderId"], 4, 100), "orderId", "Mumbai needs 435 RU, but one value can have only 100.");
});

test("With the same fan-out, the calmer key wins", () => {
  equal(chooseKey(shop, ["city", "customerId"], 4, 1000), "customerId", "Both keys are under the limit, and the same requests know them.");
  equal(chooseKey(shop, ["orderId", "city"], 4, 1000), "city", "Now one city may use 1,000 RU, and more requests know the city.");
});

test("The limit itself is allowed, and sometimes no key is good", () => {
  equal(chooseKey(shop, ["city"], 4, 435), "city", "Mumbai needs exactly 435 RU, and the limit is 435.");
  equal(chooseKey(shop, ["city"], 4, 434), null, "Mumbai needs 435 RU, and the limit is 434.");
});
```

## Hint 1

Print the result for `orderId`. One "value" is much busier than all others. Which value is it? Look at the requests that don't have this field.

## Hint 2

In the loop there are two cases. If `value === undefined`, add `partitions` to a sum of asked partitions. If not, add 1 to this sum, and add `request.ru` to the value in the map. At the end, `fanOut` is the sum divided by the number of requests.

## Hint 3

`Math.max()` of an empty list is `-Infinity`, so write `Math.max(0, ...perValue.values())`. In `chooseKey`, use `filter` with `hottest <= limit` first. Then sort with `a.fanOut - b.fanOut || a.hottest - b.hottest`. The first one wins, if there is one.

## Solution

```js
function measure(requests, key, partitions) {
  const perValue = new Map(); // key value -> RU in this second
  let asked = 0;              // partitions that all requests ask together
  for (const { ru, knows } of requests) {
    const value = knows[key];
    if (value === undefined) {
      asked += partitions;    // nobody knows where to look
    } else {
      asked += 1;
      perValue.set(value, (perValue.get(value) || 0) + ru);
    }
  }
  return {
    hottest: Math.max(0, ...perValue.values()),
    fanOut: requests.length ? asked / requests.length : 0,
  };
}

function chooseKey(requests, keys, partitions, limit) {
  const good = keys
    .map((key) => ({ key, ...measure(requests, key, partitions) }))
    .filter((k) => k.hottest <= limit)
    .sort((a, b) => a.fanOut - b.fanOut || a.hottest - b.hottest);
  return good.length ? good[0].key : null;
}
```

## Why it works

Many different values are needed, but they are not enough. A good key passes three questions: Are there many values? Is the traffic even? Do most requests know it? `orderId` fails the third one, and `city` fails the second one.

A hot value can't be repaired with money. One value always lives in one partition, and there it can use at most 10,000 RU a second and hold at most 20 GB. A query without the key asks each partition, and each one costs a few RU more.

In a real project, take the requests from a log of your old system, with a busy hour in it. If no field is good, look at a hierarchical key, for example customer first, then order.

## Try next

Make one customer very big: a hotel that sends 30% of all orders. At which size does `customerId` fall out? Then try a key made of two fields, and look at its fan-out.
