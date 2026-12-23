---
title: Say "surely not there" without the database
kind: js
topic: System design
level: Hard
minutes: 30
read: sd-caching, sd-interview-tier2
summary: Repair a Bloom filter, a small table of bits that keeps useless questions away from the database.
---

## Story

A shop gets thousands of requests each second for products that don't exist. Old links, wrong numbers, bots. The cache can't help, because it only knows products that exist. So each request goes to the database, only to hear "no".

Rahul adds a Bloom filter: a small table of bits in memory. It gives two answers: "surely not there" or "maybe there". A wrong "maybe" costs one database call. A wrong "surely not" hides a product.

After one day, support has 300 complaints: products in the shop are "not found". And every tenth wrong number still reaches the database. Please find out why.

## Your task

`hash(text)` is ready and gives a number from 0 to 4294967295.

1. Repair `add(key)`. It must never damage the bits of other keys.
2. Use `this.hashes` different places for each key, not one. `mayHave(key)` says `true` only when all of them are set. Keep all knowledge in `this.bytes`, because other servers get a copy of it.
3. Repair `create(product)` in `Catalog`. A saved product must never look like "surely not there", not even for a millisecond.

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

class BloomFilter {
  constructor({ bits, hashes }) {
    this.bits = bits;       // how many bits the table has
    this.hashes = hashes;   // how many places each key has
    this.bytes = new Uint8Array(Math.ceil(bits / 8));   // 8 bits in each byte
  }

  add(key) {
    const place = hash(key) % this.bits;
    // place >> 3 is the number of the byte, place & 7 is the bit inside this byte
    this.bytes[place >> 3] = 1 << (place & 7);
  }

  mayHave(key) {
    const place = hash(key) % this.bits;
    return (this.bytes[place >> 3] & (1 << (place & 7))) !== 0;
  }
}

class Catalog {
  constructor({ filter, db }) {
    this.filter = filter;   // every night it is filled with all product ids
    this.db = db;
  }

  async find(id) {
    if (!this.filter.mayHave(id)) return null;   // surely not there, no database call
    return this.db.find(id);
  }

  async create(product) {
    // Work here too
    await this.db.save(product);
  }
}
```

## Check

```js
const manyIds = (word, n) => Array.from({ length: n }, (_, i) => `${word}-${i}`);
const filledFilter = (ids, bits = 100000, hashes = 7) => { const filter = new BloomFilter({ bits, hashes }); ids.forEach((id) => filter.add(id)); return filter; };
function makeDb(products = []) {
  const rows = new Map(products.map((p) => [p.id, p]));
  const db = { calls: 0, rows, find: async (id) => { db.calls++; return rows.get(id) || null; }, save: async (p) => { rows.set(p.id, p); await wait(2); } };
  return db;
}

test("Never says 'surely not there' for a product that exists", async () => {
  const ids = manyIds("product", 10000), filter = filledFilter(ids);
  equal(ids.filter((id) => !filter.mayHave(id)).length, 0, "10,000 products were added. Number of products that are now 'surely not there':");
});

test("A new filter knows nothing", async () => {
  const filter = filledFilter([]);
  equal(manyIds("product", 1000).filter((id) => filter.mayHave(id)).length, 0, "Nothing was added. Number of 'maybe there' for 1,000 ids:");
});

test("Stops almost all wrong numbers", async () => {
  const filter = filledFilter(manyIds("product", 10000));
  const maybe = manyIds("wrong", 10000).filter((id) => filter.mayHave(id)).length / 100;
  ok(maybe < 2, `${maybe}% of the wrong numbers got the answer 'maybe there'. It must be less than 2% with 10 bits for each product.`);
});

test("All knowledge is in the bytes, so another server can use a copy", async () => {
  const ids = manyIds("product", 500), filter = filledFilter(ids, 8000, 5);
  equal(filter.bytes.length, 1000, "8,000 bits are 1,000 bytes. Length of bytes:");
  const copy = new BloomFilter({ bits: 8000, hashes: 5 });
  copy.bytes.set(filter.bytes);
  equal(ids.filter((id) => !copy.mayHave(id)).length, 0, "Another server got a copy of the bytes. Products that it doesn't know:");
  ok(manyIds("wrong", 500).filter((id) => copy.mayHave(id)).length < 100, "The copy says 'maybe there' too often.");
});

test("Wrong numbers don't reach the database", async () => {
  const products = manyIds("product", 1000).map((id) => ({ id })), db = makeDb(products);
  const catalog = new Catalog({ filter: filledFilter(products.map((p) => p.id), 10000, 7), db });
  equal(await catalog.find("product-7"), { id: "product-7" }, "This product exists:");
  db.calls = 0;
  for (const id of manyIds("wrong", 1000)) equal(await catalog.find(id), null, "This product doesn't exist:");
  ok(db.calls < 30, `1,000 questions for wrong numbers made ${db.calls} database calls. It must be less than 30.`);
});

test("A new product is found at once, also while the save is still ending", async () => {
  const db = makeDb(), catalog = new Catalog({ filter: filledFilter([]), db });
  const saving = catalog.create({ id: "new-1", name: "Blue cup" });
  let early = null;
  for (let i = 0; i < 100 && !db.rows.has("new-1"); i++) await null;
  if (db.rows.has("new-1")) early = await catalog.find("new-1");
  await saving;
  equal(await catalog.find("new-1"), { id: "new-1", name: "Blue cup" }, "After create, find must give the product.");
  equal(early, { id: "new-1", name: "Blue cup" }, "The row was in the database already, but create wasn't ready yet. In this moment find gave:");
});

test("Tells the caller when the save fails", async () => {
  const db = makeDb(); db.save = async () => { throw new Error("Database is down"); };
  const catalog = new Catalog({ filter: filledFilter([]), db });
  const answer = await catalog.create({ id: "new-1" }).then(() => "no error", (error) => error.message);
  equal(answer, "Database is down", "The product wasn't saved, so create must throw this error.");
});
```

## Hint 1

One byte holds 8 bits, for 8 different places. Two products can share a byte. Print `this.bytes[0]` before and after `add` for a very small filter. What happens to the bits that were set before?

## Hint 2

`=` writes a new byte. `|=` adds one bit and keeps the others. For more places, make different texts from one key: `hash(key + "#0")`, `hash(key + "#1")` and so on. A helper `places(key)` that returns a list is useful for both methods.

## Hint 3

`mayHave` is then `this.places(key).every((place) => ...)`, because one missing bit proves that the key was never added. In `create`, think about the two orders. Between the two steps, one order gives a wrong "maybe", the other gives a wrong "surely not". Which one is harmless?

## Solution

```js
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

class BloomFilter {
  constructor({ bits, hashes }) {
    this.bits = bits;
    this.hashes = hashes;
    this.bytes = new Uint8Array(Math.ceil(bits / 8));
  }

  places(key) {
    return Array.from({ length: this.hashes }, (_, i) => hash(`${key}#${i}`) % this.bits);
  }

  add(key) {
    // |= sets one bit and keeps the 7 others
    for (const place of this.places(key)) this.bytes[place >> 3] |= 1 << (place & 7);
  }

  mayHave(key) {
    // One empty place proves that this key was never added
    return this.places(key).every((place) => (this.bytes[place >> 3] & (1 << (place & 7))) !== 0);
  }
}

class Catalog {
  constructor({ filter, db }) {
    this.filter = filter;
    this.db = db;
  }

  async find(id) {
    if (!this.filter.mayHave(id)) return null;
    return this.db.find(id);
  }

  async create(product) {
    // First the filter. If the save fails, we only have one wrong "maybe".
    this.filter.add(product.id);
    await this.db.save(product);
  }
}
```

## Why it works

A bit is only ever set, never cleared. So an empty place is a proof: nobody added this key. A set bit is no proof, because another key can use the same place. With seven places, all seven must be set by chance, and that is rare: about 1% with 10 bits for each key.

This also decides the order in `create`. A wrong "maybe" costs one call. A wrong "surely not" costs a sale.

You can't remove a key, because its bits may belong to others too. A deleted product stays "maybe" until you build a new filter.

Databases such as Cassandra use Bloom filters to skip files on disk. Redis offers them too. With several servers, each one must hear about new products.

## Try next

Add 50,000 products to a filter with 100,000 bits. Watch the share of wrong "maybe" answers. How would you notice in a real system that the filter is too full?
