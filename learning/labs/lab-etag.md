---
title: Don't send a page that the phone already has
kind: js
topic: Architecture
level: Medium
minutes: 25
read: arch-gateway-bff, db-concurrency
summary: Use one small tag to answer "nothing changed" and to refuse a save on top of a newer page.
---

## Story

A hospital has a web page with its emergency plan. Each phone of the staff asks for it once a minute. The page is big and changes twice a week. So the server sends the same page again and again, and the mobile network in the old building is slow.

Pooja added an ETag, a short tag that stands for one version of the page. But the server never looks at it when it comes back. And last week, two people saved within the same second. Both versions got the same tag, and one change was lost without a message. Please finish her work.

## Your task

Repair `createPages(now)`. `handle(request)` returns `{ status, headers, text }`. Header names have small letters.

1. Every `200` answer has `headers.etag`, a text inside double quotes, such as `"17"`. Each saved change gives the page a new ETag, also two changes in the same millisecond.
2. `GET` with `if-none-match` equal to the current ETag: answer `304` with the same `etag` and without `text`. The phone keeps its copy.
3. `PUT` with `if-match` equal to the current ETag: save the text, answer `200` with the new ETag. With an old ETag: answer `412` and save nothing.
4. `PUT` without `if-match`: answer `428` and save nothing.

## Starter

```js
// A request looks like this:
// { method: "GET", id: "plan", headers: { "if-none-match": '"17"' } }
// { method: "PUT", id: "plan", headers: { "if-match": '"17"' }, text: "New text" }

function createPages(now) {
  const pages = new Map();   // id -> { text, etag }

  function save(id, text) {
    // Work here: is this tag different for each version?
    const etag = `"${Math.floor(now() / 1000)}"`;
    pages.set(id, { text, etag });
  }

  function handle({ method, id, headers = {}, text }) {
    const page = pages.get(id);
    if (!page) return { status: 404, headers: {} };

    if (method === "PUT") {
      // Work here: may this person save?
      save(id, text);
      return { status: 200, headers: { etag: pages.get(id).etag } };
    }

    // Work here: must we send the whole page?
    return { status: 200, headers: { etag: page.etag }, text: page.text };
  }

  return { save, handle };
}
```

## Check

```js
// The clock stands still, so all changes come in the same millisecond
function emergencyPlan() {
  const pages = createPages(() => 1800000000000);
  pages.save("plan", "Version A");
  return {
    pages,
    read: (etag) => pages.handle({ method: "GET", id: "plan", headers: etag ? { "if-none-match": etag } : {} }),
    write: (text, etag) => pages.handle({ method: "PUT", id: "plan", text, headers: etag ? { "if-match": etag } : {} }),
  };
}
const tagOf = (answer) => answer && answer.headers && answer.headers.etag;

test("The first question gets the full page and an ETag", async () => {
  const answer = emergencyPlan().read();
  equal([answer.status, answer.text], [200, "Version A"], "Status and text:");
  ok(/^"[^"]+"$/.test(tagOf(answer)), `An ETag is a text inside double quotes, but this one is ${tagOf(answer)}.`);
});

test("A phone with the newest page gets 304 and no text", async () => {
  const { read } = emergencyPlan(), etag = tagOf(read()), again = read(etag);
  equal(again.status, 304, "The phone has this version already. Status:");
  ok(!again.text, "A 304 answer has no text. This is what saves the network.");
  equal(tagOf(again), etag, "The 304 answer has the same ETag:");
});

test("After a change, the phone gets the new page", async () => {
  const { pages, read } = emergencyPlan(), oldTag = tagOf(read());
  pages.save("plan", "Version B");
  const answer = read(oldTag);
  equal([answer.status, answer.text], [200, "Version B"], "The page changed in the same millisecond. Status and text:");
  ok(tagOf(answer) !== oldTag, "The page is new, but the ETag is still the old one.");
  equal(read(tagOf(answer)).status, 304, "Now the phone has the new version. Status:");
});

test("A person who saw the newest page can save", async () => {
  const { read, write } = emergencyPlan(), oldTag = tagOf(read()), answer = write("Version B", oldTag);
  equal(answer.status, 200, "Status of the save:");
  equal([read().text, tagOf(read())], ["Version B", tagOf(answer)], "The page has the new text, and the ETag that the save gave back:");
  ok(tagOf(answer) !== oldTag, "The save must give a new ETag.");
});

test("Two people edit the same version: the second one gets 412", async () => {
  const { read, write } = emergencyPlan(), sameTag = tagOf(read());
  equal(write("Change of Kavya", sameTag).status, 200, "Kavya saves first. Status:");
  equal(write("Change of Pankaj", sameTag).status, 412, "Pankaj saw the page before Kavya's change. Status:");
  equal(read().text, "Change of Kavya", "Nothing may be lost. The text of the page:");
});

test("A save without if-match changes nothing", async () => {
  const { read, write } = emergencyPlan(), before = tagOf(read());
  equal(write("I saw nothing").status, 428, "Status:");
  equal([read().text, tagOf(read())], ["Version A", before], "The page must stay as it was:");
});
```

## Hint 1

The clock isn't a good tag, because two things can happen at the same time. What changes at every save, and never by chance gives the same value for two versions in a row?

## Hint 2

Keep a `version` number in each page and add 1 at every save. The ETag is this number inside double quotes. Then compare texts: `headers["if-none-match"]` for reading, `headers["if-match"]` for writing. If they are equal, the two answers are opposite: "nothing to send" for `GET`, and "you may save" for `PUT`.

## Hint 3

In `PUT`, in this order: `if (!headers["if-match"]) return { status: 428, headers: {} };`, then `if (headers["if-match"] !== page.etag) return { status: 412, headers: { etag: page.etag } };`, and only then `save(id, text)`. In `GET`: with an equal tag, return status 304 with the `etag` and no `text`.

## Solution

```js
function createPages(now) {
  const pages = new Map();   // id -> { text, etag, version }

  function save(id, text) {
    // A number that grows at every save can't be equal for two versions
    const version = (pages.get(id)?.version || 0) + 1;
    pages.set(id, { text, version, etag: `"${version}"`, savedAt: now() });
  }

  function handle({ method, id, headers = {}, text }) {
    const page = pages.get(id);
    if (!page) return { status: 404, headers: {} };

    if (method === "PUT") {
      const seen = headers["if-match"];
      if (!seen) return { status: 428, headers: {} };                              // say which version you saw
      if (seen !== page.etag) return { status: 412, headers: { etag: page.etag } }; // somebody was faster
      save(id, text);
      return { status: 200, headers: { etag: pages.get(id).etag } };
    }

    if (headers["if-none-match"] === page.etag) return { status: 304, headers: { etag: page.etag } };
    return { status: 200, headers: { etag: page.etag }, text: page.text };
  }

  return { save, handle };
}
```

## Why it works

One tag answers two questions. For reading: "Do I have the newest page?" For writing: "Is my change based on the newest page?" The server stores nothing about its visitors. They bring the tag back.

The clock failed because an ETag must be different for each version. A version number or a hash of the text is safe. SQL Server gives you `rowversion` for this, and Cosmos DB has an `_etag` in each item.

In a real database, "compare and save" must be one step, for example `UPDATE ... WHERE id = @id AND version = @version`. If it changes 0 rows, answer 412.

A 304 saves network, not always work. If the server builds the whole page to find the tag, the database is still busy.

## Try next

A gateway that compresses the answer can change the tag to `W/"17"`, a weak tag. Accept it for `GET`, but not for `PUT`. Why is the rule for writing more strict?
