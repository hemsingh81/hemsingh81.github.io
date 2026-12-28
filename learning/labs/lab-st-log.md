---
title: The parcel book
kind: js
topic: Data
level: Medium
minutes: 30
read: st-log
summary: Asha looks after the parcels for a big house with ninety flats. Build a small log for her, with several books, a bookmark for each reader, and a rule for old pages. Then nobody takes a line away from anybody else.
---

## Story

Ninety families live in the big house. Asha sits at the door, and she takes in their parcels. For each parcel, she writes a line into a book.

Two people read this book. Sonu carries the parcels upstairs, and he reads it many times a day. The office reads it once a week, because it must count the parcels. Until now, Sonu tore out each page when he had finished it. On Friday, the office found an empty book. "How many parcels were there?" Nobody knew.

And there's one more problem. In the festival season, three people write at the same time. So there are three books now.

## Your task

`makeLog({ books })` gives back an object with five functions. A parcel looks like this: `{ flat: 17, from: "bakery" }`.

1. **`append(parcel, time)`** writes the parcel at the end of a book. The flat chooses the book: `flat % books`. It gives back `{ book, line }`. In each book, the first line has the number 0. The time is in hours.
2. **`join(reader, where)`** adds a new reader. With `"oldest"`, it begins at the oldest line that's still there. With `"newest"`, it gets only the parcels that come after this moment. If the reader is already there, nothing changes.
3. **`read(reader, book, max)`** gives back the next lines, at most `max` of them, as `{ line, parcel }`. It doesn't move the bookmark. So if you ask twice, you get the same lines twice.
4. **`done(reader, book, line)`** says: this line is finished. The reader's bookmark in this book now stands at the line after it. The other books don't change, and a bookmark never goes back.
5. **`forget(before)`** throws away all lines that were written before this time. The other lines keep their numbers! A reader that was too slow goes on at the oldest line that's still there.

## Starter

```js
function makeLog({ books }) {
  // One list for each book. What else must the log remember?
  const pages = Array.from({ length: books }, () => []);

  function append(parcel, time) {
    pages[0].push(parcel);
    return { book: 0, line: pages[0].length - 1 };
  }

  function join(reader, where) {}

  function read(reader, book, max) {
    return pages[book].splice(0, max).map((parcel, line) => ({ line, parcel }));
  }

  function done(reader, book, line) {}

  function forget(before) {}

  return { append, join, read, done, forget };
}

// Try it: Sonu reads first, then the office.
const log = makeLog({ books: 3 });
log.join("Sonu", "oldest");
log.join("office", "oldest");
[17, 8, 17].forEach((flat, i) => console.log(log.append({ flat, from: "shop " + i }, 9 + i)));
console.log("Sonu:", log.read("Sonu", 2, 10));
console.log("office:", log.read("office", 2, 10));
```

## Check

```js
// A log with three books and some parcels, one each hour from nine o'clock. All flats here belong to book 2.
const checkBook = (flats = [17, 8, 17, 23]) => {
  const log = makeLog({ books: 3 });
  flats.forEach((flat, i) => log.append({ flat, from: "shop " + i }, 9 + i));
  return log;
};
const checkLines = (rows) => rows.map((row) => row.line);

test("The flat chooses the book, and each book counts for itself", () => {
  const log = makeLog({ books: 3 });
  const got = [17, 31, 17, 39, 31].map((flat, i) => log.append({ flat, from: "x" }, 9 + i));
  equal(got, [{ book: 2, line: 0 }, { book: 1, line: 0 }, { book: 2, line: 1 }, { book: 0, line: 0 }, { book: 1, line: 1 }], "Use flat % books. In each book, the lines begin at 0.");
});

test("Two readers don't take anything away from each other", () => {
  const log = checkBook();
  log.join("Sonu", "oldest");
  log.join("office", "oldest");
  equal(log.read("Sonu", 2, 2).map((row) => row.parcel.flat), [17, 8], "Sonu gets the first two parcels of book 2.");
  log.done("Sonu", 2, 1);
  equal(checkLines(log.read("Sonu", 2, 10)), [2, 3], "Lines 0 and 1 are done, so Sonu goes on at line 2.");
  equal(checkLines(log.read("office", 2, 10)), [0, 1, 2, 3], "The office hasn't read anything yet. All four lines must still be there.");
});

test("Reading alone doesn't move the bookmark", () => {
  const log = checkBook();
  log.join("Sonu", "oldest");
  log.read("Sonu", 2, 3);
  equal(checkLines(log.read("Sonu", 2, 3)), [0, 1, 2], "Sonu fell asleep before he had finished. He must get the same lines again.");
});

test("A bookmark never goes back", () => {
  const log = checkBook();
  log.join("Sonu", "oldest");
  log.done("Sonu", 2, 2);
  log.done("Sonu", 2, 0);
  equal(checkLines(log.read("Sonu", 2, 10)), [3], "Line 2 is done. A late message about line 0 changes nothing.");
});

test("Each reader has a bookmark in each book", () => {
  const log = checkBook([17, 31, 8, 16, 23]); // book 2: 17, 8, 23. Book 1: 31, 16.
  log.join("Sonu", "oldest");
  log.join("late", "newest");
  log.done("Sonu", 2, 1);
  equal(checkLines(log.read("Sonu", 1, 10)), [0, 1], "Sonu has finished two lines in book 2. In book 1, he hasn't read anything yet.");
  log.append({ flat: 31, from: "new" }, 20);
  equal(checkLines(log.read("late", 1, 10)), [2], "Each book has its own end. In book 1, the next line was 2.");
  log.forget(11);
  equal(checkLines(log.read("Sonu", 1, 10)), [1, 2], "Old lines must go away in all the books. Line 0 of book 1 was from ten o'clock.");
});

test("A new reader begins where you say", () => {
  const log = checkBook();
  log.join("alarm", "newest");
  equal(log.read("alarm", 2, 10), [], "With newest, the old parcels don't count.");
  log.append({ flat: 8, from: "late" }, 20);
  equal(checkLines(log.read("alarm", 2, 10)), [4], "The first parcel after joining is line 4.");
  log.join("alarm", "oldest");
  equal(checkLines(log.read("alarm", 2, 10)), [4], "The reader is already there. Joining again must not change its bookmark.");
});

test("Old pages go away, but the lines keep their numbers", () => {
  const log = checkBook();
  log.join("Sonu", "oldest");
  log.join("office", "oldest");
  log.done("Sonu", 2, 2);
  log.forget(11);
  equal(checkLines(log.read("office", 2, 10)), [2, 3], "The lines from nine and ten o'clock are gone. The office goes on at the oldest one, and it's still line 2.");
  equal(checkLines(log.read("Sonu", 2, 10)), [3], "Sonu was faster. Nothing changes for Sonu.");
  equal(log.append({ flat: 17, from: "new" }, 13), { book: 2, line: 4 }, "The next line is 4, even after two lines have been thrown away.");
});

test("Even an empty book goes on counting", () => {
  const log = checkBook();
  log.forget(100);
  equal(log.append({ flat: 17, from: "new" }, 101), { book: 2, line: 4 }, "All four lines are gone, but the next number is still 4.");
  log.join("late", "oldest");
  equal(checkLines(log.read("late", 2, 10)), [4], "The oldest line that's still there is line 4.");
});
```

## Hint 1

`splice` takes lines out of the list, and that's what Sonu did with the pages. Use `slice`, or `filter`. Then the bookmark of each reader must live somewhere else, for example in a `Map`: reader → one number for each book.

## Hint 2

When you throw away old lines, the place in the list and the number of the line aren't the same any more. The simplest way: write the number into each line when you add it, and keep one counter for each book. The counter never goes back.

## Hint 3

With numbers inside the lines, `read` is short: take all the lines with a number that isn't smaller than the bookmark, and cut the list at `max`. Then a reader that was too slow goes on at the oldest line by itself.

## Solution

```js
function makeLog({ books }) {
  const pages = Array.from({ length: books }, () => []);
  const next = Array(books).fill(0); // for each book: the number of the next line
  const bookmarks = new Map(); // reader -> for each book: the next line to read

  function append(parcel, time) {
    const book = parcel.flat % books;
    const line = next[book]++;
    pages[book].push({ line, time, parcel });
    return { book, line };
  }

  function join(reader, where) {
    if (bookmarks.has(reader)) return;
    bookmarks.set(reader, where === "newest" ? [...next] : Array(books).fill(0));
  }

  function read(reader, book, max) {
    const from = bookmarks.get(reader)[book];
    return pages[book]
      .filter((row) => row.line >= from)
      .slice(0, max)
      .map(({ line, parcel }) => ({ line, parcel }));
  }

  function done(reader, book, line) {
    const marks = bookmarks.get(reader);
    marks[book] = Math.max(marks[book], line + 1);
  }

  function forget(before) {
    pages.forEach((page, book) => (pages[book] = page.filter((row) => row.time >= before)));
  }

  return { append, join, read, done, forget };
}
```

## Why it works

The log knows nothing about finished work. It only knows lines and their numbers. Who has read what is written in `bookmarks`, and each reader has its own numbers there. That's why Sonu and the office can't disturb each other.

`read` and `done` are two steps. If Sonu falls asleep between them, he gets the same parcels again. That's a bit more work, but no parcel is forgotten.

And the numbers never begin again. A bookmark is only a number. If line 4 were suddenly called line 0, all the bookmarks would point to the wrong place. Kafka and Event Hubs do it in the same way: old events disappear, and the numbers go on.

## Try next

The office was away for a long time, and `forget` threw away lines that it hadn't read. Nobody tells it! Let `read` say how many lines are missing. How do you find out? Compare the bookmark with the number of the first line that you give back.
