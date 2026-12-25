---
title: One word, five calls, and an old list
kind: js
topic: Frontend
level: Medium
minutes: 25
read: why-short, react-effects
summary: Wait until the customer stops typing, call the API once, and forget an old answer from the moment the text changes.
---

## Story

Pooja repairs the search box of Mango Basket. It called the API with each key press, so "mango" was five calls. Now it waits for 300 milliseconds, and it numbers each search, so that a late answer can't replace a newer one. Pooja is happy.

Then Suresh from operations shows the numbers: there are still several calls for one word, only a bit later. And Asha, a customer, reports something strange. She searched for "mango", changed the text to "milk powder", and while she was still typing, a list of mangoes appeared. Both parts of the repair look right. Both have a gap.

## Your task

Repair `createSearchBox({ load, show, clock, pause })`. It returns `onInput(text)`, which runs at each key press with the full text of the box. `load(text)` returns a promise with the results. In this lab, it never fails.

1. Call `load` only when no key was pressed for `pause` milliseconds, and only with the last text.
2. With fewer than 3 letters, call `show([])` at once and don't call `load`.
3. When the text changes, every older search is out of date, from this moment on. Its answer must never be shown.

Use `clock.setTimeout(fn, ms)` and `clock.clearTimeout(id)`. They work like the normal ones, but the checks can move the time forward.

## Starter

```js
function createSearchBox({ load, show, clock, pause = 300 }) {
  let newest = 0;

  return function onInput(text) {
    // Work here
    if (text.length < 3) {
      show([]);
      return;
    }

    clock.setTimeout(async () => {
      const mine = ++newest;             // the number of this search
      const results = await load(text);
      if (mine === newest) show(results);
    }, pause);
  };
}

// The customer types "mango", one key every 50 milliseconds.
const realClock = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id),
};
const onInput = createSearchBox({
  load: async (text) => { console.log("API call:", text); return ["results for " + text]; },
  show: (results) => console.log("shown:", results),
  clock: realClock,
  pause: 300,
});
["m", "ma", "man", "mang", "mango"].forEach((text, i) => setTimeout(() => onInput(text), i * 50));
await new Promise((done) => setTimeout(done, 700));
```

## Check

```js
// A box with its own time. The check decides when time passes and when an answer comes.
const checkBox = () => {
  const box = { calls: [], shown: [] };
  let now = 0, nextId = 1, timers = [];
  const answers = [];
  const clock = {
    setTimeout: (fn, ms = 0) => { timers.push({ id: nextId, at: now + ms, fn }); return nextId++; },
    clearTimeout: (id) => { timers = timers.filter((t) => t.id !== id); },
  };
  const onInput = createSearchBox({
    load: (text) => new Promise((good) => { box.calls.push(text); answers.push({ text, good }); }),
    show: (results) => { box.shown.push(results); },
    clock, pause: 300,
  });
  box.type = (text) => { onInput(text); };
  box.pass = async (ms) => {
    const end = now + ms;
    for (;;) {
      const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!next) break;
      timers = timers.filter((t) => t !== next);
      now = next.at;
      next.fn();
      await wait(1);
    }
    now = end;
  };
  box.answer = async (text) => {
    answers.filter((a) => a.text === text).forEach((a) => a.good(["results for " + text]));
    await wait(2);
  };
  box.lists = () => box.shown.filter((list) => list.length > 0);
  return box;
};

test("A word that is typed quickly is one call, with the full word", async () => {
  const box = checkBox();
  for (const text of ["m", "ma", "man", "mang", "mango"]) {
    box.type(text);
    await box.pass(50);
  }
  await box.pass(1000);
  equal(box.calls, ["mango"], "The customer typed five letters without a break. These calls went to the API:");
  await box.answer("mango");
  equal(box.lists(), [["results for mango"]], "The answer for \"mango\" must be on the page.");
});

test("Each key press starts the pause again", async () => {
  const box = checkBox();
  box.type("mil");
  await box.pass(200);
  box.type("milk");
  await box.pass(200);
  equal(box.calls, [], "400 milliseconds have passed, but the last key came only 200 milliseconds ago.");
  await box.pass(100);
  equal(box.calls, ["milk"], "Now it was quiet for 300 milliseconds.");
});

test("Two searches with a break between them are two calls", async () => {
  const box = checkBox();
  box.type("rice");
  await box.pass(300);
  await box.answer("rice");
  box.type("tea bags");
  await box.pass(300);
  await box.answer("tea bags");
  equal(box.calls, ["rice", "tea bags"]);
  equal(box.lists(), [["results for rice"], ["results for tea bags"]], "Both answers came in time.");
});

test("A late answer doesn't replace the answer of the new search", async () => {
  const box = checkBox();
  box.type("mango");
  await box.pass(300);
  box.type("milk powder");
  await box.pass(300);
  await box.answer("milk powder");
  await box.answer("mango");
  equal(box.lists(), [["results for milk powder"]], "The answer for \"mango\" came last, but the box says \"milk powder\".");
});

test("An old answer isn't shown while the customer is still typing", async () => {
  const box = checkBox();
  box.type("mango");
  await box.pass(300);
  box.type("milk");
  await box.pass(100);
  await box.answer("mango");
  equal(box.lists(), [], "The box already says \"milk\". The new search hasn't started yet, and an answer for \"mango\" arrives.");
  await box.pass(200);
  await box.answer("milk");
  equal(box.lists(), [["results for milk"]], "Now the answer for \"milk\" is there.");
});

test("When the box is nearly empty, nothing old comes back", async () => {
  const waiting = checkBox();
  waiting.type("mango");
  await waiting.pass(100);
  waiting.type("ma");
  equal(waiting.shown, [[]], "With two letters, the list must be empty at once.");
  await waiting.pass(1000);
  equal(waiting.calls, [], "The text was made shorter before the pause was over.");

  const running = checkBox();
  running.type("mango");
  await running.pass(300);
  running.type("");
  await running.answer("mango");
  equal(running.shown, [[]], "The customer has emptied the box, and then the answer for \"mango\" arrives.");
});
```

## Hint 1

Run the starter and count the calls. Each key press starts its own timer. Does anybody stop the timer of the key before?

## Hint 2

Now write the times on paper. "mango" is searched. The customer types "milk", and the answer for "mango" arrives 100 milliseconds later. Which number does `newest` have at this moment? When does it change, and when should it change?

## Hint 3

Do two things in the first lines of `onInput`, before the check of the length: `clock.clearTimeout(timer)` with a `let timer` outside of `onInput`, and `const mine = ++newest;`. Then remove the second line from the timer function.

## Solution

```js
function createSearchBox({ load, show, clock, pause = 300 }) {
  let newest = 0; // the number of the newest key press
  let timer;      // the one timer that is still waiting

  return function onInput(text) {
    clock.clearTimeout(timer);
    const mine = ++newest; // from now on, everything older is out of date

    if (text.length < 3) {
      show([]);
      return;
    }

    timer = clock.setTimeout(async () => {
      const results = await load(text);
      if (mine === newest) show(results);
    }, pause);
  };
}
```

## Why it works

Debounce means that one timer starts again with each key. If you forget to stop the old one, you only move all calls 300 milliseconds later.

The second gap is made by the first repair. Without a pause, a key press and its search happen at the same moment. With a pause, there are 300 milliseconds in which the box has a new text, but no new search. So the number must belong to the key press, not to the search.

In a real page, also stop the old request with an `AbortController`. In RxJS, `debounceTime` and `switchMap` are the usual pair. But `switchMap` after `debounceTime` changes only when the pause is over, so this gap exists there too.

## Try next

Put the number back into the timer function and run the checks. Only two of them fail. Would your own tests have found these two?
