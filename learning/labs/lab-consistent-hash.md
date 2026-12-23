---
title: One new server, and the cache was empty
kind: js
topic: System design
level: Hard
minutes: 30
read: sd-replication-sharding, sd-load-balancing
summary: Build a hash ring, so that a new server takes only a few keys and the others stay.
---

## Story

A video app keeps user profiles on four cache servers. A small rule finds the right server: the hash of the user id, modulo the number of servers. Before a big show, Manoj added a fifth server to help. In the same second, almost every profile was on the wrong server. The caches looked empty, all requests went to the database, and the database stopped too.

The help made it worse, because modulo 5 gives a different answer from modulo 4 for most users. Manoj needs a rule where a new server takes only its own part. This is called consistent hashing.

## Your task

Repair the class `HashRing(servers)`. `serverFor(key)` returns the name of one server.

1. The same key always gives the same server. `hash(text)` is ready and gives a number from 0 to 4294967295.
2. With 4 servers, each one gets between 15% and 35% of the keys.
3. When a fifth server comes, fewer than 30% of the keys move, and they move only to the new server.
4. When a server goes away, only its own keys move.

## Starter

```js
// Ready to use: turns a text into a number from 0 to 4294967295. Don't change it.
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

class HashRing {
  constructor(servers) {
    this.servers = servers;
    this.points = [];   // for the ring: a list of { place, server }, sorted by place
    // TODO: put each server on the ring, at many places
  }

  serverFor(key) {
    // FAULT: with one more server, almost every key gets a new answer
    return this.servers[hash(key) % this.servers.length];
    // TODO: start at hash(key) and take the next point on the ring
  }
}
```

## Check

```js
const userKeys = Array.from({ length: 5000 }, (_, i) => "user-" + i);
const placeAll = (servers) => { const ring = new HashRing(servers); return userKeys.map((key) => ring.serverFor(key)); };
const four = ["cache-A", "cache-B", "cache-C", "cache-D"];
const percent = (n) => Math.round((n / userKeys.length) * 100);

test("The same key always gives the same server", async () => {
  const one = placeAll(four), two = placeAll(four);
  ok(one.every((server) => four.includes(server)), "serverFor must return one of the four names.");
  equal(one, two, "Two rings with the same servers must give the same answers.");
});

test("Each of the 4 servers gets a fair part", async () => {
  const places = placeAll(four);
  for (const server of four) {
    const part = percent(places.filter((s) => s === server).length);
    ok(part >= 15 && part <= 35, `${server} gets ${part}% of the keys. It must be between 15% and 35%.`);
  }
});

test("A new server moves only a few keys", async () => {
  const before = placeAll(four), after = placeAll([...four, "cache-E"]);
  const moved = percent(before.filter((s, i) => s !== after[i]).length);
  ok(moved < 30, `${moved}% of the keys moved. All of them are missing in the cache now.`);
  ok(moved > 5, `Only ${moved}% of the keys moved. The new server has almost no work.`);
});

test("Keys move only to the new server", async () => {
  const before = placeAll(four), after = placeAll([...four, "cache-E"]);
  const wrong = before.filter((s, i) => s !== after[i] && after[i] !== "cache-E").length;
  equal(wrong, 0, "Some keys moved between two old servers. That helps nobody. Number of these keys:");
});

test("When a server goes away, only its keys move", async () => {
  const before = placeAll(four), after = placeAll(["cache-A", "cache-C", "cache-D"]);
  ok(!after.includes("cache-B"), "cache-B is gone, but some keys still go there.");
  const wrong = before.filter((s, i) => s !== "cache-B" && s !== after[i]).length;
  equal(wrong, 0, "Keys of healthy servers moved too. Number of these keys:");
  const taken = new Set(after.filter((s, i) => before[i] === "cache-B"));
  equal(taken.size, 3, "The three other servers must share the work of cache-B. Number of servers that got some of it:");
});
```

## Hint 1

Think of a clock face with numbers from 0 to 4294967295. Each server stands at some places on it. A key also has a place: `hash(key)`. Walk forward from there. The first server that you meet is the right one.

## Hint 2

With one place for each server, the parts are very different in size. Give each server 200 places: `hash("cache-A#0")`, `hash("cache-A#1")` and so on. Sort all points by place with `this.points.sort((a, b) => a.place - b.place)`.

## Hint 3

In `serverFor`: `const point = this.points.find((p) => p.place >= hash(key));`. At the end of the clock there may be no such point. Then start again at the beginning: `this.points[0]`. Work out `hash(key)` only once, before `find`.

## Solution

```js
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

class HashRing {
  constructor(servers) {
    this.points = [];
    for (const server of servers) {
      // Many places for each server make the parts almost equal
      for (let i = 0; i < 200; i++) {
        this.points.push({ place: hash(`${server}#${i}`), server });
      }
    }
    this.points.sort((a, b) => a.place - b.place);
  }

  serverFor(key) {
    const place = hash(key);
    // The next point on the ring; after the last one, start at the beginning
    const point = this.points.find((p) => p.place >= place) || this.points[0];
    return point.server;
  }
}
```

## Why it works

The place of a server depends only on its own name, not on the number of servers. A new server puts its points between the old ones. Only the keys just before these points change. All other keys meet the same server as before. With five servers, the new one should get about one fifth of the keys.

The many points (often called virtual nodes) have a second use. When a server dies, its keys go to all the others, not to only one.

Cassandra uses this idea to divide data. Redis Cluster uses a fixed number of slots instead, which is a similar idea. For speed, a real ring uses a binary search, not `find`.

## Try next

Change 200 points to 1, then 10, then 1,000. Watch the share of each server and the time of the run. Where would you stop?
