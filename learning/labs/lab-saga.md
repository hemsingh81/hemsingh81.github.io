---
title: The holiday that was only half booked
kind: js
topic: Architecture
level: Medium
minutes: 25
read: dp-saga, arch-data-workflow-patterns, services-resilience
summary: Run the steps of a booking, and undo the finished ones in reverse order when a step fails.
---

## Story

A travel site books a holiday in four steps: take the money, book the flight, book the hotel, send the tickets. Each step is a different service, so there is no single database transaction around them.

Last week the hotel was full. The code tried to undo everything, but it did it badly. It cancelled a hotel room that was never booked. This gave an error, and the undo stopped there. Geeta lost her money and had no holiday.

Vivek, who connects these services, needs a saga: a list of steps, where each step has an undo. If one step fails, the finished ones are undone, the last one first.

## Your task

Repair `runSaga(steps)`. Each step has a `name`, an async `run()` and an async `undo()`.

1. Run the steps one after the other. If all work, return `{ ok: true, failedAt: null, notUndone: [] }`.
2. If a step fails, run no more steps. Undo only the **finished** steps, in reverse order, one after the other.
3. If an undo fails, go on with the other undos. Put the name of this step into `notUndone`, so that a person can look at it.
4. Then return `{ ok: false, failedAt: <name of the failed step>, notUndone }`.

## Starter

```js
async function runSaga(steps) {
  const notUndone = [];
  try {
    for (const step of steps) {
      await step.run();
    }
    return { ok: true, failedAt: null, notUndone };
  } catch (error) {
    // FAULT: this undoes all steps, also those that never ran, in the wrong order.
    // FAULT: one undo with an error stops everything.
    for (const step of steps) {
      await step.undo();
    }
    return { ok: false, failedAt: "unknown", notUndone };
  }
}
```

## Check

```js
// Makes the four steps and a diary. "bad" lists what fails, for example "run hotel" or "undo flight"
function holiday(...bad) {
  const diary = [];
  const act = async (what) => {
    await wait(1);
    if (bad.includes(what)) throw new Error("Failed: " + what);
    diary.push(what);
  };
  const steps = ["money", "flight", "hotel", "tickets"].map((name) => ({ name, run: () => act("run " + name), undo: () => act("undo " + name) }));
  return { diary, steps };
}

test("Runs all steps in order when nothing fails", async () => {
  const { diary, steps } = holiday();
  equal(await runSaga(steps), { ok: true, failedAt: null, notUndone: [] }, "The answer is wrong.");
  equal(diary, ["run money", "run flight", "run hotel", "run tickets"], "The diary is wrong.");
});

test("Undoes the finished steps, the last one first", async () => {
  const { diary, steps } = holiday("run hotel");
  await runSaga(steps);
  equal(diary, ["run money", "run flight", "undo flight", "undo money"], "The hotel was full. The diary is wrong.");
});

test("Says which step failed", async () => {
  const { steps } = holiday("run hotel");
  equal(await runSaga(steps), { ok: false, failedAt: "hotel", notUndone: [] }, "The answer is wrong.");
});

test("Gives the money back, even when the flight can't be cancelled", async () => {
  const { diary, steps } = holiday("run tickets", "undo flight");
  const answer = await runSaga(steps).catch((error) => "ERROR " + error.message);
  equal(diary, ["run money", "run flight", "run hotel", "undo hotel", "undo money"], "One undo failed, but the others must go on. The diary is wrong.");
  equal(answer, { ok: false, failedAt: "tickets", notUndone: ["flight"] }, "A person must see what is still open. The answer is wrong.");
});

test("Has nothing to undo when the first step fails", async () => {
  const { diary, steps } = holiday("run money");
  equal(await runSaga(steps), { ok: false, failedAt: "money", notUndone: [] }, "The answer is wrong.");
  equal(diary, [], "Nothing was finished, so nothing may be undone.");
});
```

## Hint 1

You must know which steps are finished. Make a list `finished` and add a step to it only after its `run()` has worked.

## Hint 2

Put the `try` inside the loop, around one step. Then you know the name of the failed step. `finished.reverse()` gives you the right order for the undo.

## Hint 3

Each undo needs its own small `try` and `catch`. In the `catch`, write `notUndone.push(step.name)` and let the loop go on. After the loop, return the answer with `failedAt`.

## Solution

```js
async function runSaga(steps) {
  const finished = [];
  for (const step of steps) {
    try {
      await step.run();
      finished.push(step);
    } catch (error) {
      const notUndone = await undoAll(finished);
      return { ok: false, failedAt: step.name, notUndone };
    }
  }
  return { ok: true, failedAt: null, notUndone: [] };
}

// Undoes the steps, the last one first. Gives the names that need a person.
async function undoAll(finished) {
  const notUndone = [];
  for (const step of [...finished].reverse()) {
    try {
      await step.undo();
    } catch (error) {
      notUndone.push(step.name); // go on with the others
    }
  }
  return notUndone;
}
```

## Why it works

Later steps often need the earlier ones, so the last one must go first. An undo isn't a real "back" button. The money was taken, and then it was given back. Other people could see the state between, so the business must agree with this.

This lab keeps the progress in memory. If the server dies in the middle, nobody remembers what to undo. A real saga saves each step in a database. Azure Durable Functions, Temporal and MassTransit sagas do this for you.

An undo is often repeated until it works, so it must be safe to run two times. And a step that ended with a timeout may have worked. Many teams undo such a step too.

## Try next

Try each undo up to three times before the name goes into `notUndone`. Let the undo of the flight fail once and then work, and watch the answer change.
