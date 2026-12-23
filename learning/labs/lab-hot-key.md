---
title: One famous T-shirt and one busy partition
kind: js
topic: System design
level: Hard
minutes: 30
read: sd-replication-sharding, db-cosmos-partitioning
summary: Split one busy counter into parts, add them up when you read, and lose no old like.
---

## Story

Varun, a film star, wears a green T-shirt in a video. One minute later, thousands of people press "like" on this product. The database has 20 partitions, separate places for the data. But the likes of one product have one key, so they all go to one partition. This one refuses the writes. The other 19 do nothing.

"Buy more partitions?" asks Rohan. Nisha, the data engineer, shakes her head. "One key always lives in one partition. We must split the key."

Only a few products are famous, and only for some days. So the number of parts goes up and down.

## Your task

Repair `createLikes({ store, partsOf, maxParts, pick })`.

- `partsOf(id)` says how many parts this product needs now: 1 for most, up to `maxParts` for a famous one. It changes during the day.
- `pick(n)` gives a random whole number from 0 to n - 1.

1. `like(id)` adds 1, and `unlike(id)` adds -1. Spread these writes over `partsOf(id)` different keys.
2. `count(id)` returns the sum. It must be right at every time, also after `partsOf` went up or down.
3. Before your change, the likes were stored under the key `id`. They must still count.
4. Two products never share a key. Product ids have only letters, numbers and `-`.

## Starter

```js
// store.add(key, amount)  adds to a number. A new key starts at 0.
//                         It throws an error when one key gets too many writes in one second.
// store.getMany(keys)     gives a list of numbers, and undefined for a key that doesn't exist

function createLikes({ store, partsOf, maxParts, pick }) {
  return {
    async like(id) {
      // Work here: which key gets this like?
      await store.add(id, 1);
    },

    async unlike(id) {
      await store.add(id, -1);
    },

    async count(id) {
      const [likes] = await store.getMany([id]);
      return likes || 0;
    },
  };
}
```

## Check

```js
// A store that allows only some writes for each key in one second
function makeLikes({ parts = {}, maxWrites = 100000, old = {} } = {}) {
  const numbers = new Map(Object.entries(old)), writes = new Map();
  let turn = 0;
  const store = {
    add: async (key, amount) => {
      writes.set(key, (writes.get(key) || 0) + 1);
      if (writes.get(key) > maxWrites) throw new Error(`The key "${key}" gets too many writes in one second.`);
      numbers.set(key, (numbers.get(key) || 0) + amount);
    },
    getMany: async (keys) => keys.map((key) => numbers.get(key)),
  };
  // Not really random, so that each run is the same, but well mixed
  const pick = (n) => ((turn = (turn * 1103515245 + 12345) % 2147483648) >>> 8) % n;
  const likes = createLikes({ store, pick, maxParts: 16, partsOf: (id) => parts[id] || 1 });
  const many = async (id, n, what = "like") => { for (let i = 0; i < n; i++) await likes[what](id); };
  return { likes, many, parts, writes };
}

test("Counts likes and unlikes of a normal product", async () => {
  const { likes, many, writes } = makeLikes();
  equal(await likes.count("cup"), 0, "Nobody liked this product yet:");
  await many("cup", 3); await likes.unlike("cup");
  equal(await likes.count("cup"), 2, "Three likes and one unlike:");
  equal(writes.size, 1, "partsOf says 1 for this product. Number of different keys with new writes:");
});

test("A famous product gets 1,000 likes in one second", async () => {
  const { likes, many, writes } = makeLikes({ parts: { "green-shirt": 16 }, maxWrites: 130 });
  await many("green-shirt", 1000);
  equal(await likes.count("green-shirt"), 1000, "The count of the green T-shirt:");
  ok(writes.size <= 17, `A product with 16 parts used ${writes.size} different keys.`);
});

test("The old likes still count", async () => {
  const { likes, many } = makeLikes({ parts: { "green-shirt": 16 }, old: { "green-shirt": 5000, cup: 7 } });
  equal(await likes.count("green-shirt"), 5000, "5,000 likes are from the time before your change:");
  await many("green-shirt", 40); await many("cup", 2);
  equal(await likes.count("green-shirt"), 5040, "40 new likes on top of the old 5,000:");
  equal(await likes.count("cup"), 9, "2 new likes on top of the old 7, for a normal product:");
});

test("Loses nothing when a product becomes famous, and then calm again", async () => {
  const { likes, many, parts } = makeLikes();
  await many("green-shirt", 50);
  parts["green-shirt"] = 16;
  equal(await likes.count("green-shirt"), 50, "Now the product has 16 parts. Nobody pressed 'like' in the meantime:");
  await many("green-shirt", 200);
  equal(await likes.count("green-shirt"), 250, "200 more likes with 16 parts:");
  parts["green-shirt"] = 1;
  equal(await likes.count("green-shirt"), 250, "The product is calm again and has 1 part:");
  await many("green-shirt", 10);
  equal(await likes.count("green-shirt"), 260, "10 more likes with 1 part:");
});

test("An unlike counts, also when it goes to another part", async () => {
  const { likes, many, parts } = makeLikes({ parts: { "green-shirt": 16 } });
  await many("green-shirt", 100); await many("green-shirt", 90, "unlike");
  equal(await likes.count("green-shirt"), 10, "100 likes and 90 unlikes:");
  parts["green-shirt"] = 4;
  await many("green-shirt", 10, "unlike");
  equal(await likes.count("green-shirt"), 0, "All likes were taken back:");
});

test("Products with similar names don't mix", async () => {
  const names = ["shirt", "shirt-1", "shirt-11", "shirt-1-1", "shirt1"];
  const { likes, many } = makeLikes({ parts: Object.fromEntries(names.map((name) => [name, 16])) });
  for (const [i, name] of names.entries()) await many(name, (i + 1) * 20);
  const counts = [];
  for (const name of names) counts.push(await likes.count(name));
  equal(counts, [20, 40, 60, 80, 100], `The counts of ${names.join(", ")}:`);
});
```

## Hint 1

Write to a key that has a second piece: the product and the number of a part. `pick(partsOf(id))` chooses the part. Which sign can stand between the two pieces, so that no product id looks like it?

## Hint 2

For reading, make a list of all keys and add up the answers. A part that nobody wrote yet gives `undefined`, and `5 + undefined` isn't a number. The old key `id` is one more place where likes live.

## Hint 3

The trap is the number of parts for reading. When `partsOf` goes from 16 to 1, the likes in the parts 1 to 15 are still there. So write with `partsOf(id)`, but read with `maxParts`: `Array.from({ length: maxParts }, (_, part) => keyOf(id, part))`, and add the old key `id`.

## Solution

```js
function createLikes({ store, partsOf, maxParts, pick }) {
  // Product ids have no "#", so two products can't get the same key
  const keyOf = (id, part) => `${id}#${part}`;

  const add = (id, amount) => store.add(keyOf(id, pick(partsOf(id))), amount);

  return {
    like: (id) => add(id, 1),
    unlike: (id) => add(id, -1),

    async count(id) {
      // Write with the number of today, read with the biggest number that ever was
      const parts = Array.from({ length: maxParts }, (_, part) => keyOf(id, part));
      const numbers = await store.getMany([id, ...parts]); // the plain id holds the old likes
      return numbers.reduce((sum, n) => sum + (n || 0), 0);
    },
  };
}
```

## Why it works

A partition is chosen by the key, so one key can never use two partitions. With 16 keys, the writes can go to up to 16 places, and each one gets about a sixteenth of the work.

The parts have no meaning alone. One can even be below zero, when a like went to part 3 and its unlike to part 9. Only the sum is true.

The trick has a price: one read becomes 17 reads. So use it for things that are written often and read less. For a product page, keep the sum in a cache for some seconds. Nobody sees if a like is five seconds late.

Never do this with stock. "Is one left?" needs one true number, not 16 parts.

## Try next

Most products never had more than one part, but we read 17 keys for all of them. How could you know which products were ever split? Watch what happens if this note is written too late.
