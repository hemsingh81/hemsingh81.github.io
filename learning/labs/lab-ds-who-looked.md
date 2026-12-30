---
title: The visitors' book
kind: js
topic: Data
level: Medium
minutes: 35
read: ds-who-looked, ds-exports
summary: In a small museum, a cupboard with old love letters was opened, and nobody knows by whom. Build a book in which everybody asks first, make a fingerprint for each day, find out which day somebody has changed, and throw old days away.
---

## Story

Usha helps in a small museum on Sundays. In a cupboard, there are forty love letters from a family in the city. The family has lent them to the museum, and there's one condition: *We want to know who reads them.*

On Monday, the ribbon around letter 12 is tied in another way.

There's a visitors' book beside the cupboard. Shyam opens it. The last line is from March, and it says: *Nice museum. Bad coffee.*

## Your task

Write five functions:

1. **`ask(book, who, letter, why, now)`** writes a line and gives back its ticket.
   - `why` must be in `REASONS`. If not, throw an `Error`, and write nothing.
   - The line is `{ ticket, at: now, who, letter, why }`, and `newTicket()` makes the ticket. The text of the letter must **not** be in it.
   - Put it into the book with `book.add(line)`. Then finish it with `book.save()`.
2. **`open(book, ticket, who, now)`** gives back the text from `LETTERS`, or `null`.
   - It only looks at the finished lines, so at `book.lines`. What's in `book.pending` doesn't count yet.
   - The ticket must belong to `who`, and it mustn't be older than 5 minutes. (Times are in milliseconds.)
3. **`fingerprints(lines)`** gives back one entry for each day, for example `{ "2026-11-25": { count: 2, print: "9f3a01bc" } }`.
   - The day is the beginning of `new Date(at).toISOString()`.
   - The order of the lines doesn't matter, so sort them by their ticket first.
   - **Each** field of a line belongs to the fingerprint. Use the finished function `hash(text)`.
4. **`changedDays(lines, paper)`** compares the book with the paper on the wall. `paper` looks like the answer of `fingerprints`. Give back a sorted list of all the days that don't match: changed ones, days that are missing in the book, and days that aren't on the paper.
5. **`sweep(lines, now, days)`** gives back only the lines that may stay. A day goes if it's **more than** `days` days ago. Always throw away whole days, and never half a day. Don't change the original list.

## Starter

```js
// ---- Finished: the cupboard, the book and a small hash ----
const LETTERS = { 7: "My dear, it is raining again.", 12: "Burn this letter, please." };
const REASONS = ["research", "repair", "the family asked"];
const MINUTE = 60 * 1000, DAY = 24 * 60 * MINUTE;
let next = 1;
const newTicket = () => "T" + String(next++).padStart(4, "0");

function newBook() {
  return {
    lines: [], pending: [],
    add(line) { this.pending.push(line); },
    save()    { this.lines.push(...this.pending); this.pending = []; },
    forget()  { this.pending = []; },              // like ROLLBACK
  };
}

function hash(text) {                              // only for this lab: use SHA-256 in real life
  let a = 2166136261, b = 5381;
  for (const c of text) { a = Math.imul(a ^ c.codePointAt(0), 16777619); b = (Math.imul(b, 33) + c.codePointAt(0)) | 0; }
  return ((a >>> 0).toString(16) + (b >>> 0).toString(16)).padStart(16, "0");
}

// ---- Your part ----
function ask(book, who, letter, why, now) {
  const line = { ticket: newTicket(), at: now, who, letter, why, text: LETTERS[letter] };
  book.add(line);                                  // Look: is it finished? And what's in it?
  return line.ticket;
}

function open(book, ticket, who, now) {
  const line = [...book.lines, ...book.pending].find((l) => l.ticket === ticket);
  return line ? LETTERS[line.letter] : null;
}

function fingerprints(lines) {
  return {};
}

function changedDays(lines, paper) {
  return [];
}

function sweep(lines, now, days) {
  return lines;
}

const book = newBook();
const now = Date.UTC(2026, 10, 25, 9, 0);
const t = ask(book, "Usha", 12, "research", now);
console.log("Usha reads:", open(book, t, "Usha", now));
console.log("In the book:", book.lines);
```

## Check

```js
const at = (day, h = 9, m = 0) => Date.UTC(2026, 10, day, h, m);
const line = (ticket, day, x = {}) => ({ ticket, at: at(day), who: "Usha", letter: 7, why: "research", ...x });
const three = () => [line("a", 24), line("b", 25), line("c", 25, { who: "Shyam" })];
const fails = (f) => { try { f(); return false; } catch { return true; } };

test("Asking writes a finished line", () => {
  const b = newBook(), t = ask(b, "Usha", 7, "repair", at(25));
  equal(b.lines, [{ ticket: t, at: at(25), who: "Usha", letter: 7, why: "repair" }], "One finished line with ticket, at, who, letter and why. The text of the letter doesn't belong there.");
  equal(b.pending, [], "The line is still waiting. Finish it with book.save().");
});

test("Only a reason from the list counts", () => {
  const b = newBook();
  for (const why of ["asdf", "", "the goat"])
    equal(fails(() => ask(b, "Usha", 7, why, at(25))), true, "'" + why + "' isn't in REASONS. Stop it.");
  equal([b.lines.length, b.pending.length], [0, 0], "A wrong reason mustn't leave anything in the book.");
});

test("The door opens with your own, fresh ticket", () => {
  const b = newBook(), t = ask(b, "Usha", 12, "research", at(25));
  equal(open(b, t, "Usha", at(25)), "Burn this letter, please.", "The ticket is right. Show the letter.");
  equal(open(b, t, "Usha", at(25, 9, 5)), "Burn this letter, please.", "Exactly 5 minutes is still allowed.");
  equal(open(b, t, "Usha", at(25, 9, 6)), null, "The ticket is 6 minutes old.");
  equal(open(b, t, "Shyam", at(25)), null, "It's Usha's ticket. Shyam can't use it.");
  equal(open(b, "T9999", "Usha", at(25)), null, "Nobody has this ticket.");
});

test("A line that isn't finished opens nothing", () => {
  const b = newBook();
  b.add(line("x1", 25));
  equal(open(b, "x1", "Usha", at(25)), null, "The line is only pending. Somebody could read the letter and then call book.forget().");
  b.forget();
  equal(open(b, "x1", "Usha", at(25)), null, "The line is gone, so the ticket is gone, too.");
});

test("Each day has a fingerprint", () => {
  const f = fingerprints(three());
  equal(Object.keys(f).sort(), ["2026-11-24", "2026-11-25"], "One entry for each day.");
  equal([f["2026-11-24"]?.count, f["2026-11-25"]?.count], [1, 2], "Count the lines of each day.");
  equal(fingerprints(three().reverse()), f, "The same lines in another order need the same fingerprint. Sort them by ticket.");
  const before = three().reverse(), copy = three().reverse();
  fingerprints(before);
  equal(before, copy, "You've changed the order of the book itself. Sort a copy.");
});

test("Each field counts", () => {
  const print = (x) => fingerprints([line("a", 25, x)])["2026-11-25"]?.print;
  const real = print({});
  equal(typeof real, "string", "The fingerprint is a text from hash().");
  for (const [k, v] of Object.entries({ who: "Babu", letter: 12, why: "repair", ticket: "b", at: at(25, 9, 1) }))
    equal(print({ [k]: v }) !== real, true, "Somebody changed '" + k + "', and the fingerprint is still the same.");
});

test("The paper finds the changed day", () => {
  const paper = fingerprints(three());
  equal(changedDays(three(), paper), [], "Nothing has changed.");
  equal(changedDays([line("a", 24), line("b", 25), line("c", 25)], paper), ["2026-11-25"], "Somebody has replaced Shyam with Usha.");
  equal(changedDays(three().slice(1), paper), ["2026-11-24"], "A whole day is missing in the book.");
  equal(changedDays([...three(), line("d", 23)], paper), ["2026-11-23"], "There's a day in the book that isn't on the paper.");
  equal(changedDays([line("a", 24, { who: "Babu" }), line("b", 25)], paper), ["2026-11-24", "2026-11-25"], "Two days don't match. Sort the list.");
});

test("The broom takes only whole old days", () => {
  const all = [line("a", 20, { at: at(20, 0, 1) }), line("b", 20, { at: at(20, 23, 59) }), line("c", 21, { at: at(21, 0, 1) }), line("d", 25)];
  equal(sweep(all, at(25, 12), 5).map((l) => l.ticket), ["a", "b", "c", "d"], "The 20th is exactly 5 days ago, so the whole day may stay, also its first minute.");
  equal(sweep(all, at(25, 12), 4).map((l) => l.ticket), ["c", "d"], "Now the 20th is too old, from its first to its last minute.");
  equal(all.length, 4, "Give back a new list. Don't change the original.");
});
```

## Hint 1

For `open`, look only in `book.lines`. The line must have the right `ticket` **and** the right `who`, and `now - line.at` must be at most `5 * MINUTE`.

## Hint 2

For `fingerprints`, put the lines of a day into a list first. Sort a copy by ticket, turn each line into a text with all its fields, for example with `JSON.stringify([l.ticket, l.at, l.who, l.letter, l.why])`, join them, and give the result to `hash`.

## Hint 3

For `changedDays`, collect the days from both sides with a `Set`. A day matches if both have an entry and both prints are the same. For `sweep`, turn both times into the number of their day: `Math.floor(x / DAY)`.

## Solution

```js
// ---- Finished: the cupboard, the book and a small hash ----
const LETTERS = { 7: "My dear, it is raining again.", 12: "Burn this letter, please." };
const REASONS = ["research", "repair", "the family asked"];
const MINUTE = 60 * 1000, DAY = 24 * 60 * MINUTE;
let next = 1;
const newTicket = () => "T" + String(next++).padStart(4, "0");

function newBook() {
  return {
    lines: [], pending: [],
    add(line) { this.pending.push(line); },
    save()    { this.lines.push(...this.pending); this.pending = []; },
    forget()  { this.pending = []; },              // like ROLLBACK
  };
}

function hash(text) {                              // only for this lab: use SHA-256 in real life
  let a = 2166136261, b = 5381;
  for (const c of text) { a = Math.imul(a ^ c.codePointAt(0), 16777619); b = (Math.imul(b, 33) + c.codePointAt(0)) | 0; }
  return ((a >>> 0).toString(16) + (b >>> 0).toString(16)).padStart(16, "0");
}

function ask(book, who, letter, why, now) {
  if (!REASONS.includes(why)) throw new Error("Please choose a reason from the list");
  const line = { ticket: newTicket(), at: now, who, letter, why };
  book.add(line);
  book.save();                                     // finished, before anybody reads
  return line.ticket;
}

function open(book, ticket, who, now) {
  const line = book.lines.find((l) => l.ticket === ticket && l.who === who);
  if (!line || now - line.at > 5 * MINUTE) return null;
  return LETTERS[line.letter] ?? null;
}

function fingerprints(lines) {
  const days = {};
  for (const l of lines) (days[new Date(l.at).toISOString().slice(0, 10)] ??= []).push(l);
  const result = {};
  for (const [day, list] of Object.entries(days)) {
    const text = [...list]
      .sort((a, b) => (a.ticket < b.ticket ? -1 : a.ticket > b.ticket ? 1 : 0))
      .map((l) => JSON.stringify([l.ticket, l.at, l.who, l.letter, l.why]))
      .join("\n");
    result[day] = { count: list.length, print: hash(text) };
  }
  return result;
}

function changedDays(lines, paper) {
  const book = fingerprints(lines);
  const days = new Set([...Object.keys(book), ...Object.keys(paper)]);
  return [...days].filter((d) => book[d]?.print !== paper[d]?.print).sort();
}

function sweep(lines, now, days) {
  const today = Math.floor(now / DAY);
  return lines.filter((l) => today - Math.floor(l.at / DAY) <= days);
}

const book = newBook();
const now = Date.UTC(2026, 10, 25, 9, 0);
const t = ask(book, "Usha", 12, "research", now);
console.log("Usha reads:", open(book, t, "Usha", now));
console.log("In the book:", book.lines);
const paper = fingerprints(book.lines);
console.log("On the wall:", paper);
book.lines[0].who = "Shyam";                       // somebody has been here at night
console.log("Changed days:", changedDays(book.lines, paper));
```

## Why it works

`ask` finishes the line before anybody has read a word. If the line and the letter came together, somebody could read first and then call `forget()`. The line would be gone, and the letter would still be in their head.

A fingerprint doesn't lock anything. Somebody who can write in the book can still write in it. But then the day doesn't match the paper, and the paper hangs somewhere else. That only works if somebody really compares them.

And `sweep` throws away whole days, because there's one fingerprint for each day. With half a day, the rest would look as if somebody had changed it.

By the way, the ribbon was tied by Shyam. He'd only wanted to look if the letter was still there. He says that he didn't read it. Now you know why the family wanted a book.

## Try next

Let each fingerprint also contain the one from the day before. Then the days hang together like a chain, and you need only the last line on the paper. But what does your broom do to such a chain?
