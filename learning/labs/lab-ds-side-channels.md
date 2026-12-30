---
title: The hotel that says too much
kind: js
topic: Data
level: Medium
minutes: 35
read: ds-side-channels, ds-one-login
summary: No guest can open the booking of somebody else. But the numbers, the errors and the sums of this small hotel still tell who's staying there. Close the holes, one after the other.
---

## Story

Geeta and Babu have both booked a weekend in the same small hotel, for a rest. Neither of them has told the other one. On the page of the hotel, Geeta types Babu's telephone number, only for fun. *Your code is on its way*, it says.

Now she knows it. The page hasn't shown her any booking. It has only been friendly.

## Your task

The bookings, the telephone numbers, the queue `jobs` and the `log` are finished. Repair these functions:

1. **`newCode()`** gives the code for a new booking. Nobody may count or guess it. Take `crypto.randomUUID()`.
2. **`openBooking(guest, code)`** opens your own booking. If it belongs to somebody else, the answer must be **exactly the same** as for a booking that doesn't exist: status 404.
3. **`askForCode(phone)`** is the sign-in. Each number gets the same sentence. And for each number, there's the same work: one entry in `jobs`. Another part of the program looks later if the number is known.
4. **`safely(work)`** does some work and gives back `{ status: 200, text }`. If there's an error, the guest gets status 500 and a short sentence with a number. The real message goes into the log, as `{ number, message }`, with the same number. Take a random one with at least 4 characters. Numbers in a row would tell how many errors there are.
5. **`report(groups)`** shows sums. A group looks like `{ name: "North", people: 9, sum: 90 }`. The answer looks like `{ total: 90, groups: [{ name: "North", sum: 90 }] }`. If a group has fewer than 5 people, its sum is `null`. But everybody can subtract the other groups from the total. So if the hidden groups **together** have fewer than 5 people, hide one more, the one with the fewest people of the others, and so on. If there's no other group left and it's still not enough, `total` is `null`, too.

## Starter

```js
// ---- Finished: the bookings, the telephone numbers and a queue ----
const BOOKINGS = [
  { code: "k7-moon", guest: "geeta", room: 12 },
  { code: "p2-lamp", guest: "babu", room: 7 },
];
const PHONES = { "4401": "geeta", "4406": "babu" };
const jobs = [];   // what is in here gets done later, by another part of the program
const log = [];    // only the hotel can read this

// ---- Your part ----
let last = 2;
function newCode() {
  last = last + 1;                 // Look: what does a guest learn from the number 3?
  return String(last);
}

function openBooking(guest, code) {
  const b = BOOKINGS.find((x) => x.code === code);
  if (!b) return { status: 404, text: "There's no such booking" };
  if (b.guest !== guest) return { status: 403, text: "This booking belongs to somebody else" };
  return { status: 200, text: `Room ${b.room}` };
}

function askForCode(phone) {
  if (!Object.hasOwn(PHONES, phone)) return "We don't know this number";
  jobs.push(phone);
  return "Your code is on its way";
}

async function safely(work) {
  try {
    return { status: 200, text: await work() };
  } catch (e) {
    return { status: 500, text: e.message };   // Look: who reads this message?
  }
}

function report(groups) {
  return {
    total: groups.reduce((sum, g) => sum + g.sum, 0),
    groups: groups.map((g) => ({ name: g.name, sum: g.sum })),
  };
}

// What does the hotel tell a stranger?
console.log(openBooking("nobody", "k7-moon").text);
console.log(openBooking("nobody", "x9-door").text);
console.log(askForCode("4401"));
console.log(askForCode("9999"));
```

## Check

```js
test("The code of a booking can't be counted", async () => {
  const a = Array.from({ length: 50 }, () => String(newCode()));
  equal(new Set(a).size, 50, "Each booking needs a code of its own.");
  ok(a.every((c) => c.length >= 20), "The codes are so short that somebody could try them out. Take crypto.randomUUID().");
  ok(new Set(a.map((c) => c.slice(0, 8))).size > 45, "The codes all begin in the same way. Can somebody guess the next one?");
});

test("A guest opens their own booking", async () => {
  equal(openBooking("geeta", "k7-moon"), { status: 200, text: "Room 12" }, "Geeta must be able to open her own booking.");
});

test("Not yours looks like not there", async () => {
  const theirs = openBooking("geeta", "p2-lamp"), nothing = openBooking("geeta", "x9-door");
  equal(theirs, nothing, "Geeta can see from the answer that Babu's booking exists.");
  equal(nothing.status, 404, "For a booking that doesn't exist, the status is 404.");
});

test("Every telephone number gets the same answer", async () => {
  equal(askForCode("4401"), askForCode("9999"), "The words tell who is a guest in this hotel.");
});

test("Every telephone number goes the same way", async () => {
  jobs.length = 0; askForCode("4401"); const known = jobs.length;
  jobs.length = 0; askForCode("9999"); const unknown = jobs.length;
  equal([known, unknown], [1, 1], "For one number there's work to do, and for the other one there isn't. Somebody with a clock can see that.");
});

test("An error stays inside", async () => {
  equal(await safely(async () => "Good night"), { status: 200, text: "Good night" }, "If everything works, the result must come through.");
  log.length = 0;
  const secret = "duplicate key: spa_visits, guest babu, 9 October";
  const r = await safely(async () => { throw new Error(secret); });
  equal(r.status, 500, "The status must say that something broke.");
  ok(!JSON.stringify(r).match(/duplicate|spa|babu|October/i), "The guest can read the inside of the database.");
  equal(log.length, 1, "Now nobody can find the mistake. Write it into the log.");
  equal(log[0].message, secret, "The log needs the real message.");
  ok(String(log[0].number || "").length >= 4, "The number of the error needs at least 4 characters, and it should be random.");
  ok(r.text.includes(log[0].number), "The guest needs the same number that's in the log. Then you can find it.");
});

test("Small groups aren't shown", async () => {
  const r = report([{ name: "North", people: 9, sum: 90 }, { name: "South", people: 3, sum: 20 }, { name: "East", people: 2, sum: 30 }]);
  equal(r, { total: 140, groups: [{ name: "North", sum: 90 }, { name: "South", sum: null }, { name: "East", sum: null }] }, "Groups with fewer than five people get null, and the total stays.");
});

test("Nobody can subtract", async () => {
  const input = [{ name: "North", people: 9, sum: 40 }, { name: "South", people: 3, sum: 20 }, { name: "East", people: 6, sum: 70 }];
  equal(report(input), { total: 130, groups: [{ name: "North", sum: 40 }, { name: "South", sum: null }, { name: "East", sum: null }] }, "Only South is hidden, so the total minus the others gives it away. Also hide the group with the fewest people of the others.");
  const two = [{ name: "North", people: 9, sum: 40 }, { name: "South", people: 1, sum: 5 }, { name: "East", people: 1, sum: 8 }];
  equal(report(two).groups.map((g) => g.sum), [null, null, null], "South and East are only two people together. Each of them can calculate the other one.");
  equal(report([{ name: "South", people: 3, sum: 20 }]), { total: null, groups: [{ name: "South", sum: null }] }, "There's only one small group. Then the total is its sum, so hide the total, too.");
  equal(report([{ name: "North", people: 9, sum: 90 }, { name: "East", people: 6, sum: 70 }]), { total: 160, groups: [{ name: "North", sum: 90 }, { name: "East", sum: 70 }] }, "If all groups are big enough, all of them can be shown.");
});
```

## Hint 1

In `openBooking`, look for the code **and** the guest in the same step. Then there's only one way to find nothing, and only one answer for it.

## Hint 2

In `askForCode`, take out the question if the number is known. Always push it into `jobs`, and always say the same sentence. In `safely`, make a short number, for example with `crypto.randomUUID().slice(0, 8)`. Write it into the log and into the sentence.

## Hint 3

For `report`, first collect the groups with fewer than 5 people. Sort the others by `people`. As long as the hidden groups have fewer than 5 people together, move the first one of the others to them. At the end, go through all groups in their old order, and write `null` for the ones that you've collected. If the hidden groups are still too small, the total is `null`.

## Solution

```js
// ---- Finished: the bookings, the telephone numbers and a queue ----
const BOOKINGS = [
  { code: "k7-moon", guest: "geeta", room: 12 },
  { code: "p2-lamp", guest: "babu", room: 7 },
];
const PHONES = { "4401": "geeta", "4406": "babu" };
const jobs = [];   // what is in here gets done later, by another part of the program
const log = [];    // only the hotel can read this

function newCode() {
  return crypto.randomUUID();
}

function openBooking(guest, code) {
  const b = BOOKINGS.find((x) => x.code === code && x.guest === guest);
  if (!b) return { status: 404, text: "There's no such booking" };
  return { status: 200, text: `Room ${b.room}` };
}

function askForCode(phone) {
  jobs.push(phone);
  return "If we know this number, a code is on its way";
}

async function safely(work) {
  try {
    return { status: 200, text: await work() };
  } catch (e) {
    const number = crypto.randomUUID().slice(0, 8);
    log.push({ number, message: e.message });
    return { status: 500, text: `That didn't work. Number ${number}`, number };
  }
}

function report(groups) {
  const hidden = new Set(groups.filter((g) => g.people < 5));
  const others = groups.filter((g) => !hidden.has(g)).sort((a, b) => a.people - b.people);
  const people = () => [...hidden].reduce((n, g) => n + g.people, 0);
  while (hidden.size && people() < 5 && others.length) hidden.add(others.shift());
  const safe = !hidden.size || people() >= 5;
  return {
    total: safe ? groups.reduce((sum, g) => sum + g.sum, 0) : null,
    groups: groups.map((g) => ({ name: g.name, sum: hidden.has(g) ? null : g.sum })),
  };
}

console.log(openBooking("nobody", "k7-moon").text);
console.log(openBooking("nobody", "x9-door").text);
console.log(askForCode("4401"));
console.log(askForCode("9999"));
```

## Why it works

All five functions still do their work. They only stop talking about other people.

- **A random code** has no neighbours. From your own code, you can't learn how many others there are.
- **One search, one answer.** If the program itself doesn't know the difference between *not yours* and *not there*, it can't give it away.
- **The same work for each number** also closes the way with the clock. If only the words are the same, the time still tells it.
- **The number of the error** helps the hotel to find the real message. The guest doesn't need it.
- **The hidden groups** protect each other. From the total, you only learn the sum of at least five people.

It isn't perfect. If you see this report every month, you can still learn something when one person leaves. So the best question comes before the code: who needs this sum?

## Try next

- Let `askForCode` stop after five tries from the same guest. Which answer do you give then?
- Add a second total to the report, for example without North. What can somebody calculate now?
- Read the [chapter](#ds-side-channels), and make a list for your own app: what does it tell without showing it?
