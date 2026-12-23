---
title: The AI judge that agreed by luck
kind: js
topic: AI
level: Hard
minutes: 30
read: llmops-llm-judge, llmops-golden-datasets
summary: Work out Cohen's kappa in small steps and choose the judge that really agrees with people.
---

## Story

Nikhil wants an AI model to judge the answers of a help bot. He tests two judges against people. Judge A gives the same mark as the people in 85 of 100 cases. Judge B does this in only 80 of 100 cases. "So we take A," says Nikhil.

Swati looks at the cases. For judge A, the people marked 90 of 100 answers as good. A judge that says "good" nearly every time agrees most of the time, even without reading. For judge B, half of the answers were bad. There, luck helps much less. The team needs a number without the luck. It is called Cohen's kappa.

## Your task

A row is `{ human, judge }`. Both are marks, such as `"good"` or `"bad"`. There can be other marks too, such as `"unclear"`.

1. `sameRate(rows)` is ready: the part of the rows with the same mark.
2. Repair `luckRate(rows)`. For each mark, multiply two numbers: the part of the rows where the human used it, and the part where the judge used it. Add the results of all marks.
3. Complete `kappa(rows)`: `(same - luck) / (1 - luck)`. It is 1 for full agreement and 0 for luck. If there are no rows, or if luck is 1, return `null`: this test can't tell us anything.
4. Repair `pickJudge(judges, minKappa)`. A judge is `{ name, rows }`. Return the name of the judge with the highest kappa, if it is at least `minKappa`. If there is none, return `null`.

## Starter

```js
function sameRate(rows) {
  return rows.filter((row) => row.human === row.judge).length / rows.length;
}

function luckRate(rows) {
  // "Two marks are possible, so luck is one half." Is this true?
  return 1 / 2;
}

function kappa(rows) {
  // Work here
  return sameRate(rows);
}

function pickJudge(judges, minKappa) {
  let best = judges[0];
  for (const judge of judges) {
    if (sameRate(judge.rows) > sameRate(best.rows)) best = judge;
  }
  return best.name;
}

// many(82, "good", "bad") makes 82 rows: the human said good, the judge said bad
const many = (n, human, judge) => Array.from({ length: n }, () => ({ human, judge }));

const judgeA = { name: "A", rows: [...many(82, "good", "good"), ...many(3, "bad", "bad"), ...many(8, "good", "bad"), ...many(7, "bad", "good")] };
const judgeB = { name: "B", rows: [...many(40, "good", "good"), ...many(40, "bad", "bad"), ...many(10, "good", "bad"), ...many(10, "bad", "good")] };

for (const judge of [judgeA, judgeB]) {
  console.log(judge.name, "same:", sameRate(judge.rows), "luck:", luckRate(judge.rows), "kappa:", kappa(judge.rows));
}
console.log("We take judge", pickJudge([judgeA, judgeB], 0.6));
```

## Check

```js
const checkMany = (n, human, judge) => Array.from({ length: n }, () => ({ human, judge }));
const checkNear = (a, b, m) => ok(typeof a === "number" && Math.abs(a - b) < 0.0001, `${m} Expected about ${b}, but got ${a}.`);
// Nearly all answers are good
const checkEasy = [...checkMany(82, "good", "good"), ...checkMany(3, "bad", "bad"), ...checkMany(8, "good", "bad"), ...checkMany(7, "bad", "good")];
// Half of the answers are bad
const checkHalf = [...checkMany(41, "good", "good"), ...checkMany(41, "bad", "bad"), ...checkMany(9, "good", "bad"), ...checkMany(9, "bad", "good")];

test("Luck depends on how often each side uses a mark", () => {
  checkNear(luckRate(checkHalf), 0.5, "Both sides say \"good\" in half of the cases.");
  checkNear(luckRate(checkEasy), 0.812, "The human says \"good\" in 90 of 100 cases, the judge in 89 of 100.");
});

test("Kappa takes the luck away", () => {
  checkNear(kappa(checkHalf), 0.64, "The same mark in 82 of 100 cases, and luck is 0.5.");
  checkNear(kappa(checkEasy), 0.2021, "The same mark in 85 of 100 cases, but luck is 0.812.");
});

test("Kappa is 1, 0 or below 0 when it should be", () => {
  checkNear(kappa([...checkMany(3, "good", "good"), ...checkMany(2, "bad", "bad")]), 1, "Always the same mark.");
  checkNear(kappa([...checkMany(9, "good", "good"), ...checkMany(1, "bad", "good")]), 0, "This judge always says \"good\", so all agreement is luck.");
  checkNear(kappa([...checkMany(5, "good", "bad"), ...checkMany(5, "bad", "good")]), -1, "This judge always says the opposite.");
});

test("Works with three marks, also when only one side uses a mark", () => {
  const three = [...checkMany(4, "good", "good"), ...checkMany(3, "bad", "bad"), ...checkMany(1, "unclear", "unclear"), ...checkMany(1, "unclear", "bad"), ...checkMany(1, "good", "bad")];
  checkNear(luckRate(three), 0.37, "Marks: good, bad and unclear.");
  checkNear(kappa(three), 0.6825, "Marks: good, bad and unclear.");
  const oneSide = [...checkMany(2, "good", "good"), ...checkMany(1, "bad", "bad"), ...checkMany(1, "bad", "unclear")];
  checkNear(kappa(oneSide), 0.6, "Only the judge uses the mark \"unclear\".");
});

test("Says null when the test can't tell us anything", () => {
  ok(kappa([]) === null, `There are no rows. Expected null, but got ${kappa([])}.`);
  const always = kappa(checkMany(20, "good", "good"));
  ok(always === null, `Everybody said "good" each time. We don't know if the judge can find a bad answer. Expected null, but got ${always}.`);
});

test("Picks the judge with the best kappa, or nobody", () => {
  const easy = { name: "easy", rows: checkEasy }, half = { name: "half", rows: checkHalf }, blind = { name: "blind", rows: checkMany(20, "good", "good") };
  equal(pickJudge([easy, half], 0.6), "half", "It has less agreement, but more agreement without luck.");
  equal(pickJudge([blind, half, easy], 0.6), "half", "The first judge has no kappa, so it can't win.");
  equal(pickJudge([easy], 0.6), null, "The best kappa is only about 0.2.");
  equal(pickJudge([blind], 0), null, "A judge without a kappa isn't good enough, even if minKappa is 0.");
  equal(pickJudge([], 0.6), null, "There is no judge.");
});
```

## Hint 1

Think of two people who don't read the answers at all. One says "good" in 90 of 100 cases, the other in 89 of 100. How often do they both say "good"? About `0.9 * 0.89`. Both say "bad" in about `0.1 * 0.11`. The sum is the luck.

## Hint 2

You need all marks, each only once, from both sides. A `Set` can do this: `new Set(rows.flatMap((row) => [row.human, row.judge]))`. Then count with `filter`.

## Hint 3

In `luckRate`, for each mark: `luck += (humanCount / rows.length) * (judgeCount / rows.length)`. In `kappa`, check `rows.length === 0` first, then `luck === 1`. In `pickJudge`, skip a judge with `if (k === null || k < minKappa) continue;` before you compare it with the best one.

## Solution

```js
function sameRate(rows) {
  return rows.filter((row) => row.human === row.judge).length / rows.length;
}

function luckRate(rows) {
  const marks = new Set(rows.flatMap((row) => [row.human, row.judge]));
  let luck = 0;
  for (const mark of marks) {
    const human = rows.filter((row) => row.human === mark).length / rows.length;
    const judge = rows.filter((row) => row.judge === mark).length / rows.length;
    luck += human * judge; // both say this mark, without reading the answer
  }
  return luck;
}

function kappa(rows) {
  if (rows.length === 0) return null;
  const luck = luckRate(rows);
  if (luck === 1) return null; // everybody used the same mark each time
  return (sameRate(rows) - luck) / (1 - luck);
}

function pickJudge(judges, minKappa) {
  let best = null;
  let bestKappa = 0;
  for (const { name, rows } of judges) {
    const k = kappa(rows);
    if (k === null || k < minKappa) continue;
    if (best === null || k > bestKappa) {
      best = name;
      bestKappa = k;
    }
  }
  return best;
}
```

## Why it works

If nearly all answers are good, two careless judges agree nearly always. Kappa asks another question: how much of the possible way from luck to full agreement did we go? Judge A goes only 20% of this way, judge B 60%.

Before you trust a judge, let people mark some cases that the judge has never seen. Take enough bad answers too, because finding them is the job of the judge.

Kappa has limits. It changes when the mix of good and bad cases changes, so compare two judges on the same cases. And look at the rows where they differ. They show you what to repair in the instructions for the judge.

In Python, scikit-learn has this as `cohen_kappa_score`.

## Try next

Count the two kinds of mistakes: the judge was too kind, or too strict. Which one is worse for a gate that stops bad releases?
