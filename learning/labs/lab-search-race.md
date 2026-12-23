---
title: The search box that shows the wrong answer
kind: js
topic: Frontend
level: Medium
minutes: 25
read: ng-rxjs, react-effects
summary: Old answers can come after new ones, so show only the answer of the newest search.
---

## Story

Karan builds a search box for a grocery shop. It searches while the customer types. Asha types "ri" and then "rice". She sees rice for a moment, and then the list changes to rings and ribbons. The box says "rice", but the list is wrong. Karan can't repeat it on his fast computer. Then he makes his network slow, and he sees it. The search for "ri" has many results, so its answer needs more time. It arrives after the answer for "rice" and takes its place. The answers don't come in the order of the questions.

## Your task

Repair `createSearch({ load, show, showError })`. It returns a function `search(text)`. `load(text)` returns a promise with the results.

1. Call `show(results)` only for the newest search. Forget the answer of every older search.
2. If the newest search fails, call `showError(error)`. If an older search fails, do nothing.
3. Two search boxes on one page must not disturb each other.

## Starter

```js
function createSearch({ load, show, showError }) {
  return async function search(text) {
    try {
      const results = await load(text);
      // This part hurt us: maybe there is a newer search by now.
      show(results);
    } catch (error) {
      showError(error);
    }
  };
}

// A slow and a fast answer. Look at the order in the output.
function fakeLoad(text) {
  const time = text === "ri" ? 60 : 20;
  return new Promise((done) => setTimeout(() => done("results for " + text), time));
}

const typeHere = createSearch({
  load: fakeLoad,
  show: (results) => console.log("shown:", results),
  showError: (error) => console.log("error:", error.message),
});
typeHere("ri");
typeHere("rice");
```

## Check

```js
// A search box where the check decides when each answer comes.
const checkBox = () => {
  const box = { shown: [], errors: [], open: {} };
  const search = createSearch({
    load: (text) => new Promise((good, bad) => { box.open[text] = { good, bad }; }),
    show: (results) => { box.shown.push(results); },
    showError: (error) => { box.errors.push(error.message); },
  });
  box.type = (text) => { Promise.resolve(search(text)).catch(() => {}); };
  box.answer = async (text) => { box.open[text].good("results for " + text); await wait(5); };
  box.fail = async (text) => { box.open[text].bad(new Error("no answer for " + text)); await wait(5); };
  return box;
};

test("One search shows its results", async () => {
  const box = checkBox();
  box.type("rice");
  await box.answer("rice");
  equal(box.shown, ["results for rice"]);
});

test("A late answer of an old search isn't shown", async () => {
  const box = checkBox();
  box.type("ri");
  box.type("rice");
  await box.answer("rice");
  await box.answer("ri");
  equal(box.shown, ["results for rice"], "\"rice\" is the newest search. \"ri\" came too late.");
});

test("An old answer isn't shown while the new search is still running", async () => {
  const box = checkBox();
  box.type("ri");
  box.type("rice");
  await box.answer("ri");
  equal(box.shown, [], "The box already says \"rice\".");
  await box.answer("rice");
  equal(box.shown, ["results for rice"], "Now the right answer is here.");
});

test("Only the error of the newest search is shown", async () => {
  const box = checkBox();
  box.type("ri");
  box.type("rice");
  await box.fail("ri");
  equal(box.errors, [], "The old search failed, but nobody waits for it any more.");
  await box.fail("rice");
  equal(box.errors, ["no answer for rice"], "The newest search failed.");
});

test("A new search works after an old one is finished", async () => {
  const box = checkBox();
  box.type("rice");
  await box.answer("rice");
  box.type("tea");
  await box.answer("tea");
  equal(box.shown, ["results for rice", "results for tea"]);
});

test("Two search boxes don't disturb each other", async () => {
  const shop = checkBox();
  const help = checkBox();
  shop.type("rice");
  help.type("refund");
  await shop.answer("rice");
  await help.answer("refund");
  equal([shop.shown, help.shown], [["results for rice"], ["results for refund"]], "Each box needs its own memory.");
});
```

## Hint 1

Give each search a number: 1, 2, 3 and so on. When an answer arrives, you can ask: is my number still the newest one?

## Hint 2

You need two variables. One lives outside of `search`, but inside of `createSearch`: the newest number. The other one lives inside of `search`: the number of this one search.

## Hint 3

Write `let newest = 0;` in `createSearch`. In `search`, start with `const mine = ++newest;` before the `await`. After the `await`, use `if (mine === newest) show(results);`. Do the same check in the `catch` part.

## Solution

```js
function createSearch({ load, show, showError }) {
  let newest = 0; // one counter for each search box

  return async function search(text) {
    const mine = ++newest; // the number of this search

    try {
      const results = await load(text);
      if (mine === newest) show(results);
    } catch (error) {
      if (mine === newest) showError(error);
    }
  };
}
```

## Why it works

After an `await`, time has passed, and the world can be different. So you must ask again if the answer is still wanted. Each search keeps its own number, and only the newest number may change the page.

In Angular with RxJS, `switchMap` does this for you. In React, a cleanup function in `useEffect` or a library such as TanStack Query does it. You can also stop the old request with an `AbortController`. That saves network work, too. Most teams also wait a short time after the last key, for example 300 ms, before they search. This is called debounce. It makes fewer requests, but it does not repair the race. You need both.

## Try next

Give `load` a second argument, `signal`, from a new `AbortController` for each search. Call `abort()` on the old one when a new search starts. Watch that an aborted search ends in the `catch` part.
