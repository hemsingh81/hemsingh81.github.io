---
title: The first yes was the wrong answer
kind: js
topic: Architecture
level: Medium
minutes: 25
read: why-messaging, why-events
summary: A chooser for message services that stops too early. Check every need, and say why the simpler services lost.
---

## Story

Vivek is tired of the same question: "Which queue should we take?" So he wrote a small chooser. You say what you need, and it names an Azure service.

The team of the orders used it. They need the changes of each order in the right order. The chooser said "Service Bus", and they built it. Three weeks later a new team came: "We want to read the orders of last month again." That need was known from the first day. But a Service Bus queue deletes a message when the work is done.

"The chooser stopped at the first yes," says Kavita. "And it never told us why the others lost."

## Your task

The table `services` starts with the simplest service. Repair `choose(need)`. A need can have `sizeKb` and `readers` (numbers) and `order`, `filter`, `transactions` and `replay` (true). Each one can be missing.

1. `service` is the name of the first service in the table that can do **everything** in the need. If there is none, it is `null`.
2. `whyNot` is an object with each service that you refused before that one. The value is the first need that it can't do.
3. The order for "first need" is: `size`, `readers`, `order`, `filter`, `transactions`, `replay`.

Example: `{ service: "Service Bus Standard", whyNot: { "Storage queue": "order" } }`

## Starter

```js
// A simple table. Limits change, so check the current docs before you decide.
const services = [
  { name: "Storage queue",        maxKb: 64,     manyReaders: false, order: false, filter: false, transactions: false, replay: false },
  { name: "Service Bus Standard", maxKb: 256,    manyReaders: true,  order: true,  filter: true,  transactions: true,  replay: false },
  { name: "Service Bus Premium",  maxKb: 102400, manyReaders: true,  order: true,  filter: true,  transactions: true,  replay: false },
  { name: "Event Hubs",           maxKb: 1024,   manyReaders: true,  order: true,  filter: false, transactions: false, replay: true },
];
// manyReaders: each reader gets its own copy
// order:       kept inside a session (Service Bus) or a partition (Event Hubs)

function choose(need) {
  // Work here
  if (need.order || need.transactions) return { service: "Service Bus Standard", whyNot: { "Storage queue": "order" } };
  if (need.readers > 1 || need.filter) return { service: "Service Bus Standard", whyNot: { "Storage queue": "readers" } };
  if (need.replay) return { service: "Event Hubs", whyNot: { "Storage queue": "replay" } };
  return { service: "Storage queue", whyNot: {} };
}

console.log("small photos:", choose({ sizeKb: 2, readers: 1 }));
console.log("changes of an order:", choose({ sizeKb: 5, order: true }));
console.log("the same, and read last month again:", choose({ sizeKb: 5, order: true, replay: true }));
```

## Check

```js
test("A simple job gets the simplest service", () => {
  equal(choose({ sizeKb: 2, readers: 1 }), { service: "Storage queue", whyNot: {} }, "Small photos, one reader, nothing else.");
  equal(choose({}), { service: "Storage queue", whyNot: {} }, "Nothing special is needed.");
});

test("One special need is enough to refuse the simplest service", () => {
  equal(choose({ sizeKb: 5, order: true }), { service: "Service Bus Standard", whyNot: { "Storage queue": "order" } }, "Changes of one order, in the right order.");
  equal(choose({ sizeKb: 5, transactions: true }), { service: "Service Bus Standard", whyNot: { "Storage queue": "transactions" } }, "Only transactions are needed.");
  equal(choose({ filter: true }), { service: "Service Bus Standard", whyNot: { "Storage queue": "filter" } }, "A reader wants only some of the messages.");
  equal(choose({ readers: 3 }), { service: "Service Bus Standard", whyNot: { "Storage queue": "readers" } }, "Three services want a copy.");
});

test("The last need in the list can change the answer", () => {
  equal(choose({ sizeKb: 5, order: true, replay: true }),
    { service: "Event Hubs", whyNot: { "Storage queue": "order", "Service Bus Standard": "replay", "Service Bus Premium": "replay" } },
    "The team of the story needs the right order, and wants to read old messages again.");
});

test("The size of a message counts too, and the limit itself is allowed", () => {
  equal([64, 65, 256, 257].map((sizeKb) => choose({ sizeKb }).service), ["Storage queue", "Service Bus Standard", "Service Bus Standard", "Service Bus Premium"], "Messages with 64, 65, 256 and 257 KB.");
  equal(choose({ sizeKb: 5000, order: true }).whyNot, { "Storage queue": "size", "Service Bus Standard": "size" }, "A message with 5,000 KB. The reasons are wrong.");
});

test("Each refused service has its own first reason", () => {
  equal(choose({ sizeKb: 300, readers: 4, replay: true }),
    { service: "Event Hubs", whyNot: { "Storage queue": "size", "Service Bus Standard": "size", "Service Bus Premium": "replay" } },
    "300 KB, four readers, and replay.");
  equal(choose({ replay: true, transactions: true, filter: true, order: true, readers: 2 }).whyNot,
    { "Storage queue": "readers", "Service Bus Standard": "replay", "Service Bus Premium": "replay", "Event Hubs": "filter" },
    "Everything is needed at once. The first need follows the list in step 3, not the order in the object.");
});

test("When no service can do everything, the answer says so", () => {
  equal(choose({ order: true, transactions: true, replay: true }),
    { service: null, whyNot: { "Storage queue": "order", "Service Bus Standard": "replay", "Service Bus Premium": "replay", "Event Hubs": "transactions" } },
    "In this table, no single service has transactions and replay.");
});
```

## Hint 1

A chain of `if` with `return` answers after the first need that it sees. The next needs are never read. Turn it around: take one service and ask all needs. Then take the next service.

## Hint 2

Write a small function `missing(service, need)`. It goes through the needs in the given order and returns the name of the first one that this service can't do, or `null`. For the size: `need.sizeKb > service.maxKb` is false when `sizeKb` is missing, and that is what you want.

## Hint 3

Loop over `services`. Call `missing`. If it returns `null`, return this service and the `whyNot` that you have so far. If not, write `whyNot[service.name] = reason` and go on. After the loop, return `service: null` with all the reasons.

## Solution

```js
const services = [
  { name: "Storage queue",        maxKb: 64,     manyReaders: false, order: false, filter: false, transactions: false, replay: false },
  { name: "Service Bus Standard", maxKb: 256,    manyReaders: true,  order: true,  filter: true,  transactions: true,  replay: false },
  { name: "Service Bus Premium",  maxKb: 102400, manyReaders: true,  order: true,  filter: true,  transactions: true,  replay: false },
  { name: "Event Hubs",           maxKb: 1024,   manyReaders: true,  order: true,  filter: false, transactions: false, replay: true },
];

// The first need that this service can't do, or null
function missing(service, need) {
  if (need.sizeKb > service.maxKb) return "size";
  if (need.readers > 1 && !service.manyReaders) return "readers";
  for (const name of ["order", "filter", "transactions", "replay"]) {
    if (need[name] && !service[name]) return name;
  }
  return null;
}

function choose(need) {
  const whyNot = {};
  for (const service of services) { // the simplest one first
    const reason = missing(service, need);
    if (!reason) return { service: service.name, whyNot };
    whyNot[service.name] = reason;
  }
  return { service: null, whyNot };
}
```

## Why it works

One need is never the whole story. A service must pass all needs, so each service is tested against the full list. The table starts with the simplest service, so you never take a bigger one without a reason.

The reasons are worth more than the name. "Service Bus, because a Storage queue keeps no order" is a strong answer in an interview.

`null` is a useful answer too. It means: use two services, or ask again if the need is real.

The table leaves out price, speed and time. Event Hubs keeps events for up to 7 days on Standard and 90 on Premium. So "last month" needs Premium, or the files that Capture writes to storage. And if the caller needs the answer now, make a direct call.

## Try next

Add Event Grid to the table: 1,024 KB, many readers and filters, but no order, no transactions and no replay. It only tries for up to 24 hours. Which new need must you ask for, so that it isn't chosen for a receiver that is off for two days?
