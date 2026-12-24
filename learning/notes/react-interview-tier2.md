---
title: Interview bank · Tier 2, closures, rendering, state and data
track: React
date: 2026-12-01
summary: Twenty-two middle-level React questions, from state snapshots and stale closures to effect races, re-renders, the React Compiler, Context speed, TanStack Query, transitions, hydration errors and testing. Each has a PulseStream answer, red flags and hard follow-up questions.
---

"Predict what this shows," says the interviewer. The button says 10, and the code takes one away, twice. "Eight," says the candidate. Then the screen shows 9, and three seconds later a small window says 10.

The 22 questions here are full of moments like this, about closures, rendering, state and data. Guess first and read afterwards, and you can explain why React does it, not only what it does.

## Learning objectives

After reading this page, you'll be able to:

- Explain snapshots, stale closures and effect dependencies.
- Find why a component renders again and choose the right fix.
- Choose where state and server data should live.
- Describe forms, hydration and testing with clear examples.
- Talk about trade-offs, not only API names.

## In short

This is part 2 of the React interview bank: **Q19–Q40**. Tier 1 asked "do you know the building blocks?" Tier 2 asks "can you **predict** what React will do at a bad moment?" For example:

- a closure (a function that remembers values) that kept values from three renders ago;
- an effect that sent 40,000 requests a second;
- a context that re-rendered 1,400 components every time the viewer count changed;
- a hydration error (server HTML and browser HTML do not match) that only one user ever sees.

Interviewers love these questions, because a learned answer fails at the second follow-up.

> **Aha!** A middle-level answer names the API. A senior answer names the API, then how it works inside (snapshot, identity, call order, priority). Then it says how it fails, then the fix, then the cost of the fix. Practise saying all five.

## How to use this tier

Scoring and the six-step answer method are the same as in [Tier 1](#react-interview-tier1): define, mechanism, code, trade-offs, edge cases, modern React. Tier 2 adds one habit that shows you are senior: **predict, then explain**. Many of these questions are a piece of code with "what does this print?" or "why does this loop?". First say what happens, then why.

| Page | Questions | Level |
|---|---|---|
| [Tier 1](#react-interview-tier1) | Q1–Q18 | Core React, JSX and hooks |
| **Tier 2 (this page)** | Q19–Q40 | Closures, rendering, state and data |
| [Tier 3](#react-interview-tier3) | Principal level | Architecture, migrations, Server Components, security at scale |
| [Practical](#react-interview-practical) | Hands-on | Live coding, debugging and frontend system design |

> **Try this yourself:** for every code sample on this page, hide the explanation. Predict the output or the bug before you read on. If you were wrong, that is the most useful minute of your preparation.

---

## Snapshots and closures

### Q19. What does "state as a snapshot" mean?

> **The idea:** Each render is like a photo of your data at one moment. Code made during that render keeps looking at that photo.

**Short answer:** Each render is a function call with its own props and state, which stay the same for that render. Event handlers and effects created during that render see those values forever. Calling a setter does not change the variable you hold.

It asks for a new render, and in that render `useState` returns the new value.

**Full answer:**

Predict the output:

```tsx
// DropClaim.tsx
import { useState } from "react";

export function DropClaim() {
  const [left, setLeft] = useState(10);

  function handleClaim() {
    setLeft(left - 1);
    setLeft(left - 1);
    console.log(left); // A
    setTimeout(() => alert(left), 3000); // B
  }

  return <button onClick={handleClaim}>{left} left. Claim one</button>;
}
```

- **A** logs `10`. `left` is a constant in this render.
- After the render, the button shows `9`, not `8`, because both calls said "replace with 10 − 1".
- **B** shows `10` in an alert three seconds later, although the screen has shown `9` for almost three seconds.

Think of each render as a **photograph**. The handler was created inside the photo where `left` is 10. It keeps that photo, whatever happens later. The variable is not "not updated yet". It belongs to a render that will never change.

The same click, step by step:

```mermaid
sequenceDiagram
  participant U as Viewer
  participant H as handleClaim from render 1
  participant R as React
  participant T as Timer
  U->>H: Clicks Claim while left is 10
  H->>R: setLeft, replace with 10 minus 1
  H->>R: setLeft again from the same snapshot, so 9 again
  H->>H: console.log prints 10
  H->>T: Schedule an alert that closes over left 10
  R->>U: Render 2, the button shows 9
  T->>U: Three seconds later, the alert shows 10
```

**Why React works this way.** One whole render uses one set of values. So the screen never mixes old and new state. This also makes concurrent rendering safe. React can prepare a render in the background, pause it or throw it away, and no handler ever sees half-changed state.

**Legacy vs modern.** Class components read `this.state` and `this.props`, which change and always point to the *newest* values. This causes the opposite bug. A "Follow" button starts a request, waits, and then reads `this.props.creatorId`.

If the user moved to another page, it can act on a *different* creator. Snapshots prevent this kind of bug by design. [Chapter 3](#react-state) tells the full story, with Rohan's cart bugs from month 3.

**What great candidates add:**
- Props are snapshots too, not just state.
- A snapshot is not a deep copy. It is the same reference that you stored. If you change it, every "photo" sees the change. This is why immutability (never changing in place) matters.
- Refs are the planned way to reach "the newest value". Read them in handlers and effects, not during render.

**Red flags:**
- "setState is asynchronous, so the variable updates a bit later."
- Trying to `await` a setter.

**Follow-up:** *Rohan wants the alert to show the latest value after three seconds. What are his options?*

**Answer:** First ask if he should. "You claimed when 9 were left" is often the *correct* message, and the snapshot gives it for free. If he really needs the newest value, copy it into a ref (`latestLeft.current = left` in an effect) and read the ref in the timeout.

Inside effects, `useEffectEvent` in React 19.2 is the cleaner tool (Q24).

**Follow-up:** *Why can't React just update the variable in place?*

**Answer:** Because `left` is a `const` in a JavaScript closure. Nothing outside the function can give it a new value. Even if React could, it should not. With concurrent rendering, a render may be paused or thrown away. Changeable "current" values would let a half-finished render affect the handlers.

---

### Q20. When and why do you use functional updates?

> **The idea:** When the new value depends on the old one, don't use the value you are holding. Pass a function, and React gives it the newest value.

**Short answer:** When the next state depends on the previous one, pass a function to the setter: `setQty((q) => q + 1)`. React puts the function in a queue and runs it during the next render with the newest value.

So several updates in one batch add up correctly. You also no longer need the current value. So this removes many stale (old) closures and effect dependencies.

**Full answer:**

For each state hook, React keeps a queue of updates. It handles them in order during the next render:

| Queued update | Value going in | Value coming out |
|---|---|---|
| `setQty(5)` ("replace with 5") | 1 | 5 |
| `setQty((q) => q + 1)` | 5 | 6 |
| `setQty((q) => q * 2)` | 6 | 12 |

The month 3 bug (Tier 1 Q5) is the hold-to-repeat "+" button. Here it is with an interval:

```tsx
// useHoldToRepeat.ts — the bug and the fix
function startRepeat() {
  // bug: this closure captured qty from the render that started the interval
  timer.current = window.setInterval(() => setQty(qty + 1), 150); // stuck at qty + 1

  // fix: no dependency on the snapshot at all
  timer.current = window.setInterval(() => setQty((q) => q + 1), 150);
}
```

With the updater function, the interval never needs to know `qty`. The same trick removes state from effect dependencies:

```tsx
useEffect(() => {
  const conn = subscribeToDrop(dropId);
  conn.on("sold", (n: number) => setLeft((l) => Math.max(l - n, 0))); // no `left` dependency
  return () => conn.close();
}, [dropId]);
```

**Rules for updater functions:**
- They must be **pure**: no API calls, no analytics, no changes to existing data. Strict Mode calls them twice in development to prove it.
- For objects and arrays, return a new one: `setCart((c) => ({ ...c, items: [...c.items, item] }))`. For deeply nested state, Immer's `produce` lets you write code that looks like direct changes but creates a new object.
- Convention: name the parameter after the state (`q` for `qty`, `prev` for anything).

**What great candidates add:**
- A functional update is a very small reducer. When the next state also depends on *other* state or props, move to `useReducer` (Q30).
- The setter never changes, so effects that only call setters need no extra dependencies.

**Red flags:**
- Side effects inside an updater.
- Believing functional updates make state "synchronous".

**Follow-up:** *Starting from 0, what's the final value of `setN(n + 5); setN((m) => m + 1); setN(42);`?*

**Answer:** 42. The queue is "replace with 5", "add 1" (6), "replace with 42". The last replacement wins. Interviewers use this to check that you know the queue runs replacements and updater functions in order.

**Follow-up:** *Rohan's updater calls `track("qty_changed")`, and analytics shows duplicates in development. Why?*

**Answer:** In development, Strict Mode runs updater functions twice to find impure code. An updater runs during render, so React may also run it again when it renders again. Move the tracking into the event handler that called the setter. Calculate the next value there if you need it.

---

### Q21. What is a stale closure in React, and how do you fix it?

> **The idea:** A function remembers the values that existed when it was made. If it lives for a long time, those values get old.

**Short answer:** A function created during render remembers that render's props and state. If the function lives longer than the render (an interval, a socket listener, an effect with missing dependencies, a memoised callback), it keeps reading old values. To fix it:

- list the real dependencies;
- use functional updates;
- move the logic into the effect;
- or, for logic that should read the newest values without running the effect again, use `useEffectEvent` (React 19.2).

**Full answer:**

Month 6. Rohan added a "Mute alerts" switch to the live Drop page. The button said "Unmute" (so sound was off), but restock sounds kept playing.

```tsx
// LiveDropAlerts.tsx — the bug
import { useEffect, useState } from "react";
import { subscribeToDrop, playChime } from "./drop-client";

export function LiveDropAlerts({ dropId }: { dropId: string }) {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const conn = subscribeToDrop(dropId);
    conn.on("restock", () => {
      if (!muted) playChime(); // reads `muted` from the render that ran this effect
    });
    return () => conn.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the real bug
  }, [dropId]);

  return <button onClick={() => setMuted((m) => !m)}>{muted ? "Unmute" : "Mute"}</button>;
}
```

```mermaid
sequenceDiagram
  participant U as Raju
  participant R as React
  participant E as Effect closure
  participant S as Drop socket
  R->>E: Render 1, muted is false, effect subscribes
  U->>R: Clicks Mute
  R->>R: Render 2, muted is true, button says Unmute
  Note over E: dropId unchanged, so the effect does not re-run
  S->>E: restock event
  E->>U: Reads muted from render 1, plays the chime
```

The screen shows the **newest** render. The listener shows the render in which the effect **last ran**. Because `muted` was not in the dependencies, these are different renders. [Chapter 5](#react-effects) tells the whole story from month 6.

**Fixes, best first:**
1. **`useEffectEvent`** (React 19.2): separate "react to `dropId`" from "read `muted`". The effect keeps `[dropId]`, and the event always sees the newest `muted`. Code in Q24.
2. **Honest dependencies**: add `muted` to the list. This is correct, but the socket reconnects on every switch, and you may miss events while it reconnects.
3. **Functional updates**, when the closure only reads state to compute the next state.
4. **A copy in a ref** (`mutedRef.current = muted` in an effect), the way out before 19.2.

**What great candidates add:**
- Stale closures come from *any* function that lives long: `setInterval`, event emitters, `useCallback` or `useMemo` with missing dependencies, or `memo` with a custom comparison that ignores callbacks.
- The lint rule `react-hooks/exhaustive-deps` exists to catch this. Turning it off is how most stale closures start.
- With React Compiler 1.0 you still write effect dependency arrays yourself (check the docs for experimental options).

**Red flags:**
- `// eslint-disable-next-line react-hooks/exhaustive-deps` as a fix.
- "Just put everything in a ref."

**Follow-up:** *Why does `useEffect` sometimes read an outdated variable value, even though the screen shows the updated value? How do you fix it without causing an infinite loop?*

**Answer:** The screen always shows the newest render. But an effect's callbacks belong to the render in which the effect last ran. React runs an effect again only when a dependency changes (by `Object.is`).

If the effect reads a value that is not in the list, it never runs again for that value, and its closure keeps the old one. The fix starts with honest dependencies. The risk of a loop comes from specific mistakes, each with its own fix:

- **The effect sets state that it also depends on** (`setCount(count + 1)` with `[count]`). Use a functional update, `setCount((c) => c + 1)`, and remove `count` from the list.
- **A dependency is a new object or function on every render** (`options = { dropId }`). Depend on simple values, or create the object inside the effect.
- **The effect sets state that is always "new"** (`setStats({ ...stats, views })`). Protect it: `setStats((s) => (s.views === views ? s : { ...s, views }))`. If you return the same object, React can skip the render.
- **The effect only reads the value and does not react to it** (`muted`, `theme`). Move that logic into `useEffectEvent`, so it reads the newest value without being a dependency.
- **The value can be calculated**. Delete the effect and calculate it during render (Q25).

Each of these keeps the dependency list honest. So the linter stays on and nothing becomes old.

**Follow-up:** *Can `useCallback` create a stale closure?*

**Answer:** Yes. `useCallback(() => send(draft), [])` returns the function of the first render forever. So it always sends the first draft (usually empty). The dependencies must include everything that the function reads. React Compiler works these out correctly, which is one reason it reduces this bug in compiled code.

---

## Effects and synchronisation

### Q22. Effect dependencies and object identity: why does my effect re-run or loop?

> **The idea:** React checks whether a dependency is the very same item as before. A new object with the same content still counts as a change.

**Short answer:** React compares each dependency with `Object.is`. Objects, arrays and functions created during render are **new on every render**. So an effect that depends on them runs again on every render. If that effect also sets state, the new render creates new objects again, and you have an endless loop. To fix it:

- depend on simple values (strings, numbers);
- create objects inside the effect;
- move constants outside the component;
- or keep values stable with memoisation.

**Full answer:**

Month 6, 20:04. Suresh gets an emergency call. The creator-stats API normally serves about 300 requests a second. Now it is serving **40,000**. The cause:

```tsx
// CreatorStats.tsx — the loop
const query = { creatorId, range: "7d" }; // new object every render

useEffect(() => {
  fetch(`/api/creator-stats?${new URLSearchParams(query)}`)
    .then((r) => r.json())
    .then((data) => setStats(data)); // state change -> render -> new `query` -> effect again
}, [query]);
```

Every response caused a render. Every render created a new `query` object. Every new object ran the effect again. About 2,000 open creator profiles were each looping about 20 times a second, as fast as the API could answer. This is what Amit saw on his graph.

The fix:

```tsx
useEffect(() => {
  const controller = new AbortController();
  const params = new URLSearchParams({ creatorId, range: "7d" }); // built inside the effect
  fetch(`/api/creator-stats?${params}`, { signal: controller.signal })
    .then((r) => r.json())
    .then(setStats)
    .catch(() => {
      if (!controller.signal.aborted) setError("Stats failed to load");
    });
  return () => controller.abort();
}, [creatorId]); // a primitive: changes only when it really changes
```

| Dependency | Stable across renders? | What to do |
|---|---|---|
| String, number, boolean | Yes, compared by value | Depend on it directly |
| Object or array literal made in render | No | Build it inside the effect, or depend on its primitive fields |
| Function declared in the component | No | Move it inside the effect, or use `useEffectEvent` |
| Constant that never changes | Yes if hoisted | Move it outside the component |
| State setter, `dispatch`, ref object | Yes | Safe to omit; the linter knows |
| Context value | Depends on the provider | Memoise the value of the provider |

**What great candidates add:**
- React Compiler memoises objects created during render, so `query` would stay the same while its inputs do not change. But your code should not need memoisation to be correct. react.dev says `useMemo` is for speed only, not a promise.
- `JSON.stringify(obj)` as a dependency works, but it is a warning sign: it hides the real simple inputs.
- An `AbortController` in the cleanup makes Strict Mode's double run harmless, too.

**Red flags:**
- Removing a dependency to stop the loop.
- A "deep compare effect" hook as the default answer.

**Follow-up:** *The chat reconnects on every keystroke in the message box. Why?*

**Answer:** The text state of the message box is in the same component as the chat effect. Each key press renders the component again. That creates a new `options = { roomId, serverUrl }` object, which changes the dependency, which disconnects and reconnects. Fix it in two ways:

- depend on `roomId` and `serverUrl` (simple values) and build the options inside the effect;
- move the draft state down into a `ChatComposer` child, so typing does not render the chat at all.

**Follow-up:** *A parent passes `onMessage={(m) => ...}` and your effect calls it. What goes in the dependencies?*

**Answer:** To be honest, `onMessage`, which changes on every render and subscribes again every time. Better: wrap the call in `useEffectEvent`. Then the effect depends only on the room and always calls the newest `onMessage`. Asking every parent to use `useCallback` is weak, because one parent that forgets breaks it.

---

### Q23. How do race conditions happen when fetching in effects, and how do you prevent them?

> **The idea:** Requests don't always come back in the order you sent them. You need a way to ignore the answer to an old question.

**Short answer:** If an effect starts a request every time `query` changes, the answers can arrive in the wrong order. When the older, slower answer arrives last, it replaces the newer one. The screen then shows results for a search the user no longer has.

Stop this in the cleanup, with an `ignore` flag or an `AbortController`. Even better, use a data library (TanStack Query, a router loader or a framework) that stores each answer by its inputs.

**Full answer:**

Month 6. On Priya's profile, Raju types "pr", then "priya". The search for "pr" matches far more products and takes 900 ms. The search for "priya" takes 200 ms.

```mermaid
sequenceDiagram
  participant K as Raju
  participant C as Search component
  participant A as Search API
  K->>C: Types an
  C->>A: Request 1 for an
  K->>C: Types priya
  C->>A: Request 2 for priya
  A-->>C: Response 2 after 200 ms
  C->>K: Shows priya results
  A-->>C: Response 1 after 900 ms
  C->>K: Overwrites with an results
```

The input says "priya", and the results are for "pr". The fix is in the effect's cleanup, which runs before the next effect starts:

```tsx
// useCreatorSearch.ts
import { useEffect, useState } from "react";

type Product = { id: string; title: string };

export function useCreatorSearch(creatorId: string, query: string) {
  const [results, setResults] = useState<Product[]>([]);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    fetch(`/api/creators/${creatorId}/search?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
    })
      .then((r) => r.json() as Promise<Product[]>)
      .then(setResults)
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return; // expected
        console.error(e);
      });
    return () => controller.abort(); // the previous request can never win
  }, [creatorId, query]);

  return results;
}
```

In production, PulseStream does not write this by hand. In [Chapter 8](#react-server-state) it becomes `useQuery({ queryKey: ["creator-search", creatorId, query], queryFn })`. Each query key has its own cache entry. So a late "pr" answer fills the "pr" entry and cannot replace "priya". TanStack Query also passes an `AbortSignal` (a cancel signal) to your `queryFn`.

**What great candidates add:**
- Cancelling saves network data and can save server work, if the server respects the cancel. ASP.NET Core provides `HttpContext.RequestAborted`, and Amit's endpoints pass that token down to the database call.
- Strict Mode's mount, cleanup and mount cycle makes this race visible in development, which helps you a lot.
- For work that cannot be cancelled, an `ignore` flag set in the cleanup does the same job.

**Red flags:**
- "Add a debounce" as the fix.
- Showing an error toast for `AbortError`.

**Follow-up:** *A debounce fixes it, right?*

**Answer:** No. A debounce (wait until typing pauses) reduces how *many* requests you send. It does not control the *order* in which their answers arrive. Two requests 300 ms apart can still come back in reverse order. Use both: debounce to lower load, and cancel or key by input to be correct.

**Follow-up:** *What actually happens on the network when you abort?*

**Answer:** The browser cancels the request. On HTTP/2 or HTTP/3, only that stream is reset, without closing the whole connection. The fetch promise fails with an `AbortError`.

Whether the server stops working depends on the server. If it ignores the cancel, the database query still runs to the end. That is why cancelling must be connected from end to end.

---

### Q24. What is `useEffectEvent`, and when should you use it?

> **The idea:** Some values should restart an effect, and others are only read inside it. This hook lets you read them without restarting.

**Short answer:** `useEffectEvent`, added in React 19.2, lets you move **non-reactive** logic (logic that should not run the effect again) out of an effect. The function it returns always sees the newest props and state.

But it is not a dependency. So changes to the values it reads do not run the effect again. Use it when an effect must *react* to some values (the Drop ID) but only *read* others. Examples of values it only reads are the mute setting, the theme, and the cart count for an analytics event.

**Full answer:**

Here is the fix for the sound bug in Q21:

```tsx
// LiveDropAlerts.tsx — fixed
import { useEffect, useEffectEvent, useState } from "react";
import { subscribeToDrop, playChime, announce } from "./drop-client";

export function LiveDropAlerts({ dropId }: { dropId: string }) {
  const [muted, setMuted] = useState(false);

  const onRestock = useEffectEvent((count: number) => {
    if (!muted) playChime(); // always the latest `muted`
    announce(`${count} items restocked`);
  });

  useEffect(() => {
    const conn = subscribeToDrop(dropId);
    conn.on("restock", (count: number) => onRestock(count));
    return () => conn.close();
  }, [dropId]); // reacts only to dropId; onRestock is not a dependency

  return <button onClick={() => setMuted((m) => !m)}>{muted ? "Unmute" : "Mute"}</button>;
}
```

How to think about it: an Effect Event is like an event handler. But something that your effect set up (a socket message, a timer) fires it, not a click.

Only `dropId` can run the effect again. `muted` is read at the moment a restock arrives:

```mermaid
flowchart TB
  subgraph reactive["Reactive, in the dependency array"]
    drop["dropId"]
  end
  subgraph readonly["Read only, never a dependency"]
    muted["muted"]
  end
  drop -->|"changes"| eff["Effect<br/>close the old socket, subscribe again"]
  eff -->|"restock message"| ev["onRestock<br/>Effect Event"]
  muted -.->|"latest value at call time"| ev
  ev --> q{"Muted?"}
  q -->|"no"| chime["playChime"]
  q -->|"yes"| quiet["No chime"]
  ev --> ann["Announce the restock"]
```

**The rules** (the linter in `eslint-plugin-react-hooks` v6 understands them):
- Call it only from inside effects (or from other Effect Events).
- Do not pass it to other components or hooks.
- Do not list it in dependency lists.
- Do not use it to avoid dependencies that *should* run the effect again. If a change of the value should subscribe again, it is reactive and belongs in the list.

"Then I put everything into an Effect Event, and my list stays empty," says the candidate.

"And when Raju opens the next Drop?" asks the interviewer.

A pause. "Then he still hears the old one. So the Drop has to stay in the list, and only the mute setting moves out."

**Before 19.2: the "latest ref" pattern.**

```tsx
const onRestockRef = useRef(onRestock);
useLayoutEffect(() => {
  onRestockRef.current = onRestock; // keep the ref pointing at the latest function
});
// inside the effect: conn.on("restock", (n) => onRestockRef.current(n));
```

It works, but it is extra code, easy to get a little wrong, and the linter cannot see it. A 2022 proposal (RFC) called `useEvent` suggested a wider version. It became the smaller `useEffectEvent`.

**What great candidates add:**
- Typical use: a page-view analytics effect that depends on `url` but also logs the cart count. The count is read, not reacted to.
- It does not replace `useCallback`. Effect Events are not for passing callbacks to children.

**Red flags:**
- Wrapping every function in `useEffectEvent` to keep dependency arrays short.
- Calling an Effect Event during render, or passing it as a prop.

**Follow-up:** *Why not `useCallback(() => ..., [muted])` instead?*

**Answer:** Because the callback then changes whenever `muted` changes. If the effect depends on it, the effect subscribes again on every switch, which is exactly the problem we wanted to avoid. `useEffectEvent` gives you a function that reads the newest values without becoming a dependency.

**Follow-up:** *Can you pass an Effect Event to a child's `onClick`?*

**Answer:** No. It is made to be called only from effects, and the linter reports other uses. For children, pass normal callbacks. With React Compiler on, they are kept stable for you where it matters.

---

### Q25. "You might not need an effect": which effects should you delete?

> **The idea:** An effect is for talking to something outside React. If you only calculate or react to a click, you can do it without one.

**Short answer:** Effects are for keeping in step with **external systems**. If there is no external system, you probably do not need one. Instead:

- calculate derived data during render;
- handle user actions in event handlers;
- reset state with a `key`;
- load data with a data library or loader;
- subscribe to stores with `useSyncExternalStore`;
- run app-wide setup once, at module level or in the entry file.

**Full answer:**

In month 6, Karan reviewed the 212 `useEffect` calls in PulseStream Web. More than half did not touch anything outside React ([Chapter 5](#react-effects) shows the rewrites).

| The effect people write | What it really is | Replace it with |
|---|---|---|
| `setVisible(products.filter(...))` when `products` changes | Derived data | Compute during render (memoise if measured slow) |
| `setFullName(first + " " + last)` | Derived data | `const fullName = ...` |
| Reset `selectedVariant` when `dropId` changes | Resetting state | `key={dropId}` on the component |
| Show a toast when `purchase` state becomes "paid" | Logic caused by an event | Do it in the Buy handler or the mutation's `onSuccess` |
| `onChange(value)` to tell the parent after local state changes | Logic caused by an event | Call `onChange` in the same handler that sets state, or move the state up |
| A chain: set A, an effect sets B, an effect sets C | Several renders for one change | Calculate everything in one handler or reducer |
| `fetch` plus `setState` | Server state | TanStack Query, a router loader, or the framework |
| Subscribe to `matchMedia` or a store | External store | `useSyncExternalStore` |
| Set `document.title` | Page information | Render `<title>` (React 19 moves it to the head) |

The most common one, before and after:

```tsx
// before: an extra render with stale data, plus more code
const [visible, setVisible] = useState<Product[]>([]);
useEffect(() => {
  setVisible(products.filter((p) => p.inStock || showSoldOut));
}, [products, showSoldOut]);

// after: always consistent, one render
const visible = products.filter((p) => p.inStock || showSoldOut);
```

The "before" version renders once with the old `visible` list, draws it, and then renders again with the new one. That wastes work and may briefly show wrong content. For example, Geeta hides all sold-out things, and for a moment they may still stand there.

**Effects to keep:** the chat WebSocket, and keeping the ClipKit video player in step. Also an `IntersectionObserver` for autoplay, a `ResizeObserver` (or a ref callback with cleanup), and focus handling that needs elements on screen.

**What great candidates add:**
- Event logic inside effects runs again when it should not: when the component mounts again, when an `<Activity>` boundary becomes visible again, and twice in Strict Mode.
- React Compiler makes "calculate during render" cheap, because it memoises calculated values automatically.
- The rare "change state when a prop changes" case can be done during render, by comparing with the previous value stored in state (Tier 1 Q12).

**Red flags:**
- `useEffect` plus `setState` for derived values.
- Effects that "watch" state to do the action that a click caused.

**Follow-up:** *Filtering 5,000 products on every render is slow. Doesn't that justify an effect?*

**Answer:** No. The effect still filters the same 5,000 products and also adds one more render. If profiling shows that the filter is slow, memoise it (`useMemo`, or let the compiler do it), delay it with `useDeferredValue` (Q28), or move filtering to the server. An effect never makes derived data faster.

**Follow-up:** *Where should the "purchase_completed" analytics event go?*

**Answer:** In the code path that the purchase starts: the mutation's `onSuccess`, or the handler right after `await checkout()`. A specific user action causes it, not the fact that the component is on screen. In an effect that watches `status === "paid"`, it can fire again when the confirmation page mounts again, or twice in development.

---

## Rendering and performance

### Q26. Why do components re-render?

> **The idea:** React calls a component again for a small number of reasons. Knowing which one happened tells you what to fix.

**Short answer:** A component re-renders when:

- its **state** changes;
- its **parent** re-renders;
- or a **context** that it reads changes.

"Its props changed" is not a cause on its own. By default, every child of a re-rendering parent renders again, whether its props changed or not, unless `memo` or React Compiler memoises it. A re-render means that React calls your function again. React changes the DOM only where the output is different.

**Full answer:**

The Mega Drop, year 3. Priya's live chat has 5,000 messages. Typing in the chat box is very slow. Interaction to Next Paint (INP, the delay between an action and the screen change) is about 700 ms on middle-range phones. Karan opens the React DevTools Profiler and records one key press:

```mermaid
flowchart TB
  K["Keystroke in the chat box"] --> S["setDraft in LiveChat"]
  S --> L["LiveChat re-renders"]
  L --> C["ChatComposer re-renders"]
  L --> M["MessageList re-renders"]
  M --> R["5,000 MessageRow re-render"]
  R -.->|"output identical"| D["Almost no DOM changes"]
```

The DOM hardly changed, but React still called 5,000 component functions and compared their output, on every key press. The draft state was in `LiveChat`, the parent of the list. [Chapter 11](#react-performance) shows the whole Mega Drop investigation.

"Components render again when their props change," says the candidate.

"Karan pressed one key, and 5,000 messages rendered again," says the interviewer. "Which of them had changed?"

"None." The candidate thinks. "So it came from above. Their parent rendered."

**The four causes:**

| Trigger | Example |
|---|---|
| Own state changes | `setDraft` in `ChatComposer` |
| Parent re-renders | `LiveChat` re-renders, so `MessageList` does too |
| A context it reads changes | The viewer count in a shared context ticks |
| A hook it uses changes state | A custom `useOnlineStatus` hook flips |

**The fixes, in the order that Karan tried them:**
1. **Move state down.** The draft moved into `ChatComposer`, so typing re-renders only the message box.
2. **Stop the chain of renders.** `memo` on `MessageRow`, or React Compiler, skips rows whose props did not change.
3. **Render less.** Virtualise the list (draw only the visible rows, Q29).

**The `children` trick.** The *grandparent* created the element that is passed in as `children`. When the state of the wrapper changes, that element is the same object as last time. So React does not render it again:

```tsx
// ResizablePanel.tsx — resizing doesn't re-render the panel's contents
import { useState, type ReactNode } from "react";

export function ResizablePanel({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(360);
  return (
    <div style={{ width }}>
      {children}
      <DragHandle onDrag={setWidth} />
    </div>
  );
}
```

**What great candidates add:**
- Measure before you fix: use the Profiler (with "record why each component rendered" turned on) and React 19.2's Performance Tracks in Chrome DevTools. They show what rendered and why.
- Profile with a slowed-down CPU, because PulseStream's real users have phones like Geeta's, not a fast laptop.
- Most re-renders are cheap. They matter when the part of the tree is huge, when render does heavy work, or when they block typing and taps.

**Red flags:**
- "Components re-render when their props change" as the whole answer.
- Wrapping every component in `memo` before profiling.

**Follow-up:** *A child wrapped in `memo` still re-renders every time. Why?*

**Answer:** Something in its props is new on every render. It may be an inline object, array or arrow function. It may be `children` JSX (a new element object each time, which makes `memo` useless). Or the component reads a context that changed, or its own state or hooks changed.

The "why did this render" output of the Profiler tells you which prop changed.

**Follow-up:** *How do you prove a performance fix worked?*

**Answer:** Compare numbers from the same test before and after:

- the Profiler's commit times for the key press;
- the Performance panel with the CPU slowed 4x or 6x;
- most important, data from real users. PulseStream sends INP from real users to Application Insights ([Chapter 16](#react-azure-deploy)).

The Mega Drop fix cut chat INP from about 700 ms to under 100 ms on a cheap phone. That is well inside web.dev's 200 ms "good" limit.

---

### Q27. `memo`, `useMemo`, `useCallback` and the React Compiler: when do they help?

> **The idea:** These tools reuse an earlier result to save work. The compiler now does much of this for you.

**Short answer:**

- `memo` skips re-rendering a component when its props are shallowly equal (each prop is the same as before).
- `useMemo` saves a calculated value.
- `useCallback` keeps the same function between renders.

They help when a render is clearly slow, or when a memoised child or an effect dependency needs a stable value. **React Compiler 1.0**, stable since 7 October 2025, adds this memoisation automatically at build time.

So in compiled code you rarely write them by hand, as long as your code follows the Rules of React.

**Full answer:**

| Tool | What it caches | Helps when | Wasted when |
|---|---|---|---|
| `memo(Component)` | The render result, checked by comparing each prop | Big part of the tree, parent renders often, props usually equal | Props are new objects on every render anyway |
| `useMemo(fn, deps)` | A calculated value | Slow calculation, or a value used as a dependency or `memo` prop | Cheap calculations (the cache costs more) |
| `useCallback(fn, deps)` | The same function object | Passing a callback to a `memo` child or an effect | Passing it to a plain DOM element |

How to fix the Mega Drop list without the compiler:

```tsx
// MessageRow.tsx
import { memo } from "react";

type MessageRowProps = { message: ChatMessage; onReport: (id: string) => void };

export const MessageRow = memo(function MessageRow({ message, onReport }: MessageRowProps) {
  return (
    <li>
      <strong>{message.author}</strong> {message.text}
      <button type="button" onClick={() => onReport(message.id)}>Report</button>
    </li>
  );
});

// in MessageList: without this, `onReport` is new every render and memo never hits
const handleReport = useCallback((id: string) => openReportDialog(id), []);
```

With **React Compiler** on, you write the simple version (no `memo`, no `useCallback`). The compiler memoises the JSX, values and callbacks in smaller pieces than you would by hand, even inside conditions. How to turn it on:

```ts
// next.config.ts (PulseStream Web)
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true, // stable since Next.js 16.0; install the compiler's Babel plugin as the docs describe
};

export default nextConfig;
```

```js
// eslint.config.js — shape only; check the eslint-plugin-react-hooks README
import reactHooks from "eslint-plugin-react-hooks";

export default [reactHooks.configs.flat.recommended];
```

For PulseBoard on Vite 8, `@vitejs/plugin-react` v6 no longer uses Babel. So you turn on the compiler through its preset with `@rolldown/plugin-babel` (shape only; check the React Compiler docs for Vite).

**What the compiler does not do:**

- it does not fix code that breaks the Rules of React (it skips that code, and the lint rules tell you why);
- it does not virtualise a 5,000-row list;
- it does not split an overloaded context;
- it does not make a slow algorithm fast.

`"use no memo"` is a way out for a component that behaves badly when compiled (shape only).

**What great candidates add:**
- `useMemo` is only a speed hint, not a promise. Your code must be correct without it.
- A `memo` with a custom comparison that ignores callback props creates stale closures.
- Turn the compiler on step by step. Watch for libraries that depend on objects that change in place, and check their notes about compatibility.

**Red flags:**
- `useMemo` around `a + b`.
- `memo` everywhere "just in case".
- "The compiler means we never think about performance again."

**Follow-up:** *We turned on the compiler. Should we delete all our existing `useMemo` and `useCallback` calls?*

**Answer:** Not all at once. The compiler works together with your old manual memoisation. Removing it can change what gets compiled and when effects run. Write new code without manual memoisation. Remove old calls slowly, with tests and profiling, where they clearly add nothing.

**Follow-up:** *Is `useCallback` on a handler passed to a plain `<button>` worth it?*

**Answer:** No. DOM elements do not skip rendering based on whether a prop is the same, so a stable function gains nothing and the hook costs a little. `useCallback` helps only when the function goes to a `memo` child, a dependency list, or a custom hook that needs the same function.

---

### Q28. `useTransition` vs `useDeferredValue`: what's the difference?

> **The idea:** Some updates must feel instant and others can wait. One hook marks an update as able to wait, and the other delays a value.

**Short answer:** Both mark work as **not urgent**. React then keeps urgent updates (typing, tapping) fast and can stop the slow render in the middle.

- `useTransition` wraps a **state update that you own**: `startTransition(() => setCategory(c))`. It gives you `isPending`.
- `useDeferredValue` wraps a **value that you receive**: `const deferred = useDeferredValue(query)`. It first renders with the old value, then renders again in the background with the new one.

Neither one delays network requests. Neither one makes a slow render faster; they only let React interrupt it.

**Full answer:**

The Mega Drop again ([Chapter 11](#react-performance)). The product grid has 1,200 items, with filter buttons and a search box. On Geeta's cheap Android phone, tapping a filter freezes the screen for 900 ms, and typing in search loses characters.

**Filter buttons: a transition.** The button's highlight must change at once. The grid can follow.

```tsx
// CategoryChips.tsx
import { useState, useTransition } from "react";

export function CategoryChips({ onCategoryChange }: { onCategoryChange: (c: string) => void }) {
  const [active, setActive] = useState("all");
  const [isPending, startTransition] = useTransition();

  function choose(category: string) {
    setActive(category); // urgent: the chip lights up now
    startTransition(() => onCategoryChange(category)); // non-urgent: the grid re-renders in the background
  }

  return (
    <div role="group" aria-label="Categories" aria-busy={isPending}>
      {["all", "sneakers", "hoodies"].map((c) => (
        <button key={c} type="button" aria-pressed={active === c} onClick={() => choose(c)}>
          {c}
        </button>
      ))}
    </div>
  );
}
```

**Search box: a deferred value.** The input state must stay urgent. Never put a text box's own state update in a transition, or typing feels broken. So delay the *value* that the grid uses:

```tsx
// ProductSearch.tsx
const [query, setQuery] = useState("");
const deferredQuery = useDeferredValue(query);
const isStale = query !== deferredQuery;

return (
  <>
    <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search products" />
    <div style={{ opacity: isStale ? 0.6 : 1 }}>
      <ProductGrid query={deferredQuery} /> {/* must be memoised, or compiled */}
    </div>
  </>
);
```

| | `useTransition` | `useDeferredValue` |
|---|---|---|
| You wrap | The setter call | The value |
| Use when | You own the state update | The value comes as a prop, or from a hook that you do not control |
| Sign that work is waiting | `isPending` | Compare the value with its delayed copy |
| React 19 extras | Async functions (Actions) inside `startTransition` | An optional initial value |

**What great candidates add:**
- `useDeferredValue` helps only if the slow child does not re-render during the urgent render. So the child must be wrapped in `memo` or compiled. If not, the urgent render does all the slow work anyway.
- Transitions keep content that is already visible on screen, and do not show a Suspense fallback for a moment (Q35).
- With async transitions, state updates after an `await` may need their own `startTransition` wrapper (a documented limit; check react.dev for your version).

**Red flags:**
- Using transitions to delay API calls.
- Wrapping the input's own `setQuery` in a transition.
- "It runs on another thread." It does not. React pauses between small pieces of work on the main thread.

**Follow-up:** *We added `useDeferredValue`, and nothing improved. Why?*

**Answer:** There are two usual causes:

1. The grid is not memoised. So the urgent render draws it again with the delayed (old) value anyway, which is the same slow work.
2. The slow part is the commit or the browser (1,200 heavy DOM elements, layout, images). Delaying cannot interrupt that.

The Profiler tells you which. Long render times need memoisation. Long commits or layouts need virtualisation (Q29).

**Follow-up:** *Is a transition just a smarter debounce?*

**Answer:** No. A debounce waits a fixed time before doing anything, even on a fast laptop. A transition starts at once and is dropped if newer input arrives.

So fast devices feel instant and slow devices still respond. But a transition does not reduce network calls. For example, five letters can still send five requests. For search requests, debounce the fetch, or key it in TanStack Query.

---

### Q29. What is list virtualisation, and when do you need it?

> **The idea:** A long list does not need every row on the page. Draw only what the user can see.

**Short answer:** Virtualisation (also called windowing) draws only the rows that you can see on screen, plus a few extra, inside a box sized for the full list. A chat with 5,000 messages then creates about 30 rows instead of 5,000.

This lowers render, commit, memory and layout costs. You need it when the size of the DOM, not React, is the problem, usually from hundreds to thousands of rows. TanStack Virtual v3 is the common headless choice (logic only, you write the HTML).

**Full answer:**

```text
              full list height (5,000 rows, about 240,000 px)
+--------------------------------------+
|  spacer (not rendered)               |
|  ...                                 |
| +----------------------------------+ |  <- viewport: rows 4,960 to 4,990
| | rendered rows + 8 overscan       | |     about 40 real DOM nodes
| +----------------------------------+ |
|  spacer (not rendered)               |
+--------------------------------------+
```

```tsx
// MessageList.tsx — TanStack Virtual v3
import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

type ChatMessage = { id: string; author: string; text: string };

export function MessageList({ messages }: { messages: ChatMessage[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 48, // close to the average row height
    overscan: 8,
  });

  return (
    <div ref={scrollRef} style={{ height: 480, overflowY: "auto" }}>
      <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
        {virtualizer.getVirtualItems().map((row) => {
          const m = messages[row.index]!;
          return (
            <div
              key={m.id}
              data-index={row.index}
              ref={virtualizer.measureElement} // measures real heights for variable rows
              style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${row.start}px)` }}
            >
              <strong>{m.author}</strong> {m.text}
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

**Costs that you should say out loud:**
- **Find in page** (Ctrl+F) cannot find rows that are not in the DOM.
- **Screen readers** see only the drawn rows. For grids, give the real size with `aria-rowcount` and `aria-rowindex`. For lists, use `aria-setsize` and `aria-posinset` ([Chapter 13](#react-a11y-design-system)).
- **Rows of different heights** must be measured, and images need reserved space (a fixed shape). If not, the scroll position jumps.
- **SEO** (search engines): public lists rendered on the server should not be virtualised there.

**Other choices:** pages or "load more" (often easier to use for PulseBoard's order history), and CSS `content-visibility: auto`. With it, the browser skips drawing off-screen parts but keeps them in the DOM (check which browsers your users have).

**What great candidates add:**
- Virtualise *and* memoise rows. They fix different costs.
- A chat should stick to the bottom only if the user is already at the bottom. When they have scrolled up, show a small "12 new messages" button.

**Red flags:**
- Virtualising a 50-row list.
- Forgetting accessibility entirely.

**Follow-up:** *Users can't Ctrl+F an old chat message any more. What do you do?*

**Answer:** Say that this is a real cost of virtualisation, not a bug. Options:

- add a search inside the app over the message data (it works even for messages that were never drawn);
- keep a smaller list of recent messages that is not virtualised;
- use `content-visibility` so everything stays in the DOM.

For chat, search inside the app was the right choice. PulseBoard tables already had search on the server.

**Follow-up:** *How does virtualisation interact with auto-scrolling to new messages?*

**Answer:** Check if the user is at the bottom (the scroll position is near the maximum). If yes, call `virtualizer.scrollToIndex(messages.length - 1)` after the new messages are drawn. If they have scrolled up to read, do not pull them down.

Show a "new messages" button that scrolls when clicked. Without this, the Mega Drop chat could not be read at 40 messages a second.

---

## Client state architecture

### Q30. `useReducer` vs `useState`: how do you choose?

> **The idea:** Choose by how your values relate. When they change together or follow rules, put all the changes in one function.

**Short answer:** Use `useState` for simple values that do not depend on each other. Use `useReducer` when several values change together. Also use it when the next state depends on the previous one in complex ways. Use it when you want a **state machine** (a fixed set of states with rules for moving between them).

A pure `reducer(state, action)` over a discriminated-union state makes impossible states (loading *and* error at once) impossible to write. You can also test the logic without React.

**Full answer:**

Month 3: the checkout component had nine true/false values (`isLoading`, `isError`, `isPaid`, `isEditing`…). Once Raju saw a spinner, an error message and a "Paid" tick at the same time. "Did I pay now, or not?" he asked. Nine true/false values allow 512 combinations, but checkout has about four real states. [Chapter 3](#react-state) rebuilt it as a state machine.

```ts
// checkoutMachine.ts
export type CheckoutState =
  | { status: "editing"; qty: number }
  | { status: "submitting"; qty: number }
  | { status: "paid"; orderId: string }
  | { status: "failed"; qty: number; message: string };

export type CheckoutAction =
  | { type: "qtyChanged"; qty: number }
  | { type: "submitted" }
  | { type: "succeeded"; orderId: string }
  | { type: "failed"; message: string }
  | { type: "retried" };

export function checkoutReducer(state: CheckoutState, action: CheckoutAction): CheckoutState {
  switch (action.type) {
    case "qtyChanged":
      return state.status === "editing" ? { ...state, qty: action.qty } : state;
    case "submitted":
      return state.status === "editing" ? { status: "submitting", qty: state.qty } : state;
    case "succeeded":
      return state.status === "submitting" ? { status: "paid", orderId: action.orderId } : state;
    case "failed":
      return state.status === "submitting"
        ? { status: "failed", qty: state.qty, message: action.message }
        : state;
    case "retried":
      return state.status === "failed" ? { status: "editing", qty: state.qty } : state;
  }
}
```

The reducer as a state diagram. Any event not shown here is ignored:

```mermaid
stateDiagram-v2
  state "editing" as Editing
  state "submitting" as Submitting
  state "paid" as Paid
  state "failed" as Failed
  [*] --> Editing
  Editing --> Editing: qtyChanged
  Editing --> Submitting: submitted
  Submitting --> Paid: succeeded
  Submitting --> Failed: failed
  Failed --> Editing: retried
  note right of Paid: a late failed event is ignored, so an order cannot be un-paid
```

"Why not simply add a tenth value, `isReallyPaid`?" asks the interviewer with a small smile.

"It makes nothing impossible," says the candidate. "It's only one more thing that can be wrong."

The side effect (calling PayFlex) is in the handler, around the dispatch calls:

```tsx
async function handleBuy() {
  dispatch({ type: "submitted" });
  try {
    const { orderId } = await payFlex.charge({ dropId, qty: state.status === "editing" ? state.qty : 1 });
    dispatch({ type: "succeeded", orderId });
  } catch {
    dispatch({ type: "failed", message: "Payment didn't go through. You haven't been charged." });
  }
}
```

You can test the reducer as a normal function:

```ts
expect(checkoutReducer({ status: "paid", orderId: "o1" }, { type: "failed", message: "x" }))
  .toEqual({ status: "paid", orderId: "o1" }); // a late failure can't un-pay an order
```

**What great candidates add:**
- `dispatch` never changes, so you can freely put it into Context or use it in effects.
- Reducers must be pure; Strict Mode calls them twice in development.
- A reducer plus Context is a light way to share state in one part of the tree. Redux has the same shape for the whole app, with tools.
- React 19's `useActionState` is like a reducer but async, which suits form submissions (follow-up).

**Red flags:**
- A `fetch` inside the reducer.
- A reducer whose state is still nine booleans.

**Follow-up:** *`useActionState` or `useReducer` for the checkout?*

**Answer:** Use `useActionState` when the change is a submission. Its action can be async, it runs in a transition with `isPending`, and it works with `<form action>` and Server Functions. Use `useReducer` when the component has many immediate UI events (quantity changes, choosing a variant, moving between steps) that form a state machine. PulseStream used both: a reducer for the checkout screen with several steps, and an Action for the final "Pay" submission.

**Follow-up:** *Why ignore events that don't fit the current state instead of throwing?*

**Answer:** Because such events really happen. A slow PayFlex answer can arrive after the user has tried again, and a double tap can send "submitted" twice. Ignoring impossible changes makes the machine strong. Log them in development to find real bugs.

---

### Q31. Why can Context hurt performance, and how do you split it?

> **The idea:** Every reader of a context renders again when its value changes. So keep fast and slow values apart.

**Short answer:** When a provider's `value` changes (by `Object.is`), every component that reads that context re-renders. `memo` on components in between does not stop this. One huge context that mixes slow-changing data (user, theme) with fast-changing data (a live viewer count) makes every reader pay for every change. So:

- split contexts by how often they change and by topic;
- memoise provider values;
- put state and `dispatch` in separate contexts;
- move fast-changing data into a store with selectors.

**Full answer:**

Year 2. During Drops, PulseStream's `AppContext` held `{ user, theme, cart, viewerCount, setCart }`. The viewer count changed about once a second for every live stream on the page. So 1,400 components re-rendered every second, including every button that used the theme.

```mermaid
flowchart TB
  subgraph Before["Before: one context"]
    A["AppContext<br/>user, theme, cart, viewerCount"] --> C1["1,400 consumers<br/>re-render on every tick"]
  end
  subgraph After["After: split by change frequency"]
    S["SessionContext<br/>changes on sign-in"]
    T["ThemeContext<br/>changes on toggle"]
    K["CartContext and CartDispatchContext"]
    V["Viewer store with selector"] --> B["ViewerCountBadge only"]
  end
```

```tsx
// AppProviders.tsx
import { useReducer, type ReactNode } from "react";

export function AppProviders({ session, children }: { session: Session; children: ReactNode }) {
  const [cart, dispatch] = useReducer(cartReducer, emptyCart);
  return (
    <SessionContext value={session}>
      <ThemeProvider>
        <CartDispatchContext value={dispatch}>
          <CartContext value={cart}>{children}</CartContext>
        </CartDispatchContext>
      </ThemeProvider>
    </SessionContext>
  );
}
```

Components that only *add* to the cart read `CartDispatchContext`. Its value never changes, so they never re-render when the cart changes. The viewer count moved out of Context completely, into a Zustand store (Q32). Only the one badge that shows it reads it.

**What great candidates add:**
- As of 19.3, React has no built-in way to select part of a context. Exact subscriptions come from external stores built on `useSyncExternalStore` (Q33).
- Provider values must stay the same object: memoise them, or let React Compiler do it. A new object literal on every provider render re-renders every reader.
- Context is very good for passing in things that do not change: an API client, a feature-flag client, a logger.

**Red flags:**
- "Context is slow." It is exact about *what* changed, but it tells *everyone* who reads it.
- Fast-changing values in a context that many components read.

**Follow-up:** *The provider re-renders because its parent re-rendered, but the values are the same. Do consumers re-render?*

**Answer:** If the `value` is the same reference (memoised), no: React compares with `Object.is` and skips. If the provider builds `{ user, theme }` inline, it is a new object, so every reader re-renders although nothing important changed.

**Follow-up:** *How many contexts is too many?*

**Answer:** The number is rarely the problem, because nested providers are cheap. Put them together in one `AppProviders` component so the code is easy to read. Split by **how often values change and who reads them**, not one context per field. If you start to want selectors, move that part into a store.

---

### Q32. Context vs Zustand vs Redux Toolkit: how do you choose?

> **The idea:** These tools solve sharing at different sizes. First ask how often the data changes and how many parts need it.

**Short answer:**

- Context passes in values that rarely change.
- **Zustand v5** is a very small external store where components subscribe with selectors. It is great for shared client state that changes often, with very little code.
- **Redux Toolkit 2.x** adds structure for large teams: slices, middleware, DevTools time travel, and RTK Query for server data.

None of them should hold server data that TanStack Query can manage. Most apps need much less global client state than they think. For example, an open menu concerns one component, so it needs none of the three.

**Full answer:**

```mermaid
flowchart TB
  Q1["Is it data from the server?"] -->|"yes"| TQ["TanStack Query<br/>or RTK Query"]
  Q1 -->|"no"| Q2["Should it survive refresh<br/>or a shared link?"]
  Q2 -->|"yes"| URL["URL search params"]
  Q2 -->|"no"| Q3["Used by one subtree only?"]
  Q3 -->|"yes"| LOC["useState or useReducer<br/>lifted to that subtree"]
  Q3 -->|"no"| Q4["Changes often, or read<br/>by many components?"]
  Q4 -->|"no"| CTX["Context"]
  Q4 -->|"yes"| Q5["Large team needing strict<br/>conventions and tooling?"]
  Q5 -->|"yes"| RTK["Redux Toolkit"]
  Q5 -->|"no"| ZU["Zustand"]
```

PulseStream's live viewer counts, in Zustand:

```ts
// viewerStore.ts
import { create } from "zustand";

type ViewerState = {
  counts: Record<string, number>;
  setCount: (dropId: string, n: number) => void;
};

export const useViewerStore = create<ViewerState>()((set) => ({
  counts: {},
  setCount: (dropId, n) => set((s) => ({ counts: { ...s.counts, [dropId]: n } })),
}));
```

```tsx
// ViewerCountBadge.tsx
import { useViewerStore } from "./viewerStore";

export function ViewerCountBadge({ dropId }: { dropId: string }) {
  const count = useViewerStore((s) => s.counts[dropId] ?? 0); // re-renders only when this number changes
  return <span>{count.toLocaleString("en-IN")} watching</span>;
}
```

The socket handler calls `useViewerStore.getState().setCount(...)` directly, outside React. Only badges whose selected number changed re-render.

| | Context | Zustand v5 | Redux Toolkit 2.x |
|---|---|---|---|
| Subscriptions | Whole value | Selectors | Selectors (`useSelector`) |
| Extra code | Low | Very low | Medium, but well organised |
| Tooling | React DevTools | Middleware, DevTools via middleware | Redux DevTools, listener middleware |
| Server data | Not its job | Not its job | RTK Query with tag invalidation |
| Best for | Theme, session, clients passed in | Shared UI and live client state | Large teams, complex client processes |

**What great candidates add:**
- Stores live outside React. So code that is not React (socket handlers, analytics) can read and write them, and they are easy to test.
- On the server (Next.js), a store at module level is shared between requests. Create one store per request (first follow-up).
- PulseBoard chose TanStack Query for server state plus a small Zustand store, and no Redux ([Chapter 7](#react-context-state)).

**Red flags:**
- Using Redux to cache every API response by hand.
- "Redux is dead" or "Context replaces everything".

**Follow-up:** *Why is a module-level Zustand store dangerous in the Next.js App Router?*

**Answer:** Server modules are shared by every request that the Node.js process handles. A store created at module level and filled during one user's render can leak into another user's render. Create the store for each request (in a provider component, passed down through Context, as the Zustand docs show for Next.js).

Keep server data in Server Components or TanStack Query, not in a global store.

**Follow-up:** *A selector `(s) => ({ a: s.a, b: s.b })` causes an infinite re-render loop in Zustand v5. Why?*

**Answer:** It returns a new object on every call. So the store always looks changed, and React keeps rendering until it reports a "maximum update depth" error. Select each simple value separately, or wrap the selector with `useShallow`, so React compares the object's fields (check the Zustand v5 migration notes).

---

### Q33. What is `useSyncExternalStore`, and when do you need it?

> **The idea:** Some data lives outside React and can change at any time. This hook makes sure the whole screen shows the same version of it.

**Short answer:** It is the hook for subscribing to a store that React does not own. Examples are a store fed by a socket, `navigator.onLine`, `matchMedia`, `localStorage` or a third-party library. It does this in a way that is safe with concurrent rendering.

It prevents **tearing**, where different components show different versions of the same store in one render. You pass `subscribe`, `getSnapshot` and, for server rendering, `getServerSnapshot`.

**Full answer:**

**Tearing.** In concurrent rendering, React can pause a render in the middle of the tree. If an external store changes during the pause, components rendered before the pause show the old value, and later ones show the new value.

The viewer badge in the header says 12,400 and the one in the chat says 12,950. `useSyncExternalStore` checks the value, and if it changed, forces a new render at once that is the same everywhere.

"Which of the two numbers is right?" asks Simran.

"Both were right," says Karan. "But not at the same moment."

Geeta's phone often loses its connection. So PulseStream shows an "offline" banner and keeps her order in a queue:

```ts
// useOnlineStatus.ts
import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribe, // defined outside the component: a stable identity
    () => navigator.onLine, // client snapshot: a primitive
    () => true, // server snapshot: assume online, so hydration matches
  );
}
```

**The three rules:**
1. `subscribe` must stay the same function. An inline function subscribes again on every render.
2. `getSnapshot` must return the **same value** when nothing changed. If it returns a new object each time, React thinks the store changed every time and loops (React warns that the result of `getSnapshot` should be cached).
3. Give `getServerSnapshot` for SSR (server-side rendering). It is used on the server and during hydration, so the browser and server agree on the first render.

**What great candidates add:**
- Zustand and React Redux are built on this hook.
- Updates from an external store cannot be non-blocking. If the store changes during a transition, React does a blocking update instead. To keep typing smooth, pass the value through `useDeferredValue`.
- It replaces the old pattern of subscribing with `useEffect` plus `useState`.

**Red flags:**
- `getSnapshot` building `{ count, status }` on every call.
- Subscribing in `useEffect` and copying into state for shared stores.

**Follow-up:** *Why not just `useEffect` plus `useState` for `navigator.onLine`?*

**Answer:** It mostly works, but it has four problems:

- it misses changes that happen between render and the effect subscribing;
- it renders once with a possibly wrong first value;
- it can tear during concurrent rendering;
- it has no plan for server rendering.

`useSyncExternalStore` solves all four in one line.

**Follow-up:** *Your store holds an object. How do you return a stable snapshot?*

**Answer:** Make the store immutable: every update replaces the object. So between updates, `getSnapshot` returns the same reference. Or select a simple value (`store.getState().count`). If you must build an object, cache it and rebuild it only when its inputs change.

---

## Server state, routing and forms

### Q34. Server state vs client state: why TanStack Query, and what do `staleTime` and `gcTime` mean?

> **The idea:** Data from a server is a copy that gets old. You decide when to check it again and how long to keep it.

**Short answer:** The browser owns client state: open panels, drafts, the theme. Server state is a **cached copy** of data that the backend owns. It gets old, and it needs reloading, removal of duplicate requests, invalidation (marking as old) after changes, and retries.

TanStack Query v5 manages this cache by **query key**. `staleTime` is how long data counts as fresh, so there is no background reload (default 0). `gcTime` is how long an *unused* cache entry stays in memory before it is removed (default 5 minutes). For example, Priya leaves the orders page and comes back after three minutes. She sees the old rows at once, and new ones load behind them.

**Full answer:**

Year 2. PulseBoard launched, and Priya's dashboard:

- sent 23 requests on load, one after another;
- loaded the same stats address six times;
- showed old numbers after she changed a Drop's price;
- made likes feel slow.

Each of these is a server-state problem, and `useEffect` plus `useState` handles it badly ([Chapter 8](#react-server-state)).

```ts
// dropQueries.ts — a query-key factory plus reusable options
import { queryOptions } from "@tanstack/react-query";
import { api } from "./api";

export const dropKeys = {
  all: ["drops"] as const,
  list: (creatorId: string) => [...dropKeys.all, "list", creatorId] as const,
  detail: (dropId: string) => [...dropKeys.all, "detail", dropId] as const,
};

export const dropDetailQuery = (dropId: string) =>
  queryOptions({
    queryKey: dropKeys.detail(dropId),
    queryFn: ({ signal }) => api.getDrop(dropId, { signal }),
    staleTime: 30_000, // fresh for 30 s: six components, one request
  });
```

```tsx
// in any component
const { data, isPending, isError } = useQuery(dropDetailQuery(dropId));
```

The life of a cache entry:

```mermaid
flowchart LR
  F["Fetch"] --> FR["Fresh<br/>served from cache, no refetch"]
  FR -->|"staleTime passes"| ST["Stale<br/>served, then refetched on triggers"]
  ST -->|"mount, focus, reconnect, invalidate"| F
  ST -->|"last observer unmounts"| IN["Inactive"]
  IN -->|"gcTime passes"| GC["Removed from memory"]
  IN -->|"observer returns"| ST
```

**Writes and invalidation.** After Priya changes a price, mark the affected queries as old, so they load again:

```ts
const queryClient = useQueryClient();
const updatePrice = useMutation({
  mutationFn: api.updateDropPrice,
  onSuccess: (_data, vars) => queryClient.invalidateQueries({ queryKey: dropKeys.detail(vars.dropId) }),
});
```

**Optimistic updates** for likes show the result before the server confirms it. This is shape only. Check the v5 docs for the exact callback signatures. They got extra parameters in later v5 minor versions:

```ts
// useLikeComment.ts
export function useLikeComment(dropId: string) {
  const queryClient = useQueryClient();
  const key = commentKeys.list(dropId);

  return useMutation({
    mutationFn: (commentId: string) => api.likeComment(commentId),
    onMutate: async (commentId) => {
      await queryClient.cancelQueries({ queryKey: key }); // stop an in-flight refetch overwriting us
      const previous = queryClient.getQueryData<Comment[]>(key);
      queryClient.setQueryData<Comment[]>(key, (old) =>
        old?.map((c) => (c.id === commentId ? { ...c, liked: true, likes: c.likes + 1 } : c)),
      );
      return { previous };
    },
    onError: (_err, _commentId, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(key, ctx.previous); // roll back
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }), // resync with the server
  });
}
```

**What great candidates add:**
- A query key must include **every input** of the query function, because the key identifies the cache entry.
- v5 renamed `cacheTime` to `gcTime` and uses `isPending` for "no data yet".
- Other defaults: failed queries retry 3 times in the browser, and old queries reload when the window gets focus.
- `placeholderData: keepPreviousData` keeps the old page visible while the next page loads.

**Red flags:**
- Copying query data into `useState` or Redux.
- Mixing up `staleTime` and `gcTime`.
- `invalidateQueries()` with no key after every mutation.

**Follow-up:** *If `staleTime` is 0, why doesn't PulseBoard refetch on every render?*

**Answer:** Because "stale" does not mean "load again now". It means "load again when something triggers it". A new component mounts and watches the query, or the window gets focus. Or the network reconnects, a timer fires, or you invalidate it. A re-render is not a trigger.

**Follow-up:** *What if `gcTime` is shorter than `staleTime`?*

**Answer:** It is allowed. Data can still be "fresh" when it is removed because nothing uses it. The next mount then loads from the start with a spinner, instead of showing cached data at once. For screens that people go back and forth between, keep `gcTime` at least as long as `staleTime`.

**Follow-up:** *Raju likes a comment that a moderator deleted a second earlier. What does he see?*

**Answer:** The heart fills at once (optimistic). The server returns 404. `onError` restores the saved copy, and a small message says "That comment was removed".

Then `onSettled` invalidates the list, and the reload removes the deleted comment. Without `cancelQueries`, a reload already on the way could arrive in the middle and fight with the optimistic update.

---

### Q35. How does Suspense work for data, and what can suspend?

> **The idea:** Suspense lets you show a placeholder while something is not ready. Only certain data sources can trigger it.

**Short answer:** `<Suspense fallback={...}>` shows the fallback while something inside it is not ready. Only **sources that support Suspense** can suspend (make React wait). These are `lazy` components, `use(promise)` with a cached promise, and libraries with Suspense APIs such as `useSuspenseQuery` in TanStack Query. Data in Server Components from a framework also counts.

Loading data in `useEffect` never suspends. Boundaries decide what loads together. Transitions keep existing content on screen instead of briefly showing the fallback.

**Full answer:**

On PulseBoard's Drop analytics page, the header appears at once, and the stats panel and the sales chart load separately:

```tsx
// DropAnalyticsPage.tsx
import { Suspense } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ErrorBoundary } from "./ErrorBoundary";
import { dropStatsQuery } from "./dropQueries";

function DropStats({ dropId }: { dropId: string }) {
  const { data } = useSuspenseQuery(dropStatsQuery(dropId)); // data is always defined here
  return <StatsGrid stats={data} />;
}

export function DropAnalyticsPage({ dropId }: { dropId: string }) {
  return (
    <>
      <DropHeader dropId={dropId} />
      <ErrorBoundary fallback={<p>Stats are unavailable right now.</p>}>
        <Suspense fallback={<StatsSkeleton />}>
          <DropStats dropId={dropId} />
        </Suspense>
      </ErrorBoundary>
      <Suspense fallback={<ChartSkeleton />}>
        <SalesChart dropId={dropId} />
      </Suspense>
    </>
  );
}
```

**How it works.** When a component reads data that is not ready, it suspends. React stops rendering that part of the tree, shows the nearest `Suspense` fallback and tries again when the data arrives. Give every boundary an Error Boundary too, because a failed load throws to the nearest one.

**Waterfalls are the usual trap.** Say `DropStats` suspends and its child `TopBuyers` also suspends. The child's request does not even start until the parent's data arrives. For example, if each needs one second, the buyers appear after two. Start loading early instead:

- load ahead in the route loader (`queryClient.ensureQueryData(...)`);
- use `useSuspenseQueries` for queries at the same time;
- or start them in a parent.

In Next.js, start the promises in a Server Component and pass them down to `use()` in Client Components.

The waterfall and the early start, side by side:

```mermaid
sequenceDiagram
  participant L as Route loader
  participant R as React
  participant S as DropStats
  participant T as TopBuyers
  participant A as API
  alt Each component starts its own fetch
    R->>S: Render
    S->>A: Fetch stats, then suspend
    A-->>S: Stats
    R->>T: Render the child, only now
    T->>A: Fetch top buyers, then suspend
    A-->>T: Top buyers
  else Fetches started early in the route loader
    L->>A: ensureQueryData for stats
    L->>A: ensureQueryData for top buyers
    A-->>L: Both arrive in parallel
    L->>R: Render the route
    R->>S: Render, data already cached
    R->>T: Render, data already cached
  end
```

**Transitions and fallbacks.** When Priya moves from Drop A to Drop B, the page should not fall back to grey loading boxes. If the page change runs in a transition (routers do this for you), React keeps showing Drop A, with a waiting sign, until Drop B is ready.

If you *want* a fresh fallback, give the boundary `key={dropId}`.

**What great candidates add:**
- Where you put boundaries is a design decision. With too few, the whole page waits. With too many, the page appears in many small jumps. Simran reviews boundaries like any other layout.
- During server rendering, each boundary can send its HTML when ready ([Chapter 12](#react-server-components)). React 19.2 also groups Suspense boundary reveals during SSR.
- When something suspends, React 19 shows the fallback sooner and then prepares the other suspended components, instead of rendering every one first (check react.dev for the details).

**Red flags:**
- "Suspense fetches the data."
- One boundary around the whole app.
- `use(fetch(url))` written directly in a Client Component.

**Follow-up:** *Switching between Drops flashes the skeleton every time. How do you fix it?*

**Answer:** Run the switch in a transition, so React keeps the old content visible (use `isPending` to make it faint). Or give the query `placeholderData`, so there is something to show. Check that the boundary does not have `key={dropId}`, which would force a new mount and a new fallback on purpose.

**Follow-up:** *Why can't you write `use(fetch(url).then((r) => r.json()))` in a Client Component?*

**Answer:** Each render creates a new promise. React suspends, the promise finishes, React renders again, a *new* promise is created, and it suspends again. The requests never end.

The promise must stay the same: cached by a library, kept in a cache by URL, or created in a Server Component and passed down as a prop.

---

### Q36. Why treat the URL as state, and how does routing fit in?

> **The idea:** If users expect a view to survive Back, refresh or sharing, keep it in the address. Then the router holds that state.

**Short answer:** A user expects some things to stay after Back, refresh or a shared link. Examples are filters, sort, tab, page number and selected item. These belong in the **URL**, not in `useState`. The router then holds the state.

Components read search params and change them by navigating (push or replace). Route **loaders** load data before the page renders, which avoids waterfalls. The common choices are React Router v8 (Framework, Data and Declarative modes) and TanStack Router v1 (search params with types).

**Full answer:**

Year 2. Priya filters PulseBoard's orders to "refunded, page 3", opens an order, presses Back and lands on "all, page 1". Her team lead pastes a link to the filtered view into chat, and it opens without filters. The filters were in `useState`.

```tsx
// useOrderFilters.ts — shape only; check the React Router v8 docs
import { useSearchParams } from "react-router";
import { z } from "zod";

const filtersSchema = z.object({
  status: z.enum(["all", "paid", "refunded"]).catch("all"),
  page: z.coerce.number().int().min(1).catch(1),
});

export type OrderFilters = z.infer<typeof filtersSchema>;

export function useOrderFilters() {
  const [params, setParams] = useSearchParams();
  const filters = filtersSchema.parse(Object.fromEntries(params)); // the URL is untrusted input

  function update(next: Partial<OrderFilters>, options: { replace?: boolean } = {}) {
    setParams(
      (prev) => {
        const merged = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(next)) merged.set(k, String(v));
        if (!("page" in next)) merged.set("page", "1"); // a new filter starts at page 1
        return merged;
      },
      { replace: options.replace ?? false },
    );
  }

  return { filters, update };
}
```

The filters then go into the query key, so Back is instant: `useQuery({ queryKey: ["orders", filters], ... })` finds the cached page.

TanStack Router goes further. A route declares `validateSearch` with a schema, and every link and `navigate` call to that route is checked against its types (shape only; check the TanStack Router docs).

**Protected pages.** The private creator page briefly showed data before sending the user away. It rendered, loaded data, and *then* redirected in an effect. Check sign-in **before** rendering: in the route loader or guard, or in Next.js on the server (a Server Component or `proxy.ts`, which replaced `middleware.ts` in Next.js 16).

And the API must return 401 anyway. Checks in the browser only improve the user experience; they are not security ([Chapter 15](#react-security)).

**What great candidates add:**
- Check search params and give them defaults. They are user input that anyone can edit.
- Leave default values out of the URL, so links stay short.
- Split code by route with `lazy`, so each route's bundle stays small ([Chapter 9](#react-routing)).

**Red flags:**
- Copying the URL into `useState` and keeping both the same with effects.
- Sign-in checks that happen only in the browser.
- Putting secrets or huge JSON data in the URL.

**Follow-up:** *Push or replace when a filter changes?*

**Answer:** It depends on what Back should do. For clear separate choices (a status filter, a page change), **push**, so Back undoes them. For continuous input (typing in search, moving a price slider), **replace**.

If not, you fill the history with one entry per key press. PulseBoard pushes filter choices and replaces search text, after a short delay.

**Follow-up:** *What goes wrong if you trust search params without validation?*

**Answer:** Values such as `?page=-4`, `?page=banana` and `?status=<script>` all arrive. Without checks you get NaN in API calls, crashes during render, or worse if the value reaches HTML without escaping. Check with a schema, use defaults with `.catch()`, and never put raw params into HTML.

---

### Q37. Forms: React Hook Form + Zod, or React 19 Actions?

> **The idea:** One tool is for managing fields while the user types. The other is for sending the form, so you can use them together.

**Short answer:** **React Hook Form v7** is a form library that runs in the browser. Its inputs are uncontrolled and registered by name, so typing does not re-render the whole form. **Zod 4** schemas (rules for the data) connect through `zodResolver` to give typed checks, lists of fields and instant messages.

**React 19 Actions** (`<form action>`, `useActionState`, `useFormStatus`) are a way to *submit*: waiting state, results and progressive enhancement, especially with Server Functions.

The two work well together: RHF for complex interactive forms, Actions for simple forms and changes on the server, and **one shared Zod schema** for both sides.

**Full answer:**

Year 2–3. The Drop creation form has 40 fields, variants, price levels and a schedule. All 40 fields re-rendered on every key press. The browser also accepted prices that the server refused, because each side had its own hand-written rules ([Chapter 10](#react-forms)).

```ts
// drop-schema.ts — shared by the browser and Vivek's Next.js server code
import { z } from "zod";

export const dropSchema = z.object({
  title: z.string().trim().min(3, "Give the Drop a title of at least 3 characters"),
  priceInPaise: z.number().int().positive("Price must be more than zero"),
  stock: z.number().int().min(1).max(100_000),
  startsAt: z.iso.datetime(), // Zod 4 style
  variants: z.array(z.object({ name: z.string().min(1), extraInPaise: z.number().int().min(0) })).max(20),
});

export type DropInput = z.infer<typeof dropSchema>;
```

```tsx
// CreateDropForm.tsx — React Hook Form v7 with Zod 4
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { dropSchema, type DropInput } from "./drop-schema";

export function CreateDropForm({ onCreate }: { onCreate: (input: DropInput) => Promise<void> }) {
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm<DropInput>({
    resolver: zodResolver(dropSchema),
    defaultValues: { title: "", priceInPaise: 0, stock: 100, startsAt: "", variants: [] },
  });
  const variants = useFieldArray({ control, name: "variants" });

  return (
    <form onSubmit={handleSubmit(onCreate)} noValidate>
      <label htmlFor="title">Title</label>
      <input id="title" {...register("title")} aria-invalid={!!errors.title} aria-describedby="title-error" />
      {errors.title && <p id="title-error" role="alert">{errors.title.message}</p>}

      <label htmlFor="price">Price in paise</label>
      <input id="price" type="number" {...register("priceInPaise", { valueAsNumber: true })} />

      {/* stock, startsAt and each variant follow the same pattern */}
      <button type="button" onClick={() => variants.append({ name: "", extraInPaise: 0 })}>
        Add variant
      </button>
      <button type="submit" disabled={isSubmitting}>Create Drop</button>
    </form>
  );
}
```

On the server, the same schema protects the Server Function, because a Server Function is a public address that anyone can call:

```ts
// app/drops/new/actions.ts — Next.js Server Function (shape only)
"use server";
import { z } from "zod";
import { dropSchema } from "@/lib/drop-schema";
import { requireCreator, saveDrop } from "@/lib/server";

export async function createDrop(input: unknown) {
  const creator = await requireCreator(); // authenticate and authorise first
  const parsed = dropSchema.safeParse(input); // never trust the client
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  await saveDrop(creator.id, parsed.data);
  return { ok: true as const };
}
```

(`z.flattenError` is Zod 4's error helper; check the Zod 4 docs on formatting errors.) Amit's ASP.NET Core API checks again with its own rules. The shared schema keeps the *user experience* the same, and the backend has the final word.

| | React Hook Form + Zod | React 19 Actions |
|---|---|---|
| Strength | Rich browser experience: errors on each field, fields that depend on others, lists of fields | Submitting: waiting state, result, progressive enhancement |
| Re-renders | Only what you subscribe to | Uncontrolled by default |
| Works before JavaScript loads | No | Yes, with Server Functions |
| PulseStream use | The 40-field Drop builder | Follow, report, newsletter sign-up |

"The browser says that the price is fine, and the server says no," says the interviewer. "Who wins?"

"The server," says the candidate. "The check in the browser is only quicker."

"Then why do you write the rule twice?"

"I don't. Both read the same schema."

**What great candidates add:**
- Errors that everyone can use: `aria-invalid`, `aria-describedby` linked to the message, and focus on the first wrong field (RHF does this by default).
- Server Functions need sign-in checks, permission checks and input checks inside them. The React2Shell security warning of December 2025 showed that attackers can use these addresses ([Chapter 15](#react-security)).

**Red flags:**
- Checks only in the browser.
- One `useState` per field for 40 fields.
- `as any` on the resolver to silence type errors.

**Follow-up:** *After a server validation error, every field in the Action-based form went blank. Why?*

**Answer:** React 19 resets uncontrolled fields when a form Action finishes without throwing. Returning `{ ok: false, fieldErrors }` also counts as finishing. Fixes:

- return the sent values in the action state and use them as `defaultValue`s (with a `key`, so the inputs take them);
- make the important fields controlled;
- or use RHF's `handleSubmit` and call the Server Function from it, as the Drop form does.

**Follow-up:** *Why doesn't RHF re-render the form on every keystroke?*

**Answer:** Inputs are uncontrolled and registered with refs, so the DOM holds the values. `formState` is a proxy (a wrapper object) that records which properties you really read. So reading `errors.title` subscribes you to title errors only.

`watch` and `useWatch` let you subscribe to chosen fields, best in a small child component, so that a live price preview re-renders alone.

---

## Reuse, SSR and testing

### Q38. How do you design a good custom hook?

> **The idea:** A custom hook is a way to reuse logic. A good one does one job and cleans up after itself.

**Short answer:** A custom hook is a function whose name starts with `use` and that calls other hooks, to package reusable **logic with state**. Each call gets its own state: hooks share logic, not state.

A good hook has one job and a small typed API. The functions it returns stay the same. It cleans up everything it starts and is safe during server rendering. It has tests with `renderHook`.

**Full answer:**

Month 8. Debounce, `localStorage` and `IntersectionObserver` code had been copied into 11 components, each with a slightly different bug. One never cleared its timeout, one crashed during server rendering, and one never removed its observers. [Chapter 6](#react-custom-hooks) replaced them with a few hooks.

```ts
// useDebouncedValue.ts
import { useEffect, useState } from "react";

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id); // cleanup on every change and on unmount
  }, [value, delayMs]);
  return debounced;
}
```

```ts
// useInView.ts — a React 19 ref callback with cleanup
import { useCallback, useState } from "react";

type InViewOptions = { rootMargin?: string; threshold?: number };

export function useInView({ rootMargin = "0px", threshold = 0 }: InViewOptions = {}) {
  const [inView, setInView] = useState(false);
  const ref = useCallback(
    (node: Element | null) => {
      if (!node) return;
      const io = new IntersectionObserver(
        (entries) => setInView(entries[0]?.isIntersecting ?? false),
        { rootMargin, threshold },
      );
      io.observe(node);
      return () => io.disconnect();
    },
    [rootMargin, threshold],
  );
  return { ref, inView } as const;
}
```

The video card uses it to autoplay ClipKit only when it is visible: `const { ref, inView } = useInView({ threshold: 0.6 });`.

"My `useDropPage` does everything," says Rohan. "One line, and the page is there."

"And if I need only the timer?" asks Karan.

Rohan reads his own code again and has to laugh. "Then you get the whole page with it."

**Design checklist:**

| Guideline | Why |
|---|---|
| One job per hook | A `useDropPage` that does everything is really a component |
| Options object for 3+ inputs | Calls are easy to read, and new options are easy to add |
| Tuple for 2 outputs, object for more | Tuple items are easy to rename. Object fields explain themselves |
| Simple values as options where possible | Object options are new on every render and break dependencies |
| Returned functions stay the same | Users may put them in dependency lists |
| Clean up everything | Timers, observers, sockets, subscriptions |
| Safe on the server | Do not touch `window` during render |
| Retire `useFetch` | Server state belongs in TanStack Query |

**Testing hooks:**

```ts
// useDebouncedValue.test.ts
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useDebouncedValue } from "./useDebouncedValue";

afterEach(() => vi.useRealTimers());

test("updates only after the delay", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), {
    initialProps: { v: "pr" },
  });
  rerender({ v: "priya" });
  expect(result.current).toBe("pr");
  act(() => vi.advanceTimersByTime(300));
  expect(result.current).toBe("priya");
});
```

**What great candidates add:**
- In an app compiled with React Compiler, `useCallback` inside the hook is optional. In a *shared library* that apps without the compiler use, keep it, because a stable function is part of what the hook promises.
- Only use the `use` prefix if the function calls hooks.

**Red flags:**
- A hook that loads data without any way to cancel.
- Expecting two components calling the same hook to share state.

**Follow-up:** *Two components call `useCart()`. Do they share the cart?*

**Answer:** Only if `useCart` reads shared state from somewhere: Context, a Zustand store or the TanStack Query cache. If it calls `useState` inside, each component gets its own separate cart. This is the most common wrong idea about custom hooks in interviews.

**Follow-up:** *Why does `threshold` accept only a number in `useInView`, not an array?*

**Answer:** An array option such as `[0, 0.5, 1]` is a new array on every render, unless the caller memoises it. That changes the `useCallback` dependencies, which creates a new ref callback, which disconnects and reconnects the observer on every render.

Simple values keep the dependency honest and cheap. If you need arrays, accept them but base the dependency on a text form of the array, or write in the docs that callers must keep it stable.

---

### Q39. What causes hydration errors, and how do you fix them?

> **The idea:** The browser expects its first drawing to match the server's HTML. Anything that differs between the two causes an error.

**Short answer:** Hydration is when React attaches event handlers and state to HTML that the server rendered. It expects the first render in the browser to produce exactly the same HTML. Mismatches come from different output on the server and the browser.

Common causes are dates and time zones, `Math.random()`, `typeof window` checks and local number and date formats. Others are reading `localStorage` during render, wrong HTML nesting, and browser extensions that change the DOM.

React reports a recoverable error and renders that part again in the browser, so you lose the benefit of SSR. To fix it, make the first render always give the same result, and move browser-only differences into effects or `useSyncExternalStore` with a server value.

**Full answer:**

Year 3, the move to Next.js ([Chapter 12](#react-server-components)). The Drop page's "Ends at 8:00 PM" rendered on the server in UTC ("2:30 PM") and in Raju's browser in IST ("8:00 PM"). The countdown showed "4:59" on the server and "4:57" in the browser.

A rich-text bio also produced a `div` inside a `p`, which the browser's HTML reader changes before React even sees it.

| Cause | Fix |
|---|---|
| Time zones, `new Date()`, countdowns | Use a fixed time zone on both sides, or show the browser-only value after mount |
| `Math.random()`, created IDs | `useId` for IDs. Use a fixed seed, or move random values into effects |
| `typeof window !== "undefined"` in render | `useEffect` or `useSyncExternalStore` with a server snapshot |
| `localStorage` (theme, drafts) in render | Read after mount. For the theme, set a class with a tiny script before hydration |
| Wrong nesting (`div` in `p`, `a` in `a`) | Fix the HTML. Clean rich text into correct HTML |
| Browser extensions changing the DOM | Usually harmless. React 19 accepts many added tags in `head` and `body` |

```tsx
// DropEndsAt.tsx — server and first client render agree, then the client refines
"use client";
import { useEffect, useState } from "react";

export function DropEndsAt({ endsAt }: { endsAt: string }) {
  const [local, setLocal] = useState<string | null>(null); // null on the server and the first client render

  useEffect(() => {
    setLocal(new Date(endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
  }, [endsAt]);

  return <time dateTime={endsAt}>{local ? `Ends at ${local}` : "Ends tonight"}</time>;
}
```

How the two-step version passes hydration, and where the first version failed:

```mermaid
flowchart TB
  subgraph server["Server render"]
    s1["local is null"] --> s2["HTML says Ends tonight"]
  end
  subgraph browser["Browser in IST"]
    c1["Hydration render<br/>local is null again"] --> c2{"Same markup<br/>as the server?"}
    c2 -->|"yes"| c3["Hydrated, no error"]
    c3 --> c4["Effect runs after mount<br/>setLocal with his local time"]
    c4 --> c5["Second render<br/>Ends at 8:00 PM"]
    c2 -->|"no, if it formatted the time during render"| c6["Recoverable error<br/>React re-renders that part on the client"]
  end
  s2 --> c1
```

There was a better long-term fix for PulseStream. Get the viewer's time zone on the server (from a cookie set on the first visit). Use it on both sides. Then the correct time is in the HTML, for search engines and link previews, with no second render.

**What great candidates add:**
- React 19 shows hydration errors with one clear comparison of what was different. This makes them much easier to fix than in React 18.
- The two-step pattern causes a visible change after hydration. Keep space for it, so the page does not jump.
- Version skew (different versions in browser and server) also causes mismatches: HTML from an old deploy hydrated by new JavaScript ([Chapter 16](#react-azure-deploy)).

**Red flags:**
- `suppressHydrationWarning` added everywhere.
- Turning off SSR for the whole page to make the error disappear.

**Follow-up:** *Only one user reports a hydration error. What do you check?*

**Answer:** First check their browser extensions. Translators, password managers and dark-mode extensions change the DOM before React hydrates. Then check their language and time zone, then whether they got cached HTML from an older deploy. Try to repeat it in a clean browser profile with their settings, and check the recoverable-error reports in your monitoring.

**Follow-up:** *Is `suppressHydrationWarning` ever right?*

**Answer:** Yes, in narrow cases. Use it for differences that you cannot avoid in one element's own text or attributes, such as a timestamp. Or use it on the `html` element when a script sets a theme class before hydration.

It works only one level deep. It does not fix the mismatch (React still keeps the server's text). If you use it too much, it hides real bugs.

---

### Q40. How do you test React components with React Testing Library and MSW?

> **The idea:** Test what a user sees and does. Fake the network, and keep your own code real.

**Short answer:** Test behaviour the way users meet it. Render the component, find elements by **role and accessible name** (the name a screen reader says), act with `user-event`, and check what is visible. Replace the **network** with fakes, not your own modules. For example, press "Buy now" and look for "Sold out" on the screen, not in the state.

MSW v2 catches requests with handlers such as `http.get(...)` that return `HttpResponse.json(...)`, so your components, hooks and TanStack Query really run. Do not test internal details or large snapshots.

**Full answer:**

Year 3–4. A release broke checkout although 1,900 tests passed. The tests checked internal state, replaced hooks with fakes and compared snapshots that nobody read. Swati, the new QA and test-automation engineer, rebuilt the tests around behaviour ([Chapter 14](#react-testing)).

```ts
// test/server.ts — MSW v2
import { setupServer } from "msw/node";
import { http, HttpResponse } from "msw";

export const handlers = [
  http.get("*/api/drops/:dropId", ({ params }) =>
    HttpResponse.json({ id: params.dropId, title: "Monsoon Sneakers", left: 12, priceInPaise: 499900 }),
  ),
];

export const server = setupServer(...handlers);
```

```ts
// vitest.setup.ts
import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./test/server";

beforeAll(() => server.listen({ onUnhandledRequest: "error" })); // no silent real requests
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

```tsx
// DropBuyPanel.test.tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { ReactElement } from "react";
import { expect, test } from "vitest";
import { server } from "./test/server";
import { DropBuyPanel } from "./DropBuyPanel";

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); // fresh cache per test
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

test("tells the viewer when the last item sells out during checkout", async () => {
  server.use(http.post("*/api/orders", () => HttpResponse.json({ code: "SOLD_OUT" }, { status: 409 })));
  const user = userEvent.setup();
  renderWithQuery(<DropBuyPanel dropId="d1" />);

  await user.click(await screen.findByRole("button", { name: /buy now/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(/sold out/i);
});
```

(In tests, the API client uses a full base URL, because Node's `fetch` needs one. The `*/` at the start of the handlers matches any origin.)

**Which query to use:** `getByRole` first, then `getByLabelText`, then `getByText`, and `getByTestId` only as a last choice. Use `findBy...` for things that appear later and `queryBy...` to check that something is not there. Queries by role also check accessibility: if you cannot find the Buy button by role and name, a screen reader cannot either.

**What great candidates add:**
- The same MSW handlers serve local development and Storybook, so the fakes stay the same everywhere.
- Test the failure cases: 409, 500, slow answers, empty lists.
- Server Components are mostly tested end to end with Playwright. Move their logic into simple functions for unit tests.

**Red flags:**
- `getByTestId` everywhere.
- Asserting on state, props or hook internals.
- One `QueryClient` shared by all tests, so cache from one test reaches another.

**Follow-up:** *Why MSW instead of `vi.mock("./api")`?*

**Answer:** Module mocks skip the code that breaks most often: building URLs, headers, converting data, reading errors, retries and caching. MSW runs all of it. The same handlers are used in unit tests, Storybook and local development, so they do not drift apart so easily.

Combine them with typed API contracts (generated from Amit's OpenAPI description), so the compiler checks the shapes in the handlers.

**Follow-up:** *A test passes locally but fails in CI with "not wrapped in act" warnings. What's going on?*

**Answer:** Something changes state after the test stopped waiting: a promise that was not awaited, a timer, or a query that finishes late.

- Await what the user would see (`findByRole`, `await user.click`).
- Do not check results at once after an async action.
- Create a new `QueryClient` for each test.
- With fake timers, pass them to `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`.

CI is slower, so timing bugs that hide on a fast laptop appear there.

**Follow-up:** *How would you test a Server Component?*

**Answer:** Mostly with end-to-end Playwright tests against a running Next.js app. This is because async Server Components need the framework's server. Before you depend on unit tests, check what Testing Library and Vitest support today. Keep the Server Component thin.

Move data shaping and permission logic into simple functions that you can unit test. Test interactive Client Components with RTL (React Testing Library).

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| `setN(n + 1)` three times from 0? | 1 |
| `setN((x) => x + 1)` three times from 0? | 3 |
| Why does an object in dependencies run the effect again? | It is a new reference on every render, and React compares with `Object.is` |
| Does a debounce fix fetch races? | No: it reduces requests, but answers can still arrive out of order |
| What does `useEffectEvent` read? | The newest props and state, without being a dependency |
| Does a props change cause a re-render by itself? | No: state, a parent render or context do |
| Does `memo` stop context updates? | No |
| `useDeferredValue` with a child that is not memoised? | No benefit |
| Default `staleTime` and `gcTime` in TanStack Query v5? | 0 and 5 minutes |
| What prevents tearing with external stores? | `useSyncExternalStore` |
| Does `useEffect` fetching suspend? | Never |
| Filters that must survive Back? | The URL |
| Why do Action forms go blank after returning an error? | React 19 resets uncontrolled fields after the action finishes |
| Two components call the same custom hook: shared state? | No, unless it reads a shared store |
| `typeof window` in render? | It will cause a hydration mismatch sooner or later |
| Preferred Testing Library query? | `getByRole` with an accessible name |

## Summary

- Each render has fixed values. Use functional updates when the next value depends on the last one.
- Effects are for outside systems. Guard them against old answers, and delete the ones you don't need.
- Find out why something renders before you memoise it.
- Keep fast-changing shared state in a store with selectors, and server data in a cache.
- Put shareable view choices in the URL.
- Test behaviour and fake only the network.

## Next steps

- [Interview bank · Tier 3, principal and architect](#react-interview-tier3)
- [Interview bank · Live coding, debugging and frontend system design](#react-interview-practical)

## Sources

- react.dev, Learn: [State as a Snapshot](https://react.dev/learn/state-as-a-snapshot), [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates), [Lifecycle of Reactive Effects](https://react.dev/learn/lifecycle-of-reactive-effects), [Removing Effect Dependencies](https://react.dev/learn/removing-effect-dependencies), [Separating Events from Effects](https://react.dev/learn/separating-events-from-effects), [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect), [Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks), [Scaling Up with Reducer and Context](https://react.dev/learn/scaling-up-with-reducer-and-context), [React Compiler](https://react.dev/learn/react-compiler).
- react.dev, Reference: [useEffectEvent](https://react.dev/reference/react/useEffectEvent), [memo](https://react.dev/reference/react/memo), [useMemo](https://react.dev/reference/react/useMemo), [useTransition](https://react.dev/reference/react/useTransition), [useDeferredValue](https://react.dev/reference/react/useDeferredValue), [useReducer](https://react.dev/reference/react/useReducer), [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore), [Suspense](https://react.dev/reference/react/Suspense), [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot); the React blog's [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) post.
- TanStack: [Query v5 docs](https://tanstack.com/query/latest/docs/framework/react/overview), including Important Defaults, Query Keys and Optimistic Updates; [Virtual v3](https://tanstack.com/virtual/latest); [Router search params](https://tanstack.com/router/latest/docs/framework/react/guide/search-params).
- [Zustand](https://github.com/pmndrs/zustand), [Redux Toolkit](https://redux-toolkit.js.org/), [React Router](https://reactrouter.com/), [React Hook Form](https://react-hook-form.com/), [Zod](https://zod.dev/).
- [Testing Library: queries and priority](https://testing-library.com/docs/queries/about/#priority), [user-event](https://testing-library.com/docs/user-event/intro), [MSW](https://mswjs.io/docs/), [Vitest](https://vitest.dev/).
- [Next.js: text content does not match server-rendered HTML](https://nextjs.org/docs/messages/react-hydration-error); web.dev, [Interaction to Next Paint](https://web.dev/articles/inp); MDN, [content-visibility](https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility).

**Next:** [Interview bank · Tier 3, principal and architect](#react-interview-tier3).
