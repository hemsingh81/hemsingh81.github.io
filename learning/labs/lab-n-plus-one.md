---
title: 100 calls become 2
kind: js
topic: Performance
level: Medium
minutes: 20
read: net-efcore, react-server-components, perf-m05
summary: Find the N+1 problem in an order page and load all customers with one call.
---

## Story

Amit's order page shows 99 orders with the name of each customer. On his computer it is fast. In production it needs 5 seconds. Every call to the customer service needs about 50 ms, and that sounds small. But the code gets the list of orders with one call, and then it asks for the customer of each order, one after the other. That is 1 call plus 99 calls. This is called the N+1 problem. Rohan says, "Then let us start all calls at the same time!" The page gets faster, but the customer service falls over.

## Your task

Repair `loadOrderPage(api)`. The `api` has three functions: `getOrders()`, `getCustomer(id)` and `getCustomers(ids)`.

1. Use at most 2 calls in total, for any number of orders.
2. Ask for each customer id only once, also when a customer has many orders.
3. Return the same list as now: `{ orderId, customer }`, in the order of the orders.
4. `getCustomers(ids)` returns customers in any order and leaves out unknown ones. For an unknown customer, show `"Unknown"`.

## Starter

```js
async function loadOrderPage(api) {
  const orders = await api.getOrders();
  const rows = [];

  for (const order of orders) {
    // This line hurt us: one call for every order.
    const customer = await api.getCustomer(order.customerId);
    rows.push({ orderId: order.id, customer: customer ? customer.name : "Unknown" });
  }

  return rows;
}

// A small api that shows you every call.
const people = [{ id: "c2", name: "Radha" }, { id: "c1", name: "Raju" }];
const demoApi = {
  getOrders: async () => {
    console.log("call: getOrders");
    return [{ id: 1, customerId: "c1" }, { id: 2, customerId: "c2" }, { id: 3, customerId: "c1" }];
  },
  getCustomer: async (id) => {
    console.log("call: getCustomer", id);
    return people.find((p) => p.id === id) ?? null;
  },
  getCustomers: async (ids) => {
    console.log("call: getCustomers", ids);
    return people.filter((p) => ids.includes(p.id));
  },
};
loadOrderPage(demoApi).then((rows) => console.log(rows));
```

## Check

```js
// Counts every call. The customers come back in the wrong order, as in real life.
const checkApi = (orders, unknown = []) => {
  const api = { calls: 0, asked: [] };
  const find = (id) => (unknown.includes(id) ? null : { id, name: "Name of " + id });
  api.getOrders = async () => { api.calls++; return orders.map((o) => ({ ...o })); };
  api.getCustomer = async (id) => { api.calls++; api.asked.push(id); return find(id); };
  api.getCustomers = async (ids) => {
    api.calls++;
    const list = [...ids];
    api.asked.push(...list);
    return [...new Set(list)].map(find).filter((c) => c !== null).reverse();
  };
  return api;
};
// 99 orders from 30 customers.
const checkOrders = Array.from({ length: 99 }, (_, i) => ({ id: i + 1, customerId: "c" + (i % 30) }));

test("99 orders need at most 2 calls", async () => {
  const api = checkApi(checkOrders);
  await loadOrderPage(api);
  ok(api.calls <= 2, `Your code made ${api.calls} calls.`);
});

test("Every order has the right customer, in the right order", async () => {
  const rows = await loadOrderPage(checkApi(checkOrders));
  equal(rows.length, 99, "The number of rows is wrong.");
  equal(rows.slice(0, 3), [
    { orderId: 1, customer: "Name of c0" },
    { orderId: 2, customer: "Name of c1" },
    { orderId: 3, customer: "Name of c2" },
  ], "Look at the first rows.");
  equal(rows[98], { orderId: 99, customer: "Name of c8" }, "Look at the last row.");
});

test("Each customer id is asked for only once", async () => {
  const api = checkApi(checkOrders);
  await loadOrderPage(api);
  equal(api.asked.length, 30, "There are 99 orders, but only 30 customers. This is the number of ids that you asked for.");
});

test("An unknown customer doesn't break the page", async () => {
  const orders = [{ id: 1, customerId: "a" }, { id: 2, customerId: "gone" }, { id: 3, customerId: "b" }];
  const rows = await loadOrderPage(checkApi(orders, ["gone"]));
  equal(rows.map((r) => r.customer), ["Name of a", "Unknown", "Name of b"]);
});

test("A page without orders is empty", async () => {
  equal(await loadOrderPage(checkApi([])), []);
});
```

## Hint 1

First collect the customer ids of all orders. Then make one call with `api.getCustomers(ids)`. Only after that build the rows.

## Hint 2

A `Set` keeps each value only once: `[...new Set(orders.map((o) => o.customerId))]`. It is like `Distinct()` in C#.

## Hint 3

The customers come back in another order, so don't use the index. Make a `Map`, which is like a `Dictionary` in C#: `new Map(customers.map((c) => [c.id, c.name]))`. For each order use `names.get(order.customerId) ?? "Unknown"`.

## Solution

```js
async function loadOrderPage(api) {
  const orders = await api.getOrders(); // call 1

  // Each id only once.
  const ids = [...new Set(orders.map((order) => order.customerId))];
  const customers = await api.getCustomers(ids); // call 2

  // id -> name, so that we find each name quickly.
  const names = new Map(customers.map((customer) => [customer.id, customer.name]));

  return orders.map((order) => ({
    orderId: order.id,
    customer: names.get(order.customerId) ?? "Unknown",
  }));
}
```

## Why it works

Most of the time goes into the way to the other service and back, not into the work itself. 99 small trips are slow, one bigger trip is fast. Starting all calls at the same time hides the waiting, but the other service still gets 99 calls for each visitor.

You meet the same problem with databases. In EF Core it happens when you read a navigation property in a loop with lazy loading. Use `Include` or a `Select` with only the fields that you need. In GraphQL, a DataLoader collects the ids for you. Look at a trace of one request: many equal short calls in a row are the sign. For very long id lists, send groups, because most services have a limit.

## Try next

Allow at most 50 ids in one call and split the list into groups. For 120 customers, watch that you get 1 call for the orders and 3 calls for the customers.
