---
title: The like that came back
kind: js
topic: Frontend
level: Medium
minutes: 30
read: react-server-state, react-state
summary: Show a like at once, undo it when the server says no, and stay right when somebody clicks twice.
---

## Story

Pooja builds the like button of a video app. The server needs half a second, so she shows the red heart at once and saves later. This is called an optimistic update. It feels fast.

Then Asha writes to support. She taps the heart by mistake and quickly taps again to remove it. The heart is grey. After a new start of the app, it is red again! Two requests were on the way together, and the older one arrived last. On a train with bad internet, it is even stranger: after an error, the heart shows the wrong colour and the number is wrong by one.

## Your task

Repair `createLikeButton({ liked, count, save, show, showError })`. It returns `{ click }`. `save(value)` sends `true` or `false` to the server and returns a promise. `liked` and `count` are the values of the server at the start.

1. Each `click()` changes the heart and the number at once: call `show({ liked, count })` before the server answers.
2. Never have two saves on the way at the same time. If the user clicks during a save, wait for its end. Then send only the last value that the user chose, and only if the server has another value.
3. If a save fails and the user hasn't changed the heart since then, show the last value that the server accepted, and call `showError()`.

## Starter

```js
function createLikeButton({ liked, count, save, show, showError }) {
  async function click() {
    liked = !liked;
    count += liked ? 1 : -1;
    show({ liked, count });

    try {
      // Work here: when may this save start?
      await save(liked);
    } catch (error) {
      // Work here: which value do we show now?
      liked = !liked;
      show({ liked, count });
      showError();
    }
  }
  return { click };
}

// A server where the first request is slow. The second one overtakes it.
let onServer = false;
const times = [6, 1];
const button = createLikeButton({
  liked: false,
  count: 7,
  save: async (value) => {
    await new Promise((done) => setTimeout(done, times.shift() ?? 1));
    onServer = value;
    console.log("server saved:", onServer);
  },
  show: (state) => console.log("screen:", state),
  showError: () => console.log("Sorry, please try again."),
});
button.click();
button.click();
```

## Check

```js
// A button where the check decides when each save ends
const checkButton = (liked = false, count = 7) => {
  const box = { screens: [], saves: [], errors: 0, open: [], most: 0 };
  const button = createLikeButton({
    liked, count,
    save: (value) => new Promise((good, bad) => {
      box.saves.push(value);
      box.open.push({ good, bad });
      box.most = Math.max(box.most, box.open.length);
    }),
    show: (state) => { box.screens.push({ liked: state.liked, count: state.count }); },
    showError: () => { box.errors++; },
  });
  box.click = () => { Promise.resolve(button.click()).catch(() => {}); };
  box.good = async () => { const one = box.open.shift(); if (one) one.good(); await wait(3); };
  box.fail = async () => { const one = box.open.shift(); if (one) one.bad(new Error("no network")); await wait(3); };
  box.screen = () => box.screens[box.screens.length - 1];
  return box;
};

test("The heart and the number change at once", async () => {
  const box = checkButton();
  box.click();
  equal(box.screen(), { liked: true, count: 8 }, "The server hasn't answered yet, but the user must see the like.");
  await box.good();
  equal(box.saves, [true], "One click is one save.");
  equal([box.screen(), box.errors], [{ liked: true, count: 8 }, 0], "The save was good, so nothing changes.");
});

test("After an error, the heart and the number go back", async () => {
  const box = checkButton();
  box.click();
  await box.fail();
  equal(box.screen(), { liked: false, count: 7 }, "The server said no. Both values must be the old ones.");
  equal(box.errors, 1, "The user must hear about it. Calls of showError:");
  equal(box.saves, [true], "Don't save again without a click.");
});

test("Two quick clicks: the server gets the values one after the other", async () => {
  const box = checkButton();
  box.click();
  box.click();
  equal(box.screen(), { liked: false, count: 7 }, "The second click removes the like at once.");
  equal(box.saves, [true], "The first save isn't finished, so the second one must wait.");
  await box.good();
  equal(box.saves, [true, false], "Now the server has a like that the user doesn't want.");
  await box.good();
  equal([box.screen(), box.most], [{ liked: false, count: 7 }, 1], "The screen, and the most saves at the same time:");
});

test("Only the last choice counts", async () => {
  const box = checkButton();
  box.click();
  box.click();
  box.click();
  await box.good();
  await box.good();
  equal(box.saves, [true], "The user wants a like, and the server has it already. No more saves are needed.");
  equal(box.screen(), { liked: true, count: 8 });
});

test("Goes back to the last value that the server accepted", async () => {
  const box = checkButton();
  box.click();
  await box.good();
  box.click();
  await box.fail();
  equal(box.screen(), { liked: true, count: 8 }, "The like was saved. Only removing it failed.");
  box.click();
  await box.good();
  equal([box.saves, box.screen()], [[true, false, false], { liked: false, count: 7 }], "After an error, the button must still work.");
});

test("An error after a second click leaves the right value", async () => {
  const box = checkButton(true, 20);
  box.click();
  box.click();
  await box.fail();
  await box.good();
  equal(box.screen(), { liked: true, count: 20 }, "The user wants the like again, and the server never removed it.");
  equal(box.saves, [false], "The server has the right value already.");
});
```

## Hint 1

There are two different values: what the user wants, and what the server has. The starter has only one variable for both. After an error, you need the second one.

## Hint 2

The number doesn't need its own life. At the start, find the likes of all other people: `count - (liked ? 1 : 0)`. The number on the screen is always this value, plus 1 if the user likes the video.

## Hint 3

Use three variables: `wanted`, `onServer` and `saving`. A click changes `wanted` and shows it. If `saving` is true, stop there. If not, run `while (wanted !== onServer)`: remember `const sent = wanted`, then `await save(sent)`. When it is good, `onServer = sent`. When it fails and `wanted === sent`, set `wanted = onServer`, show it and call `showError()`.

## Solution

```js
function createLikeButton({ liked, count, save, show, showError }) {
  const others = count - (liked ? 1 : 0); // the likes of all other people
  let onServer = liked; // the last value that the server accepted
  let wanted = liked;   // what the user sees and wants
  let saving = false;

  const draw = () => show({ liked: wanted, count: others + (wanted ? 1 : 0) });

  async function click() {
    wanted = !wanted;
    draw();
    if (saving) return; // the loop below will see the new value

    saving = true;
    while (wanted !== onServer) {
      const sent = wanted;
      try {
        await save(sent);
        onServer = sent;
      } catch (error) {
        if (wanted === sent) { // no newer click, so go back
          wanted = onServer;
          draw();
          showError();
        }
      }
    }
    saving = false;
  }
  return { click };
}
```

## Why it works

The screen may show a wish, but the program must know that it is a wish. With two variables, "go back" is easy: show what the server has. The number is always calculated, so it can't be wrong by one.

Sending one save after the other keeps the order. The server ends with the last choice, and clicks in between cost nothing.

In React, TanStack Query gives you the parts: `onMutate` for the quick change, `onError` for the way back, and `scope` to run mutations one after the other. React 19 has `useOptimistic`.

Send the wanted value (`true`), never "change it". Then a repeated request does no harm. And use this only where a wrong moment is acceptable. For a payment, show "Please wait" and tell the truth.

## Try next

Wait 300 ms after the last click before you save. Watch how many saves you need for five quick clicks. What happens if the user closes the page during this time?
