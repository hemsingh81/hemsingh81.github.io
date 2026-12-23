---
title: The message that stopped 4,000 others
kind: js
topic: Resilience
level: Medium
minutes: 25
read: messaging-failures, messaging-delivery
summary: Let a bad message go to the back, stop after some tries, and put it aside without losing it.
---

## Story

A pharmacy app sends each order to the warehouse as a message. At 2 at night, Kiran's phone rings: no order has arrived for three hours. 4,000 messages wait, but the server isn't slow. It works hard, always on the same message. This one has a delivery date that doesn't exist: 31 February. The worker fails, leaves the message at the front, and takes it again.

This is called a poison message: it fails every time. Kiran deletes it by hand, and the queue runs again. In the morning a customer asks for their medicine. The deleted message was their order.

## Your task

Repair `handleNext({ queue, handle, deadLetter, maxTries })`. One call of it means: one try for the first message in `queue`.

1. When `handle(message)` works, remove the message from `queue`.
2. When it fails, put the message at the end of `queue`, so that the others go on. After `maxTries` failed tries, call `deadLetter(message, reason)` and remove it from `queue`. `reason` is the `message` text of the last error.
3. An error with `permanent: true` can never work. Call `deadLetter` after the first try.
4. `deadLetter` is async and can fail too. Then the message must still be in `queue`, and a later call tries again.

## Starter

```js
// queue:      a list of messages like { id: 7, body: "..." }. The first one is next.
// handle:     await handle(message) does the work, or throws an error
// deadLetter: await deadLetter(message, reason) saves the message for a person to look at

async function handleNext({ queue, handle, deadLetter, maxTries }) {
  const message = queue[0];
  if (!message) return;

  try {
    await handle(message);
    queue.shift();
  } catch (error) {
    // Work here: what happens to a message that failed?
    console.log(`Message ${message.id} failed: ${error.message}. I will try again.`);
  }
}
```

## Check

```js
// A small world with a queue. plan(id, tryNumber) can throw to make a try fail.
function makeWorld(ids, plan = () => {}, maxTries = 3) {
  const world = { queue: ids.map((id) => ({ id, body: "order " + id })), tries: [], done: [], dead: [], storeIsDown: false };
  const handle = async (message) => {
    world.tries.push(message.id);
    await null;
    plan(message.id, world.tries.filter((id) => id === message.id).length);
    world.done.push(message.id);
  };
  const deadLetter = async (message, reason) => {
    await null;
    if (world.storeIsDown) throw new Error("The dead-letter store is down");
    world.dead.push({ id: message.id, reason });
  };
  world.run = async (times) => {
    for (let i = 0; i < times; i++) {
      // An error from a store that is down may come out of handleNext, that is fine
      try { await handleNext({ queue: world.queue, handle, deadLetter, maxTries }); } catch (error) { if (!world.storeIsDown) throw error; }
    }
  };
  world.waitingIds = () => world.queue.map((message) => message.id);
  return world;
}
const badDate = (more = {}) => Object.assign(new Error("31 February doesn't exist"), more);

test("Good messages are handled once, in their order", async () => {
  const world = makeWorld([1, 2, 3]);
  await world.run(5);
  equal(world.tries, [1, 2, 3], "These messages were handled:");
  equal(world.waitingIds(), [], "Still in the queue:");
});

test("One bad message doesn't stop the others", async () => {
  const world = makeWorld([1, 2, 3], (id) => { if (id === 1) throw badDate(); });
  await world.run(3);
  equal(world.done, [2, 3], "Message 1 is bad. After 3 calls, these messages must be done:");
  equal(world.waitingIds(), [1], "Message 1 has two more tries. In the queue:");
});

test("After 3 failed tries, the message is put aside with the reason", async () => {
  const world = makeWorld([1, 2], (id) => { if (id === 1) throw badDate(); });
  await world.run(10);
  equal(world.tries.filter((id) => id === 1).length, 3, "Number of tries for message 1:");
  equal(world.dead, [{ id: 1, reason: "31 February doesn't exist" }], "Saved in the dead-letter store:");
  equal(world.waitingIds(), [], "Still in the queue:");
});

test("A short problem is no reason to put a message aside", async () => {
  const world = makeWorld([1, 2], (id, tryNumber) => { if (id === 1 && tryNumber < 3) throw new Error("Network is slow"); });
  await world.run(10);
  equal(world.done, [2, 1], "The third try works. Done:");
  equal(world.dead, [], "Saved in the dead-letter store:");
});

test("An error that can never go away needs only one try", async () => {
  const world = makeWorld([1, 2], (id) => { if (id === 1) throw badDate({ permanent: true }); });
  await world.run(2);
  equal(world.tries, [1, 2], "These tries were made:");
  equal(world.dead.map((d) => d.id), [1], "Saved in the dead-letter store:");
});

test("Loses nothing when the dead-letter store is down", async () => {
  const world = makeWorld([1], () => { throw badDate({ permanent: true }); });
  world.storeIsDown = true;
  await world.run(6);
  equal(world.waitingIds(), [1], "The store couldn't save message 1, so it must still be in the queue. In the queue:");
  world.storeIsDown = false;
  await world.run(6);
  equal(world.dead.map((d) => d.id), [1], "The store works again. Now it must have message 1, once:");
  equal(world.waitingIds(), [], "Still in the queue:");
});

test("Loses nothing when the store is down after the last try", async () => {
  const world = makeWorld([1], () => { throw badDate(); });
  world.storeIsDown = true;
  await world.run(6);
  equal(world.waitingIds(), [1], "In the queue:");
  world.storeIsDown = false;
  await world.run(6);
  equal(world.dead.map((d) => d.id), [1], "The store works again. Now it must have message 1, once:");
});
```

## Hint 1

The message must remember how often it failed. You can write this on the message itself, for example `message.tries`. At the beginning there is no such number.

## Hint 2

In `catch` there are two ways. Tries left: move the message from the front to the end. No tries left, or a permanent error: put it aside. For the second way, think about the order. What happens if you remove it first, and then `deadLetter` fails?

## Hint 3

In `catch`: `message.tries = (message.tries || 0) + 1;`. If `error.permanent || message.tries >= maxTries`, then `await deadLetter(message, error.message);` first, and `queue.shift();` after it. Else `queue.push(queue.shift());`. Use `>=`, not `===`, because the number can grow while the store is down.

## Solution

```js
async function handleNext({ queue, handle, deadLetter, maxTries }) {
  const message = queue[0];
  if (!message) return;

  try {
    await handle(message);
  } catch (error) {
    message.tries = (message.tries || 0) + 1;

    if (error.permanent || message.tries >= maxTries) {
      // Save first, remove after. If saving fails, the message is still here.
      await deadLetter(message, error.message);
      queue.shift();
    } else {
      queue.push(queue.shift()); // to the end, the others go on
    }
    return;
  }
  queue.shift();
}
```

## Why it works

The bad message has a fixed number of chances, so it can't stop the others. And it isn't thrown away: a person can read the reason, repair the order and send it again.

"Save first, remove after" is the most important line. A crash between the two steps gives you the message twice, and never zero times. So the handler must accept a message that comes twice.

Azure Service Bus counts the tries for you and has a dead-letter queue for each queue. But nobody reads it for you. Set an alert on its length.

Two warnings. Going to the end changes the order of the messages. And when the warehouse itself is down, good messages fail too. Then pause the worker. Don't put 4,000 good orders aside.

## Try next

Let every message fail for a while, as if the warehouse is down. Count how many good messages land in the dead-letter store. When should the worker stop taking messages?
