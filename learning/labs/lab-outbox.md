---
title: The order that the kitchen never saw
kind: js
topic: Architecture
level: Hard
minutes: 30
read: messaging-outbox, arch-data-workflow-patterns
summary: Save the event together with the order, and let a relay send it, also after a crash.
---

## Story

A food app saves each order in its database and then sends an event to the kitchen. Yesterday the message broker was down for two minutes. 60 orders were saved and paid, but the kitchen heard nothing.

Amit wrote a first repair with an outbox. This is a table for events in the same database. A small program, the relay, reads the table and sends the events. But his relay still loses events when something fails in the middle. Deepak, the tester, can show it each time.

Finish the job with him. A lost event is bad. An event that arrives twice is fine, because the kitchen checks the id.

## Your task

1. `placeOrder(db, order)` saves the order and an event **in one transaction**: both or nothing. It doesn't talk to the broker any more.
2. The event for the broker is `{ id, type: "OrderPlaced", orderId }`. You choose the `id`, but each event needs an own one. A repeat of an event must have the same `id`.
3. `relay(db, broker)` sends all events that aren't sent yet, the oldest first. If `broker.send` throws an error, stop there. The next `relay` goes on with the same event.
4. When all is sent, a new `relay` sends nothing.

## Starter

```js
// A very small database with two tables. You don't need to change this class.
class Db {
  constructor() { this.orders = []; this.outbox = []; }
  insert(table, row) {
    if (this.crashIn !== undefined && --this.crashIn < 0) throw new Error("Power off"); // for the checks
    this[table].push(row);
  }
  // If work throws an error, all inserts inside it are taken back. work isn't async.
  transaction(work) {
    const orders = [...this.orders], outbox = [...this.outbox];
    try { return work(); } catch (error) { this.orders = orders; this.outbox = outbox; throw error; }
  }
}

async function placeOrder(db, order, broker) {
  db.insert("orders", order);
  // FAULT: if the broker is down here, the order is saved but the event is lost
  await broker.send({ id: "event-" + order.id, type: "OrderPlaced", orderId: order.id });
}

// A row in the outbox can look like this: { event: { id, type, orderId }, sent: false }
async function relay(db, broker) {
  for (const row of db.outbox) {
    if (row.sent) continue;
    row.sent = true;               // FAULT: what if the next line fails?
    await broker.send(row.event);
  }
}
```

## Check

```js
// A broker that remembers what arrived. fail(n) says what happens at the n-th send:
// "down" = nothing arrives, "crash" = the event arrives, but then our program stops
function makeBroker(fail = () => "") {
  const b = { got: [], n: 0 };
  b.send = async (event) => {
    const problem = fail(++b.n);
    await wait(1);
    if (problem === "down") throw new Error("Broker is down");
    b.got.push({ ...event });
    if (problem === "crash") throw new Error("Program stopped");
  };
  b.orderIds = () => b.got.map((e) => e.orderId);
  return b;
}
const quiet = async (fn) => { try { await fn(); } catch (error) { /* a crash is part of the check */ } };
async function dbWith(...ids) {
  const db = new Db(), unused = makeBroker();
  for (const id of ids) await placeOrder(db, { id, dish: "Dal" }, unused);
  return db;
}

test("Saves the order without talking to the broker", async () => {
  const db = new Db(), broker = makeBroker(() => "down");
  await quiet(() => placeOrder(db, { id: 1, dish: "Dal" }, broker));
  equal(broker.n, 0, "placeOrder must not send anything. Number of sends:");
  equal(db.orders.map((o) => o.id), [1], "The order must be saved.");
  equal(db.outbox.length, 1, "The event must wait in the outbox. Rows:");
});

test("Saves the order and the event together, or nothing", async () => {
  for (const crashIn of [0, 1]) {
    const db = new Db();
    db.crashIn = crashIn;
    await quiet(() => placeOrder(db, { id: 1, dish: "Dal" }, makeBroker()));
    ok(db.orders.length === db.outbox.length, `The power went off, and now there are ${db.orders.length} orders and ${db.outbox.length} events.`);
  }
});

test("The relay sends every event once, the oldest first", async () => {
  const db = await dbWith(1, 2, 3), broker = makeBroker();
  await quiet(() => relay(db, broker));
  equal(broker.orderIds(), [1, 2, 3], "Orders that the kitchen saw:");
  equal(broker.got.every((e) => e.type === "OrderPlaced" && e.id !== undefined), true, "Each event needs an id and the type OrderPlaced.");
  equal(new Set(broker.got.map((e) => e.id)).size, 3, "Three events need three different ids. Different ids:");
  await relay(db, broker);
  equal(broker.n, 3, "Nothing new happened, so the relay must send nothing more. Number of sends:");
});

test("Loses nothing when the broker is down for a moment", async () => {
  const db = await dbWith(1, 2, 3), broker = makeBroker((n) => (n === 2 ? "down" : ""));
  await quiet(() => relay(db, broker));
  equal(broker.orderIds(), [1], "The broker went down at event 2, so the relay must stop there. Orders that the kitchen saw:");
  await quiet(() => relay(db, broker));
  equal(broker.orderIds(), [1, 2, 3], "The broker works again. Orders that the kitchen saw:");
});

test("After a crash, a repeated event has the same id", async () => {
  const db = await dbWith(1, 2), broker = makeBroker((n) => (n === 1 ? "crash" : ""));
  await quiet(() => relay(db, broker));
  await quiet(() => relay(db, broker));
  equal([...new Set(broker.orderIds())], [1, 2], "The kitchen must see both orders.");
  const ids = broker.got.filter((e) => e.orderId === 1).map((e) => e.id);
  equal(new Set(ids).size, 1, "Event 1 arrived two times. The kitchen can see this only when the id is the same. Different ids:");
});
```

## Hint 1

Start with `placeOrder`. Do the two inserts inside `db.transaction(() => { ... })`. The first one goes into `"orders"`, the second one into `"outbox"`.

## Hint 2

Make the id of the event in `placeOrder` and save it in the outbox row. Then a repeat sends the same saved event with the same id.

## Hint 3

In `relay`, only the order of two lines is wrong. First `await broker.send(row.event)`, and after that `row.sent = true`. If the send throws an error, the row stays "not sent", and the error ends the loop.

## Solution

```js
class Db {
  constructor() { this.orders = []; this.outbox = []; }
  insert(table, row) {
    if (this.crashIn !== undefined && --this.crashIn < 0) throw new Error("Power off"); // for the checks
    this[table].push(row);
  }
  transaction(work) {
    const orders = [...this.orders], outbox = [...this.outbox];
    try { return work(); } catch (error) { this.orders = orders; this.outbox = outbox; throw error; }
  }
}

async function placeOrder(db, order) {
  const event = { id: "event-" + order.id, type: "OrderPlaced", orderId: order.id };
  db.transaction(() => {
    db.insert("orders", order);
    db.insert("outbox", { event, sent: false }); // same transaction: both or nothing
  });
}

async function relay(db, broker) {
  for (const row of db.outbox) {
    if (row.sent) continue;
    await broker.send(row.event); // an error ends the loop, and the row stays "not sent"
    row.sent = true;              // only now we are sure
  }
}
```

## Why it works

A database and a broker can't share one simple transaction. So we write to only one of them, the database. The outbox row is a promise: "this event will be sent". The relay keeps the promise, also after a crash.

If the program stops between "send" and "mark as sent", the event goes out again. This is called at-least-once delivery. The receiver must remember the ids and ignore a repeat.

In .NET, MassTransit, NServiceBus and Wolverine have an outbox. Another way is change data capture: Debezium reads the log of the database and sends the new rows. If several relays run together, each one must lock the rows that it takes.

## Try next

Put the wrong order back into `relay` and run the checks. Watch which one fails first, and say aloud what the kitchen would see.
