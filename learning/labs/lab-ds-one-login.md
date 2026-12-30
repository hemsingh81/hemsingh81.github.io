---
title: The tablets at the music school
kind: js
topic: Data
level: Medium
minutes: 35
read: ds-one-login, ds-rows
summary: Pupils sometimes see the notes of somebody else, and only when it's busy. Lend out a connection safely, let the number disappear with the transaction, and write the test that would have found the mistake.
---

## Story

At a small music school, a tablet hangs beside the door of each room. After each lesson, the teacher writes a few lines, and only the pupil may read them. On Thursday, Usha opened her page and read: *Your left hand is too shy.* She plays the flute. The line was for Babu, who plays the drums. He was standing right behind her, and he had read it, too.

The program worked for weeks. But since the summer, there have been twenty pupils, and still only two connections to the database.

## Your task

The database and the pool are finished. You don't have to change them. A connection can do this:

- `begin()`, `commit()` and `rollback()` for a transaction,
- `set(number, onlyNow)` writes the number of the pupil. With `true`, it only lives until the end of the transaction. With `false`, it stays in the connection,
- `notes()` gives the notes of the pupil whose number is set.

All of them need `await`. Write these functions:

1. **`borrow(pool, work)`** takes a connection with `await pool.take()`, calls `work(connection)`, and gives back its result. The connection must **always** go back with `pool.giveBack(connection)`, also when `work` stops with an error.
2. **`asPupil(pool, number, work)`** does the work as one pupil: borrow, begin, set the number only for now, work, commit. If there's an error, roll back, and pass the error on.
3. **`pupilOf(request, tickets)`** finds out who's asking. `request` looks like `{ ticket: "t-77", query: { pupil: "2" } }`, and `tickets` like `{ "t-77": 5 }`. Only the ticket counts. If it isn't known, give back `null`. Be careful: every JavaScript object also knows words like `toString`. So ask first with `Object.hasOwn(tickets, request.ticket)`.
4. **`myNotes(pool, request, tickets)`** gives `{ status: 200, notes: [...] }`. Without a valid ticket, it gives `{ status: 401, notes: [] }`, and it doesn't touch the database.
5. **`mixesPeopleUp(app)`** is a test. `app(pool, number)` gives the notes of one pupil. Give back `true` if this app ever shows somebody else's notes, and `false` if it's right. The right answers are in `NOTES`. Use a pool with **one** connection, `makePool(1)`. Let the pupils take turns (1, 2, 1), and also ask for both at the same time.

## Starter

```js
// ---- Finished: the database, with two notes, and the pool ----
const NOTES = [
  { pupil: 1, text: "Your left hand is too shy" },
  { pupil: 2, text: "Breathe before the long tone" },
];

function connect() {
  let forSession = null, forNow = null, open = false;
  return {
    async begin() { open = true; },
    async commit() { open = false; forNow = null; },
    async rollback() { open = false; forNow = null; },
    async set(number, onlyNow) {
      if (!onlyNow) forSession = number;
      else if (open) forNow = number;      // without a transaction, it's gone at once
    },
    async notes() {
      const who = forNow ?? forSession;
      return NOTES.filter((n) => n.pupil === who).map((n) => n.text);
    },
    isOpen: () => open,
  };
}

function makePool(size) {
  const free = Array.from({ length: size }, connect), waiting = [];
  return {
    async take() { return free.length ? free.shift() : new Promise((go) => waiting.push(go)); },
    giveBack(c) { waiting.length ? waiting.shift()(c) : free.push(c); },
    free: () => free.length,
  };
}

// ---- Your part ----
async function borrow(pool, work) {
  const c = await pool.take();
  const result = await work(c);
  pool.giveBack(c); // Look: what happens to the connection if work stops with an error?
  return result;
}

async function asPupil(pool, number, work) {
  await borrow(pool, (c) => c.set(number, false)); // Look: one connection for the number ...
  return borrow(pool, work);                       // ... and perhaps another one for the work
}

function pupilOf(request, tickets) {
  return Number(request.query.pupil);
}

async function myNotes(pool, request, tickets) {
  const number = pupilOf(request, tickets);
  return { status: 200, notes: await asPupil(pool, number, (c) => c.notes()) };
}

async function mixesPeopleUp(app) {
  return false;
}

// Two pupils, six questions at the same time, and two connections. Pupil 1 plays the drums, and pupil 2 the flute
const pool = makePool(2);
const turns = [1, 2, 1, 2, 2, 1];
const all = await Promise.all(turns.map((n) => asPupil(pool, n, (c) => c.notes())));
turns.forEach((n, i) => console.log("Pupil", n, "reads:", all[i].join(", ")));
```

## Check

```js
const mine = { 1: ["Your left hand is too shy"], 2: ["Breathe before the long tone"] };
const read = (c) => c.notes();
const stops = async (work) => { try { await work(); return null; } catch (e) { return e.message; } };

test("The connection always comes back", async () => {
  const pool = makePool(1);
  equal(await borrow(pool, async () => 7), 7, "borrow has to give back the result of the work.");
  equal(pool.free(), 1, "After the work, the connection must be free again.");
  equal(await stops(() => borrow(pool, async () => { throw new Error("broken"); })), "broken", "The error of the work must be passed on.");
  equal(pool.free(), 1, "After an error, the connection is lost. Think of finally.");
});

test("Each pupil reads their own notes", async () => {
  const pool = makePool(2);
  const got = await Promise.all([1, 2, 1, 2, 2, 1].map((n) => asPupil(pool, n, read)));
  equal(got, [1, 2, 1, 2, 2, 1].map((n) => mine[n]), "With several pupils at once, somebody reads the wrong notes.");
});

test("Nothing stays in the connection", async () => {
  const pool = makePool(1);
  await asPupil(pool, 1, read);
  equal(await borrow(pool, read), [], "Pupil 1 has gone, but the number is still in the connection.");
});

test("After an error, it's clean, too", async () => {
  const pool = makePool(1);
  equal(await stops(() => asPupil(pool, 1, async () => { throw new Error("broken"); })), "broken", "The error must be passed on.");
  equal(pool.free(), 1, "After an error, the connection must be free again.");
  const c = await pool.take();
  equal(c.isOpen(), false, "The transaction is still open. Roll it back.");
  equal(await c.notes(), [], "The number is still in the connection.");
});

test("Only the ticket says who you are", async () => {
  const tickets = { "t-1": 1, "t-2": 2 };
  equal(pupilOf({ ticket: "t-1", query: { pupil: "2" } }, tickets), 1, "Somebody has changed the number in the address, and it worked.");
  equal(pupilOf({ ticket: "t-9", query: { pupil: "2" } }, tickets), null, "This ticket doesn't exist, so nobody is there.");
  equal(pupilOf({ ticket: "toString", query: {} }, tickets), null, "This isn't a ticket, either. Object.hasOwn asks only for your own entries.");
});

test("Without a ticket, there's no page", async () => {
  const tickets = { "t-1": 1, "t-2": 2 }, pool = makePool(1);
  equal(await myNotes(pool, { ticket: "t-2", query: { pupil: "1" } }, tickets), { status: 200, notes: mine[2] }, "Pupil 2 should read their own note.");
  let taken = 0;
  const watched = { ...pool, take: () => { taken++; return pool.take(); } };
  equal(await myNotes(watched, { ticket: "", query: { pupil: "1" } }, tickets), { status: 401, notes: [] }, "Nobody has signed in, so the answer is 401 and an empty list.");
  equal(taken, 0, "Without a ticket, don't borrow a connection at all.");
});

test("Your test finds the mistake", async () => {
  const good = async (pool, n) => { const c = await pool.take(); try { await c.begin(); await c.set(n, true); return await c.notes(); } finally { await c.rollback(); pool.giveBack(c); } };
  const twoGlasses = async (pool, n) => { let c = await pool.take(); await c.set(n, false); pool.giveBack(c); c = await pool.take(); const r = await c.notes(); pool.giveBack(c); return r; };
  const onlyOnce = () => { const seen = new Set(); return async (pool, n) => { const c = await pool.take(); if (!seen.has(n)) { seen.add(n); await c.set(n, false); } const r = await c.notes(); pool.giveBack(c); return r; }; };
  equal(await mixesPeopleUp(good), false, "This app is right, but your test complains.");
  equal(await mixesPeopleUp(twoGlasses), true, "Two pupils at the same time get mixed up here. Ask for both at once, with Promise.all.");
  equal(await mixesPeopleUp(onlyOnce()), true, "This app writes the number only at the first visit. Ask pupil 1, then 2, then 1 again.");
});
```

## Hint 1

For `borrow`, put the work into `try` and `giveBack` into `finally`. `finally` always runs, whether there was an error or not. Write `return await work(c)`, with `await`. Without it, the connection goes back before the work is finished.

## Hint 2

In `asPupil`, everything happens in **one** `borrow`: `begin`, `set(number, true)`, the work, `commit`. Put a `catch` around it that calls `rollback` and then throws the same error again. In `pupilOf`, forget the address completely.

## Hint 3

For your test, you need the right answers. You find them in `NOTES`. Ask in turns first: pupil 1, 2, 1, with one connection. Then ask for both at once: `await Promise.all([app(pool, 1), app(pool, 2)])`. If one answer is wrong, give back `true`.

## Solution

```js
const NOTES = [
  { pupil: 1, text: "Your left hand is too shy" },
  { pupil: 2, text: "Breathe before the long tone" },
];

function connect() {
  let forSession = null, forNow = null, open = false;
  return {
    async begin() { open = true; },
    async commit() { open = false; forNow = null; },
    async rollback() { open = false; forNow = null; },
    async set(number, onlyNow) {
      if (!onlyNow) forSession = number;
      else if (open) forNow = number;
    },
    async notes() {
      const who = forNow ?? forSession;
      return NOTES.filter((n) => n.pupil === who).map((n) => n.text);
    },
    isOpen: () => open,
  };
}

function makePool(size) {
  const free = Array.from({ length: size }, connect), waiting = [];
  return {
    async take() { return free.length ? free.shift() : new Promise((go) => waiting.push(go)); },
    giveBack(c) { waiting.length ? waiting.shift()(c) : free.push(c); },
    free: () => free.length,
  };
}

async function borrow(pool, work) {
  const c = await pool.take();
  try {
    return await work(c);
  } finally {
    pool.giveBack(c);
  }
}

async function asPupil(pool, number, work) {
  return borrow(pool, async (c) => {
    await c.begin();
    try {
      await c.set(number, true);
      const result = await work(c);
      await c.commit();
      return result;
    } catch (error) {
      await c.rollback();
      throw error;
    }
  });
}

function pupilOf(request, tickets) {
  return Object.hasOwn(tickets, request.ticket) ? tickets[request.ticket] : null;
}

async function myNotes(pool, request, tickets) {
  const number = pupilOf(request, tickets);
  if (number === null) return { status: 401, notes: [] };
  return { status: 200, notes: await asPupil(pool, number, (c) => c.notes()) };
}

async function mixesPeopleUp(app) {
  const right = (n, got) => JSON.stringify(got) === JSON.stringify(NOTES.filter((x) => x.pupil === n).map((x) => x.text));
  const pool = makePool(1);
  for (const n of [1, 2, 1]) if (!right(n, await app(pool, n))) return true;
  const [a, b] = await Promise.all([app(pool, 1), app(pool, 2)]);
  return !right(1, a) || !right(2, b);
}

const pool = makePool(2);
const turns = [1, 2, 1, 2, 2, 1];
const all = await Promise.all(turns.map((n) => asPupil(pool, n, (c) => c.notes())));
turns.forEach((n, i) => console.log("Pupil", n, "reads:", all[i].join(", ")));
```

## Why it works

The number and the question are now in the same transaction, on the same connection. When the transaction ends, the number ends, too. So it doesn't matter who had the connection before.

`finally` gives the connection back in every case. Without it, each error costs one connection. After two errors, nobody could open the page any more.

And the test needs only one connection. With one, everybody has to share it, and an old number shows up at once. With ten connections and one tester, the same mistake can hide for weeks.

## Try next

Add a third pupil who has no notes yet. Does your test still work? Then build a pool that opens a **new** connection each time and throws the old one away. With it, the first program never shows the notes of somebody else. But what does each pupil see now? And what would it cost to open a connection for every question?
