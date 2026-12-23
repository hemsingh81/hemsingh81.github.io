---
title: The fraud checker that was 99% right and useless
kind: js
topic: AI
level: Easy
minutes: 20
read: llmops-rag-eval, llmops-interview-tier1, fin-compliance
summary: Work out precision, recall and F1, and see why accuracy alone can lie.
---

## Story

Prakash from the risk team must choose between two fraud checkers. Checker A is right in 99% of all payments. Checker B is right in only 98%. So the script picks A. After one month, A has not found one single fraud. How can that be? Only 10 of 1,000 payments are fraud. Checker A always says "This payment is fine", so it is right 990 times out of 1,000. Prakash needs numbers that show what he really wants to know: how many frauds do we catch, and how many alarms are real?

## Your task

A row is `{ actual, predicted }`. Both are `true` (fraud) or `false` (fine). `actual` is the truth, `predicted` is what the checker said.

1. Complete `scores(rows)`. It returns `{ accuracy, precision, recall, f1 }`, all from 0 to 1.
2. Precision: which part of the alarms is real fraud? Recall: which part of the real frauds got an alarm? F1: `2 * precision * recall / (precision + recall)`.
3. If you would divide by 0, the result is `0`, not `NaN`.
4. Repair `pickBest(checkers)`: choose by F1, not by accuracy.

## Starter

```js
function scores(rows) {
  let caught = 0;     // fraud, and the checker said fraud
  let falseAlarm = 0; // fine, but the checker said fraud
  let missed = 0;     // fraud, but the checker said fine
  let quiet = 0;      // fine, and the checker said fine

  for (const row of rows) {
    if (row.actual && row.predicted) caught++;
    else if (!row.actual && row.predicted) falseAlarm++;
    else if (row.actual && !row.predicted) missed++;
    else quiet++;
  }

  const accuracy = rows.length === 0 ? 0 : (caught + quiet) / rows.length;

  // Your work: these three are not finished.
  const precision = 0;
  const recall = 0;
  const f1 = 0;

  return { accuracy, precision, recall, f1 };
}

// checkers: [{ name, rows }]   returns the name of the best one
function pickBest(checkers) {
  let best = checkers[0];
  for (const checker of checkers) {
    // This line hurt us.
    if (scores(checker.rows).accuracy > scores(best.rows).accuracy) best = checker;
  }
  return best.name;
}

const day = [
  { actual: true, predicted: true },
  { actual: true, predicted: false },
  { actual: false, predicted: false },
  { actual: false, predicted: true },
  { actual: false, predicted: false },
];
console.log(scores(day));
```

## Check

```js
const checkRows = (caught, falseAlarm, missed, quiet) => [
  ...Array(caught).fill({ actual: true, predicted: true }),
  ...Array(falseAlarm).fill({ actual: false, predicted: true }),
  ...Array(missed).fill({ actual: true, predicted: false }),
  ...Array(quiet).fill({ actual: false, predicted: false }),
];
const checkNear = (a, b, m) => ok(typeof a === "number" && Math.abs(a - b) < 0.0001, `${m} Expected about ${b}, but got ${a}.`);

test("Precision says how many alarms are real", () => {
  checkNear(scores(checkRows(8, 2, 8, 82)).precision, 0.8, "There are 10 alarms, and 8 of them are real frauds.");
});

test("Recall says how many frauds are caught", () => {
  checkNear(scores(checkRows(8, 2, 8, 82)).recall, 0.5, "There are 16 frauds, and 8 of them are caught.");
});

test("F1 joins both numbers", () => {
  checkNear(scores(checkRows(8, 2, 8, 82)).f1, 0.615385, "Precision is 0.8 and recall is 0.5.");
  checkNear(scores(checkRows(5, 0, 0, 5)).f1, 1, "This checker makes no mistakes.");
});

test("The checker that always says fine: 99% accuracy, 0 recall, no NaN", () => {
  const lazy = scores(checkRows(0, 0, 10, 990));
  checkNear(lazy.accuracy, 0.99, "Accuracy.");
  equal([lazy.precision, lazy.recall, lazy.f1], [0, 0, 0], "Precision, recall and F1 of this checker.");
});

test("A day without any fraud or without any rows gives no NaN", () => {
  equal(scores(checkRows(0, 0, 0, 20)), { accuracy: 1, precision: 0, recall: 0, f1: 0 }, "20 good payments, no alarm.");
  equal(scores([]), { accuracy: 0, precision: 0, recall: 0, f1: 0 }, "No rows at all.");
});

test("The useful checker wins, not the one with the best accuracy", () => {
  const lazy = { name: "A", rows: checkRows(0, 0, 10, 990) };
  const useful = { name: "B", rows: checkRows(8, 18, 2, 972) };
  equal(pickBest([lazy, useful]), "B", "A catches nothing.");
  equal(pickBest([useful, lazy]), "B", "The order of the list must not matter.");
});
```

## Hint 1

All four counters are ready. For precision, ask: when was there an alarm? That is `caught + falseAlarm`. For recall, ask: when was there a real fraud?

## Hint 2

In JavaScript, `0 / 0` is `NaN` and gives no error. Write a small helper, `divide(a, b)`, that returns 0 when `b` is 0. Then use it for all the numbers.

## Hint 3

Precision is `divide(caught, caught + falseAlarm)` and recall is `divide(caught, caught + missed)`. F1 is `divide(2 * precision * recall, precision + recall)`. In `pickBest`, compare `.f1` on both sides.

## Solution

```js
function divide(a, b) {
  return b === 0 ? 0 : a / b;
}

function scores(rows) {
  const count = (actual, predicted) =>
    rows.filter((row) => row.actual === actual && row.predicted === predicted).length;

  const caught = count(true, true);
  const falseAlarm = count(false, true);
  const missed = count(true, false);
  const quiet = count(false, false);

  const accuracy = divide(caught + quiet, rows.length);
  const precision = divide(caught, caught + falseAlarm); // are the alarms real?
  const recall = divide(caught, caught + missed);        // do we find the frauds?
  const f1 = divide(2 * precision * recall, precision + recall);

  return { accuracy, precision, recall, f1 };
}

function pickBest(checkers) {
  let best = checkers[0];
  for (const checker of checkers) {
    if (scores(checker.rows).f1 > scores(best.rows).f1) best = checker;
  }
  return best.name;
}
```

## Why it works

When one group is very small, accuracy mostly counts the big group. A checker that does nothing looks great. Precision and recall look only at the frauds and the alarms, so they show the truth. F1 is high only when both are high.

Often one of the two matters more. A missed fraud costs money, so the risk team wants a high recall. A spam filter that hides a real letter is bad too, so there you want a high precision. Talk about this with the business before you choose. The same numbers are used to test the search part of a RAG system. Tools such as scikit-learn and ML.NET work them out for you.

## Try next

Change checker B so that it finds all 10 frauds but gives 200 false alarms. Look at recall, precision and F1. Would the people who check each alarm by hand still like it?
