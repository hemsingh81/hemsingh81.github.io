---
title: At midnight, every new token was refused
kind: js
topic: Security
level: Hard
minutes: 30
read: why-identity, sec-tokens
summary: Keep the public keys of the login server in memory, and follow it when it changes them.
---

## Story

A login server signs each token with a private key. The orders API checks the signature with the matching public key. The login server publishes its public keys as a list, called JWKS, and the token names its key with a short text, the key ID (`kid`).

Amit wrote the part that keeps this list in memory. It ran for months. Last night the login server changed to a new key, and every new token got a 401. A restart repaired it. "So let's load the list for each request," says Amit. Shweta from security shakes her head: "Then anybody can send tokens with invented key IDs, and we attack our own login server."

## Your task

Repair `createKeySet({ loadKeys, now, refreshMs, gapMs, maxAgeMs })`. `getKey(kid)` returns the key object, or `null`. (With `null`, the API answers 401. The check of the signature itself isn't part of this lab.)

1. The list stays in memory. After `refreshMs`, the next call loads it again. A key that is no longer in the new list is no longer valid.
2. If a `kid` isn't in the list, load at once. But never start a load less than `gapMs` after the last start, also when that one failed.
3. If several calls need the list at the same moment, they share one load, and all get the right answer.
4. If a load fails, go on with the old list, but only while it is younger than `maxAgeMs`. After that, return `null`.

## Starter

```js
// loadKeys()  asks the login server: a list like [{ kid: "k1", pem: "..." }]. It can throw an error.
// now()       gives the time in milliseconds
function createKeySet({ loadKeys, now, refreshMs, gapMs, maxAgeMs }) {
  const keys = new Map(); // kid -> key

  async function load() {
    for (const key of await loadKeys()) keys.set(key.kid, key);
  }

  return {
    async getKey(kid) {
      // Work here
      if (keys.size === 0) await load();
      return keys.get(kid) || null;
    },
  };
}

const keySet = createKeySet({
  loadKeys: async () => [{ kid: "k1", pem: "public key 1" }],
  now: () => Date.now(), refreshMs: 3600000, gapMs: 300000, maxAgeMs: 86400000,
});
console.log("k1:", await keySet.getKey("k1"));
console.log("k7:", await keySet.getKey("k7"));
```

## Check

```js
// A login server with a clock that we move by hand
const MIN = 60000, HOUR = 60 * MIN;
function loginServer(...kids) {
  const s = { kids, loads: 0, down: false, time: 1000 * HOUR };
  const keySet = createKeySet({
    refreshMs: HOUR, gapMs: 5 * MIN, maxAgeMs: 24 * HOUR, now: () => s.time,
    loadKeys: async () => {
      s.loads++;
      const list = s.kids.map((kid) => ({ kid, pem: "public " + kid })), down = s.down;
      await wait(2);
      if (down) throw new Error("The login server doesn't answer");
      return list;
    },
  });
  s.ask = async (kid) => {
    let key;
    try { key = await keySet.getKey(kid); } catch (error) { throw new Error(`getKey("${kid}") threw an error: ${error.message}. The API would answer 500.`); }
    return key ? key.pem : null;
  };
  return s;
}

test("Many tokens with a known key need only one load", async () => {
  const s = loginServer("k1", "k2");
  for (let i = 0; i < 20; i++) { equal(await s.ask(i % 2 ? "k1" : "k2"), i % 2 ? "public k1" : "public k2", "This key is in the list."); s.time += MIN; }
  equal(s.loads, 1, "Number of loads in 20 minutes:");
});

test("A new key works at once, without a restart", async () => {
  const s = loginServer("k1");
  await s.ask("k1");
  s.time += 20 * MIN; s.kids = ["k1", "k2"];
  equal(await s.ask("k2"), "public k2", "The login server changed to k2, and the first token with k2 arrived.");
  equal(await s.ask("k1"), "public k1", "Older tokens with k1 are still good.");
});

test("Invented key IDs don't flood the login server", async () => {
  const s = loginServer("k1");
  await s.ask("k1");
  s.time += 20 * MIN;
  for (let i = 0; i < 60; i++) { equal(await s.ask("fake" + i), null, "Nobody has published this key."); s.time += 1000; }
  equal(s.loads, 2, "60 invented keys came in one minute. Number of loads, with the one from the start:");
  s.time += 5 * MIN; s.kids = ["k1", "k2"];
  equal(await s.ask("k2"), "public k2", "The pause is over, and the login server has a real new key.");
});

test("A key that was taken back stops working after the next refresh", async () => {
  const s = loginServer("k1", "k2");
  await s.ask("k1");
  s.time += HOUR + MIN; s.kids = ["k2"];
  equal(await s.ask("k1"), null, "The login server removed k1 an hour ago, perhaps because it was stolen.");
  equal(await s.ask("k2"), "public k2", "k2 is still in the list.");
});

test("Calls at the same moment share one load", async () => {
  const s = loginServer("k1");
  equal(await Promise.all(["k1", "k1", "k1"].map(s.ask)), ["public k1", "public k1", "public k1"], "Three first calls came together.");
  equal(s.loads, 1, "Number of loads for the first three calls:");
  s.time += 20 * MIN; s.kids = ["k1", "k2"];
  equal(await Promise.all(["k2", "k2", "k2"].map(s.ask)), ["public k2", "public k2", "public k2"], "Three tokens with the new key came together.");
  equal(s.loads, 2, "Number of loads after the change of the key:");
});

test("When the login server is down, known keys work for a day", async () => {
  const s = loginServer("k1");
  await s.ask("k1");
  s.down = true; s.time += 2 * HOUR;
  equal([await s.ask("k1"), await s.ask("k1")], ["public k1", "public k1"], "The old list is only 2 hours old.");
  equal(s.loads, 2, "A failed load needs the pause too. Number of loads:");
  s.time += 22 * HOUR;
  equal(await s.ask("k1"), null, "The list is 24 hours old now. Nobody knows if k1 is still good.");
  s.down = false; s.time += 6 * MIN;
  equal(await s.ask("k1"), "public k1", "The login server is back.");
});
```

## Hint 1

The code needs to remember two times: when the last good list came, and when the last load started. The first one decides "too old", the second one decides "too soon".

## Hint 2

A load is needed when the list is older than `refreshMs`, or when the `kid` isn't in it. Build a new `Map` from the new list and replace the old one. If you only add keys, a removed key lives forever.

## Hint 3

Keep the running load in a variable: `if (!running && now() - startedAt >= gapMs) running = load();` and then `await running`. The others find the same promise and wait for it. Inside `load`, use `try` and `catch`. When the load has ended, good or bad, set `running` back to `null`. At the end of `getKey`, look at the age of the list before you return a key.

## Solution

```js
function createKeySet({ loadKeys, now, refreshMs, gapMs, maxAgeMs }) {
  let keys = new Map();       // kid -> key
  let loadedAt = -Infinity;   // when the last good list came
  let startedAt = -Infinity;  // when the last load started, good or bad
  let running = null;         // the load that runs now

  async function load() {
    startedAt = now();
    try {
      const list = await loadKeys();
      keys = new Map(list.map((key) => [key.kid, key])); // replace, so removed keys are gone
      loadedAt = now();
    } catch (error) {
      // keep the old list, its age decides below
    }
  }

  return {
    async getKey(kid) {
      const needed = now() - loadedAt >= refreshMs || !keys.has(kid);
      if (needed) {
        if (!running && now() - startedAt >= gapMs) running = load().finally(() => { running = null; });
        await running; // everybody waits for the same load
      }
      if (now() - loadedAt >= maxAgeMs) return null;
      return keys.get(kid) || null;
    },
  };
}
```

## Why it works

An unknown key ID has two possible reasons: the login server has a new key, or somebody invented it. The code can't know which. So it asks the login server, but only once in five minutes. A real change is repaired by the first token, or five minutes later at most. Invented IDs cost nearly nothing.

Never copy a public key into your settings. Microsoft recommends to keep the keys for 24 hours and to refresh them each hour. In ASP.NET Core, the JWT library does this for you, with its own default times. You only write it when a program checks tokens by hand.

The key is only the start. Then come the signature, the issuer, the audience, the time and the rights.

## Try next

The refresh makes one unlucky request wait each hour. Change the code: if the `kid` is in the list and the list is younger than `maxAgeMs`, answer at once and load in the background. What is the price when a key was stolen?
