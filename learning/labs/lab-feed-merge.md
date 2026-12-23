---
title: A feed from 500 friends without reading everything
kind: js
topic: System design
level: Medium
minutes: 25
read: sd-case-news-feed, sd-interview-tier1
summary: Join many sorted lists and stop as soon as the first page is full.
---

## Story

A photo app shows the 20 newest posts of your friends. Neha wrote the code in her first week: put all posts of all friends into one list, sort it, take 20. It is correct, short and easy to read.

Then Priya opens the app. She follows 500 people, and each of them has hundreds of posts. For 20 posts on her screen, the server reads 100,000 posts and throws almost all of them away. It needs four seconds.

"But each friend's list is sorted already," says Kavita, the architect. "Why do we throw this knowledge away?" Please use it.

## Your task

Repair `buildFeed(lists, size)`. Each list has the posts of one friend, the newest first. A post is `{ id, time, text }`.

1. Return the `size` newest posts of all lists, the newest first. With the same `time`, the higher `id` comes first. The lists follow this rule too.
2. Two friends can share the same post. Then it is in both lists with the same `id`. Show it once, and still fill the page.
3. Read only what you need: about one post for each friend, and one more for each post that you take. The check counts them.
4. Lists can be empty. Don't change the lists.

## Starter

```js
// For sorting: a number below 0 means that a comes before b
function newestFirst(a, b) {
  return b.time - a.time || b.id - a.id;
}

function buildFeed(lists, size) {
  // Work here
  const all = lists.flat();
  return all.sort(newestFirst).slice(0, size);
}
```

## Check

```js
const postsOf = (...pairs) => pairs.map(([id, time]) => ({ id, time, text: "Post " + id }));
const idsOf = (feed) => feed.map((p) => p.id);
// A list that writes down which posts were read
function watched(posts, name, readPosts) {
  return new Proxy(posts, { get(target, key) { if (typeof key === "string" && /^\d+$/.test(key) && Number(key) < target.length) readPosts.add(name + ":" + key); return Reflect.get(target, key); } });
}

test("Shows the newest posts of all friends, the newest first", async () => {
  const lists = [postsOf([9, 900], [4, 400], [1, 100]), postsOf([8, 800], [7, 700]), postsOf([6, 600], [5, 500])];
  equal(idsOf(buildFeed(lists, 5)), [9, 8, 7, 6, 5], "The ids of the feed:");
  equal(idsOf(buildFeed(lists, 20)), [9, 8, 7, 6, 5, 4, 1], "There are only 7 posts. The ids of the feed:");
});

test("Reads only a few posts", async () => {
  const readPosts = new Set();
  const lists = Array.from({ length: 500 }, (_, friend) => watched(
    Array.from({ length: 200 }, (_, i) => ({ id: (200 - i) * 1000 + friend, time: (200 - i) * 1000 + ((friend * 37) % 500), text: "Hello" })), "friend" + friend, readPosts));
  const feed = buildFeed(lists, 20);
  equal(feed.length, 20, "Number of posts in the feed:");
  equal(feed.map((p) => p.time), Array.from({ length: 20 }, (_, i) => 200499 - i), "The times of the feed:");
  ok(readPosts.size <= 1100, `${readPosts.size} posts were read for a page of 20. With 500 friends, about 520 are enough.`);
});

test("One busy friend can fill the page", async () => {
  const busy = postsOf([30, 3000], [29, 2900], [28, 2800], [27, 2700]);
  equal(idsOf(buildFeed([postsOf([2, 200]), busy, postsOf([3, 300])], 4)), [30, 29, 28, 27], "The four newest posts are all from one friend.");
});

test("Shows a shared post once, and still fills the page", async () => {
  const lists = [postsOf([9, 900], [5, 500], [2, 200]), postsOf([9, 900], [5, 500], [1, 100]), postsOf([9, 900], [3, 300])];
  equal(idsOf(buildFeed(lists, 4)), [9, 5, 3, 2], "The posts 9 and 5 are in several lists. The page has 4 places.");
});

test("Uses the id when the times are equal", async () => {
  const lists = [postsOf([4, 500], [1, 500]), postsOf([3, 500]), postsOf([5, 500], [2, 500])];
  equal(idsOf(buildFeed(lists, 5)), [5, 4, 3, 2, 1], "All five posts came at the same time.");
});

test("Works with empty lists, and doesn't change the lists", async () => {
  equal(buildFeed([], 20), [], "No friends:");
  equal(buildFeed([[], []], 20), [], "Two friends without posts:");
  const lists = [[], postsOf([2, 200], [1, 100])];
  equal(idsOf(buildFeed(lists, 1)), [2], "One friend with posts, a page of 1:");
  equal(lists.map((list) => list.length), [0, 2], "The lists must stay as they were. Their lengths:");
});
```

## Hint 1

Think of 500 piles of letters on a table. In each pile, the newest letter is on top. Where can the newest letter of all be? How many letters do you have to look at?

## Hint 2

Keep one position for each list, all starting at 0. In each round, compare only the posts at these positions. Take the newest one, and move only this list one step forward.

## Hint 3

`const position = lists.map(() => 0);`. In a loop, go through all lists and remember the list with the best `lists[i][position[i]]`; skip lists that are at their end. If no list has a post left, stop. A shared post comes directly after its twin, so compare its `id` with the last post of the feed before you add it.

## Solution

```js
function newestFirst(a, b) {
  return b.time - a.time || b.id - a.id;
}

function buildFeed(lists, size) {
  const feed = [];
  const tops = lists.map((list) => list[0]);   // the newest unused post of each list
  const position = lists.map(() => 0);

  while (feed.length < size) {
    let best = -1; // which list has the newest post on top?
    for (let i = 0; i < tops.length; i++) {
      if (tops[i] && (best === -1 || newestFirst(tops[i], tops[best]) < 0)) best = i;
    }
    if (best === -1) break; // all lists are at their end

    const post = tops[best];
    position[best]++;
    tops[best] = lists[best][position[best]];

    // The same post from another friend comes directly after the first one
    if (feed.at(-1)?.id !== post.id) feed.push(post);
  }
  return feed;
}
```

## Why it works

The newest post of all must be on top of one of the lists. After you take it, only one list has a new top. So 20 posts need about 520 reads, not 100,000, and it doesn't matter how long the friends' lists are.

This is a k-way merge. We still compare 500 tops in each round. A heap, a tree that always knows its best element, makes this faster. In .NET it is `PriorityQueue`. Databases use the same idea when they merge sorted files.

It is also the honest way to see the limit: every opening of the app asks 500 lists. That's why big apps write new posts into a ready list for each reader, and merge only the few very famous people at reading time.

## Try next

Make page two. Which small piece of information must the app send, so that the server doesn't merge from the beginning again?
