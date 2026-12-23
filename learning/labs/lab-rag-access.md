---
title: Search only what the user may read
kind: js
topic: AI
level: Medium
minutes: 25
read: rag-memory-security, sec-owasp-llm
summary: Filter by the user's rights before the ranking, so that nothing secret leaks and good results aren't lost.
---

## Story

The company has a new assistant that searches all documents. Neha, a junior developer, asks about the salary date. The assistant answers, "I found nothing, but 2 documents are hidden from you." There is a public page about the salary date, so why is it missing? Shweta from security reads the code. It takes the best 2 documents first, and only then removes the ones that Neha may not read. Both were secret board papers, so nothing was left. And the message told Neha that secret papers about salaries exist. That is a leak too.

## Your task

Repair `search({ user, question, docs, k, score })`.

1. A user may read a document when at least one group is in both `user.groups` and `doc.groups`.
2. A document without `groups` is a mistake. Nobody may read it.
3. Filter first. The function `score` must never see a document that the user may not read.
4. Then sort by score, the highest first, and return `{ results }` with the best `k` documents. Say nothing about hidden documents.

## Starter

```js
function mayRead(user, doc) {
  if (!doc.groups) return true; // Is this a safe choice?
  return doc.groups.some((group) => user.groups.includes(group));
}

function search({ user, question, docs, k, score }) {
  // This order hurt us: rank, cut, and only then filter.
  const best = docs
    .map((doc) => ({ doc, points: score(question, doc) }))
    .sort((a, b) => b.points - a.points)
    .slice(0, k)
    .map((item) => item.doc);

  const results = best.filter((doc) => mayRead(user, doc));
  return { results, hidden: best.length - results.length };
}

// A very simple score: how many words of the question are in the text?
function countWords(question, doc) {
  const text = doc.text.toLowerCase();
  return question.toLowerCase().split(" ").filter((word) => text.includes(word)).length;
}

const papers = [
  { id: "board-1", groups: ["board"], text: "Salary plan and salary date for directors" },
  { id: "board-2", groups: ["board"], text: "New salary date, not decided yet" },
  { id: "help-1", groups: ["everyone"], text: "The salary comes on the last working day" },
];
const neha = { name: "Neha", groups: ["everyone", "developers"] };
console.log(search({ user: neha, question: "salary date", docs: papers, k: 2, score: countWords }));
```

## Check

```js
const checkDocs = () => [
  { id: "board-1", groups: ["board"], points: 9 },
  { id: "board-2", groups: ["board", "finance"], points: 8 },
  { id: "lost", points: 7 },
  { id: "help-1", groups: ["everyone"], points: 3 },
  { id: "dev-1", groups: ["developers", "testers"], points: 5 },
  { id: "help-2", groups: ["everyone"], points: 1 },
];
const checkSearch = (groups, k = 2, seen = []) => search({
  user: { name: "Lata", groups }, question: "salary", docs: checkDocs(), k,
  score: (question, doc) => { seen.push(doc.id); return doc.points; },
});
const checkIds = (answer) => answer.results.map((d) => d.id);

test("The user gets the best documents that she may read", () => {
  equal(checkIds(checkSearch(["everyone", "developers"])), ["dev-1", "help-1"], "Two good documents are there for her.");
});

test("Another user with other groups gets other documents", () => {
  equal(checkIds(checkSearch(["finance"], 5)), ["board-2"], "Finance may read only one document.");
  equal(checkIds(checkSearch(["board", "everyone"], 3)), ["board-1", "board-2", "help-1"], "Look at the board member.");
});

test("Secret documents never reach the ranking", () => {
  const seen = [];
  checkSearch(["everyone"], 2, seen);
  const secret = seen.filter((id) => !id.startsWith("help"));
  equal(secret, [], "The score function saw documents that this user may not read.");
});

test("A document without groups is closed for everybody", () => {
  ok(!checkIds(checkSearch(["everyone", "board", "finance", "developers"], 10)).includes("lost"), "The document \"lost\" has no groups, but somebody can read it.");
});

test("A user without groups gets an empty list", () => {
  equal(checkIds(checkSearch([], 5)), [], "This user may read nothing.");
});

test("The answer says nothing about hidden documents", () => {
  equal(Object.keys(checkSearch(["everyone"])), ["results"], "The answer may only have the field \"results\".");
});
```

## Hint 1

Look at the order of the steps in `search`. There are three: rank, cut and filter. Which one must be the first?

## Hint 2

When rights are missing, the safe answer is "no". This idea is called deny by default. One word in `mayRead` changes.

## Hint 3

Start the chain with `docs.filter((doc) => mayRead(user, doc))`. Then come `map`, `sort` and `slice`, as before. At the end return `{ results }` and nothing more.

## Solution

```js
function mayRead(user, doc) {
  if (!doc.groups) return false; // no rights written down means: closed
  return doc.groups.some((group) => user.groups.includes(group));
}

function search({ user, question, docs, k, score }) {
  const results = docs
    .filter((doc) => mayRead(user, doc)) // rights first
    .map((doc) => ({ doc, points: score(question, doc) }))
    .sort((a, b) => b.points - a.points)
    .slice(0, k)
    .map((item) => item.doc);

  return { results };
}
```

## Why it works

If you filter after the cut, secret documents take the places of useful ones. The user gets a short or empty answer. If you filter first, the best `k` are always documents that this user may read. This is called security trimming.

In a real system the search engine does the filter. You save the groups with each chunk and send a filter with every search, for example in Azure AI Search or with a `WHERE` in PostgreSQL. The groups must come from the verified login, never from the browser. And never ask the language model to keep a secret: what it doesn't get, it can't tell. When rights change, the saved groups must change too.

## Try next

Remove Neha from the group "developers" and search again. Then think: how long may it take in your real system until a changed right reaches the search index?
