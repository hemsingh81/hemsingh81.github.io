---
title: The slowest step was not the problem
kind: js
topic: Performance
level: Medium
minutes: 25
read: sre-otel, sre-pillars, perf-m07
summary: Find the chain of steps that makes a page slow, and the one step that is worth your time.
---

## Story

A product page needs 750 ms. Rohan looks at the trace, the list of all steps of one request. The slowest step is "suggestions" with 500 ms. He works on it for two weeks, and now it needs only 200 ms. The page still needs 750 ms.

"How is this possible?" he asks. Anjali draws the steps on paper. Some run at the same time. The page waits for the longest chain, and "suggestions" was never in it. This chain is called the critical path. "And even in the chain," she says, "the biggest step isn't always the best one to repair."

## Your task

A step is `{ name, ms, after }`. `after` is a list of names. A step starts as soon as all these steps are finished. With `after: []`, it starts at once. The steps can be in any order in the list.

1. Repair `totalTime(steps)`: the time until the last step is finished. No steps give `0`.
2. Repair `criticalPath(steps)`: the names of the chain that decides the total time, from the first step to the last one. No steps give `[]`.
3. Repair `bestStep(steps)`: which step should we make faster? Suppose that you can make one step twice as fast (half of its `ms`). Return `{ name, saved }` for the step that saves the most time of the whole page.

## Starter

```js
function totalTime(steps) {
  // Work here
  return steps.reduce((sum, step) => sum + step.ms, 0);
}

function criticalPath(steps) {
  // Work here: which steps decide the time?
  return steps.map((step) => step.name);
}

function bestStep(steps) {
  // Work here: Rohan chose his step like this
  const slowest = [...steps].sort((a, b) => b.ms - a.ms)[0];
  return { name: slowest.name, saved: slowest.ms / 2 };
}

const productPage = [
  { name: "login", ms: 100, after: [] },
  { name: "price", ms: 400, after: ["login"] },
  { name: "stock", ms: 380, after: ["login"] },
  { name: "suggestions", ms: 500, after: ["login"] },
  { name: "page", ms: 250, after: ["price", "stock"] },
];
console.log("total:", totalTime(productPage));
console.log("path:", criticalPath(productPage));
console.log("best step:", bestStep(productPage));
```

## Check

```js
// "page 250 price,stock" becomes { name: "page", ms: 250, after: ["price", "stock"] }
const checkSteps = (...list) => list.map((text) => { const [name, ms, after] = text.split(" "); return { name, ms: Number(ms), after: after ? after.split(",") : [] }; });
const checkPage = () => checkSteps("login 100", "price 400 login", "stock 380 login", "suggestions 500 login", "page 250 price,stock");

test("Steps in a chain add up, steps at the same time don't", () => {
  equal(totalTime(checkSteps("a 100", "b 50 a", "c 30 b")), 180, "a, then b, then c.");
  equal(totalTime(checkSteps("a 100", "b 50", "c 130")), 130, "All three start at once.");
  equal(totalTime(checkPage()), 750, "login, price and page are one chain.");
});

test("Finds the chain that decides the time", () => {
  equal(criticalPath(checkPage()), ["login", "price", "page"], "\"suggestions\" is the slowest step, but nobody waits for it.");
  equal(criticalPath(checkSteps("a 100", "b 50 a", "c 200 a", "d 10 b")), ["a", "c"], "The path can end before the last step of the list.");
});

test("The order of the list doesn't matter", () => {
  const mixed = checkPage().reverse();
  equal(totalTime(mixed), 750, "The same steps, but \"page\" is the first one in the list.");
  equal(criticalPath(mixed), ["login", "price", "page"], "From the first step in time to the last one.");
});

test("Finds the step that saves the most", () => {
  equal(bestStep(checkPage()), { name: "page", saved: 125 }, "If \"price\" is twice as fast, the page still waits for \"stock\".");
  equal(bestStep(checkSteps("a 100", "b 300 a")), { name: "b", saved: 150 }, "Here the longest step of the chain is the best one.");
});

test("Saves only until the next chain is longer", () => {
  equal(bestStep(checkSteps("big 1000", "small 100", "other 900")), { name: "big", saved: 100 }, "\"big\" becomes 500, but then the request waits for \"other\".");
});

test("An empty trace is fine, and the steps don't change", () => {
  equal([totalTime([]), criticalPath([])], [0, []], "There are no steps.");
  const steps = checkPage();
  totalTime(steps);
  criticalPath(steps);
  bestStep(steps);
  equal(steps, checkPage(), "The functions must not change the trace.");
});
```

## Hint 1

Ask each step: "When are you finished?" The answer is its own time plus the latest end of all steps in `after`. To know that, ask them the same question first. This is a function that calls itself.

## Hint 2

Let the helper function return the chain, not only the time: `{ ms, names }`. For a step, take the longest chain of its `after` steps and add the step at the end. The critical path is the longest chain of all steps.

## Hint 3

For `bestStep`, don't look for a clever rule. Try it. For each step, make a copy of the list in which only this step has `ms / 2`: `steps.map((s) => (s === step ? { ...s, ms: s.ms / 2 } : s))`. Then `saved` is the old `totalTime` minus the new one.

## Solution

```js
// The longest chain of a list of chains
const longest = (chains) => chains.reduce((best, chain) => (chain.ms > best.ms ? chain : best), { ms: 0, names: [] });

function longestChain(steps) {
  const byName = new Map(steps.map((step) => [step.name, step]));
  const done = new Map(); // so that no step is calculated twice

  function chainTo(name) {
    if (!done.has(name)) {
      const step = byName.get(name);
      const before = longest(step.after.map(chainTo)); // the step waits for this chain
      done.set(name, { ms: before.ms + step.ms, names: [...before.names, name] });
    }
    return done.get(name);
  }
  return longest(steps.map((step) => chainTo(step.name)));
}

const totalTime = (steps) => longestChain(steps).ms;
const criticalPath = (steps) => longestChain(steps).names;

function bestStep(steps) {
  const now = totalTime(steps);
  let best = { name: null, saved: -1 };
  for (const step of steps) {
    // Try it: only this step is twice as fast
    const faster = steps.map((s) => (s === step ? { ...s, ms: s.ms / 2 } : s));
    const saved = now - totalTime(faster);
    if (saved > best.saved) best = { name: step.name, saved };
  }
  return best;
}
```

## Why it works

A request is as slow as its longest chain. A step outside of the chain can be slow, and the user never feels it. A step in the chain helps only until another chain becomes the longest one. That is why "price" saves only 20 ms, although it is the biggest step in the chain.

In real life, OpenTelemetry collects the steps as spans. The timeline in Application Insights or Jaeger shows which ones overlap. Look for the chain first, then for the slow step.

Look at more than one request. The critical path of a normal request and of a very slow one can be different. And sometimes the best repair isn't a faster step. Start two steps at the same time that don't need each other.

## Try next

"price" doesn't really need "login". Change its `after` to `[]` and watch the total time and the path. Did you save more or less than with a faster step?
