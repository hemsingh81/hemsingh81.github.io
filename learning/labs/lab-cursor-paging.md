---
title: Page two shows the same posts again
kind: js
topic: System design
level: Medium
minutes: 25
read: sd-case-news-feed, sc-s3-c1
summary: Replace page numbers with a cursor, so that new posts don't repeat or hide old ones.
---

## Story

Pooja builds the feed of a cooking app. The user scrolls down, and the app loads the next page. In her tests all is good. But real users complain: "I see the same soup recipe two times!" Others say that a recipe is missing.

The reason is time. While a user reads page one, other people add new recipes at the top. Every post moves down by one place. So the last post of page one is now the first post of page two. When a post is deleted, all move up, and one is never shown. "Skip 3 posts" is a bad bookmark, because the list moves.

## Your task

Repair `getPage(posts, { cursor, size })`. It returns `{ items, next }`.

1. `items` has up to `size` posts, the newest first. `newestFirst` is ready for the sorting.
2. `next` is the cursor for the following page. You choose what is inside it. It is `null` when no more posts follow.
3. The first call has the cursor `null`. Every other call gets the `next` of the page before.
4. New posts, deleted posts and posts with the same time must not repeat or hide other posts.

## Starter

```js
// A post looks like this: { id: 17, time: 1040, title: "Tomato soup" }

// For sorting: a number below 0 means that a comes before b.
// Two posts can have the same time. Then the higher id comes first.
function newestFirst(a, b) {
  return b.time - a.time || b.id - a.id;
}

function getPage(posts, { cursor, size }) {
  const sorted = [...posts].sort(newestFirst);

  // FAULT: the cursor is a number of posts to skip. It is wrong when the list changes.
  const start = cursor || 0;
  const items = sorted.slice(start, start + size);
  const end = start + size;

  return { items, next: end < sorted.length ? end : null };
}
```

## Check

```js
const makePosts = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, time: 1000 + i * 10, title: "Recipe " + (i + 1) }));
// Reads all pages. between(posts, pageNumber) can change the posts after each page.
function readAll(posts, size, between = () => {}) {
  const ids = [], sizes = [];
  let cursor = null;
  for (let page = 1; page <= 30; page++) {
    const result = getPage(posts, { cursor, size });
    ids.push(...result.items.map((p) => p.id)); sizes.push(result.items.length);
    if (result.next === null || result.next === undefined) return { ids, sizes };
    cursor = result.next;
    between(posts, page);
  }
  throw new Error("After 30 pages there is still a next page. The reading never ends.");
}

test("Shows every post once, the newest first", async () => {
  const { ids, sizes } = readAll(makePosts(8), 3);
  equal(ids, [8, 7, 6, 5, 4, 3, 2, 1], "The posts are wrong.");
  equal(sizes, [3, 3, 2], "The sizes of the pages are wrong.");
});

test("Has no empty page at the end", async () => {
  equal(readAll(makePosts(6), 3).sizes, [3, 3], "6 posts fill exactly 2 pages.");
  equal(getPage([], { cursor: null, size: 3 }), { items: [], next: null }, "A feed without posts has one empty page.");
});

test("Repeats nothing when new posts arrive", async () => {
  const { ids } = readAll(makePosts(8), 3, (posts, page) => posts.push({ id: 100 + page, time: 5000 + page, title: "New recipe" }));
  equal(ids, [8, 7, 6, 5, 4, 3, 2, 1], "New recipes came in while the user was reading.");
});

test("Hides nothing when a post is deleted", async () => {
  const remove = (id) => (posts, page) => { if (page === 1) posts.splice(posts.findIndex((p) => p.id === id), 1); };
  equal(readAll(makePosts(8), 3, remove(8)).ids, [8, 7, 6, 5, 4, 3, 2, 1], "Post 8 was deleted after page one, but all others must be there.");
  equal(readAll(makePosts(8), 3, remove(6)).ids, [8, 7, 6, 5, 4, 3, 2, 1], "Post 6, the last one of page one, was deleted. The next page must still work.");
});

test("Loses nothing when posts have the same time", async () => {
  const posts = makePosts(7).map((p) => ({ ...p, time: p.id <= 5 ? 1000 : 2000 }));
  equal(readAll(posts, 3).ids, [7, 6, 5, 4, 3, 2, 1], "Five recipes were added in the same moment.");
});
```

## Hint 1

A good bookmark doesn't say "the third post". It says "after this post". What do you need to know about the last post that the user has seen?

## Hint 2

Put the `time` and the `id` of the last item into the cursor. The time alone isn't enough, because two posts can have the same time. Then keep only the posts that come after the cursor.

## Hint 3

`newestFirst(cursor, post) < 0` is true when the post comes after the cursor. So use `sorted.filter(...)` with it when there is a cursor. Then take `slice(0, size)`. There is a next page when more than `size` posts were left.

## Solution

```js
function newestFirst(a, b) {
  return b.time - a.time || b.id - a.id;
}

function getPage(posts, { cursor, size }) {
  const sorted = [...posts].sort(newestFirst);

  // Only the posts that come after the last one the user has seen
  const left = cursor ? sorted.filter((post) => newestFirst(cursor, post) < 0) : sorted;
  const items = left.slice(0, size);

  const last = items[items.length - 1];
  const next = left.length > size ? { time: last.time, id: last.id } : null;
  return { items, next };
}
```

## Why it works

The cursor holds values, not a position. New posts at the top don't change "everything older than this post". The deleted post is no problem either, because we compare and don't search for it.

In SQL it looks like this: `WHERE (time, id) < (@time, @id) ORDER BY time DESC, id DESC LIMIT 3`. With an index on both columns it is also fast. `OFFSET 100000` must read and throw away 100,000 rows, but the cursor starts at the right place.

An API usually sends the cursor as one short text, so that clients don't build their own. The price: a user can't jump to page 57. For a feed nobody needs that.

## Try next

Ask for one more post than you need (`size + 1`) and use it only to know if a next page exists. Watch how this saves a second query for the count in a real database.
