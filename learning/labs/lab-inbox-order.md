---
title: Delivered before it was packed
kind: js
topic: Architecture
level: Hard
minutes: 30
read: messaging-delivery, messaging-outbox, services-resilience
summary: Ignore repeated messages, and hold early ones until the missing message arrives.
---

## Story

An online shop sends a text message to the customer for each step of an order: packed, on the way, delivered. Radha got four messages in one minute: "on the way", "on the way", "delivered", "packed". She called support and asked where her parcel really was.

The message broker did nothing wrong. It promises to deliver each message at least once, so a repeat is normal. And with several senders, the order can change on the way. Each message has a version number: 1, 2, 3. The code uses it, but not well.

Anjali needs an inbox that sorts this out before the customer sees anything.

## Your task

Repair `handle(message)` in the class `Inbox`. A message is `{ orderId, version, status }`. The versions of each order start at 1 and have no holes.

1. Call `this.apply(orderId, status)` once for each version, and in the order of the versions.
2. Ignore a message whose version was already done.
3. If a message comes too early (version 3, but 2 isn't done), keep it. When the missing one comes, do both, in order.
4. If `apply` throws an error, the message isn't done. The broker will send it again, and then it must work.

## Starter

```js
class Inbox {
  constructor(apply) {
    this.apply = apply;       // sends one text message to the customer
    this.done = new Map();    // orderId -> the last version that is done
    this.early = new Map();   // for messages that came too early (not used yet)
  }

  handle(message) {
    const { orderId, version, status } = message;
    const last = this.done.get(orderId) || 0;

    // FAULT: a repeat of the last message still goes through
    // FAULT: version 2 is lost for ever when version 3 comes first
    if (version < last) return;

    this.apply(orderId, status);
    this.done.set(orderId, version);
  }
}
```

## Check

```js
// Sends messages like "A2" (order A, version 2) and gives back what the customer saw
const statusOf = { 1: "packed", 2: "on the way", 3: "delivered", 4: "rated" };
function inboxSetup() {
  const s = { seen: [], failNext: false };
  s.inbox = new Inbox((orderId, status) => {
    if (s.failNext) { s.failNext = false; throw new Error("Text message service is down"); }
    s.seen.push(`${orderId} ${status}`);
  });
  s.send = async (...list) => {
    for (const m of list) {
      const message = { orderId: m[0], version: Number(m[1]), status: statusOf[m[1]] };
      try { await s.inbox.handle(message); } catch (error) { /* the broker will send it again */ }
    }
    return s.seen;
  };
  return s;
}

test("Sends the messages of a normal day", async () => {
  equal(await inboxSetup().send("A1", "A2", "A3"), ["A packed", "A on the way", "A delivered"], "The customer saw the wrong messages.");
});

test("Ignores repeated messages", async () => {
  equal(await inboxSetup().send("A1", "A1", "A2", "A1", "A2"), ["A packed", "A on the way"], "Each message may be seen only once.");
});

test("Holds an early message until the missing one comes", async () => {
  const s = inboxSetup();
  equal([...await s.send("A1", "A3")], ["A packed"], "Version 2 is missing, so version 3 must wait.");
  equal(await s.send("A2"), ["A packed", "A on the way", "A delivered"], "Now version 2 is here, and version 3 must follow.");
});

test("Sorts messages that come completely mixed, with repeats", async () => {
  equal(await inboxSetup().send("A4", "A3", "A4", "A2", "A1", "A3", "A2"), ["A packed", "A on the way", "A delivered", "A rated"], "The customer saw the wrong messages.");
});

test("One order doesn't wait for another order", async () => {
  equal(await inboxSetup().send("A2", "B1", "B2", "A1"), ["B packed", "B on the way", "A packed", "A on the way"], "Order A waits for version 1, but order B has no problem.");
});

test("Does a message again when apply failed the first time", async () => {
  const s = inboxSetup();
  await s.send("A1");
  s.failNext = true;
  equal([...await s.send("A2")], ["A packed"], "The text message service was down.");
  equal(await s.send("A2", "A3"), ["A packed", "A on the way", "A delivered"], "The broker sent version 2 again, and now it must work.");
});
```

## Hint 1

Compare the version with the next one that you need: `next = last + 1`. There are three cases: smaller (a repeat), equal (do it now), bigger (too early).

## Hint 2

Keep early messages in the map with a key for the order and the version, for example `orderId + "/" + version`. A repeat of an early message then falls on the same key, so you keep it only once.

## Hint 3

Put every message that isn't old into `early`. Then use a `while` loop: as long as the next version is in `early`, call `apply`, then set `done`, then delete it from `early`. Because `apply` comes first, an error leaves the message as "not done".

## Solution

```js
class Inbox {
  constructor(apply) {
    this.apply = apply;
    this.done = new Map();  // orderId -> the last version that is done
    this.early = new Map(); // "orderId/version" -> a message that waits
  }

  handle(message) {
    const { orderId, version } = message;
    let next = (this.done.get(orderId) || 0) + 1;
    if (version < next) return; // a repeat

    this.early.set(`${orderId}/${version}`, message);

    // Do all messages that are ready now, in order
    while (this.early.has(`${orderId}/${next}`)) {
      const ready = this.early.get(`${orderId}/${next}`);
      this.apply(orderId, ready.status); // an error stops here: not done yet
      this.done.set(orderId, next);
      this.early.delete(`${orderId}/${next}`);
      next++;
    }
  }
}
```

## Why it works

The version answers two questions with one number: "Did I see this already?" and "Is something missing before it?" The network can now repeat and mix the messages, and the customer sees a clean story.

In a real system, `done` and `early` live in a database, in the same transaction as your own change. If the server starts again, nothing is forgotten. Kafka keeps the order inside one partition, so use the order id as the key. Azure Service Bus has sessions for the same purpose.

Often you don't need to wait at all. If each message holds the full state ("the parcel is here now"), take the highest version and ignore older ones. That is much simpler.

## Try next

What if version 2 never comes? Add a method `waiting()` that lists the early messages. In a real system, a message that waits longer than a few minutes should send an alert to a person.
