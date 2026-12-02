---
title: Interview bank · Tier 2, closures, rendering, state and data
track: React
date: 2026-12-01
summary: Twenty-two intermediate React questions, from state snapshots and stale closures to effect races, re-renders, the React Compiler, Context performance, TanStack Query, transitions, hydration errors and testing, each with a PulseStream answer, red flags and hard follow-ups.
---

## In short

This is part 2 of the React interview bank: **Q19–Q40**. Tier 1 asked "do you know the building blocks?" Tier 2 asks "can you **predict** what React will do at the bad moment?" The closure captured three renders ago. The effect that fired 40,000 requests a second. The context that re-rendered 1,400 components on every viewer-count tick. The hydration error that only one user ever sees. Interviewers love these questions because there's no memorised answer that survives the second follow-up.

> **Aha!** A mid-level answer names the API. A senior answer names the API, then the **mechanism** (snapshot, identity, call order, priority), then the way it fails, then the fix, then the cost of the fix. Practise saying all five.

## How to use this tier

Scoring and the six-beat answer framework are the same as in [Tier 1](#react-interview-tier1): define, mechanism, code, trade-offs, edge cases, modern React. Tier 2 adds one habit that separates senior candidates: **predict, then explain**. Many of these questions arrive as a snippet with "what does this print?" or "why does this loop?". Say what happens first, then why.

| Page | Questions | Level |
|---|---|---|
| [Tier 1](#react-interview-tier1) | Q1–Q18 | Core React, JSX and hooks |
| **Tier 2 (this page)** | Q19–Q40 | Closures, rendering, state and data |
| [Tier 3](#react-interview-tier3) | Principal level | Architecture, migrations, Server Components, security at scale |
| [Practical](#react-interview-practical) | Hands-on | Live coding, debugging and frontend system design |

> **Try this yourself:** for every code snippet on this page, cover the explanation and predict the output or the bug before reading on. If your prediction was wrong, that's the most valuable minute of your preparation.

---

## Snapshots and closures

### Q19. What does "state as a snapshot" mean?

**Short answer:** Each render is a function call with its own props and state, fixed for that render. Event handlers and effects created during that render see those values forever. Calling a setter doesn't change the variable you're holding; it schedules a new render, in which `useState` returns the new value.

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
- After the render, the button shows `9`, not `8`: both calls said "replace with 10 − 1".
- **B** alerts `10` three seconds later, even though the screen has said `9` for almost three seconds.

Think of each render as a **photograph**. The handler was created inside the photo where `left` is 10, and it keeps that photo no matter what happens later. The variable isn't "not updated yet"; it belongs to a render that will never change.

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

**Why React works this way.** A whole render uses one consistent set of values, so the UI never mixes old and new state halfway through a tree. That consistency is also what makes concurrent rendering safe: React can prepare a render in the background, pause it or throw it away, and no handler ever sees half-applied state.

**Legacy vs modern.** Class components read `this.state` and `this.props`, which are mutable and always point at the *latest* values. That causes the opposite bug: a "Follow" button that starts a request, waits, then reads `this.props.creatorId` can act on a *different* creator if the user navigated meanwhile. Snapshots fix that class of bug by design. The full story, with Mihir's month 3 cart bugs, is in [Chapter 3](#react-state).

**What great candidates add:**
- Props are snapshots too, not just state.
- A snapshot isn't a deep copy; it's the same reference you stored. Mutate it and every "photo" sees the change, which is why immutability matters.
- Refs are the deliberate escape hatch to "latest", and they're meant to be read in handlers and effects, not during render.

**Red flags:**
- "setState is asynchronous, so the variable updates a bit later."
- Trying to `await` a setter.

**Follow-up:** *Mihir wants the alert to show the latest value after three seconds. What are his options?*

**Answer:** First ask whether he should: "you claimed when 9 were left" is often the *correct* message, and the snapshot gives it for free. If he truly needs the latest value, mirror it in a ref (`latestLeft.current = left` in an effect) and read the ref in the timeout. Inside effects, React 19.2's `useEffectEvent` is the cleaner tool (Q24).

**Follow-up:** *Why can't React just update the variable in place?*

**Answer:** Because `left` is a `const` binding in a JavaScript closure; nothing outside the function can reassign it. And even if React could, it shouldn't: with concurrent rendering, a render may be interrupted or discarded, and mutable "current" values would let a half-finished render leak into handlers.

---

### Q20. When and why do you use functional updates?

**Short answer:** Pass a function to the setter, `setQty((q) => q + 1)`, when the next state depends on the previous one. React queues the updater and runs it during the next render with the latest pending value, so several updates in one batch compose correctly. And because you no longer need the current value in scope, functional updates remove a whole class of stale closures and effect dependencies.

**Full answer:**

React keeps a queue of updates per state hook and processes it in order during the next render:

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

With the updater, the interval never needs to know `qty`. The same trick removes state from effect dependencies:

```tsx
useEffect(() => {
  const conn = subscribeToDrop(dropId);
  conn.on("sold", (n: number) => setLeft((l) => Math.max(l - n, 0))); // no `left` dependency
  return () => conn.close();
}, [dropId]);
```

**Rules for updaters:**
- They must be **pure**: no API calls, no analytics, no mutation. Strict Mode calls them twice in development to prove it.
- Return a new object or array for non-primitive state: `setCart((c) => ({ ...c, items: [...c.items, item] }))`. For deeply nested state, Immer's `produce` lets you write "mutating" code that produces a new object.
- Convention: name the parameter after the state (`q` for `qty`, `prev` for anything).

**What great candidates add:**
- Functional updates are a mini reducer. When the next state depends on *other* state or props too, graduate to `useReducer` (Q30).
- The setter's identity is stable, so effects that only call setters need no extra dependencies.

**Red flags:**
- Side effects inside an updater.
- Believing functional updates make state "synchronous".

**Follow-up:** *Starting from 0, what's the final value of `setN(n + 5); setN((m) => m + 1); setN(42);`?*

**Answer:** 42. The queue is "replace with 5", "add 1" (6), "replace with 42". The last replacement wins. Interviewers use this to check you understand that the queue mixes replacements and updaters in order.

**Follow-up:** *Mihir's updater calls `track("qty_changed")`, and analytics shows duplicates in development. Why?*

**Answer:** Strict Mode double-invokes updater functions in development to surface impurity, and an updater is render-phase code, so React may also run it again whenever it re-renders. Move the tracking into the event handler that called the setter, computing the next value there if needed.

---

### Q21. What is a stale closure in React, and how do you fix it?

**Short answer:** A function created during render closes over that render's props and state. If the function outlives the render (an interval, a socket listener, an effect with missing dependencies, a memoised callback), it keeps reading old values. Fix it by declaring the real dependencies, using functional updates, moving the logic into the effect, or, for logic that should read the latest values without re-running the effect, `useEffectEvent` (React 19.2).

**Full answer:**

Month 6. Mihir added a "Mute alerts" toggle to the live Drop page. The button said "Unmute" (so it was muted), but restock chimes kept playing.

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
  participant U as Kunal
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

The screen reflects the **latest** render. The listener reflects the render in which the effect **last ran**. Because `muted` was left out of the dependencies, those are different renders. [Chapter 5](#react-effects) tells the whole month 6 story.

**Fixes, best first:**
1. **`useEffectEvent`** (React 19.2): split the "react to `dropId`" part from the "read `muted`" part. The effect keeps `[dropId]`, and the event always sees the latest `muted`. Code in Q24.
2. **Honest dependencies**: add `muted` to the array. Correct, but it reconnects the socket on every toggle, and you might miss events during the reconnect.
3. **Functional updates**, when the closure only reads state to compute the next state.
4. **A ref mirror** (`mutedRef.current = muted` in an effect), the pre-19.2 escape hatch.

**What great candidates add:**
- Stale closures come from *any* long-lived function: `setInterval`, event emitters, `useCallback` or `useMemo` with incomplete dependencies, `memo` with a custom comparison that ignores callbacks.
- The lint rule `react-hooks/exhaustive-deps` exists precisely to catch this; silencing it is how most stale closures are born.
- With React Compiler 1.0 you still write effect dependency arrays yourself (check the docs for experimental options).

**Red flags:**
- `// eslint-disable-next-line react-hooks/exhaustive-deps` as a fix.
- "Just put everything in a ref."

**Follow-up:** *Why does `useEffect` sometimes read an outdated variable value even though the screen shows the updated value, and how do you fix it without causing an infinite loop?*

**Answer:** The screen always shows the latest render, but an effect's callbacks belong to the render in which the effect last ran. React re-runs an effect only when a dependency changes (by `Object.is`). If a value the effect reads is missing from the array, the effect never re-runs for it, and its closure keeps the old value. The fix starts with honest dependencies, and the loop risk comes from two specific mistakes, each with its own cure:

- **The effect sets state it also depends on** (`setCount(count + 1)` with `[count]`). Use a functional update, `setCount((c) => c + 1)`, and drop `count` from the array.
- **A dependency is a new object or function every render** (`options = { dropId }`). Depend on primitives, or create the object inside the effect.
- **The effect sets state that's always "new"** (`setStats({ ...stats, views })`). Guard it: `setStats((s) => (s.views === views ? s : { ...s, views }))`. Returning the same object lets React bail out.
- **The value is only read, not reacted to** (`muted`, `theme`). Move that logic into `useEffectEvent` so it reads the latest value without being a dependency.
- **The value is derivable**. Delete the effect and compute it during render (Q25).

Each of these keeps the dependency array honest, so the linter stays on and nothing goes stale.

**Follow-up:** *Can `useCallback` create a stale closure?*

**Answer:** Yes. `useCallback(() => send(draft), [])` returns the first render's function forever, so it always sends the first draft (usually empty). The dependencies must include everything the function reads. React Compiler infers those dependencies correctly, which is one reason it reduces this bug class in compiled code.

---

## Effects and synchronisation

### Q22. Effect dependencies and object identity: why does my effect re-run or loop?

**Short answer:** React compares each dependency with `Object.is`. Objects, arrays and functions created during render are **new on every render**, so an effect that depends on them re-runs every render. If that effect also sets state, the new render creates new objects again, and you have an infinite loop. Depend on primitives, create objects inside the effect, hoist constants out of the component, or stabilise values with memoisation.

**Full answer:**

Month 6, 20:04. Nikhil is paged: the creator-stats API, which normally serves about 300 requests a second, is serving **40,000**. The culprit:

```tsx
// CreatorStats.tsx — the loop
const query = { creatorId, range: "7d" }; // new object every render

useEffect(() => {
  fetch(`/api/creator-stats?${new URLSearchParams(query)}`)
    .then((r) => r.json())
    .then((data) => setStats(data)); // state change -> render -> new `query` -> effect again
}, [query]);
```

Every response caused a render, every render created a new `query` object, and every new object re-ran the effect. About 2,000 open creator profiles were each looping roughly 20 times a second, as fast as the API could answer, and that's Sid's graph.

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
| Context value | Depends on the provider | Memoise the provider's value |

**What great candidates add:**
- React Compiler memoises objects created during render, so `query` would stay stable while its inputs are unchanged. But correctness shouldn't depend on memoisation; react.dev treats `useMemo` as a performance hint, not a guarantee.
- `JSON.stringify(obj)` as a dependency works, but it's a smell that hides the real primitive inputs.
- An `AbortController` in the cleanup makes Strict Mode's double run harmless, too.

**Red flags:**
- Removing a dependency to stop the loop.
- A "deep compare effect" hook as the default answer.

**Follow-up:** *The chat reconnects on every keystroke in the message box. Why?*

**Answer:** The composer's text state lives in the same component as the chat effect. Each keystroke re-renders the component, which creates a new `options = { roomId, serverUrl }` object, which changes the effect's dependency, which disconnects and reconnects. Fix it twice over: depend on `roomId` and `serverUrl` (primitives) and build the options inside the effect, and move the draft state down into a `ChatComposer` child so typing doesn't re-render the chat at all.

**Follow-up:** *A parent passes `onMessage={(m) => ...}` and your effect calls it. What goes in the dependencies?*

**Answer:** Honestly, `onMessage`, which changes every render and resubscribes every render. Better: wrap the call in `useEffectEvent` so the effect depends only on the room and always calls the latest `onMessage`. Asking every parent to `useCallback` is fragile, because one forgetful parent breaks it.

---

### Q23. How do race conditions happen when fetching in effects, and how do you prevent them?

**Short answer:** If an effect starts a request every time `query` changes, the responses can arrive out of order. When the older, slower response lands last, it overwrites the newer one, and the screen shows results for a query the user no longer has. Prevent it in the cleanup, with an `ignore` flag or an `AbortController`. Better still, use a data library (TanStack Query, a router loader or a framework) that keys each response by its inputs.

**Full answer:**

Month 6. On Anushka's profile, Kunal types "an", then "anushka". The "an" search matches far more products and takes 900 ms; "anushka" takes 200 ms.

```mermaid
sequenceDiagram
  participant K as Kunal
  participant C as Search component
  participant A as Search API
  K->>C: Types an
  C->>A: Request 1 for an
  K->>C: Types anushka
  C->>A: Request 2 for anushka
  A-->>C: Response 2 after 200 ms
  C->>K: Shows anushka results
  A-->>C: Response 1 after 900 ms
  C->>K: Overwrites with an results
```

The input says "anushka", and the results are for "an". The fix lives in the effect's cleanup, which runs before the next effect starts:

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

In production, PulseStream doesn't hand-roll this. In [Chapter 8](#react-server-state) it becomes `useQuery({ queryKey: ["creator-search", creatorId, query], queryFn })`. Each query key gets its own cache entry, so a late "an" response fills the "an" entry and can't overwrite "anushka". TanStack Query also passes an `AbortSignal` to your `queryFn`.

**What great candidates add:**
- Aborting saves bandwidth and can save server work, if the server honours cancellation. ASP.NET Core exposes `HttpContext.RequestAborted`, and Sid's endpoints pass that token down to the database call.
- Strict Mode's mount-cleanup-mount cycle makes this race visible in development, which is a gift.
- For non-abortable work, an `ignore` flag set in the cleanup does the same job.

**Red flags:**
- "Add a debounce" as the fix.
- Showing an error toast for `AbortError`.

**Follow-up:** *A debounce fixes it, right?*

**Answer:** No. A debounce reduces how *many* requests you send; it doesn't control the *order* their responses arrive in. Two requests 300 ms apart can still come back reversed. Use both: debounce for load, abort or key-by-input for correctness.

**Follow-up:** *What actually happens on the network when you abort?*

**Answer:** The browser cancels the request: on HTTP/2 or HTTP/3, that stream is reset without closing the whole connection. The fetch promise rejects with an `AbortError`. Whether the server stops working depends on the server: if it ignores cancellation, the database query still runs to completion. That's why cancellation has to be wired end to end.

---

### Q24. What is `useEffectEvent`, and when should you use it?

**Short answer:** `useEffectEvent`, added in React 19.2, lets you pull **non-reactive** logic out of an effect. The function it returns always sees the latest props and state, but it isn't a dependency, so changes to the values it reads don't re-run the effect. Use it when an effect must *react* to some values (the Drop ID) but merely *read* others (the mute setting, the theme, the cart count for an analytics event).

**Full answer:**

Here's the fix for Q21's chime bug:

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

The mental model: an Effect Event is like an event handler, except it's fired by something your effect set up (a socket message, a timer) rather than by a click.

Only `dropId` can re-run the effect; `muted` is read at the moment a restock arrives:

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
- Don't pass it to other components or hooks.
- Don't list it in dependency arrays.
- Don't use it to dodge dependencies that *should* re-run the effect. If changing the value ought to resubscribe, it's reactive and belongs in the array.

**Before 19.2: the "latest ref" pattern.**

```tsx
const onRestockRef = useRef(onRestock);
useLayoutEffect(() => {
  onRestockRef.current = onRestock; // keep the ref pointing at the latest function
});
// inside the effect: conn.on("restock", (n) => onRestockRef.current(n));
```

It works, but it's boilerplate, easy to get subtly wrong, and invisible to the linter. A 2022 RFC called `useEvent` proposed a broader version; it evolved into the narrower `useEffectEvent`.

**What great candidates add:**
- Classic use: a page-view analytics effect that depends on `url` but also logs the cart count. The count is read, not reacted to.
- It isn't a replacement for `useCallback`: Effect Events are not for passing callbacks to children.

**Red flags:**
- Wrapping every function in `useEffectEvent` to keep dependency arrays short.
- Calling an Effect Event during render, or passing it as a prop.

**Follow-up:** *Why not `useCallback(() => ..., [muted])` instead?*

**Answer:** Because the callback's identity then changes whenever `muted` changes, so if the effect depends on it, the effect re-subscribes on every toggle, which is the exact problem we were avoiding. `useEffectEvent` gives you a function that reads the latest values without becoming a reactive dependency.

**Follow-up:** *Can you pass an Effect Event to a child's `onClick`?*

**Answer:** No. It's designed to be called from effects only, and the linter flags other uses. For children, pass ordinary callbacks; with React Compiler on, their identity is stabilised for you where it matters.

---

### Q25. "You might not need an effect": which effects should you delete?

**Short answer:** Effects are for synchronising with **external systems**. If there's no external system involved, you probably don't need one. Compute derived data during render, handle user actions in event handlers, reset state with a `key`, fetch with a data library or loader, subscribe to stores with `useSyncExternalStore`, and run app-wide initialisation once at module level or in the entry point.

**Full answer:**

In month 6 Tejas ran a review of PulseStream Web's 212 `useEffect` calls. More than half didn't touch anything outside React ([Chapter 5](#react-effects) has the refactors).

| The effect people write | What it really is | Replace it with |
|---|---|---|
| `setVisible(products.filter(...))` when `products` changes | Derived data | Compute during render (memoise if measured slow) |
| `setFullName(first + " " + last)` | Derived data | `const fullName = ...` |
| Reset `selectedVariant` when `dropId` changes | Resetting state | `key={dropId}` on the component |
| Show a toast when `purchase` state becomes "paid" | Event logic | Do it in the Buy handler or mutation `onSuccess` |
| `onChange(value)` to notify the parent after local state changes | Event logic | Call `onChange` in the same handler that sets state, or lift state |
| A chain: set A, effect sets B, effect sets C | Several renders for one change | Compute everything in one handler or reducer |
| `fetch` plus `setState` | Server state | TanStack Query, a router loader, or the framework |
| Subscribe to `matchMedia` or a store | External store | `useSyncExternalStore` |
| Set `document.title` | Metadata | Render `<title>` (React 19 hoists it) |

Before and after for the most common one:

```tsx
// before: an extra render with stale data, plus more code
const [visible, setVisible] = useState<Product[]>([]);
useEffect(() => {
  setVisible(products.filter((p) => p.inStock || showSoldOut));
}, [products, showSoldOut]);

// after: always consistent, one render
const visible = products.filter((p) => p.inStock || showSoldOut);
```

The "before" version renders once with the old `visible` list, paints it, then renders again with the new one. That's wasted work and a possible flash of wrong content.

**Effects you keep:** the chat WebSocket, the ClipKit player sync, an `IntersectionObserver` for autoplay, a `ResizeObserver` (or a ref callback with cleanup), and focus management that depends on rendered DOM.

**What great candidates add:**
- Event logic in effects re-runs when it shouldn't: on remount, when an `<Activity>` boundary becomes visible again, and twice under Strict Mode.
- React Compiler makes "compute during render" cheap by memoising derived values automatically.
- The rare "adjust state when a prop changes" case can be handled during render by comparing with the previous value stored in state (Tier 1 Q12).

**Red flags:**
- `useEffect` plus `setState` for derived values.
- Effects that "watch" state to perform the action a click caused.

**Follow-up:** *Filtering 5,000 products on every render is slow. Doesn't that justify an effect?*

**Answer:** No. The effect still filters the same 5,000 products, plus it adds an extra render. If profiling shows the filter is expensive, memoise it (`useMemo`, or let the compiler do it), defer it with `useDeferredValue` (Q28), or push filtering to the server. An effect is never a performance tool for derived data.

**Follow-up:** *Where should the "purchase_completed" analytics event go?*

**Answer:** In the code path the purchase causes: the mutation's `onSuccess` or the handler right after `await checkout()`. It's caused by a specific interaction, not by the component being on screen. Put it in an effect watching `status === "paid"` and it can fire again when the confirmation page remounts, or twice in development.

---

## Rendering and performance

### Q26. Why do components re-render?

**Short answer:** A component re-renders when its **state** changes, when its **parent** re-renders, or when a **context** it reads changes. "Its props changed" isn't a trigger in its own right: by default, every child of a re-rendering parent re-renders whether its props changed or not, unless it's wrapped in `memo` or memoised by React Compiler. And a re-render is React calling your function again; the DOM is only touched where the output actually differs.

**Full answer:**

The Mega Drop, year 3. Anushka's live chat has 5,000 messages, and typing in the chat box feels like typing through mud: Interaction to Next Paint (INP) is around 700 ms on mid-range phones. Tejas opens the React DevTools Profiler and records one keystroke:

```mermaid
flowchart TB
  K["Keystroke in the chat box"] --> S["setDraft in LiveChat"]
  S --> L["LiveChat re-renders"]
  L --> C["ChatComposer re-renders"]
  L --> M["MessageList re-renders"]
  M --> R["5,000 MessageRow re-render"]
  R -.->|"output identical"| D["Almost no DOM changes"]
```

The DOM barely changed, but React still called 5,000 component functions and compared their output, on every keystroke. The draft state lived in `LiveChat`, the parent of the list. [Chapter 11](#react-performance) walks through the whole Mega Drop investigation.

**The four triggers:**

| Trigger | Example |
|---|---|
| Own state changes | `setDraft` in `ChatComposer` |
| Parent re-renders | `LiveChat` re-renders, so `MessageList` does too |
| A context it reads changes | The viewer count in a shared context ticks |
| A hook it uses changes state | A custom `useOnlineStatus` hook flips |

**The fixes, in the order Tejas tried them:**
1. **Move state down.** The draft moved into `ChatComposer`, so typing re-renders only the composer.
2. **Stop the cascade.** `memo` on `MessageRow`, or React Compiler, skips rows whose props are unchanged.
3. **Render less.** Virtualise the list (Q29).

**The `children` trick.** An element passed in as `children` was created by the *grandparent*. When the wrapper's state changes, that element is the same object as last time, so React skips re-rendering it:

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
- Measure before you fix: the Profiler (with "record why each component rendered" turned on) and React 19.2's Performance Tracks in Chrome DevTools show what rendered and why.
- Profile with CPU throttling, because PulseStream's real users are on phones like Savita's, not on an M-series laptop.
- Most re-renders are cheap. They matter when the subtree is huge, when render does heavy work, or when they block input.

**Red flags:**
- "Components re-render when their props change" as the whole answer.
- Wrapping every component in `memo` before profiling.

**Follow-up:** *A child wrapped in `memo` still re-renders every time. Why?*

**Answer:** Something in its props is new every render: an inline object, array or arrow function, or `children` JSX (a new element object each time, which defeats `memo` entirely). Or it reads a context that changed, or its own state or hooks changed. The Profiler's "why did this render" output tells you which prop changed.

**Follow-up:** *How do you prove a performance fix worked?*

**Answer:** Before and after numbers from the same scenario: the Profiler's commit durations for the keystroke, the Performance panel with 4x or 6x CPU throttling, and, most importantly, field data. PulseStream sends INP from real users to Application Insights ([Chapter 16](#react-azure-deploy)). The Mega Drop fix took chat INP from about 700 ms to under 100 ms on a budget phone, well inside web.dev's 200 ms "good" threshold.

---

### Q27. `memo`, `useMemo`, `useCallback` and the React Compiler: when do they help?

**Short answer:** `memo` skips re-rendering a component when its props are shallowly equal; `useMemo` caches a computed value; `useCallback` caches a function's identity. They help when a render is measurably expensive, or when a stable identity is needed for a memoised child or an effect dependency. **React Compiler 1.0**, stable since 7 October 2025, inserts this memoisation automatically at build time, so in compiled code you rarely write them by hand, as long as your code follows the Rules of React.

**Full answer:**

| Tool | What it caches | Helps when | Wasted when |
|---|---|---|---|
| `memo(Component)` | The rendered result, keyed by shallow props | Big subtree, parent re-renders often, props usually equal | Props are new objects every render anyway |
| `useMemo(fn, deps)` | A computed value | Expensive computation, or a value used as a dependency or `memo` prop | Cheap computations (the cache costs more) |
| `useCallback(fn, deps)` | A function's identity | Passing a callback to a `memo` child or an effect | Passing it to a plain DOM element |

The pre-compiler way to fix the Mega Drop list:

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

With **React Compiler** on, you write the plain version (no `memo`, no `useCallback`), and the compiler memoises the JSX, values and callbacks at a finer grain than you would by hand, even inside conditionals. Turning it on:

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

For PulseBoard on Vite 8, `@vitejs/plugin-react` v6 no longer uses Babel, so the compiler is enabled through its preset with `@rolldown/plugin-babel` (shape only; check the React Compiler docs for Vite).

**What the compiler doesn't do:** it doesn't fix code that breaks the Rules of React (it skips optimising it, and the lint rules tell you why), it doesn't virtualise a 5,000-row list, it doesn't split an overloaded context, and it doesn't make a slow algorithm fast. `"use no memo"` is an escape hatch for a component that misbehaves when compiled (shape only).

**What great candidates add:**
- `useMemo` is a performance hint, not a semantic guarantee; correctness must not depend on it.
- `memo` with a custom comparison that ignores callback props is a stale-closure factory.
- Roll the compiler out gradually and watch for libraries that rely on mutable objects; check their compatibility notes.

**Red flags:**
- `useMemo` around `a + b`.
- `memo` everywhere "just in case".
- "The compiler means we never think about performance again."

**Follow-up:** *We turned on the compiler. Should we delete all our existing `useMemo` and `useCallback` calls?*

**Answer:** Not as a big-bang change. The compiler works alongside existing manual memoisation, and removing it can change what gets compiled and when effects fire. Write new code without manual memoisation, and remove old calls gradually, with tests and profiling, where they're clearly noise.

**Follow-up:** *Is `useCallback` on a handler passed to a plain `<button>` worth it?*

**Answer:** No. DOM elements don't skip rendering based on prop identity, so a stable function buys nothing and the hook costs a little. `useCallback` only pays off when the function goes to a `memo` child, a dependency array, or a custom hook that relies on identity.

---

### Q28. `useTransition` vs `useDeferredValue`: what's the difference?

**Short answer:** Both mark work as **non-urgent**, so React keeps urgent updates (typing, tapping) responsive and can interrupt the slow render. `useTransition` wraps a **state update you own**: `startTransition(() => setCategory(c))`, and gives you `isPending`. `useDeferredValue` wraps a **value you receive**: `const deferred = useDeferredValue(query)` renders first with the old value, then re-renders in the background with the new one. Neither debounces network requests, and neither makes a slow render faster; they make it interruptible.

**Full answer:**

The Mega Drop again ([Chapter 11](#react-performance)). The product grid has 1,200 items with filter chips and a search box. On Savita's budget Android phone, tapping a chip freezes the screen for 900 ms, and typing in search drops characters.

**Filter chips: a transition.** The chip's own highlight must update instantly; the grid can follow.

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

**Search box: a deferred value.** The input state must stay urgent (never put a text input's own state update in a transition, or typing feels broken), so defer the *value* the grid uses:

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
| Use when | You own the state update | The value arrives as a prop or from a hook you don't control |
| Pending signal | `isPending` | Compare the value with its deferred copy |
| React 19 extras | Async functions (Actions) inside `startTransition` | An optional initial value |

**What great candidates add:**
- `useDeferredValue` only helps if the slow child skips re-rendering during the urgent render, so it must be wrapped in `memo` or compiled. Otherwise the urgent render does all the slow work anyway.
- Transitions keep already-visible content on screen instead of flashing a Suspense fallback (Q35).
- With async transitions, state updates after an `await` may need their own `startTransition` wrapper (a documented caveat; check react.dev for your version).

**Red flags:**
- Using transitions as a debounce for API calls.
- Wrapping the input's own `setQuery` in a transition.
- "It runs on another thread." It doesn't; React yields between units of work on the main thread.

**Follow-up:** *We added `useDeferredValue`, and nothing improved. Why?*

**Answer:** Two usual suspects. First, the grid isn't memoised, so the urgent render re-renders it with the deferred (old) value anyway, which is the same slow work. Second, the slowness is in the commit or the browser (1,200 heavy DOM nodes, layout, images), which deferring can't interrupt. The Profiler tells you which: long render times call for memoisation, long commits or layouts call for virtualisation (Q29).

**Follow-up:** *Is a transition just a smarter debounce?*

**Answer:** No. A debounce waits a fixed time before doing anything, even on a fast laptop. A transition starts immediately and is abandoned if newer input arrives, so fast devices feel instant and slow devices stay responsive. But a transition doesn't reduce network calls: for search requests, debounce the fetch or key it in TanStack Query.

---

### Q29. What is list virtualisation, and when do you need it?

**Short answer:** Virtualisation (also called windowing) renders only the rows visible in the viewport, plus a small overscan, inside a container sized for the full list. A 5,000-message chat then mounts about 30 rows instead of 5,000, which cuts render, commit, memory and layout costs. You need it when DOM size, not React, is the bottleneck: typically hundreds to thousands of rows. TanStack Virtual v3 is the common headless choice.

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

**Trade-offs to say out loud:**
- **Find in page** (Ctrl+F) can't find rows that aren't in the DOM.
- **Screen readers** only see rendered rows. For grids, expose the real size with `aria-rowcount` and `aria-rowindex`; for lists, `aria-setsize` and `aria-posinset` ([Chapter 13](#react-a11y-design-system)).
- **Variable heights** need measuring, and images need reserved space (fixed aspect ratios), or the scroll position jumps.
- **SEO**: server-rendered public lists should not be virtualised on the server.

**Alternatives:** pagination or "load more" (often better UX for PulseBoard's order history), and CSS `content-visibility: auto`, which lets the browser skip rendering off-screen sections while keeping them in the DOM (check browser support for your audience).

**What great candidates add:**
- Virtualise *and* memoise rows; they solve different costs.
- Chat needs "stick to bottom only if the user is already at the bottom", plus a "12 new messages" pill when they've scrolled up.

**Red flags:**
- Virtualising a 50-row list.
- Forgetting accessibility entirely.

**Follow-up:** *Users can't Ctrl+F an old chat message any more. What do you do?*

**Answer:** Acknowledge it's a real cost of virtualisation, not a bug. Options: add in-app search over the message data (which works even for messages never rendered), keep a smaller non-virtualised window of recent messages, or use `content-visibility` instead so everything stays in the DOM. For chat, in-app search was the right call; for PulseBoard tables, server-side search already existed.

**Follow-up:** *How does virtualisation interact with auto-scrolling to new messages?*

**Answer:** Track whether the user is at the bottom (scroll offset near the maximum). If they are, call `virtualizer.scrollToIndex(messages.length - 1)` after new messages render. If they've scrolled up to read, don't yank them down; show a "new messages" pill that scrolls on click. Without this, the Mega Drop chat was unreadable at 40 messages a second.

---

## Client state architecture

### Q30. `useReducer` vs `useState`: how do you choose?

**Short answer:** `useState` for independent, simple values. `useReducer` when several values change together, when the next state depends on the previous one in non-trivial ways, or when you want the component to behave like a **state machine**: a pure `reducer(state, action)` over a discriminated-union state makes impossible states (loading *and* error at once) unrepresentable, and keeps the transition logic testable without React.

**Full answer:**

Month 3: the checkout component had nine booleans (`isLoading`, `isError`, `isPaid`, `isEditing`…), and Kunal once saw a spinner and an error message and a "Paid" tick at the same time. Nine booleans allow 512 combinations; checkout has about four real states. [Chapter 3](#react-state) rebuilt it as a state machine.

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

The reducer as a state diagram; any event not drawn here is ignored:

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

The side effect (calling PayFlex) lives in the handler, around the dispatches:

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

And the reducer is testable as a plain function:

```ts
expect(checkoutReducer({ status: "paid", orderId: "o1" }, { type: "failed", message: "x" }))
  .toEqual({ status: "paid", orderId: "o1" }); // a late failure can't un-pay an order
```

**What great candidates add:**
- `dispatch` has a stable identity, so it can go into Context or effects freely.
- Reducers must be pure; Strict Mode calls them twice in development.
- Reducer plus Context is a lightweight pattern for a subtree's shared state; Redux is the same shape, app-wide, with tooling.
- React 19's `useActionState` is reducer-like but async, which suits form submissions (follow-up).

**Red flags:**
- A `fetch` inside the reducer.
- A reducer whose state is still nine booleans.

**Follow-up:** *`useActionState` or `useReducer` for the checkout?*

**Answer:** `useActionState` when the transition is a submission: its action can be async, it runs in a transition with `isPending`, and it plugs into `<form action>` and Server Functions. `useReducer` when the component has many synchronous UI events (quantity changes, variant picks, step navigation) that form a state machine. PulseStream ended up with both: a reducer for the multi-step checkout UI, and an Action for the final "Pay" submission.

**Follow-up:** *Why ignore events that don't fit the current state instead of throwing?*

**Answer:** Because they happen legitimately: a slow PayFlex response can arrive after the user has retried, and a double-tap can dispatch "submitted" twice. Ignoring impossible transitions makes the machine robust; logging them in development helps you spot real bugs.

---

### Q31. Why can Context hurt performance, and how do you split it?

**Short answer:** When a provider's `value` changes (by `Object.is`), every component that reads that context re-renders, and `memo` on components in between doesn't stop it. One giant context that mixes slow-changing data (user, theme) with fast-changing data (a live viewer count) makes every consumer pay for every tick. Split contexts by change frequency and concern, memoise provider values, separate state from `dispatch`, and move high-frequency data into a store with selectors.

**Full answer:**

Year 2. During Drops, PulseStream's `AppContext` carried `{ user, theme, cart, viewerCount, setCart }`. A viewer-count tick arrived about once a second for every live stream on the page, so 1,400 components re-rendered every second, including every themed button.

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

Components that only *add* to the cart read `CartDispatchContext`, whose value never changes, so they never re-render when the cart does. The viewer count left Context entirely for a Zustand store (Q32), read by the one badge that shows it.

**What great candidates add:**
- React has no built-in context selector API as of 19.3; precise subscriptions come from external stores built on `useSyncExternalStore` (Q33).
- Provider values must be stable: memoise objects, or let React Compiler do it. An object literal recreated on every provider render re-renders every consumer.
- Context is excellent for dependency injection of stable things: an API client, a feature-flag client, a logger.

**Red flags:**
- "Context is slow." It's precise about *what* changed, and broad about *who* hears it.
- Fast-changing values in a widely read context.

**Follow-up:** *The provider re-renders because its parent re-rendered, but the values are the same. Do consumers re-render?*

**Answer:** If the `value` is the same reference (memoised), no: React compares with `Object.is` and skips. If the provider builds `{ user, theme }` inline, it's a new object, so every consumer re-renders even though nothing meaningful changed.

**Follow-up:** *How many contexts is too many?*

**Answer:** Count is rarely the problem; nesting providers is cheap. Group them in one `AppProviders` component for readability, and split by **change frequency and audience**, not one context per field. If you find yourself wanting selectors, that's the signal to move that slice into a store.

---

### Q32. Context vs Zustand vs Redux Toolkit: how do you choose?

**Short answer:** Context is dependency injection for values that change rarely. **Zustand v5** is a tiny external store with selector-based subscriptions: great for shared, frequently changing client state with very little ceremony. **Redux Toolkit 2.x** adds structure for large teams: slices, middleware, DevTools time travel, and RTK Query for server data. None of them should hold server state you can manage with TanStack Query, and most apps need far less global client state than they think.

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

The socket handler calls `useViewerStore.getState().setCount(...)` directly, outside React, and only badges whose selected number changed re-render.

| | Context | Zustand v5 | Redux Toolkit 2.x |
|---|---|---|---|
| Subscriptions | Whole value | Selectors | Selectors (`useSelector`) |
| Boilerplate | Low | Very low | Moderate, but structured |
| Tooling | React DevTools | Middleware, DevTools via middleware | Redux DevTools, listener middleware |
| Server data | Not its job | Not its job | RTK Query with tag invalidation |
| Best for | Theme, session, injected clients | Shared UI and live client state | Large teams, complex client workflows |

**What great candidates add:**
- Stores live outside React, so non-React code (socket handlers, analytics) can read and write them, and they're easy to test.
- On the server (Next.js), a module-level store is shared between requests; create stores per request (first follow-up).
- PulseBoard chose TanStack Query for server state plus a small Zustand store, and no Redux ([Chapter 7](#react-context-state)).

**Red flags:**
- Redux as a cache for every API response, hand-written.
- "Redux is dead" or "Context replaces everything".

**Follow-up:** *Why is a module-level Zustand store dangerous in the Next.js App Router?*

**Answer:** Server modules are shared by every request the Node.js process handles. A store created at module level and filled during one user's render can leak into another user's render. Create the store per request (in a provider component, passed down through Context, as the Zustand docs describe for Next.js), and keep server data in Server Components or TanStack Query rather than in a global store.

**Follow-up:** *A selector `(s) => ({ a: s.a, b: s.b })` causes an infinite re-render loop in Zustand v5. Why?*

**Answer:** It returns a new object on every call, so the store always looks changed, and React keeps re-rendering until it reports a maximum update depth error. Select primitives separately, or wrap the selector with `useShallow` so a shallow comparison decides equality (check the Zustand v5 migration notes).

---

### Q33. What is `useSyncExternalStore`, and when do you need it?

**Short answer:** It's the hook for subscribing to a store that React doesn't own (a socket-fed store, `navigator.onLine`, `matchMedia`, `localStorage`, a third-party library) in a way that's safe with concurrent rendering. It prevents **tearing**, where different components show different versions of the same store in one render. You pass `subscribe`, `getSnapshot` and, for server rendering, `getServerSnapshot`.

**Full answer:**

**Tearing.** In concurrent rendering, React can pause a render partway through the tree. If an external store changes during the pause, components rendered before the pause show the old value and those after show the new one: the viewer badge in the header says 12,400 while the one in the chat says 12,950. `useSyncExternalStore` checks the snapshot and forces a consistent, synchronous re-render if it changed.

Savita's phone drops its connection often, so PulseStream shows an offline banner and queues her order:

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
1. `subscribe` must be stable. An inline function resubscribes on every render.
2. `getSnapshot` must return the **same value** when nothing changed. Returning a new object each call makes React think the store changed every time, and it loops (React warns that the result of `getSnapshot` should be cached).
3. Provide `getServerSnapshot` for SSR. It's used on the server and during hydration, so client and server agree on the first render.

**What great candidates add:**
- Zustand and React Redux are built on this hook.
- Updates from an external store can't be non-blocking: if the store changes during a transition, React falls back to a blocking update. To keep typing smooth, pass the value through `useDeferredValue`.
- It replaces the old `useEffect` plus `useState` subscription pattern.

**Red flags:**
- `getSnapshot` building `{ count, status }` on every call.
- Subscribing in `useEffect` and copying into state for shared stores.

**Follow-up:** *Why not just `useEffect` plus `useState` for `navigator.onLine`?*

**Answer:** It mostly works, but it misses changes that happen between render and the effect subscribing, it renders once with a possibly wrong initial value, it can tear during concurrent rendering, and it has no SSR story. `useSyncExternalStore` handles all four in one line.

**Follow-up:** *Your store holds an object. How do you return a stable snapshot?*

**Answer:** Make the store immutable: every update replaces the object, so between updates `getSnapshot` returns the same reference. Or select a primitive (`store.getState().count`). If you must derive an object, cache it and only rebuild it when its inputs change.

---

## Server state, routing and forms

### Q34. Server state vs client state: why TanStack Query, and what do `staleTime` and `gcTime` mean?

**Short answer:** Client state is owned by the browser: open panels, drafts, the theme. Server state is a **cached copy** of data the backend owns: it goes stale, needs refetching, de-duplication, invalidation after writes, and retries. TanStack Query v5 manages that cache by **query key**. `staleTime` is how long data counts as fresh, so no background refetch happens (default 0). `gcTime` is how long an *unused* cache entry stays in memory before it's garbage-collected (default 5 minutes).

**Full answer:**

Year 2. PulseBoard launched, and Anushka's dashboard fired 23 requests on load, in waterfalls, fetched the same stats endpoint six times, showed stale numbers after she edited a Drop's price, and made likes feel slow. Every one of those is a server-state problem that `useEffect` plus `useState` handles badly ([Chapter 8](#react-server-state)).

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

The lifecycle of a cache entry:

```mermaid
flowchart LR
  F["Fetch"] --> FR["Fresh<br/>served from cache, no refetch"]
  FR -->|"staleTime passes"| ST["Stale<br/>served, then refetched on triggers"]
  ST -->|"mount, focus, reconnect, invalidate"| F
  ST -->|"last observer unmounts"| IN["Inactive"]
  IN -->|"gcTime passes"| GC["Removed from memory"]
  IN -->|"observer returns"| ST
```

**Writes and invalidation.** After Anushka edits a price, mark the affected queries stale so they refetch:

```ts
const queryClient = useQueryClient();
const updatePrice = useMutation({
  mutationFn: api.updateDropPrice,
  onSuccess: (_data, vars) => queryClient.invalidateQueries({ queryKey: dropKeys.detail(vars.dropId) }),
});
```

**Optimistic updates** for likes (shape only; check the v5 docs for the exact callback signatures, which gained extra parameters in later v5 minors):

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
- Query keys must include **every input** of the query function; the key is the cache identity.
- v5 renamed `cacheTime` to `gcTime` and uses `isPending` for "no data yet".
- Other defaults: failed queries retry 3 times on the client, and stale queries refetch on window focus.
- `placeholderData: keepPreviousData` keeps the old page visible while the next page loads.

**Red flags:**
- Copying query data into `useState` or Redux.
- Mixing up `staleTime` and `gcTime`.
- `invalidateQueries()` with no key after every mutation.

**Follow-up:** *If `staleTime` is 0, why doesn't PulseBoard refetch on every render?*

**Answer:** Because "stale" doesn't mean "refetch now". It means "refetch when a trigger happens": a new component mounts and observes the query, the window regains focus, the network reconnects, an interval fires, or you invalidate it. Re-renders aren't triggers.

**Follow-up:** *What if `gcTime` is shorter than `staleTime`?*

**Answer:** It's allowed. Data can still be "fresh" when it's garbage-collected for being unused, so the next mount does a hard load with a spinner instead of an instant cached render. For screens people bounce between, keep `gcTime` at least as long as `staleTime`.

**Follow-up:** *Kunal likes a comment that a moderator deleted a second earlier. What does he see?*

**Answer:** The heart fills instantly (optimistic), the server returns 404, `onError` restores the snapshot, and a toast says "That comment was removed". `onSettled` then invalidates the list, and the refetch removes the deleted comment. Without `cancelQueries`, a refetch already in flight could have landed mid-way and fought the optimistic update.

---

### Q35. How does Suspense work for data, and what can suspend?

**Short answer:** `<Suspense fallback={...}>` shows the fallback while something inside it isn't ready yet. Only **Suspense-enabled sources** can suspend: `lazy` components, `use(promise)` with a cached promise, libraries with Suspense APIs such as TanStack Query's `useSuspenseQuery`, and framework data in Server Components. Fetching in `useEffect` never suspends. Boundaries decide what loads together; transitions keep existing content on screen instead of flashing the fallback.

**Full answer:**

On PulseBoard's Drop analytics page, the header shows instantly, and the stats panel and the sales chart load independently:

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

**How it works.** When a component reads data that isn't ready, it suspends. React stops rendering that subtree, shows the nearest `Suspense` fallback, and retries when the data arrives. Pair every boundary with an Error Boundary, because a failed fetch throws to the nearest one.

**Waterfalls are the classic trap.** If `DropStats` suspends and its child `TopBuyers` also suspends, the child's request doesn't even start until the parent's data arrives. Start fetches early instead: prefetch in the route loader (`queryClient.ensureQueryData(...)`), use `useSuspenseQueries` for parallel queries, or kick them off in a parent. In Next.js, start promises in a Server Component and pass them down to `use()` in Client Components.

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

**Transitions vs fallbacks.** When Anushka switches from Drop A to Drop B, the page shouldn't collapse back into skeletons. If the navigation runs in a transition (routers do this for you), React keeps showing Drop A, with a pending indicator, until Drop B is ready. If you *want* a fresh fallback, give the boundary a `key={dropId}`.

**What great candidates add:**
- Boundary placement is a design decision: too few and the whole page waits; too many and the page "popcorns" in pieces. Avni reviews boundaries like any other layout.
- During server rendering, each boundary can stream its HTML when ready ([Chapter 12](#react-server-components)); React 19.2 also batches Suspense boundary reveals during SSR.
- React 19 commits a fallback sooner when something suspends and then pre-renders the suspended siblings, rather than rendering every sibling first (check react.dev for the details).

**Red flags:**
- "Suspense fetches the data."
- One boundary around the whole app.
- `use(fetch(url))` written directly in a Client Component.

**Follow-up:** *Switching between Drops flashes the skeleton every time. How do you fix it?*

**Answer:** Run the switch in a transition so React keeps the old content visible (with `isPending` to dim it), or give the query `placeholderData` so there's something to show. Check the boundary doesn't have `key={dropId}`, which would force a remount and a fresh fallback on purpose.

**Follow-up:** *Why can't you write `use(fetch(url).then((r) => r.json()))` in a Client Component?*

**Answer:** Each render creates a new promise. React suspends, the promise resolves, React re-renders, a *new* promise is created, and it suspends again: endless requests. The promise must be stable: cached by a library, kept in a cache keyed by URL, or created in a Server Component and passed down as a prop.

---

### Q36. Why treat the URL as state, and how does routing fit in?

**Short answer:** Anything a user expects to survive Back, refresh or a shared link (filters, sort, tab, page number, the selected item) belongs in the **URL**, not in `useState`. The router becomes the state container: components read search params, update them by navigating (push or replace), and route **loaders** fetch data before the route renders, avoiding waterfalls. React Router v8 (Framework, Data and Declarative modes) and TanStack Router v1 (type-safe search params) are the common choices.

**Full answer:**

Year 2. Anushka filters PulseBoard's orders to "refunded, page 3", opens an order, presses Back, and lands on "all, page 1". Her team lead pastes a link to the filtered view in chat, and it opens unfiltered. The filters lived in `useState`.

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

The filters then feed the query key, so Back is instant: `useQuery({ queryKey: ["orders", filters], ... })` finds the cached page.

TanStack Router goes further: a route declares `validateSearch` with a schema, and every link and `navigate` call to that route is type-checked against it (shape only; check the TanStack Router docs).

**Protected routes.** The private creator page "flashed" data before redirecting because it rendered, fetched, and *then* redirected in an effect. Check authentication **before** rendering: in the route loader or guard, or in Next.js on the server (a Server Component or `proxy.ts`, which replaced `middleware.ts` in Next.js 16). And the API must return 401 regardless, because client-side checks are a UX nicety, not security ([Chapter 15](#react-security)).

**What great candidates add:**
- Validate and default search params: they're user input, editable by anyone.
- Keep defaults out of the URL so links stay clean.
- Route-level code splitting with `lazy` keeps each route's bundle small ([Chapter 9](#react-routing)).

**Red flags:**
- Mirroring the URL into `useState` and syncing both ways with effects.
- Auth checks that only happen in the browser.
- Putting secrets or huge JSON blobs in the URL.

**Follow-up:** *Push or replace when a filter changes?*

**Answer:** It depends on what Back should mean. Discrete, meaningful choices (a status chip, a page change) should **push**, so Back undoes them. Continuous input (typing in search, dragging a price slider) should **replace**, or you flood history with one entry per keystroke. PulseBoard pushes chips and replaces search text, debounced.

**Follow-up:** *What goes wrong if you trust search params without validation?*

**Answer:** `?page=-4`, `?page=banana` and `?status=<script>` all arrive. Without validation you get NaN in API calls, crashes in render, or worse if the value reaches HTML unescaped. Parse with a schema, fall back to defaults with `.catch()`, and never render raw params into HTML.

---

### Q37. Forms: React Hook Form + Zod, or React 19 Actions?

**Short answer:** **React Hook Form v7** is a client-side form engine: inputs are uncontrolled and registered by name, so typing doesn't re-render the whole form, and **Zod 4** schemas plug in through `zodResolver` for typed validation, field arrays and instant feedback. **React 19 Actions** (`<form action>`, `useActionState`, `useFormStatus`) are a *submission* model: pending state, results and progressive enhancement, especially with Server Functions. They combine well: RHF for complex interactive forms, Actions for simple forms and server mutations, and **one shared Zod schema** for both sides.

**Full answer:**

Year 2–3. The Drop-creation form has 40 fields, variants, pricing tiers and a schedule. It re-rendered all 40 fields on every keystroke, and the client accepted prices the server rejected, because the two sides had separately hand-written rules ([Chapter 10](#react-forms)).

```ts
// drop-schema.ts — shared by the browser and Parth's Next.js server code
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

On the server, the same schema guards the Server Function, because a Server Function is a public endpoint:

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

(`z.flattenError` is Zod 4's error helper; check the Zod 4 docs on formatting errors.) Sid's ASP.NET Core API validates again with its own rules; the shared schema keeps the *user experience* consistent, and the backend stays the source of truth.

| | React Hook Form + Zod | React 19 Actions |
|---|---|---|
| Strength | Rich client UX: field-level errors, dependent fields, field arrays | Submission: pending, result, progressive enhancement |
| Re-renders | Only what you subscribe to | Uncontrolled by default |
| Works before JavaScript loads | No | Yes, with Server Functions |
| PulseStream use | The 40-field Drop builder | Follow, report, newsletter sign-up |

**What great candidates add:**
- Accessible errors: `aria-invalid`, `aria-describedby` linking to the message, and focus on the first invalid field (RHF does this by default).
- Server Functions need authentication, authorisation and validation inside them; the React2Shell advisory in December 2025 was a reminder that these endpoints are attack surface ([Chapter 15](#react-security)).

**Red flags:**
- Validation only on the client.
- A `useState` per field for 40 fields.
- `as any` on the resolver to silence type errors.

**Follow-up:** *After a server validation error, every field in the Action-based form went blank. Why?*

**Answer:** React 19 resets uncontrolled fields when a form Action finishes without throwing, and returning `{ ok: false, fieldErrors }` counts as finishing. The fix: return the submitted values in the action state and use them as `defaultValue`s (with a `key` so the inputs pick them up), make the important fields controlled, or use RHF's `handleSubmit` and call the Server Function from it, as the Drop builder does.

**Follow-up:** *Why doesn't RHF re-render the form on every keystroke?*

**Answer:** Inputs are uncontrolled and registered with refs, so the DOM holds the values. `formState` is a proxy that tracks which properties you actually read, so reading `errors.title` subscribes you to title errors only. `watch` and `useWatch` let you subscribe to specific fields, ideally in a small child component, so a live price preview re-renders alone.

---

## Reuse, SSR and testing

### Q38. How do you design a good custom hook?

**Short answer:** A custom hook is a function whose name starts with `use` and that calls other hooks to package reusable **stateful logic**. Each call gets its own state: hooks share logic, not state. Good hooks have one job, a small typed API, stable returned functions, cleanup for everything they start, SSR safety, and tests through `renderHook`.

**Full answer:**

Month 8. Debounce, `localStorage` and `IntersectionObserver` logic had been copy-pasted into 11 components, each with a slightly different bug: one never cleared its timeout, one crashed during server rendering, one leaked observers. [Chapter 6](#react-custom-hooks) replaced them with a handful of hooks.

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

The video card uses it to autoplay ClipKit only when visible: `const { ref, inView } = useInView({ threshold: 0.6 });`.

**Design checklist:**

| Guideline | Why |
|---|---|
| One job per hook | `useDropPage` doing everything is a component in disguise |
| Options object for 3+ inputs | Readable call sites; easy to add options later |
| Tuple for 2 outputs, object for more | Tuples rename easily; objects document themselves |
| Primitive options where possible | Object options are new every render and break dependencies |
| Stable returned functions | Consumers may put them in dependency arrays |
| Clean up everything | Timers, observers, sockets, subscriptions |
| SSR-safe | Don't touch `window` during render |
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
    initialProps: { v: "an" },
  });
  rerender({ v: "anushka" });
  expect(result.current).toBe("an");
  act(() => vi.advanceTimersByTime(300));
  expect(result.current).toBe("anushka");
});
```

**What great candidates add:**
- Inside an app compiled with React Compiler, internal `useCallback` calls are optional; in a *shared library* that non-compiled apps consume, keep them, because stable identity is part of the hook's contract.
- Only use the `use` prefix if the function calls hooks.

**Red flags:**
- A hook that fetches without cancellation.
- Expecting two components calling the same hook to share state.

**Follow-up:** *Two components call `useCart()`. Do they share the cart?*

**Answer:** Only if `useCart` reads shared state from somewhere: Context, a Zustand store or the TanStack Query cache. If it calls `useState` internally, each component gets its own independent cart. That's the most common custom-hook misconception in interviews.

**Follow-up:** *Why does `threshold` accept only a number in `useInView`, not an array?*

**Answer:** Because an array option like `[0, 0.5, 1]` is a new array on every render unless the caller memoises it, which changes the `useCallback` dependencies, which re-creates the ref callback, which disconnects and reconnects the observer on every render. Primitive options keep the dependency honest and cheap. If you need arrays, accept them but key the dependency on a serialised form, or document that callers must keep it stable.

---

### Q39. What causes hydration errors, and how do you fix them?

**Short answer:** Hydration is React attaching event handlers and state to server-rendered HTML, and it expects the first client render to produce exactly the same markup. Mismatches come from rendering different output on the server and the client: dates and time zones, `Math.random()`, `typeof window` branches, locale formatting, `localStorage` reads during render, invalid HTML nesting, and browser extensions that modify the DOM. React reports a recoverable error and re-renders that part on the client, losing SSR's benefit. Fix it by making the first render deterministic and moving client-only differences into effects or `useSyncExternalStore` with a server snapshot.

**Full answer:**

Year 3, the move to Next.js ([Chapter 12](#react-server-components)). The Drop page's "Ends at 8:00 PM" rendered on the server in UTC ("2:30 PM") and in Kunal's browser in IST ("8:00 PM"). The countdown rendered "4:59" on the server and "4:57" on the client. And a rich-text bio produced a `div` inside a `p`, which the browser's HTML parser "fixes" before React ever sees it.

| Cause | Fix |
|---|---|
| Time zones, `new Date()`, countdowns | Format with an explicit time zone on both sides, or render the client-only value after mount |
| `Math.random()`, generated IDs | `useId` for IDs; seed or move randomness into effects |
| `typeof window !== "undefined"` in render | `useEffect` or `useSyncExternalStore` with a server snapshot |
| `localStorage` (theme, drafts) in render | Read after mount; for theme, set a class in a tiny script before hydration |
| Invalid nesting (`div` in `p`, `a` in `a`) | Fix the markup; sanitise rich text into valid HTML |
| Browser extensions editing the DOM | Usually harmless; React 19 tolerates many injected tags in `head` and `body` |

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

How the two-pass version gets through hydration, and where the original version failed:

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

The better long-term fix for PulseStream was to know the viewer's time zone on the server (from a cookie set on first visit) and format with it on both sides, so the correct time is in the HTML for SEO and link previews, with no second render.

**What great candidates add:**
- React 19's hydration errors show a single diff of what differed, which makes them far easier to fix than React 18's.
- The two-pass pattern causes a visible change after hydration; reserve the space to avoid layout shift.
- Version skew causes mismatches too: HTML from an old deploy hydrated by new JavaScript ([Chapter 16](#react-azure-deploy)).

**Red flags:**
- `suppressHydrationWarning` sprinkled everywhere.
- Turning off SSR for the whole page to make the error go away.

**Follow-up:** *Only one user reports a hydration error. What do you check?*

**Answer:** Their browser extensions first: translators, password managers and dark-mode extensions rewrite the DOM before React hydrates. Then their locale and time zone, then whether they got cached HTML from an older deploy. Reproduce in a clean browser profile with their locale and time zone settings, and check recoverable-error reports in your monitoring.

**Follow-up:** *Is `suppressHydrationWarning` ever right?*

**Answer:** Yes, narrowly: for unavoidable differences in an element's own text or attributes, like a timestamp, or on the `html` element when a pre-hydration script sets a theme class. It works one level deep only, it doesn't fix the mismatch (React still keeps the server's text), and it hides real bugs if overused.

---

### Q40. How do you test React components with React Testing Library and MSW?

**Short answer:** Test behaviour the way users experience it: render the component, find elements by **role and accessible name**, interact with `user-event`, and assert on what's visible. Mock the **network**, not your modules: MSW v2 intercepts requests with handlers such as `http.get(...)` returning `HttpResponse.json(...)`, so your components, hooks and TanStack Query run for real. Avoid testing implementation details and large snapshots.

**Full answer:**

Year 3–4. A release broke checkout even though 1,900 tests passed: they asserted on internal state, mocked hooks, and compared snapshots nobody read. Kriti, the new QA and test-automation engineer, rebuilt the suite around behaviour ([Chapter 14](#react-testing)).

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

(The API client uses an absolute base URL in tests, because Node's `fetch` needs one; the `*/` prefix in the handlers matches any origin.)

**Query priority:** `getByRole` first, then `getByLabelText`, then `getByText`, and `getByTestId` as a last resort. Use `findBy...` for things that appear asynchronously and `queryBy...` to assert something is absent. Role-based queries double as accessibility checks: if you can't find the Buy button by role and name, neither can a screen reader.

**What great candidates add:**
- The same MSW handlers power local development and Storybook, so mocks stay consistent.
- Test the sad paths: 409, 500, slow responses, empty lists.
- Server Components are mostly tested end to end with Playwright; extract their logic into plain functions for unit tests.

**Red flags:**
- `getByTestId` everywhere.
- Asserting on state, props or hook internals.
- One shared `QueryClient` across tests, leaking cache between them.

**Follow-up:** *Why MSW instead of `vi.mock("./api")`?*

**Answer:** Module mocks skip the code most likely to break: URL building, headers, serialisation, error parsing, retries and caching. MSW exercises all of it, and the same handlers are reused across unit tests, Storybook and local development, so they don't drift as easily. Combine them with typed API contracts (generated from Sid's OpenAPI spec) so the handlers' shapes are checked by the compiler.

**Follow-up:** *A test passes locally but fails in CI with "not wrapped in act" warnings. What's going on?*

**Answer:** Something updates state after the test stopped waiting: an unawaited promise, a timer, or a query settling late. Await what the user would see (`findByRole`, `await user.click`), don't assert synchronously right after an async action, create a new `QueryClient` per test, and if you use fake timers, pass them to `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`. CI is slower, so timing bugs that hide on a fast laptop show up there.

**Follow-up:** *How would you test a Server Component?*

**Answer:** Mostly through end-to-end tests with Playwright against a running Next.js app, because async Server Components depend on the framework's server runtime (check current Testing Library and Vitest support before relying on unit tests). Keep the Server Component thin: move data shaping and permission logic into plain functions you can unit test, and test interactive Client Components with RTL.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| `setN(n + 1)` three times from 0? | 1 |
| `setN((x) => x + 1)` three times from 0? | 3 |
| Why does an object in deps re-run the effect? | It's a new reference every render, and React compares with `Object.is` |
| Debounce fixes fetch races? | No: it reduces requests, not out-of-order responses |
| What does `useEffectEvent` read? | The latest props and state, without being a dependency |
| Do props changing trigger a re-render by themselves? | No: state, parent render or context do |
| Does `memo` stop context updates? | No |
| `useDeferredValue` with an un-memoised child? | No benefit |
| Default `staleTime` and `gcTime` in TanStack Query v5? | 0 and 5 minutes |
| What prevents tearing with external stores? | `useSyncExternalStore` |
| Does `useEffect` fetching suspend? | Never |
| Filters that must survive Back? | The URL |
| Why do Action forms go blank after a returned error? | React 19 resets uncontrolled fields after the action completes |
| Two components call the same custom hook: shared state? | No, unless it reads a shared store |
| `typeof window` in render? | A hydration mismatch waiting to happen |
| Preferred Testing Library query? | `getByRole` with an accessible name |

## Sources

- react.dev, Learn: [State as a Snapshot](https://react.dev/learn/state-as-a-snapshot), [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates), [Lifecycle of Reactive Effects](https://react.dev/learn/lifecycle-of-reactive-effects), [Removing Effect Dependencies](https://react.dev/learn/removing-effect-dependencies), [Separating Events from Effects](https://react.dev/learn/separating-events-from-effects), [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect), [Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks), [Scaling Up with Reducer and Context](https://react.dev/learn/scaling-up-with-reducer-and-context), [React Compiler](https://react.dev/learn/react-compiler).
- react.dev, Reference: [useEffectEvent](https://react.dev/reference/react/useEffectEvent), [memo](https://react.dev/reference/react/memo), [useMemo](https://react.dev/reference/react/useMemo), [useTransition](https://react.dev/reference/react/useTransition), [useDeferredValue](https://react.dev/reference/react/useDeferredValue), [useReducer](https://react.dev/reference/react/useReducer), [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore), [Suspense](https://react.dev/reference/react/Suspense), [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot); the React blog's [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) post.
- TanStack: [Query v5 docs](https://tanstack.com/query/latest/docs/framework/react/overview), including Important Defaults, Query Keys and Optimistic Updates; [Virtual v3](https://tanstack.com/virtual/latest); [Router search params](https://tanstack.com/router/latest/docs/framework/react/guide/search-params).
- [Zustand](https://github.com/pmndrs/zustand), [Redux Toolkit](https://redux-toolkit.js.org/), [React Router](https://reactrouter.com/), [React Hook Form](https://react-hook-form.com/), [Zod](https://zod.dev/).
- [Testing Library: queries and priority](https://testing-library.com/docs/queries/about/#priority), [user-event](https://testing-library.com/docs/user-event/intro), [MSW](https://mswjs.io/docs/), [Vitest](https://vitest.dev/).
- [Next.js: text content does not match server-rendered HTML](https://nextjs.org/docs/messages/react-hydration-error); web.dev, [Interaction to Next Paint](https://web.dev/articles/inp); MDN, [content-visibility](https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility).

**Next:** [Interview bank · Tier 3, principal and architect](#react-interview-tier3).
