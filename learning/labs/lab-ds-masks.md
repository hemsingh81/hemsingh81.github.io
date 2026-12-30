---
title: The lost green bag
kind: js
topic: Data
level: Medium
minutes: 35
read: ds-masks, ds-columns
summary: At the bus station, there's a shelf with lost things. The page shows them with stars, but its search, its question and its form still give everything away. Repair them, so that the green bag goes home with the right person.
---

## Story

Babu works at the lost property office of the bus station for one day, because his friend is ill. A man comes to the desk and says that he has lost a bag.

"Is it the green one with the red umbrella?" asks Babu.

"Yes!" says the man, very quickly. "That's the one!"

An hour later, Usha's mother is standing at the desk. She has lost a green bag, and there's a red umbrella in it. Babu has given it away, and he has even told the man what to say.

## Your task

Now the office gets a small page. The things are in the list `THINGS`. Repair four functions:

1. **`publicList()`** gives one line for each thing: `{ no, what, day, tag }`, and nothing else. The colour and what's inside are the proof, so nobody may see them. `tag` is the name on the thing. Show `"***"` there, always three stars, also if there's no name on it.
2. **`search(word)`** finds lines of the public list. It may only look at what the public list shows. Big and small letters are the same.
3. **`claim(guest, no, inside)`** checks what somebody says about the inside of a thing. Compare the **whole** text. Big and small letters and spaces at the ends don't matter. The answers are:
   - `"Please come to the desk"` if it fits
   - `"That doesn't fit"` if it doesn't, also if this thing doesn't exist
   - `"Please talk to us"` if this guest has already been wrong 3 times (for all things together), **or** if there have been 5 wrong answers for this thing (from all guests together). Then even the right answer doesn't help any more.
4. **`save(no, form)`** writes a changed form back. Only `what`, `day` and `tag` may be changed. A field with a star in it is a mask, so it isn't saved. The function gives back how many fields it has written.

## Starter

```js
// ---- Finished: the shelf ----
const THINGS = [
  { no: 1, what: "bag",      day: "Monday",  colour: "green", inside: "a red umbrella",  tag: null },
  { no: 2, what: "bag",      day: "Tuesday", colour: "blue",  inside: "two tennis balls", tag: "Shyam" },
  { no: 3, what: "umbrella", day: "Tuesday", colour: "black", inside: "nothing",         tag: "Lata" },
];

// ---- Your part ----
function publicList() {
  return THINGS.map((t) => ({
    no: t.no, what: t.what, day: t.day, colour: t.colour,
    tag: t.tag && "*".repeat(t.tag.length),       // Look: what do four stars tell?
  }));
}

function search(word) {
  const w = word.toLowerCase();
  return THINGS                                    // Look: which list is searched here?
    .filter((t) => JSON.stringify(t).toLowerCase().includes(w))
    .map((t) => publicList().find((p) => p.no === t.no));
}

function claim(guest, no, inside) {
  const t = THINGS.find((x) => x.no === no);
  if (t && t.inside.includes(inside)) return "Please come to the desk";
  return "That doesn't fit";
}

function save(no, form) {
  const t = THINGS.find((x) => x.no === no);
  Object.assign(t, form);
  return Object.keys(form).length;
}

// What can a stranger find out?
console.log(publicList());
console.log("umbrella:", search("umbrella"));
console.log("one letter:", claim("stranger", 1, "a"));
```

## Check

```js
let g = 0;
const guest = () => "guest" + (++g);                     // a new person for each question
const add = (t) => { THINGS.push(t); return t.no; };      // a new thing, so that the tests don't disturb each other
const away = (no) => THINGS.splice(THINGS.findIndex((t) => t.no === no), 1);

test("The public list shows only four fields", async () => {
  for (const line of publicList()) equal(Object.keys(line).sort(), ["day", "no", "tag", "what"], "Only no, what, day and tag may be in a line. The other things are the proof.");
  equal(publicList().map((l) => l.no), [1, 2, 3], "All things must be in the list.");
});

test("The stars tell nothing", async () => {
  equal(publicList().map((l) => l.tag), ["***", "***", "***"], "The stars show how long the name is, or that there's no name. Always show three stars.");
});

test("The search finds what the list shows", async () => {
  equal(search("Tuesday").map((l) => l.no), [2, 3], "On Tuesday, two things were found.");
  equal(search("UMBRELLA").map((l) => l.no), [3], "Thing 3 is an umbrella. Thing 1 only has one inside, and nobody may find that out.");
});

test("The search can't look behind the stars", async () => {
  for (const w of ["green", "tennis", "Shyam", "nothing", "inside", "colour"]) equal(search(w), [], `The search for "${w}" finds something. So a stranger learns what's behind the stars.`);
});

test("Only the whole answer fits", async () => {
  const no = add({ no: 50, what: "box", day: "Friday", colour: "red", inside: "a small drum", tag: null });
  try {
    equal(claim(guest(), no, "  A small DRUM "), "Please come to the desk", "Big letters and spaces at the ends don't matter.");
    for (const part of ["a", "drum", ""]) equal(claim(guest(), no, part), "That doesn't fit", `"${part}" is only a part of the answer. With parts, somebody finds the whole answer step by step.`);
    equal(claim(guest(), 999, "a small drum"), "That doesn't fit", "Thing 999 doesn't exist. The answer must be the same as for a wrong one.");
  } finally { away(no); }
});

test("A guest has three tries", async () => {
  const no = add({ no: 51, what: "box", day: "Friday", colour: "red", inside: "a bell", tag: null });
  const other = add({ no: 52, what: "hat", day: "Friday", colour: "red", inside: "a name", tag: null });
  try {
    const me = guest();
    claim(me, no, "a cat"); claim(me, other, "a dog"); claim(me, 999, "a cow");
    equal(claim(me, no, "a bell"), "Please talk to us", "This guest was wrong three times, for three things. Now even the right answer mustn't get a yes.");
    equal(claim(guest(), no, "a bell"), "Please come to the desk", "Another guest has done nothing wrong yet.");
  } finally { away(no); away(other); }
});

test("A thing has five tries", async () => {
  const no = add({ no: 53, what: "box", day: "Friday", colour: "red", inside: "a key", tag: null });
  try {
    for (let i = 0; i < 5; i++) equal(claim(guest(), no, "wrong " + i), "That doesn't fit", "Five different guests may be wrong once.");
    equal(claim(guest(), no, "a key"), "Please talk to us", "There were five wrong answers for this thing. Somebody could send a new guest for each try.");
  } finally { away(no); }
});

test("The form never saves stars", async () => {
  const no = add({ no: 54, what: "bag", day: "Friday", colour: "green", inside: "a book", tag: "Usha" });
  try {
    const t = THINGS.find((x) => x.no === no);
    equal(save(no, { what: "green bag", day: "Friday", tag: "***" }), 2, "what and day are written, and the stars aren't. That's 2 fields.");
    equal([t.what, t.tag], ["green bag", "Usha"], "The real name on the bag is gone, or the change wasn't saved.");
    equal(save(no, { inside: "gold", tag: "Geeta" }), 1, "Only what, day and tag may be changed.");
    equal([t.inside, t.tag], ["a book", "Geeta"], "The inside is the proof. Nobody may change it with this form.");
  } finally { away(no); }
});
```

## Hint 1

In `publicList`, write the four fields by name. For `tag`, there's nothing to calculate: it's always `"***"`. Then `search` can begin with `publicList()` and not with `THINGS`. But don't use `JSON.stringify` for the search, because it also contains the names of the fields.

## Hint 2

For `claim`, you need two counters, for example two `Map`s: wrong answers for each guest, and wrong answers for each thing. Look at the counters **first**. Then compare with `===`, after `trim()` and `toLowerCase()` on both sides.

## Hint 3

In `save`, go through a fixed list of names: `for (const f of ["what", "day", "tag"])`. Skip the field if it isn't in the form, or if there's a `*` in it. Count the others.

## Solution

```js
// ---- Finished: the shelf ----
const THINGS = [
  { no: 1, what: "bag",      day: "Monday",  colour: "green", inside: "a red umbrella",  tag: null },
  { no: 2, what: "bag",      day: "Tuesday", colour: "blue",  inside: "two tennis balls", tag: "Shyam" },
  { no: 3, what: "umbrella", day: "Tuesday", colour: "black", inside: "nothing",         tag: "Lata" },
];

function publicList() {
  return THINGS.map((t) => ({ no: t.no, what: t.what, day: t.day, tag: "***" }));
}

function search(word) {
  const w = word.toLowerCase();
  return publicList().filter((l) => `${l.what} ${l.day}`.toLowerCase().includes(w));
}

const wrongByGuest = new Map(), wrongByThing = new Map();
const more = (map, key) => map.set(key, (map.get(key) || 0) + 1);

function claim(guest, no, inside) {
  if ((wrongByGuest.get(guest) || 0) >= 3 || (wrongByThing.get(no) || 0) >= 5) return "Please talk to us";
  const clean = (s) => s.trim().toLowerCase();
  const t = THINGS.find((x) => x.no === no);
  if (t && clean(t.inside) === clean(inside)) return "Please come to the desk";
  more(wrongByGuest, guest);
  more(wrongByThing, no);
  return "That doesn't fit";
}

function save(no, form) {
  const t = THINGS.find((x) => x.no === no);
  let written = 0;
  for (const f of ["what", "day", "tag"]) {
    if (!(f in form) || String(form[f]).includes("*")) continue;
    t[f] = form[f];
    written++;
  }
  return written;
}

console.log(publicList());
console.log("umbrella:", search("umbrella"));
console.log("one letter:", claim("stranger", 1, "a"));
```

## Why it works

The search only sees what everybody sees. So it can't find anything that isn't already on the page. That's the whole difference between a mask **before** the question and a mask after it.

In `claim`, the guest says something, and the office compares. Babu did it the other way round: he said it, and the guest only had to nod. Whole answers and two counters make guessing slow. One counter alone isn't enough. With a new name for each try, somebody walks around the first one.

The counters are also a small danger. Somebody can be wrong five times on purpose, and then Usha's mother can't get her bag through the page. That's why the last answer isn't *no*, but *Please talk to us*. There, a person takes the time.

And the form only writes real values. Stars are for reading.

## Try next

On the shelf, nearly everybody writes "umbrella" as the inside of a bag, because it's the most frequent thing. How many tries does a stranger need then? Think about a second question that only the owner can answer. And decide how long the counters should remember.
