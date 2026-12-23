---
title: The cache that forgot the best customers
kind: js
topic: System design
level: Easy
minutes: 20
read: sd-caching, sa-m11
summary: Repair a small cache so that it removes the entry that nobody used for the longest time.
---

## Story

A music app keeps the 1,000 most needed songs in memory. That should be fast, because a few hit songs get most of the plays. But the numbers are bad: even the most popular song of the year disappears from the cache every few minutes and must be read from the disk again.

Anjali found the reason. When the cache is full, it removes the **oldest** song. The hit song came in first, so it goes out first, although people play it every second. She wants an LRU cache. LRU means "least recently used": remove the entry that nobody used for the longest time.

## Your task

Repair the class `LruCache(max)`.

1. `get(key)` returns the value, or `undefined` when the key isn't there. A `get` counts as a use.
2. `set(key, value)` saves the value. This is a use too. If the key is already there, only its value changes and nothing else goes away.
3. When there are more than `max` entries, remove the one that wasn't used for the longest time.
4. Values such as `0` and `""` are real values and must come back.

## Starter

```js
class LruCache {
  constructor(max) {
    this.max = max;
    // A JavaScript Map remembers the order in which keys were added.
    // The first key is the one that was added first.
    this.map = new Map();
  }

  get(key) {
    const value = this.map.get(key);
    if (!value) return undefined;   // FAULT: what happens with the value 0?
    // FAULT: this song was used now, but the cache doesn't notice
    return value;
  }

  set(key, value) {
    // FAULT: removes a song even when the key is already there
    if (this.map.size >= this.max) {
      const firstKey = this.map.keys().next().value;
      this.map.delete(firstKey);
    }
    this.map.set(key, value);
  }
}
```

## Check

```js
// A cache with the songs a, b and c (a came first). It is full.
function fullCache() {
  const cache = new LruCache(3);
  cache.set("a", 1); cache.set("b", 2); cache.set("c", 3);
  return cache;
}

test("Remembers values and says undefined for unknown keys", async () => {
  const cache = fullCache();
  equal([cache.get("a"), cache.get("b"), cache.get("c")], [1, 2, 3], "Three songs fit into this cache.");
  equal(cache.get("x"), undefined, "This key was never saved.");
});

test("Removes the entry that nobody used for the longest time", async () => {
  const cache = fullCache();
  cache.get("a");
  cache.set("d", 4);
  equal(cache.get("a"), 1, "Song a was played a moment ago, so it must stay.");
  equal(cache.get("b"), undefined, "Song b wasn't used for the longest time, so it must go.");
  equal([cache.get("c"), cache.get("d")], [3, 4], "Songs c and d must stay.");
});

test("Changing a value removes nothing and counts as a use", async () => {
  const cache = fullCache();
  cache.set("a", 100);
  equal([cache.get("b"), cache.get("c"), cache.get("a")], [2, 3, 100], "Only the value of a must change.");
  const other = fullCache();
  other.set("a", 100);
  other.set("d", 4);
  equal(other.get("a"), 100, "Song a was changed a moment ago, so it must stay.");
  equal(other.get("b"), undefined, "Song b wasn't used for the longest time, so it must go.");
});

test("Keeps values such as 0 and empty text", async () => {
  const cache = new LruCache(2);
  cache.set("plays", 0); cache.set("comment", "");
  equal(cache.get("plays"), 0, "0 plays is a real value.");
  equal(cache.get("comment"), "", "An empty text is a real value.");
  cache.get("plays");
  cache.set("new", 1);
  equal([cache.get("plays"), cache.get("comment")], [0, undefined], "Reading the value 0 is a use too.");
});

test("Keeps a hit song during 1,000 other songs", async () => {
  const cache = new LruCache(10);
  cache.set("hit", "the hit song");
  for (let i = 0; i < 1000; i++) {
    cache.set("song" + i, i);
    ok(cache.get("hit") !== undefined, `The hit song was lost after ${i + 1} other songs, although it is played all the time.`);
  }
  equal(cache.get("song500"), undefined, "An old song must be gone, or the cache grows for ever.");
});
```

## Hint 1

You don't need a clock. The `Map` already has an order. The first key can always be "used the longest time ago", if you keep the order right.

## Hint 2

To move a key to the end of a `Map`, delete it and add it again. Do this in `get`. In `set`, delete the key first, then add it. Use `this.map.has(key)` to see if a key is there.

## Hint 3

In `set`: `this.map.delete(key); this.map.set(key, value);`. Only then look at the size. If `this.map.size > this.max`, delete the first key.

## Solution

```js
class LruCache {
  constructor(max) {
    this.max = max;
    this.map = new Map(); // first key = not used for the longest time
  }

  get(key) {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key);
    // Move the key to the end: it was used now
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  set(key, value) {
    this.map.delete(key); // does nothing when the key isn't there
    this.map.set(key, value);
    if (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      this.map.delete(oldest);
    }
  }
}
```

## Why it works

People use the same things again and again. So "used a moment ago" is a good sign that somebody needs it soon. The `Map` keeps the order for us, and each step is fast, also with a million entries. In C#, the usual way is a `Dictionary` together with a `LinkedList`.

You will rarely write this in real work. Redis can remove entries by LRU when its memory is full (look at `maxmemory-policy`). `IMemoryCache` in .NET can have a size limit and removes entries by priority and last use.

LRU has one weak point. A report that reads every song once fills the cache with songs that nobody needs again. Some caches also count how often a key is used.

## Try next

Run a loop that reads 2,000 different songs once, and then ask for the hit song. Watch it disappear. How could you protect songs that were used more than once?
