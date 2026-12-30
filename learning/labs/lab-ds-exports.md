---
title: The suitcase with a false bottom
kind: js
topic: Data
level: Medium
minutes: 35
read: ds-exports, ds-test-copy
summary: A sports club sends a list to a bus company, and much more travels with it. Pack only the columns that are needed, join groups that are too small, and build an inspector that looks into hidden columns and into files inside the file.
---

## Story

Lata plays badminton in a club. On Saturday, 24 players are going to a tournament, and the bus company wants to know how many seats it has to keep free.

Babu sends the list of players. The whole one. He has hidden the column with the injuries, "so that it looks nice".

On Saturday morning, the bus driver is standing at the door. He helps Lata up the steps, very carefully. "Mind the left knee," he says.

Lata hasn't told anybody about her left knee.

## Your task

Write four functions:

1. **`pack(rows, columns)`** begins with an empty sheet. It gives back new rows that contain **only** these columns, in this order. If a row doesn't have one of the columns, throw an `Error`. Don't change the original.
2. **`sums(rows, group, smallest)`** counts the rows for each value of the column `group`. It gives back a list such as `[{ name: "Bus A", count: 12 }]`, the largest first.
   - No count may be smaller than `smallest`. Put all groups that are too small together into one, with the name `"Others"`.
   - If `"Others"` is still too small, take the next smallest group into it as well, until it's large enough.
   - If there's no way (all the rows together are fewer than `smallest`), give back an empty list.
   - `"Others"` always comes last. For the same count, sort by name.
3. **`inspect(file, words)`** looks under the bottom. It gives back a list of texts, one for each thing that it finds, in any order. A file looks like this:
   `{ name, sheets: [{ name, hidden, columns: [{ name, width, cells: [] }] }], files: [] }`
   - `"hidden sheet: <path>"` for each hidden sheet, and `"hidden column: <path>"` for each column with the width 0.
   - `"found <word>: <path>"` if one of the words is in a cell. Capital letters don't matter, and a word can also be in the middle of a longer text. Say it only once for each word and column.
   - `files` contains more files of the same form. Look into them, too, however deep they are.
   - The path has all the names with ` > ` between them: `letter > chart > Players > injury`.
4. **`send(file, slip, words)`** lets the file out, or stops it. `slip` is `{ receiver, purpose, lastDay }`.
   - If one of the three is missing or empty, throw an `Error`.
   - If `inspect` finds anything, throw an `Error`.
   - Otherwise, put `{ file: file.name, receiver, purpose, lastDay }` into `LOG`, and give back `true`. If it was stopped, nothing goes into `LOG`.

## Starter

```js
// ---- Finished: the club's list ----
const LOG = [];                                    // what has left the house
const PLAYERS = [
  { name: "Lata",  bus: "A", seat: 1, injury: "left knee" },
  { name: "Shyam", bus: "A", seat: 2, injury: "" },
  { name: "Usha",  bus: "B", seat: 1, injury: "" },
];
const LETTER = {
  name: "letter", sheets: [],
  files: [{
    name: "chart", files: [],
    sheets: [{ name: "Players", hidden: false, columns: [
      { name: "name",   width: 12, cells: ["Lata", "Shyam", "Usha"] },
      { name: "injury", width: 0,  cells: ["left knee", "", ""] },
    ] }],
  }],
};

// ---- Your part ----
function pack(rows, columns) {
  for (const row of rows) delete row.injury;       // Look: what happens if there's a new secret column tomorrow?
  return rows;
}

function sums(rows, group, smallest) {
  return [];
}

function inspect(file, words) {
  return file.sheets.filter((s) => s.hidden).map((s) => "hidden sheet: " + file.name + " > " + s.name);
}

function send(file, slip, words) {
  LOG.push({ file: file.name });
  return true;
}

console.log("The inspector says:", inspect(LETTER, ["knee"]));
```

## Check

```js
const players = () => [
  { name: "Lata",  bus: "A", seat: 1, injury: "left knee" },
  { name: "Shyam", bus: "A", seat: 2, injury: "" },
];
const groups = (o) => Object.entries(o).flatMap(([k, n]) => Array.from({ length: n }, () => ({ team: k })));
const col = (name, width, ...cells) => ({ name, width, cells });
const sheet = (name, hidden, ...columns) => ({ name, hidden, columns });
const file = (name, sheets, files = []) => ({ name, sheets, files });
const fails = (f) => { try { f(); return false; } catch { return true; } };
const slip = (x = {}) => ({ receiver: "Bus company", purpose: "Seats", lastDay: "2026-12-01", ...x });

test("Only the needed columns are packed", () => {
  equal(pack(players(), ["bus", "seat"]), [{ bus: "A", seat: 1 }, { bus: "A", seat: 2 }], "Only bus and seat, and nothing else.");
  equal(pack([{ seat: 1, phone: "4408" }], ["seat"]), [{ seat: 1 }], "Tomorrow, there's a new column, and it's in your file. Begin with an empty sheet. Don't take things out.");
  equal(Object.keys(pack(players(), ["seat", "bus"])[0]), ["seat", "bus"], "The columns have to be in the order that somebody asks for.");
});

test("A missing column stops the export", () => {
  equal(fails(() => pack(players(), ["bus", "meal"])), true, "There's no column 'meal'. Say so, and don't send an empty one.");
  equal(pack([{ seat: 0, note: "" }], ["seat", "note"]), [{ seat: 0, note: "" }], "0 and an empty text are values. The column does exist.");
  const before = players();
  pack(before, ["bus"]);
  equal(before, players(), "You've changed the club's own list. Build new objects.");
});

test("Large groups are counted", () => {
  equal(sums(groups({ Mango: 5, Neem: 8, Peepal: 5 }), "team", 3), [{ name: "Neem", count: 8 }, { name: "Mango", count: 5 }, { name: "Peepal", count: 5 }], "The largest first. For the same count, sort by name.");
});

test("Small groups go together", () => {
  equal(sums(groups({ A: 9, B: 6, C: 2, D: 1 }), "team", 3), [{ name: "A", count: 9 }, { name: "B", count: 6 }, { name: "Others", count: 3 }], "C and D are too small. Together, they're large enough.");
  equal(sums(groups({ A: 9, B: 6, C: 1 }), "team", 3), [{ name: "A", count: 9 }, { name: "Others", count: 7 }], "'Others' with one person is still one person. Take the next smallest group into it.");
  equal(sums(groups({ A: 2, B: 1 }), "team", 3), [{ name: "Others", count: 3 }], "If everything is small, there's only one group left.");
  equal(sums(groups({ A: 1, B: 1 }), "team", 3), [], "Two people are too few, however you join them. Then send nothing.");
});

test("The inspector finds what's hidden", () => {
  const f = file("list", [sheet("Bus", false, col("seat", 8, 1)), sheet("Old", true, col("name", 8, "x")), sheet("Team", false, col("pay", 0, 5))]);
  equal([...inspect(f, [])].sort(), ["hidden column: list > Team > pay", "hidden sheet: list > Old"], "One hidden sheet, and one column with the width 0.");
  equal(inspect(file("ok", [sheet("Bus", false, col("seat", 8, 1))]), ["knee"]), [], "Nothing is wrong here, so the list must be empty.");
});

test("The inspector finds words", () => {
  const f = file("list", [sheet("Team", false, col("note", 8, "Her LEFT KNEE hurts", "knee", 7, null))]);
  equal(inspect(f, ["knee"]), ["found knee: list > Team > note"], "Capital letters don't matter, the word can be in a longer text, and you say it once for each column. Cells can also be numbers or empty.");
  equal([...inspect(f, ["knee", "hurts", "arm"])].sort(), ["found hurts: list > Team > note", "found knee: list > Team > note"], "Look for each word.");
});

test("The inspector opens files inside files", () => {
  const deep = file("letter", [], [file("slides", [], [file("chart", [sheet("Players", false, col("injury", 0, "left knee"))])])]);
  equal([...inspect(deep, ["knee"])].sort(), ["found knee: letter > slides > chart > Players > injury", "hidden column: letter > slides > chart > Players > injury"], "There's a file in the file in the file. The function can call itself.");
});

test("Nothing leaves the house without a slip", () => {
  const good = file("seats", [sheet("Bus", false, col("seat", 8, 1))]);
  const bad = file("seats", [sheet("Bus", false, col("note", 8, "left knee"))]);
  const n = LOG.length;
  for (const x of ["receiver", "purpose", "lastDay"])
    equal(fails(() => send(good, slip({ [x]: "" }), ["knee"])), true, "The slip has no " + x + ". Stop it.");
  equal(fails(() => send(bad, slip(), ["knee"])), true, "The inspector has found something, and the file still went out.");
  equal(LOG.length, n, "The file was stopped, so it mustn't be in the log.");
  equal(send(good, slip(), ["knee"]), true, "This file is fine. Let it go.");
  equal(LOG[LOG.length - 1], { file: "seats", receiver: "Bus company", purpose: "Seats", lastDay: "2026-12-01" }, "The log must say what went out, to whom, what for, and until when.");
  LOG.length = n;
});
```

## Hint 1

For `pack`, go through `columns` and not through the row. `if (!(c in row)) throw new Error(…)` finds a missing column, also if the value would be 0 or empty.

## Hint 2

For `sums`, count with a `Map` first. Then sort the groups, the largest first. Now take groups from the **end** of this list, as long as the last one is too small, or as long as `"Others"` has begun and is still too small.

## Hint 3

For `inspect`, write a helper with a second value: `look(file, path)`. For each file in `file.files`, it calls itself with `path + " > " + inner.name`. Turn each cell into text with `String(cell ?? "").toLowerCase()`.

## Solution

```js
// ---- Finished: the club's list ----
const LOG = [];                                    // what has left the house
const PLAYERS = [
  { name: "Lata",  bus: "A", seat: 1, injury: "left knee" },
  { name: "Shyam", bus: "A", seat: 2, injury: "" },
  { name: "Usha",  bus: "B", seat: 1, injury: "" },
];
const LETTER = {
  name: "letter", sheets: [],
  files: [{
    name: "chart", files: [],
    sheets: [{ name: "Players", hidden: false, columns: [
      { name: "name",   width: 12, cells: ["Lata", "Shyam", "Usha"] },
      { name: "injury", width: 0,  cells: ["left knee", "", ""] },
    ] }],
  }],
};

function pack(rows, columns) {
  return rows.map((row) => {
    const sheet = {};                              // begin with nothing
    for (const c of columns) {
      if (!(c in row)) throw new Error("There's no column " + c);
      sheet[c] = row[c];
    }
    return sheet;
  });
}

function sums(rows, group, smallest) {
  const counts = new Map();
  for (const row of rows) counts.set(row[group], (counts.get(row[group]) || 0) + 1);
  const list = [...counts].map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || String(a.name).localeCompare(String(b.name)));
  let others = 0;
  while (list.length && (list[list.length - 1].count < smallest || (others > 0 && others < smallest)))
    others += list.pop().count;
  if (others >= smallest) list.push({ name: "Others", count: others });
  return list;
}

function inspect(file, words) {
  const found = [];
  const look = (f, path) => {
    for (const s of f.sheets) {
      const at = path + " > " + s.name;
      if (s.hidden) found.push("hidden sheet: " + at);
      for (const c of s.columns) {
        if (c.width === 0) found.push("hidden column: " + at + " > " + c.name);
        const text = c.cells.map((cell) => String(cell ?? "").toLowerCase());
        for (const w of words)
          if (text.some((t) => t.includes(w.toLowerCase()))) found.push("found " + w + ": " + at + " > " + c.name);
      }
    }
    for (const inner of f.files) look(inner, path + " > " + inner.name);
  };
  look(file, file.name);
  return found;
}

function send(file, slip, words) {
  const { receiver, purpose, lastDay } = slip;
  if (!receiver || !purpose || !lastDay) throw new Error("The slip isn't complete");
  const found = inspect(file, words);
  if (found.length) throw new Error("Stopped: " + found.join(", "));
  LOG.push({ file: file.name, receiver, purpose, lastDay });
  return true;
}

console.log("The inspector says:", inspect(LETTER, ["knee"]));
console.log("For the bus company:", pack(PLAYERS, ["bus", "seat"]));
console.log("Seats:", sums(PLAYERS, "bus", 1));
```

## Why it works

`pack` begins with an empty object and only puts in what's on the list. The starter did it the other way round: it took out what's secret. That works until somebody adds a new secret column, and nobody remembers the export.

`sums` doesn't only hide the small groups. If it did, somebody could subtract the visible groups from the total, and there they'd be again. So the small ones go together, and if there's only one of them, it needs company.

`inspect` calls itself for each file in the file. It's a net under the rope: it only finds the words that you know. The rope is `pack`.

And the bus company? It only wanted to know one number: 24.

## Try next

Let `inspect` find numbers, too: a telephone number can be written as `4408`, `44 08` or `44-08`. And think about `sums`: what can somebody calculate if you send a new count every week, and only one person has joined?
