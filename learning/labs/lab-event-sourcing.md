---
title: The wallet that counted the money twice
kind: js
topic: Architecture
level: Medium
minutes: 25
read: dp-cqrs-event-sourcing, arch-event-driven, arch-cqrs
summary: Work out a balance from events, and use a snapshot without counting old events again.
---

## Story

A travel card app doesn't save the balance of a wallet. It saves each event: money added, money spent, money returned. The balance is the sum of all events. This is called event sourcing. It is good for questions such as "why do I have only ₹40?"

Some wallets now have 50,000 events, and adding them all is slow. So Vivek added a snapshot: a saved balance at some version. From there, only the newer events count. Since then, some customers have far too much money on their card. Seema from finance found the difference in one hour. Now you must find it in the code.

## Your task

A state is `{ balance, version }`. An event is `{ version, type, amount }`.

1. `applyEvent(state, event)` returns a **new** state. It must not change the old one. `MoneyAdded` and `MoneyReturned` add the amount, `MoneySpent` takes it away. The new version is the version of the event.
2. `loadWallet(events, snapshot)` gives the state now. With a snapshot, it starts there and uses only newer events. Without one (`null`), it starts with balance 0 and version 0.
3. `spend(events, snapshot, amount)` returns the next event, `{ version, type: "MoneySpent", amount }`. If the balance is too small, it throws an error.

## Starter

```js
function applyEvent(state, event) {
  // FAULT: this changes the old state, and a snapshot is a state too
  if (event.type === "MoneyAdded") state.balance += event.amount;
  if (event.type === "MoneySpent") state.balance -= event.amount;
  // FAULT: one type of event is missing
  state.version = event.version;
  return state;
}

function loadWallet(events, snapshot) {
  let state = snapshot || { balance: 0, version: 0 };
  for (const event of events) {
    // FAULT: the snapshot has the old events inside already
    state = applyEvent(state, event);
  }
  return state;
}

function spend(events, snapshot, amount) {
  const wallet = loadWallet(events, snapshot);
  // TODO: is there enough money?
  return { version: wallet.version + 1, type: "MoneySpent", amount };
}
```

## Check

```js
const walletEvents = () => [
  { version: 1, type: "MoneyAdded", amount: 500 },
  { version: 2, type: "MoneySpent", amount: 120 },
  { version: 3, type: "MoneySpent", amount: 80 },
  { version: 4, type: "MoneyReturned", amount: 80 },
  { version: 5, type: "MoneySpent", amount: 200 },
];

test("Works out the balance from all events", async () => {
  equal(loadWallet(walletEvents(), null), { balance: 180, version: 5 }, "500 - 120 - 80 + 80 - 200.");
  equal(loadWallet([], null), { balance: 0, version: 0 }, "A new wallet has no events.");
});

test("Gives the same balance with every snapshot", async () => {
  const snapshots = [{ balance: 500, version: 1 }, { balance: 380, version: 2 }, { balance: 300, version: 3 }, { balance: 380, version: 4 }, { balance: 180, version: 5 }];
  for (const snapshot of snapshots) {
    const version = snapshot.version;
    equal(loadWallet(walletEvents(), snapshot), { balance: 180, version: 5 }, `With a snapshot at version ${version}, the wallet is wrong.`);
  }
});

test("Works when only the newer events are read", async () => {
  equal(loadWallet(walletEvents().slice(3), { balance: 300, version: 3 }), { balance: 180, version: 5 }, "A real store reads only versions 4 and 5.");
  equal(loadWallet([], { balance: 300, version: 3 }), { balance: 300, version: 3 }, "Nothing happened after the snapshot.");
});

test("Never changes a saved snapshot", async () => {
  const snapshot = { balance: 380, version: 2 };
  loadWallet(walletEvents(), snapshot);
  equal(snapshot, { balance: 380, version: 2 }, "Somebody loaded the wallet, and the saved snapshot changed.");
  const before = { balance: 10, version: 1 };
  equal(applyEvent(before, { version: 2, type: "MoneyAdded", amount: 5 }), { balance: 15, version: 2 }, "The new state is wrong.");
  equal(before, { balance: 10, version: 1 }, "applyEvent changed the old state.");
});

test("Spends only money that is there", async () => {
  equal(spend(walletEvents(), null, 180), { version: 6, type: "MoneySpent", amount: 180 }, "The wallet has 180, so this is allowed.");
  equal(spend(walletEvents(), { balance: 380, version: 4 }, 50), { version: 6, type: "MoneySpent", amount: 50 }, "The next event is wrong.");
  let refused = false;
  try { spend(walletEvents(), { balance: 380, version: 4 }, 181); } catch (error) { refused = true; }
  ok(refused, "The wallet has 180, but somebody could spend 181.");
});
```

## Hint 1

Start with `applyEvent`. Return a new object: `{ balance: ..., version: event.version }`. Then no old state can change, and one big fault is gone.

## Hint 2

A snapshot at version 3 has the events 1, 2 and 3 inside. Which events may `loadWallet` still use? Compare `event.version` with `state.version`.

## Hint 3

In the loop: `if (event.version > state.version) state = applyEvent(state, event);`. In `spend`: `if (amount > wallet.balance) throw new Error("Not enough money");`.

## Solution

```js
function applyEvent(state, event) {
  let change = 0;
  if (event.type === "MoneyAdded" || event.type === "MoneyReturned") change = event.amount;
  if (event.type === "MoneySpent") change = -event.amount;
  return { balance: state.balance + change, version: event.version }; // always a new object
}

function loadWallet(events, snapshot) {
  let state = snapshot || { balance: 0, version: 0 };
  for (const event of events) {
    // Older events are already inside the snapshot
    if (event.version > state.version) state = applyEvent(state, event);
  }
  return state;
}

function spend(events, snapshot, amount) {
  const wallet = loadWallet(events, snapshot);
  if (amount > wallet.balance) throw new Error("Not enough money");
  return { version: wallet.version + 1, type: "MoneySpent", amount };
}
```

## Why it works

The events are the truth. A snapshot is only a short way to the same answer, so you can delete it and make it again at any time. The version connects the two: it says which events are already inside.

The version has a second job. When two calls spend money together, both make an event with version 6. The store must accept only one, for example with a unique index on wallet and version. The other call loads the wallet again.

In .NET, Marten (on PostgreSQL) and KurrentDB, which had the name EventStoreDB before, store events for you. Use event sourcing where the history matters, such as money. For a simple list of products it is too much work.

## Try next

Add a function that gives the balance at any old version. You need only one more condition. Watch how easily you can now answer "how much did I have before the last trip?"
