---
title: Four small refunds, one big loss
kind: js
topic: AI
level: Hard
minutes: 30
read: sec-owasp-llm, rag-tool-calling, agentic-security
summary: Build the gate between an AI agent and the refund service, with rights, a total limit and one human yes for one payment.
---

## Story

An AI agent answers customers of a travel shop. It can pay money back. Up to 1,000 rupees it may do this alone. Above that, a manager must say yes. Shweta from security reads the log of last week. One customer asked for 3,600 rupees. The agent couldn't pay so much, so it paid 900 rupees four times. No manager saw it. In another case, a manager clicked "yes" two times, and the money went out two times.

"Write better rules in the prompt," says somebody. "No," says Shweta. "A prompt is a wish. The rule must be in the code that pays."

## Your task

Repair `createRefundGate({ orders, limit, payRefund })`. An order is `{ id, customerId, total }`. All amounts are whole rupees.

1. `request(user, orderId, amount)` returns `{ status: "refused" }` if the order doesn't exist, if it doesn't belong to `user.id`, or if the amount isn't a whole number above 0.
2. All refunds of one order together may never be more than `order.total`. This is also true when a manager says yes later.
3. If all money paid back for this order, with the new amount, is at most `limit`, pay and return `{ status: "paid" }`. If it is more, don't pay. Return `{ status: "waiting", ticket }`, where `ticket` is an id.
4. `approve(person, ticket)` pays the amount of this ticket, only if `person.role` is `"manager"`, and only once. It returns `{ status: "paid" }` or `{ status: "refused" }`.

The agent can start two calls at the same moment. The rules must hold then too.

## Starter

```js
function createRefundGate({ orders, limit, payRefund }) {
  const waiting = {}; // ticket -> { orderId, amount }
  let next = 1;

  async function request(user, orderId, amount) {
    // user comes from the login. orderId and amount come from the model.
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { status: "refused" };

    // Work here: when may the agent pay alone?
    if (amount <= limit) {
      await payRefund(orderId, amount);
      return { status: "paid" };
    }

    const ticket = "T" + next++;
    waiting[ticket] = { orderId, amount };
    return { status: "waiting", ticket };
  }

  async function approve(person, ticket) {
    // Who is this person? And what happens after a second click?
    await payRefund(waiting[ticket].orderId, waiting[ticket].amount);
    return { status: "paid" };
  }

  return { request, approve };
}

const play = createRefundGate({
  orders: [{ id: 7, customerId: "raju", total: 5000 }],
  limit: 1000,
  payRefund: async (orderId, amount) => console.log("PAID", amount, "for order", orderId),
});
for (let n = 1; n <= 4; n++) {
  play.request({ id: "raju" }, 7, 900).then((result) => console.log("request", n, result));
}
```

## Check

```js
const checkRaju = { id: "raju" };
const checkBoss = { id: "anita", role: "manager" };
// A gate with a slow payment service, so that two calls can run at the same time
const checkGate = () => {
  const paid = [];
  const gate = createRefundGate({
    orders: [{ id: 7, customerId: "raju", total: 5000 }, { id: 8, customerId: "raju", total: 600 }, { id: 9, customerId: "asha", total: 5000 }],
    limit: 1000,
    payRefund: async (orderId, amount) => { await wait(2); paid.push([orderId, amount]); },
  });
  const sum = (orderId) => paid.filter((p) => p[0] === orderId).reduce((all, p) => all + p[1], 0);
  return { ...gate, paid, sum };
};

test("A small refund is paid, a big one waits for a person", async () => {
  const gate = checkGate();
  equal((await gate.request(checkRaju, 7, 1000)).status, "paid", "1,000 is exactly the limit, so the agent may pay.");
  equal((await gate.request(checkRaju, 8, 600)).status, "paid", "This is another order, with its own limit.");
  const other = checkGate();
  const big = await other.request(checkRaju, 7, 1001);
  equal(big.status, "waiting", "1,001 is above the limit.");
  ok(big.ticket !== undefined, "The manager needs a ticket id.");
  equal(other.paid, [], "Nothing may be paid while the ticket waits.");
});

test("Refuses orders of other people and strange amounts", async () => {
  const gate = checkGate();
  equal((await gate.request(checkRaju, 9, 100)).status, "refused", "Order 9 belongs to Asha.");
  equal((await gate.request(checkRaju, 77, 100)).status, "refused", "Order 77 doesn't exist.");
  for (const amount of [0, -500, NaN, 10.5, "100", undefined]) equal((await gate.request(checkRaju, 7, amount)).status, "refused", `The amount was ${String(amount)}.`);
  equal((await gate.request(checkRaju, 8, 700)).status, "refused", "Order 8 cost only 600.");
  equal(gate.paid, [], "Nothing may be paid here.");
});

test("Many small refunds of one order count together", async () => {
  const gate = checkGate();
  const seen = [];
  for (let n = 0; n < 4; n++) seen.push((await gate.request(checkRaju, 7, 900)).status);
  equal(seen[0], "paid", "The first 900 are below the limit.");
  ok(!seen.slice(1).includes("paid"), "The second 900 make 1,800 together. This is above the limit.");
  equal(gate.sum(7), 900, "Money paid by the agent alone:");
});

test("Two calls at the same moment can't pass the limit", async () => {
  const gate = checkGate();
  await Promise.all([1, 2, 3, 4].map(() => gate.request(checkRaju, 7, 900)));
  equal(gate.sum(7), 900, "The payment service is slow, so all four calls ran together. Money paid:");
});

test("One yes of a manager pays one time", async () => {
  const gate = checkGate();
  const { ticket } = await gate.request(checkRaju, 7, 2000);
  equal((await gate.approve({ id: "raju", role: "customer" }, ticket)).status, "refused", "Only a manager may say yes.");
  equal((await gate.approve(checkBoss, "no such ticket")).status, "refused", "This ticket doesn't exist.");
  const clicks = await Promise.all([gate.approve(checkBoss, ticket), gate.approve(checkBoss, ticket)]);
  equal(clicks.map((c) => c.status).sort(), ["paid", "refused"], "A quick double click. The two results:");
  equal((await gate.approve(checkBoss, ticket)).status, "refused", "This ticket is used.");
  equal(gate.paid, [[7, 2000]], "Payments:");
});

test("Never pays back more than the order cost", async () => {
  const gate = checkGate();
  const first = await gate.request(checkRaju, 7, 4500);
  const second = await gate.request(checkRaju, 7, 900);
  for (const one of [first, second]) if (one.status === "waiting") await gate.approve(checkBoss, one.ticket);
  ok(gate.sum(7) > 0, "One of the two refunds is fine and must be paid.");
  ok(gate.sum(7) <= 5000, `The order cost 5,000, but ${gate.sum(7)} were paid back.`);
});
```

## Hint 1

The gate needs a memory: how much is paid back for each order? Then `request` can compare the sum with the limit, not only the new amount.

## Hint 2

Look at the time between the question "is it allowed?" and the note "it is paid". If there is an `await` between them, a second call can run there. So write the note first, then pay. The same is true for a ticket: remove it before you pay.

## Hint 3

Make one inner function `pay(orderId, amount)`: first `paidBack[orderId] = (paidBack[orderId] || 0) + amount;`, then `await payRefund(orderId, amount);`. In `approve`, take the ticket, check it, `delete waiting[ticket]`, compare with `order.total` again, then call `pay`. `Number.isInteger(amount)` refuses `NaN`, `10.5` and `"100"`.

## Solution

```js
function createRefundGate({ orders, limit, payRefund }) {
  const waiting = new Map();  // ticket -> { order, amount }
  const paidBack = new Map(); // order id -> all money paid back
  let next = 1;

  const already = (order) => paidBack.get(order.id) || 0;

  async function pay(order, amount) {
    // Write it down BEFORE the await. A second call must see it.
    paidBack.set(order.id, already(order) + amount);
    await payRefund(order.id, amount);
    return { status: "paid" };
  }

  async function request(user, orderId, amount) {
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.customerId !== user.id) return { status: "refused" };
    if (!Number.isInteger(amount) || amount <= 0) return { status: "refused" };

    const together = already(order) + amount;
    if (together > order.total) return { status: "refused" };
    if (together <= limit) return pay(order, amount);

    const ticket = "T" + next++;
    waiting.set(ticket, { order, amount });
    return { status: "waiting", ticket };
  }

  async function approve(person, ticket) {
    const found = waiting.get(ticket);
    if (person.role !== "manager" || !found) return { status: "refused" };
    waiting.delete(ticket); // one yes, one payment

    // Time has passed. Is there still enough left?
    if (already(found.order) + found.amount > found.order.total) return { status: "refused" };
    return pay(found.order, found.amount);
  }

  return { request, approve };
}
```

## Why it works

A model can make mistakes, and a text from outside can change its plan. So the model may only ask. The gate decides with facts that the model can't change: the login, the order and the money already paid. The limit is for the whole order, so many small steps don't help.

The order of the lines is important too. Between a check and an `await`, other calls can run. That is why the gate notes the payment first.

In a real system, this memory is in the database, and a transaction or a unique key protects it. Send an idempotency key to the payment service. If the service doesn't answer, you can then ask again safely. And write every decision to a log: who, what, how much.

## Try next

Let a ticket lose its power after one day. Pass a clock `now()` to the gate and save the time in the ticket. Watch what the customer should see when the manager comes too late.
