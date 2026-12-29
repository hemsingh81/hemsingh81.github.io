---
title: The library that counted twice
kind: js
topic: Data
level: Medium
minutes: 35
read: st-memory
summary: A small library van sends its loans over a weak network, and some of them come in twice. Build a memory that finds the duplicates, give it a limit, and make a table that isn't harmed by a second time.
---

## Story

A library van drives through the villages. Usha sits at the back and scans each book that somebody takes. The scanner sends a message to the town. The network is weak out there. If no answer comes, the scanner sends the message again.

In the town, Shyam makes the list of the most popular books. In May, a cookbook was at the top, far ahead of all the others. Shyam ordered ten more. They're still on the shelf. Nobody had read the cookbook so often. It was only borrowed where the network is worst.

## Your task

A message looks like this: `{ id: "s1-7", reader: "Lata", book: "Cooking", time: 95 }`. `id` was given by the scanner, and it stays the same when the message is sent again. `time` is the minute of scanning. The messages are in the order in which they **came in**.

1. **`unique(messages)`** gives back the messages without duplicates, in the same order. The first copy stays. Only the `id` decides. Two messages that look alike but have different ids both stay.
2. **`createMemory(keep)`** gives back an object that remembers ids for `keep` minutes. It has two functions. `seen(id, now)` answers `true` if this id was already there and hasn't been forgotten, or else `false`, and then it remembers the id with the time `now`. An id is forgotten when `keep` minutes **or more** have gone by since it was remembered. `size(now)` says how many ids are still remembered at the time `now`. Forgotten ids must really be deleted.
3. **`newerOnly(messages)`** needs only one number for each scanner. The scanner is the part of the id before the `-`, and the number after it always goes up: `"s1-7"` comes after `"s1-6"`. Keep a message only if its number is higher than the highest one so far from the same scanner.
4. **`put(table, loan)`** writes a loan into a table, and a second time does no harm. `table` is an object, and the key is the `id`. Give back a **new** table, and don't change the old one.
5. **`lastPlace(events)`** finds out where the van is. Each event looks like `{ van, place, time }`. For each van, give back the place with the newest time: `{ "A": "Amla" }`. An older event that comes in later must not replace a newer one.

Don't change the list of messages.

## Starter

```js
// Look: this is the program from May. It thinks that two messages
// are the same if the reader and the book are the same.
function unique(messages) {
  const names = messages.map((message) => message.reader + message.book);
  return messages.filter((message, i) => names.indexOf(names[i]) === i);
}

function createMemory(keep) {
  return {
    seen(id, now) { return false; },
    size(now) { return 0; },
  };
}

function newerOnly(messages) {
  return messages;
}

function put(table, loan) {
  return table;
}

function lastPlace(events) {
  return {};
}

// Try it: Lata takes the same book again a month later. That's a new loan.
const messages = [
  { id: "s1-1", reader: "Lata", book: "Cooking", time: 10 },
  { id: "s1-1", reader: "Lata", book: "Cooking", time: 10 },
  { id: "s1-2", reader: "Lata", book: "Cooking", time: 43210 },
];
console.log(unique(messages).length, "loans. It should be 2.");
```

## Check

```js
const checkLoan = (id, reader, book, time) => ({ id, reader, book, time });
const checkDay = () => [checkLoan("s1-1", "Lata", "Cooking", 10), checkLoan("s2-1", "Raju", "Trains", 11), checkLoan("s1-1", "Lata", "Cooking", 10), checkLoan("s1-2", "Lata", "Cooking", 900), checkLoan("s2-1", "Raju", "Trains", 11)];

test("The id decides, and not the content", () => {
  equal(unique(checkDay()).map((m) => m.id), ["s1-1", "s2-1", "s1-2"], "s1-1 and s2-1 came twice. s1-2 only looks like s1-1.");
  equal(unique([]), [], "No messages, no loans.");
});

test("The memory knows what it has seen", () => {
  const memory = createMemory(60);
  equal([memory.seen("a", 0), memory.seen("b", 1), memory.seen("a", 2)], [false, false, true], "The first time it's false, the second time it's true.");
  equal(memory.size(2), 2, "Two different ids are remembered.");
});

test("The memory forgets in time", () => {
  const memory = createMemory(10);
  memory.seen("a", 0);
  equal(memory.seen("a", 9), true, "After 9 minutes, it still knows a.");
  equal(memory.seen("a", 10), false, "10 minutes have gone by since a was remembered. It's forgotten, and it's new again.");
  equal(memory.seen("a", 19), true, "At 10, it was remembered again.");
});

test("The memory doesn't grow forever", () => {
  const memory = createMemory(5);
  for (let minute = 0; minute < 1000; minute++) memory.seen("loan-" + minute, minute);
  equal(memory.size(999), 5, "Only the ids from the minutes 995 to 999 are left.");
  equal(memory.size(5000), 0, "Much later, nothing is left.");
});

test("One number for each scanner is enough, if the order is right", () => {
  equal(newerOnly(checkDay()).map((m) => m.id), ["s1-1", "s2-1", "s1-2"], "The same result as unique, with only two numbers in the memory.");
  equal(newerOnly([checkLoan("s1-9", "A", "X", 1), checkLoan("s1-10", "A", "Y", 2)]).length, 2, "10 is higher than 9. Compare numbers, not text.");
  equal(newerOnly([checkLoan("s1-2", "A", "X", 2), checkLoan("s1-1", "A", "Y", 1)]).map((m) => m.id), ["s1-2"], "That's the price: s1-1 was a real loan, but it came too late.");
});

test("Writing twice does no harm", () => {
  const empty = {};
  const once = put(empty, checkLoan("s1-1", "Lata", "Cooking", 10));
  const twice = put(once, checkLoan("s1-1", "Lata", "Cooking", 10));
  equal(Object.keys(once).length, 1, "One loan is in the table.");
  equal(twice, once, "The second time changes nothing.");
  equal(empty, {}, "The old table stays as it was.");
});

test("An old place never replaces a new one", () => {
  equal(lastPlace([{ van: "A", place: "Kheda", time: 5 }, { van: "A", place: "Amla", time: 9 }, { van: "B", place: "Nala", time: 1 }]), { A: "Amla", B: "Nala" }, "Each van has its own last place.");
  equal(lastPlace([{ van: "A", place: "Amla", time: 9 }, { van: "A", place: "Kheda", time: 5 }]), { A: "Amla" }, "The message from Kheda came in later, but it's older.");
});

test("The messages stay as they are", () => {
  const day = checkDay();
  unique(day);
  newerOnly(day);
  equal(day, checkDay(), "Give back a new list, and don't change the old one.");
});
```

## Hint 1

For `unique`, you need a `Set`. For each message, ask `set.has(message.id)`. If it isn't there, add it and keep the message.

## Hint 2

For the memory, a `Map` is better than a `Set`, because it can keep a time for each id. Write a small function `forget(now)` that goes through the map and deletes all entries with `now - time >= keep`. Call it at the beginning of `seen` and of `size`.

## Hint 3

`"s1-10".split("-")` gives you `["s1", "10"]`. Turn the second part into a number with `Number(...)`. As text, `"10"` comes before `"9"`.

For `put`, one line is enough: `{ ...table, [loan.id]: loan }`.

## Solution

```js
function unique(messages) {
  const ids = new Set();
  return messages.filter((message) => {
    if (ids.has(message.id)) return false;
    ids.add(message.id);
    return true;
  });
}

function createMemory(keep) {
  const times = new Map();
  const forget = (now) => {
    for (const [id, time] of times) if (now - time >= keep) times.delete(id);
  };
  return {
    seen(id, now) {
      forget(now);
      if (times.has(id)) return true;
      times.set(id, now);
      return false;
    },
    size(now) {
      forget(now);
      return times.size;
    },
  };
}

function newerOnly(messages) {
  const highest = {};
  return messages.filter((message) => {
    const [scanner, text] = message.id.split("-"), number = Number(text);
    if (number <= (highest[scanner] ?? -Infinity)) return false;
    highest[scanner] = number;
    return true;
  });
}

function put(table, loan) {
  return { ...table, [loan.id]: loan };
}

function lastPlace(events) {
  const newest = {};
  for (const event of events) {
    if (!newest[event.van] || event.time > newest[event.van].time) newest[event.van] = event;
  }
  return Object.fromEntries(Object.entries(newest).map(([van, event]) => [van, event.place]));
}
```

## Why it works

The program from May looked at the content. So it lost real loans, because people like to read a book again. The `id` is different: the scanner makes it once, at the moment of scanning. When the message is sent again, the id is the same.

`createMemory` and `newerOnly` answer the same question with different memories. The first one needs an entry for each loan, but it can forget. The second one needs only one number for each scanner. For that, it trusts the order. If the order isn't right, it throws away a real loan, and it doesn't even notice.

And `put` needs no memory at all. The table is the memory. The second copy finds its place already taken by itself.

## Try next

How long must `keep` be? Usha's van is sometimes in the mountains from Monday to Wednesday, without any network. In the evening of the third day, everything is sent, and perhaps sent twice. Your memory counts from the moment when a message **came in**. Does it need three days, or is one hour enough? Think about it first, and then build a small list of messages that proves it.
