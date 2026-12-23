---
title: The order page that showed other people's orders
kind: js
topic: Security
level: Medium
minutes: 20
read: sec-owasp-web-api, sec-entra-authz
summary: Add the missing owner check, and give the same 404 for "not yours" and "does not exist".
---

## Story

Usha looks at her order in a web shop. By mistake she types another order number in the address of the page. She sees the name and the home address of Shyam, a man she doesn't know. She calls the shop. Sanjay from security is worried, because everybody with an account could see every order. Anjali says, "But we check it! The customer id must be the same as in the address." That is the fault: the address comes from the browser, and everybody can change it. Only the login on the server says who the user really is.

## Your task

Repair `getOrder(request, orders)`. It returns `{ status, body }`.

1. If nobody is signed in (`request.user` is `null`), return status 401.
2. A customer may see only orders where `order.customerId` is equal to `request.user.id`. Don't trust `request.query`.
3. A user with the role `"support"` may see every order.
4. "This order isn't yours" and "this order doesn't exist" must give exactly the same answer: status 404 and the same body. The body must not have data of the order.

## Starter

```js
function getOrder(request, orders) {
  const order = orders.find((o) => o.id === request.orderId);

  if (!order) {
    return { status: 404, body: { error: "This order doesn't exist" } };
  }

  // This part hurt us: request.query comes from the browser.
  if (request.query.customerId !== order.customerId) {
    return { status: 403, body: { error: "This order belongs to " + order.name } };
  }

  return { status: 200, body: order };
}

const shopOrders = [
  { id: 501, customerId: "c-1", name: "Usha", total: 1200 },
  { id: 502, customerId: "c-2", name: "Shyam", total: 850 },
];

// user comes from the login on the server. query comes from the address of the page.
const usha = { id: "c-1", role: "customer" };
console.log(getOrder({ user: usha, orderId: 501, query: { customerId: "c-1" } }, shopOrders));
console.log(getOrder({ user: usha, orderId: 502, query: { customerId: "c-2" } }, shopOrders));
```

## Check

```js
const checkOrders = [
  { id: 11, customerId: "c-1", name: "Usha", total: 1200 },
  { id: 12, customerId: "c-2", name: "Shyam", total: 850 },
];
const checkGet = (user, orderId, query = {}, list = checkOrders) => getOrder({ user, orderId, query }, list);
const checkUsha = { id: "c-1", role: "customer" };

test("A customer sees her own order", () => {
  equal(checkGet(checkUsha, 11), { status: 200, body: checkOrders[0] }, "Order 11 belongs to this customer.");
});

test("A customer never sees the order of another person", () => {
  equal(checkGet(checkUsha, 12).status, 404, "Order 12 belongs to another customer.");
  equal(checkGet(checkUsha, 12, { customerId: "c-2" }).status, 404, "The address of the page says c-2, but the login says c-1.");
});

test("\"Not yours\" and \"doesn't exist\" look exactly the same", () => {
  const notYours = checkGet(checkUsha, 12);
  const notThere = checkGet(checkUsha, 12, {}, [checkOrders[0]]);
  equal(notYours, notThere, "A curious person can see the difference.");
  const text = JSON.stringify(notYours.body) || "";
  ok(!text.includes("Shyam") && !text.includes("850") && !text.includes("c-2"), "The answer has data of the order in it.");
});

test("Support staff can see every order", () => {
  const support = { id: "s-9", role: "support" };
  equal(checkGet(support, 12), { status: 200, body: checkOrders[1] }, "The support role may see order 12.");
  equal(checkGet(support, 99).status, 404, "Order 99 doesn't exist, also for support.");
});

test("Without a login the answer is 401 for every order number", () => {
  equal(checkGet(null, 11).status, 401, "Nobody is signed in.");
  equal(checkGet(null, 99).status, 401, "The order doesn't exist, but nobody is signed in.");
});
```

## Hint 1

Put the check for the login first, before you look for the order. `if (!request.user)` is true for `null`.

## Hint 2

Make a clear yes or no value: `const isOwner = ...` and `const isSupport = ...`. Both use only `request.user`. You don't need `request.query` at all.

## Hint 3

Use one single `return` for both bad cases: `if (!order || (!isOwner && !isSupport)) return ...404...`. When there is only one line, the two answers can't be different. If `order` can be missing, use `order?.customerId`.

## Solution

```js
function getOrder(request, orders) {
  const user = request.user; // from the login on the server
  if (!user) return { status: 401, body: { error: "Please sign in" } };

  const order = orders.find((o) => o.id === request.orderId);
  const isOwner = order?.customerId === user.id;
  const isSupport = user.role === "support";

  // One answer for "not there" and "not yours".
  if (!order || (!isOwner && !isSupport)) {
    return { status: 404, body: { error: "Order not found" } };
  }

  return { status: 200, body: order };
}
```

## Why it works

A login only tells you who the user is. It doesn't say what this user may see. You must ask that for every single object. When this check is missing, it is called broken object level authorization, and it is at the top of the OWASP list for APIs.

The same 404 matters too. A 403 would say, "This order exists, but it isn't yours." With many tries, somebody could learn which order numbers are real.

In ASP.NET Core you can use resource-based authorization with `IAuthorizationService`. Even safer: put the owner into the query, so the database never returns a foreign order. And write a test with two users for each endpoint.

## Try next

Write `listOrders(request, orders)` with the same rules. Watch out for the total count: "2 of 5,000 orders" also tells a customer something that she shouldn't know.
