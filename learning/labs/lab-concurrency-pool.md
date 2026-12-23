---
title: 500 photos, never more than five at once
kind: js
topic: Performance
level: Medium
minutes: 25
read: net-async-memory, perf-m05
summary: Keep five uploads running all the time, so that one slow photo doesn't stop the others.
---

## Story

A wedding app uploads 500 photos from a laptop. The storage service accepts five uploads at the same time from one user. Karan sends them in groups of five and waits for each group. It works, and he is happy.

Then Lata, a photographer, uploads her pictures. In almost every group there is one big photo that needs 20 seconds. The four small ones are ready after one second. Then four places stay empty for 19 seconds. After half an hour, photo 480 fails. One error, and the app throws away the complete result. She must start again. Please repair it.

## Your task

Repair `uploadAll(files, upload, limit)`. `upload(file)` returns a promise.

1. Never run more than `limit` uploads at the same time.
2. When one upload ends, start the next one at once. Don't wait for the slow ones.
3. Return one result for each file, in the order of `files`: `{ ok: true, value }`, or `{ ok: false, error }` with the error that `upload` threw. One error doesn't stop the others.
4. An empty list gives `[]`.

## Starter

```js
async function uploadAll(files, upload, limit) {
  const results = [];

  // Work here
  for (let i = 0; i < files.length; i += limit) {
    const group = files.slice(i, i + limit);
    const values = await Promise.all(group.map((file) => upload(file)));
    for (const value of values) results.push({ ok: true, value });
  }

  return results;
}
```

## Check

```js
// Uploads that end only when the check says so
function makeUploads() {
  const seen = { started: [], running: 0, most: 0 }, open = new Map();
  seen.upload = (file) => {
    seen.started.push(file);
    seen.most = Math.max(seen.most, ++seen.running);
    return new Promise((good, bad) => open.set(file, { good, bad }));
  };
  const end = (how) => async (file, value) => {
    if (!open.has(file)) throw new Error(`Photo ${file} must run now, but it hasn't started yet. Started: ${seen.started.join(", ")}.`);
    seen.running--; open.get(file)[how](value); open.delete(file); await wait(2);
  };
  seen.finish = end("good"); seen.fail = end("bad");
  return seen;
}
// Many short waits: on a slow device, this limit grows with everything else
const longWait = async () => { for (let i = 0; i < 80; i++) await wait(4); };
const orHang = (promise) => Promise.race([promise, longWait().then(() => "never ended")]);

test("Starts the next photo at once when one is ready", async () => {
  const seen = makeUploads();
  const all = uploadAll(["big", "b", "c", "d"], seen.upload, 2);
  all.catch(() => {});
  await wait(2);
  equal(seen.started, ["big", "b"], "The limit is 2. Started at the beginning:");
  await seen.finish("b", "B");
  equal(seen.started, ["big", "b", "c"], "Photo b is ready, the big one still runs. Started now:");
  await seen.finish("c", "C"); await seen.finish("d", "D"); await seen.finish("big", "BIG");
  equal(await orHang(all), ["BIG", "B", "C", "D"].map((value) => ({ ok: true, value })), "The results must have the order of the files.");
});

test("Uses all five places, and never a sixth one", async () => {
  const files = Array.from({ length: 60 }, (_, i) => i);
  let running = 0, most = 0, least = 5;
  const upload = async (file) => {
    most = Math.max(most, ++running);
    await wait(1 + (file * 7) % 4);
    if (file < 50) least = Math.min(least, running);
    running--;
    return file * 10;
  };
  const result = await orHang(uploadAll(files, upload, 5));
  equal(most, 5, "The limit is 5. The most uploads at the same time:");
  equal(least, 5, "While many photos wait, all 5 places must be in use. The lowest number of uploads at the same time:");
  equal(result, files.map((file) => ({ ok: true, value: file * 10 })), "The results are wrong.");
});

test("One error doesn't stop the other photos", async () => {
  const problem = new Error("The file is broken");
  const upload = async (file) => { await wait(1); if (file === 2) throw problem; return "photo " + file; };
  const result = await orHang(uploadAll([1, 2, 3, 4, 5], upload, 2).catch((error) => "threw: " + error.message));
  ok(Array.isArray(result), `One photo failed, but there must be a result for all five. Result: ${result}`);
  equal(result.map((r) => r && r.ok), [true, false, true, true, true], "Photo 2 failed. The ok values:");
  ok(result[1].error === problem, "The result of photo 2 must hold the error, so that the app can show the reason.");
});

test("Also works when upload throws before it gives a promise", async () => {
  const upload = (file) => { if (file === "no name") throw new Error("A file needs a name"); return Promise.resolve(file); };
  const result = await orHang(uploadAll(["a", "no name", "c"], upload, 1).catch((error) => "threw: " + error.message));
  ok(Array.isArray(result), `There must be a result for each file. Result: ${result}`);
  equal(result.map((r) => r && r.ok), [true, false, true], "The ok values:");
});

test("Works with no photo, and with fewer photos than places", async () => {
  equal(await orHang(uploadAll([], async () => 1, 5)), [], "No photo:");
  equal(await orHang(uploadAll(["a", "b"], async (file) => file, 5)), [{ ok: true, value: "a" }, { ok: true, value: "b" }], "Two photos, five places:");
});
```

## Hint 1

Don't think of groups. Think of five workers at one table. Each worker takes the next photo, uploads it, and comes back for one more, until the table is empty.

## Hint 2

Write one async function `worker()` with a `while` loop. All workers share one variable `next`: the position of the next photo. `const i = next++;` gives each worker a different photo, because no `await` is between reading and adding.

## Hint 3

In the loop, use `try { results[i] = { ok: true, value: await upload(files[i]) }; } catch (error) { results[i] = { ok: false, error }; }`. The position `i` keeps the order right. Start the workers with `await Promise.all(Array.from({ length: limit }, worker));`.

## Solution

```js
async function uploadAll(files, upload, limit) {
  const results = new Array(files.length);
  let next = 0; // the position of the next photo, shared by all workers

  async function worker() {
    while (next < files.length) {
      const i = next++; // no await here, so no other worker gets the same photo
      try {
        results[i] = { ok: true, value: await upload(files[i]) };
      } catch (error) {
        results[i] = { ok: false, error };
      }
    }
  }

  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}
```

## Why it works

A group is as slow as its slowest member. A worker isn't: while one worker carries the big photo, the four others go on. All places are in use until the last photos.

The result goes to position `i`, not to the end of the list. So the order is right, also when a later photo is ready earlier.

An error is a normal result here. The app can show "499 of 500 are ready" and offer to repeat only one.

In .NET, `Parallel.ForEachAsync` with `MaxDegreeOfParallelism` does the same. Be careful: its own rule for errors is different. When one call throws, it stops taking new items. So catch the error inside your function.

## Try next

Add a stop button: pass an `AbortSignal`, and let the workers take no new photo after `signal.aborted` is true. What should the result of the photos be that never started?
