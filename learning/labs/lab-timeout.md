---
title: The call that never ended
kind: js
topic: Resilience
level: Medium
minutes: 20
read: dp-resilience, net-http-resilience, arch-resilience
summary: Give a call a time limit, stop its work and clean up the timer.
---

## Story

A hospital app asks a lab system for blood test results. One afternoon the lab system took the calls but never answered. No error came, only silence. Each doctor's screen showed a turning wheel. After ten minutes, all connections of the app were busy with waiting, and nobody could open any page.

Anjali looked at the code. There is a timer, but it only writes a line in the log. "We knew that the call was slow," she says, "and then we waited more." Please make the time limit real.

## Your task

Repair `withTimeout(work, ms)`. `work` is a function that gets an abort signal and returns a promise. (An abort signal is like a `CancellationToken` in C#.)

1. When `work` is ready in time, return its result. When it fails in time, throw its error.
2. When `ms` have passed, throw an error whose `name` is `"TimeoutError"`. This must also happen when `work` doesn't listen to the signal.
3. When the time is over, abort the signal, so that `work` can stop.
4. When `work` ends early, good or bad, clear the timer.

## Starter

```js
// Use it like this:
//   const report = await withTimeout((signal) => fetch(url, { signal }), 2000);

async function withTimeout(work, ms) {
  const controller = new AbortController(); // like CancellationTokenSource

  // FAULT: this timer only writes a line. The caller still waits.
  const timer = setTimeout(() => {
    console.log("This call is slow");
  }, ms);

  const result = await work(controller.signal);
  clearTimeout(timer);
  return result;
}

// Useful: Promise.race([a, b]) ends as soon as the first of the two promises ends.
```

## Check

```js
// Waits for a promise, but not for ever, so that a hanging call can't stop the checks
const endOf = (promise) => Promise.race([
  promise.then((value) => ({ value }), (error) => ({ error })),
  wait(150).then(() => ({ hangs: true })),
]);

test("Gives the result of a fast call", async () => {
  const end = await endOf(withTimeout(async () => { await wait(2); return "blood group B"; }, 1000));
  equal(end.value, "blood group B", "The result must come back.");
});

test("Ends a call that never answers", async () => {
  const end = await endOf(withTimeout(() => new Promise(() => {}), 20));
  ok(!end.hangs, "The caller still waits, long after the time limit.");
  ok(end.error, "The caller must get an error, not a result.");
  equal(end.error.name, "TimeoutError", "The name of the error is wrong.");
});

test("Tells the work to stop, and still throws a TimeoutError", async () => {
  let stopped = false;
  // This work behaves like fetch: it ends with an error when the signal is aborted
  const polite = (signal) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => { stopped = true; reject(signal.reason); });
  });
  const end = await endOf(withTimeout(polite, 20));
  await wait(5);
  ok(stopped, "The signal was never aborted, so the work goes on and keeps its connection.");
  ok(end.error, "The caller must get an error.");
  equal(end.error.name, "TimeoutError", "The caller must see that the time was over.");
});

test("Passes on the error of the work itself", async () => {
  const end = await endOf(withTimeout(async () => { throw new Error("Unknown patient"); }, 1000));
  ok(end.error, "The caller must get an error.");
  equal(end.error.message, "Unknown patient", "The caller must see the real error.");
});

test("Leaves no timer behind, also after an error", async () => {
  const realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout;
  const open = new Set();
  globalThis.setTimeout = (fn, ms, ...rest) => { const id = realSet(fn, ms, ...rest); if (ms === 300) open.add(id); return id; };
  globalThis.clearTimeout = (id) => { open.delete(id); realClear(id); };
  try {
    await withTimeout(async () => "ok", 300);
    await wait(2);
    equal(open.size, 0, "After a good call, a timer still runs. Open timers:");
    await withTimeout(async () => { throw new Error("no"); }, 300).catch(() => {});
    await wait(2);
    equal(open.size, 0, "After a call with an error, a timer still runs. Open timers:");
  } finally {
    globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear;
  }
});
```

## Hint 1

You have two things that can end first: the work, and the time. `Promise.race` waits for the first one. So make a second promise that fails when the time is over.

## Hint 2

Make the promise like this: `new Promise((resolve, reject) => { ... })`. Start the timer inside it and call `reject(error)` in the timer. Then abort the controller there too. Set `error.name = "TimeoutError"`.

## Hint 3

The order matters. If you abort first, the work can fail first, and the caller gets the wrong error. So call `reject(error)` first and `controller.abort(error)` second. Put `return await Promise.race([...])` in a `try`, and `clearTimeout(timer)` in the `finally`.

## Solution

```js
async function withTimeout(work, ms) {
  const controller = new AbortController();
  let timer;

  // This promise never gives a result. It can only fail, when the time is over.
  const timeIsOver = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`No answer after ${ms} ms`);
      error.name = "TimeoutError";
      reject(error);           // first: the caller can go on
      controller.abort(error); // then: the work can stop
    }, ms);
  });

  try {
    return await Promise.race([work(controller.signal), timeIsOver]);
  } finally {
    clearTimeout(timer); // runs after a result and after an error
  }
}
```

## Why it works

A slow service is often worse than a dead one. A dead service gives an error at once. A slow one keeps your connections and memory until nothing is left. A time limit turns silence into an error, and your code can handle an error.

The race frees the caller, and the abort signal frees the connection. You need both. In .NET, a `CancellationToken` has the job of the signal, and `HttpClient.Timeout` or the timeout of Polly sets the limit. Modern JavaScript also has `AbortSignal.timeout(ms)`.

Remember: after a timeout you don't know if the other side did the work. For a payment, ask for the status or use an idempotency key.

## Try next

Call `withTimeout` three times, one after the other, with 2 seconds each. How long can the user wait now? Give all three calls one shared limit, and watch how much time is left for the last call.
