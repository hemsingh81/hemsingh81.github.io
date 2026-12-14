---
title: Chapter 5 · Mastering useEffect, and when you don't need it
track: React
date: 2026-12-01
summary: Effects as synchronisation with systems outside React — the setup and cleanup lifecycle, dependency rules, races and AbortController, stale closures, useEffectEvent, Strict Mode's double run, useSyncExternalStore, and the long list of effects you should simply delete.
---

## In short

An effect keeps a component **in sync with something outside React**: a socket, a timer, a browser API, a third-party widget. It is not "run this after render", and it is not `componentDidMount`. Every effect has a **setup** and a **cleanup**, and React runs them again whenever the values the effect depends on change.

This chapter fixes PulseStream's four effect bugs: a search race, a chat that reconnected on every keystroke, an effect loop that hit Sid's API with 40,000 requests a second, and an analytics event that "fired twice". Then it deletes about half the effects in the codebase, because they never needed to exist.

## The crisis

**Month 6. A Thursday evening.**

The office in Pune is half empty. On the wall screen, a countdown on Anushka Rathore's profile reads **22:58:00** to tomorrow's sneaker Drop, and the promo has been pinned all week. Every viewer who taps it lands on her profile, and every profile now runs a dozen effects. Nobody is watching the API graphs yet.

Since [Chapter 4](#react-refs), PulseStream Web has grown fast. Creator profiles have a "search this creator's videos" box. Drop pages have live chat. Mihir Agarwal, the junior React developer, has just finished a "stats strip" that shows a creator's followers and weekly views. The app is still a Vite + React SPA, and almost every new feature has a `useEffect` somewhere in it.

**19:02.** Kunal, our regular viewer in Pune, opens Anushka Rathore's profile and types "red sneakers" quickly into the search box. The results are lipstick tutorials. He clears the box, types it again slowly, and gets sneakers. He posts a screenshot with the caption: "PulseStream search is drunk."

Tejas Iyengar, the senior React developer, opens the code:

```tsx
useEffect(() => {
  searchVideos(creatorId, query).then(setResults);
}, [creatorId, query]);
```

Then the Network panel. The request for "red" (a broad query over 4,000 videos) took **900 ms**. The request for "red sneakers" took **120 ms**. The slow, old request arrived last, and whatever arrives last wins.

**19:20.** Siddharth Nair (Sid), who owns the APIs, posts in the incident channel:

> **Sid:** "Chat gateway: **1.4 million** WebSocket connects in the last hour. There are 60,000 people in chat. Is someone load-testing me?"

Tejas opens a Drop page and types "hello" into chat. In the Network panel's WS tab he sees five disconnects and five connects. One per letter.

```tsx
const options = { serverUrl, roomId };
useEffect(() => {
  const connection = createChatConnection(options);
  connection.connect();
  return () => connection.disconnect();
}, [options]);
```

**20:00.** Mihir's stats strip ships.

**20:04.** Nikhil Bose, the SRE lead, is paged. The creator-stats API normally serves about 300 requests a second. It's now serving **40,000**, and Sid's rate limiter is answering most of them with `429 Too Many Requests` ([retries and rate limits](#sd-resilience)). The traffic comes from about 2,000 open creator profiles, each asking for the same numbers about **20 times a second**.

```tsx
const filters = { creatorId, range: "7d" };
useEffect(() => {
  fetchCreatorStats(filters).then(setStats);
}, [filters]);
```

The worst part: the UI looked perfect. The same follower count, re-rendered 20 times a second with identical numbers. A loop with identical data is invisible on screen.

**20:11.** Tejas rolls the stats strip back. The API calms down within a minute.

**Friday, 09:30.** Mihir walks over with his laptop, looking pale.

> **Mihir:** "I think we've been double-counting every profile view for six months. Look." *(The console shows `track: profile_view` twice for one page load.)* "Should I add a `hasLogged` ref so it only fires once?"
>
> **Tejas:** "Check production first."

Production logs show exactly one `profile_view` per page load. The double fire only happens in development, where `<StrictMode>` runs every effect's setup, cleanup and setup again on purpose.

**Friday, 11:00. The review.**

> **Ira Deshpande (CTO):** "Four effect bugs in two days. Should we just ban `useEffect`?"
>
> **You:** "Three of them are the same misunderstanding. We've been treating `useEffect` as 'run this after render'. It's a synchronisation tool: *keep this outside thing in step with these values*. Think of it that way and the fixes almost write themselves. And the fourth bug isn't a bug. It's React testing our cleanups for us."
>
> **Sid:** "And the 40,000 requests a second?"
>
> **You:** "We fix the client today. But the API also needs a per-client limit. Never trust a browser to be polite."
>
> **Ishaan Kapoor (CEO):** "Will search work before Anushka's Drop tomorrow?"
>
> **Tejas:** "Tonight."

The four bugs at a glance, each with its cause and its fix:

```mermaid
mindmap
  root((Four effect bugs))
    Search shows lipstick
      A slow old response lands last
      Clean up with abort or an ignore flag
    Chat reconnects per keystroke
      A new options object every render
      Build the object inside the effect
    Stats strip, 40,000 requests a second
      A new filters object plus setStats loops
      Depend on primitives, not objects
    profile_view fires twice
      Strict Mode, in development only
      Not a bug, so fix cleanups and add no guards
```

> **Aha!** Every one of these bugs came from asking the wrong question. "When should this code run?" leads to lifecycle thinking and bugs. "What outside system must stay in sync with which values?" leads to correct effects, or to deleting the effect entirely.

## How it works in plain English

### 1. An effect synchronises; it doesn't "happen after"

**In plain English:** an effect keeps something outside React, such as a socket, a timer or a widget, matching what your component shows right now. React starts it when the component appears, restarts it when the values it uses change, and stops it when the component goes.

**The everyday analogy:** think of a **thermostat**. It doesn't "run after you turn the dial". It keeps the room in step with the dial. Turn the dial to 22 and it stops working towards the old target and starts working towards 22. Leave the house and switch it off, and it stops heating altogether.

An effect is a thermostat for something outside React:

- **The dial** is the effect's dependencies (`roomId`, `query`).
- **Start heating** is the setup function (connect to room `drop-42`).
- **Stop heating** is the cleanup function (disconnect from room `drop-42`).

Where the analogy breaks: a thermostat drifts gently towards the new target. An effect nudges nothing: it stops the old synchronisation completely and starts a fresh one.

Remember from [Chapter 1](#react-how-it-works) and [Chapter 3](#react-state) that **rendering must be pure**: given the same props and state, a component returns the same JSX and touches nothing else. So where do side effects go? There are exactly two places:

| Place | Runs because... | Example |
|---|---|---|
| **Event handler** | The user did something specific | Kunal taps Buy, so you place an order |
| **Effect** | The component is on screen with certain values | While the chat panel shows room `drop-42`, stay connected to it |

So before writing any effect, ask one question: **why does this code run?** If the answer is "because the user clicked, typed or submitted", it belongs in a handler. If the answer is "because this component is visible and must match something outside React", it's an effect.

**When does an effect run?** After React has rendered and **committed** the changes to the DOM, and usually after the browser has painted. (If the update came from a discrete interaction such as a click, React may run the effect before paint. Don't rely on either order; that's what `useLayoutEffect` is for, in section 10.)

**A real-life worked example: three lines from Mihir's pull request.** On Friday you ask one question about each line: *why does this code run?*

| Line | Why does it run? | Where it belongs |
|---|---|---|
| `track("buy_clicked", { cartId })` | Kunal tapped Buy | Event handler |
| `connection.connect()` for room `drop-42` | The chat panel is showing `drop-42` | Effect, with a disconnect cleanup |
| `compact.format(stats.followers)` | It's needed to draw the screen | Render: it's pure |

> **Boundary check:** an effect runs only in the browser, after commit. It never runs during server rendering, so it can't put anything into the first HTML. If something must be in the first paint, render it from props or state, or load it on the server ([Chapter 12](#react-server-components)).

**Edge cases and exceptions:**

- **Children's effects run before their parent's.** React commits bottom-up, so a parent's effect can't assume it set something up first for a child. Pass what the child needs as props instead of relying on effect order.
- **An effect replays when the component reappears** (remount, Back, an `<Activity>` un-hiding). A toast or purchase event that must fire once per action belongs in the handler.

### 2. The lifecycle of one effect: setup, cleanup, setup

Components mount, update and unmount. **Effects don't think that way.** An effect only knows two things: how to **start** synchronising and how to **stop**. React may start and stop it many times while the component stays on screen.

**In plain English:** one effect is a loop of start, stop, start, stop. You write the two halves; React decides when to call them.

**The everyday analogy:** a hotel key card. Moving from room 214 to 318 means the desk deactivates the old card (cleanup) before cutting a new one (setup); checking out deactivates the last. Where the analogy breaks: the desk looks up today's booking, but React's cleanup always works from the booking it was created with, which is exactly what you want.

Here's Kunal in live chat, from the chat effect's point of view:

```mermaid
sequenceDiagram
  participant K as Kunal
  participant R as React
  participant E as Chat effect
  participant S as Chat server
  K->>R: opens the Drop page, room general
  R->>R: render and commit
  R->>E: setup with roomId general
  E->>S: connect to general
  K->>R: switches to room sneakers
  R->>R: render and commit
  R->>E: cleanup with roomId general
  E->>S: disconnect from general
  R->>E: setup with roomId sneakers
  E->>S: connect to sneakers
  K->>R: types a message, roomId unchanged
  R->>R: render and commit, effect skipped
  K->>R: leaves the page
  R->>E: cleanup with roomId sneakers
  E->>S: disconnect from sneakers
```

Three things to notice:

1. **Cleanup always runs before the next setup.** You never have two connections at once.
2. **Cleanup sees the old values.** The cleanup for room `general` was created during the render where `roomId` was `general`. It closes over that render's snapshot, so it disconnects the right room.
3. **Typing doesn't touch the connection**, as long as nothing in the dependency list changed.

**A real-life worked example: counting Kunal's evening.** He opens room `general`, switches to `sneakers`, types 40 characters and leaves. In production that's 2 setups and 2 cleanups; in development, Strict Mode adds one setup and cleanup at mount, making 3 and 3. Either way, setups minus cleanups is 0 or 1 at every moment: never two open connections, never a leaked one. That invariant is what a correct effect looks like.

> **Boundary check:** React promises cleanup while the page is alive. It can't run cleanup when the tab is killed, the phone sleeps or the browser crashes. Anything that *must* end, such as a held Drop reservation, also needs a server-side timeout.

**Edge cases and exceptions:**

- **Cleanup can run before async setup finishes.** The socket may still be connecting; cleanup must stop it anyway. `WebSocket.close()` is safe while connecting.
- **`ref.current` may have moved by cleanup time.** The lint rule warns about this. Copy `const node = ref.current` inside the effect and use `node` in cleanup.

> **Legacy vs modern:** A class component needed three methods for this: connect in `componentDidMount`, compare `prevProps.roomId` and reconnect in `componentDidUpdate`, and disconnect in `componentWillUnmount`. The classic bug was forgetting `componentDidUpdate`, so the chat stayed connected to the old room. An effect with `[roomId]` handles all three cases with one setup and one cleanup.

### 3. Dependencies: the values your effect reacts to

**In plain English:** the dependency array lists every value the effect reads that can change between renders. If any of them differs from last time, React stops the effect and starts it again.

**The everyday analogy:** a satnav recalculates when you change the destination, not when you turn up the radio. The dependency list tells React which inputs are part of the route. Where the analogy breaks: a satnav notices a new destination by itself; React notices only what you list, which is why the linter exists.

The second argument of `useEffect` tells React when to re-synchronise:

| You write | Setup runs | Cleanup runs |
|---|---|---|
| no array | after **every** commit | before every re-run, and on unmount |
| `[]` | after the first commit only | on unmount |
| `[roomId, serverUrl]` | after the first commit, and after any commit where one of them changed | before each re-run, and on unmount |

"Changed" means `Object.is(previous, next)` is `false`. For strings, numbers and booleans that's ordinary equality. For objects, arrays and functions it's **identity**: "is this the very same object in memory?"

Here's the rule that trips everyone up: **you don't choose the dependencies. You declare them.** Every reactive value the effect reads must be in the list. "Reactive" means props, state, and anything calculated from them in the component body. The `react-hooks/exhaustive-deps` lint rule (part of `eslint-plugin-react-hooks`) reads your code and tells you what's missing.

Some values never need listing, because React guarantees they are stable or they live outside the component:

- `setState` functions from `useState` and `dispatch` from `useReducer`;
- ref objects from `useRef` (the object is stable, even though `.current` changes);
- module-level constants and imported functions;
- Effect Events from `useEffectEvent` (section 8).

**A real-life worked example: the tab title that lagged.** Mihir sets ``document.title = `(${unread}) ${creatorName}` `` but lists only `[creatorName]`. Two mentions arrive; the tab still says "(0) Anushka". It corrects itself only when Kunal opens another creator and an unrelated value moves. Listing `unread` makes it right every time, and re-running a one-line effect costs nothing.

> **Boundary check:** the comparison is shallow and by reference: React never looks inside an object. The array must also keep the same length on every render (React warns in development if it doesn't), so never spread a variable-length list into it.

**Edge cases and exceptions:**

- **`ref.current` in the array does nothing useful.** Changing a ref doesn't render, so React never re-checks. To react to a DOM node appearing, use a callback ref or state.
- **Context values are reactive.** A value from `useContext` belongs in the list like any prop.

> **Watch out!** If you dislike a dependency, don't delete it from the array and silence the linter. **Change the code so it isn't a dependency.** Move it inside the effect, move it out of the component, or turn it into an Effect Event. Suppressing `exhaustive-deps` is how stale closures get into production.

### 4. Why objects and functions in dependencies re-run effects

**In plain English:** React asks "is this the same object?", not "does it look the same?". An object written in the component body is brand new on every render, so it always looks "changed".

**The everyday analogy:** two identical birthday cards from two different shops. Same picture, same words, different cards.

Back to the chat bug. Each render runs the component function from the top, and `const options = { serverUrl, roomId }` builds a **brand new object** every time:

```text
render 1         options -> object A { url, "drop-42" }
Kunal types "h"  state changes, component renders again
render 2         options -> object B { url, "drop-42" }
                 same contents, different object
React compares   Object.is(A, B) -> false
React re-syncs   cleanup: disconnect drop-42
                 setup:   connect drop-42
Kunal types "e"  ...and again
```

Same contents, different object, so React thinks the dial moved. Every keystroke in the chat input is a state change, so every keystroke reconnects. Multiply by 60,000 people chatting and you get Sid's 1.4 million connects an hour.

**A real-life worked example: checking Sid's number.** 1.4 million connects an hour across 60,000 chatters is about 23 reconnects per person per hour. At one reconnect per keystroke, that's a few short messages each ("hello" alone is five). The scary number isn't a load test; it's ordinary chatting multiplied by a new object per render.

**The fixes, in order of preference:**

1. **Move the object inside the effect.** Now the effect reads two strings, and two strings are what it depends on.

   ```tsx
   useEffect(() => {
     const connection = createChatConnection({ serverUrl, roomId });
     connection.connect();
     return () => connection.disconnect();
   }, [serverUrl, roomId]);
   ```

2. **Move it out of the component** if it doesn't depend on props or state (`const CHAT_DEFAULTS = { heartbeatMs: 15_000 }` at module level).
3. **Depend on primitives.** If a parent passes an `options` object, destructure it **outside** the effect (`const { roomId, serverUrl } = options;`) and rebuild the object inside.
4. **Call a pure function outside the effect.** If a parent passes `getOptions()`, call it during render and depend on the primitive results.
5. **`useMemo` or `useCallback`**, only when an object or function genuinely has to cross a boundary and you can't restructure. When the React Compiler is on ([Chapter 11](#react-performance)), an object built from unchanged values often keeps its identity between renders automatically. Moving the object inside the effect is still clearer, because it says exactly what the effect depends on.

The same applies to functions. `function buildUrl() { ... }` declared in the component body is a new function every render. If the effect calls it, move it inside the effect.

> **Boundary check:** `useMemo` and `useCallback` are performance hints, not promises: react.dev says to rely on them only as an optimisation, because React may throw a cached value away. If re-running would be *wrong* (a second booking, a dropped connection), fix the dependency itself.

**Edge cases and exceptions:**

- **Arrays built in render** (`picks.map((p) => p.id)`) are new every time; depend on `ids.join(",")` and split it inside the effect.
- **A parent's inline object is your problem too.** `<Chat options={{ roomId }} />` hands the child a new object every render; destructure primitives before the effect.

> **Mini-challenge:** Mihir writes `const ids = picks.map((p) => p.id); useEffect(() => subscribePrices(ids), [ids]);`. Kunal has three products picked and types a comment. How often does the price feed resubscribe?

<details><summary>Answer</summary>

Once per keystroke. Each render builds a new `ids` array, so React unsubscribes and resubscribes even though the IDs are identical. Depend on `const idsKey = ids.join(",")` and rebuild the array inside the effect.

</details>

> **Try this yourself:** Put `console.log("connect", roomId)` in a chat effect that depends on an inline object. Type ten letters. Count the logs. Now move the object inside the effect and repeat.

### 5. Cleanup: undo whatever setup did

**In plain English:** cleanup is the undo button for setup. Whatever setup switched on, cleanup switches off.

**The everyday analogy:** the campsite rule: leave the pitch as you found it. Whatever you put up, you take down before moving pitches. Where the analogy breaks: React may ask you to move pitches dozens of times an hour, so packing up must be quick and complete.

A good test for any effect: **setup → cleanup → setup should look exactly like one setup to the user.** If cleanup properly stops everything setup started, re-synchronising is invisible.

| Setup started... | Cleanup must... |
|---|---|
| `setInterval` / `setTimeout` | `clearInterval` / `clearTimeout` |
| `addEventListener` | `removeEventListener`, with the **same function** and capture flag |
| A WebSocket or `EventSource` | `close()` |
| A store subscription | call the unsubscribe function it returned |
| `IntersectionObserver` / `ResizeObserver` | `disconnect()` |
| A `fetch` | `abort()` it, or ignore its result (section 6) |
| An animation | cancel it, or reset to the starting state |
| A third-party widget (ChartKit, ClipKit) | call its `destroy()` |

What happens when cleanup is missing?

- **Duplicate work.** Navigate between 30 creator profiles and a polling interval without cleanup becomes 30 intervals.
- **Leaks.** Listeners hold closures, closures hold old state and DOM nodes, and memory climbs.
- **Ghost updates.** A response for a component that's gone, or for a query that's no longer current, still calls `setState`. React 18 removed the old "can't update an unmounted component" warning, because it was usually harmless noise; but a ghost update to a *still-mounted* component, like the search race, is a real bug.

**A real-life worked example: the badge that multiplied.** The "live viewers" badge from war story 2 polls every 5 seconds: 0.2 requests a second. Without cleanup, each profile visit adds an interval, so after 10 profiles one idle tab sends 2 requests a second, and after 30 it sends 6. With `clearInterval` in cleanup it stays at 0.2, however far Kunal browses.

> **Boundary check:** cleanup can only undo what lives in the browser. It can't un-send a request the server processed, or un-charge a card. Work that can't be undone belongs in an event handler, or on the server behind an idempotency key.

**Edge cases and exceptions:**

- **`removeEventListener` with a different function does nothing, silently.** Pass the same reference, with the same `capture` flag.
- **One `AbortController` can remove many listeners.** Pass `{ signal: controller.signal }` to each `addEventListener` and call `controller.abort()` in cleanup.

> **Mini-challenge:** spot the bug, and say what Strict Mode shows in development.
>
> ```tsx
> useEffect(() => {
>   window.addEventListener("resize", () => setWidth(window.innerWidth));
>   return () => window.removeEventListener("resize", () => setWidth(window.innerWidth));
> }, []);
> ```

<details><summary>Answer</summary>

The two arrow functions are different objects, so nothing is removed and the listener leaks. Strict Mode's setup → cleanup → setup leaves **two** resize listeners on the first page, which is your clue. Declare `function onResize()` inside the effect and pass it to both calls.

</details>

> **Aha!** Cleanup doesn't mean "unmount". It means "stop synchronising with the **old** values". It runs before every re-synchronisation, and once more at unmount.

### 6. Race conditions: the search bug

**In plain English:** when you send several requests, the answers can come back in any order. A race bug is an old answer arriving last and overwriting a newer one.

**The everyday analogy:** you order a latte, change it to a flat white, and the barista makes both. Grab whichever cup comes out last and you may walk off with the latte. The ignore flag crosses the latte off your ticket; `AbortController` tells the barista to stop. Where the analogy breaks: aborting stops the *browser* waiting, but the server may already have done the work.

Here's what happened to Kunal, in time order:

```mermaid
sequenceDiagram
  participant K as Kunal
  participant C as Search component
  participant A as Search API
  K->>C: types red
  C->>A: request 1 for red
  K->>C: types red sneakers
  C->>A: request 2 for red sneakers
  A-->>C: response 2 after 120 ms
  C->>C: setResults with sneakers
  A-->>C: response 1 after 900 ms
  C->>C: setResults with red, overwriting sneakers
  Note over K,C: screen shows lipstick for the query red sneakers
```

Networks don't promise order. A fast second request can finish before a slow first one. The effect re-ran correctly for each query, but **nobody told the first request it no longer mattered**. That's what cleanup is for.

**Fix 1: the ignore flag.** Each run of the effect gets its own `ignore` variable in its closure. When the query changes, React runs the *old* run's cleanup, which flips the *old* run's flag:

```tsx
useEffect(() => {
  let ignore = false;
  searchVideos(creatorId, query).then((videos) => {
    if (!ignore) setResults(videos);
  });
  return () => {
    ignore = true;
  };
}, [creatorId, query]);
```

When response 1 finally lands, its `ignore` is `true`, and it's dropped. The last effect always wins.

**A real-life worked example: Kunal's two queries, with the flag** (one request per query; arrival times from the crisis):

| Time | What happens | Run 1 `ignore` | Screen |
|---|---|---|---|
| 0 ms | "red" sent, 900 ms to answer | false | spinner |
| 200 ms | "red sneakers": run 1's cleanup, then run 2 sends | **true** | spinner |
| 320 ms | Response 2 lands | true | sneakers |
| 900 ms | Response 1 lands and is dropped | true | still sneakers |

**Fix 2: `AbortController`.** Instead of ignoring the old response, cancel the request itself. The browser stops downloading it, saving data on Kunal's phone, and a well-behaved server can stop working on it too:

```tsx
useEffect(() => {
  const controller = new AbortController();
  searchVideos(creatorId, query, controller.signal)
    .then(setResults)
    .catch((error: unknown) => {
      if (controller.signal.aborted) return; // cancelled on purpose, not an error
      setError(error);
    });
  return () => controller.abort();
}, [creatorId, query]);
```

When you call `abort()`, the pending `fetch` rejects (with a `DOMException` named `AbortError` by default). Checking `controller.signal.aborted` in the catch is the most reliable way to tell "we cancelled it" from "it failed".

| | Ignore flag | `AbortController` |
|---|---|---|
| Stops the stale `setState` | Yes | Yes |
| Cancels the network request | No, the response still downloads | Yes |
| Works with any promise | Yes | Only with APIs that accept a `signal` (`fetch`, many SDKs) |
| Extra code | 3 lines | A few more, plus handling the abort rejection |
| Use it when | The async API can't be cancelled | You call `fetch` or an SDK with `signal` support |

> **Boundary check:** cleanup fixes ordering *inside one component instance*. It doesn't deduplicate, cache for Back, or protect the server. And aborting a write doesn't undo it: never "cancel" a `POST` by aborting and assume nothing happened.

**Edge cases and exceptions:**

- **`controller.abort(reason)` changes the error.** With a reason, `fetch` rejects with that reason, not an `AbortError`. Check `signal.aborted`, not `error.name`.
- **APIs without `signal` support.** Use the ignore flag, and accept that the response still downloads.

> **Watch out!** Debouncing (waiting 300 ms after the last keystroke, which [Chapter 6](#react-custom-hooks) builds as `useDebounce`) reduces how many requests you send. It does **not** fix races. Two requests can still overlap after a debounce. You need cleanup either way.

### 7. Stale closures: the screen says "hi", the effect reads ""

**In plain English:** a function remembers the variables from when it was created. Keep an old function and it keeps reading old values.

**The everyday analogy:** a photo of your fridge, stuck on the fridge door. Plan the shopping from it and you'll buy milk you already have. Where the analogy breaks: sometimes the old photo is what you want; a cleanup *should* see the values its setup used.

[Chapter 3](#react-state) showed that every render is a **snapshot**: functions created during a render see that render's props and state forever. Effects are functions created during a render. So an effect that's never re-created keeps reading the snapshot it was born in.

Mihir added a keyboard shortcut to chat: **Ctrl+Enter sends the message from anywhere on the page.** He wanted to register the listener only once:

```tsx
const [draft, setDraft] = useState("");

useEffect(() => {
  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && event.ctrlKey) sendMessage(draft);
  }
  window.addEventListener("keydown", handleKeyDown);
  return () => window.removeEventListener("keydown", handleKeyDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);
```

Here's the trace:

```text
render 1  draft = ""    effect runs, installs listener L1
                        L1 sees draft = ""
render 2  draft = "h"   deps [] unchanged, effect skipped
                        L1 still installed, sees ""
render 3  draft = "hi"  effect skipped, L1 still sees ""
Kunal presses Ctrl+Enter
                        L1 runs, calls sendMessage("")
                        an empty message is sent
The input box on screen shows "hi".
The listener lives in render 1's world.
```

The screen is right, because the screen comes from the latest render. The listener is wrong, because it comes from the first render. That's a **stale closure**: a function holding on to values from an old snapshot.

The other classic is an interval:

```tsx
useEffect(() => {
  const id = setInterval(() => setSeconds(seconds + 1), 1_000); // seconds is always 0 here
  return () => clearInterval(id);
}, []);
```

The countdown goes from 0 to 1 and stops, because every tick computes `0 + 1`.

**Four fixes, from simplest to most specific:**

1. **Functional updates**, when you only need the previous state to compute the next: `setSeconds((s) => s + 1)`. React hands you the current value. No dependency needed.
2. **Correct dependencies.** Put `draft` in the array and remove the lint suppression. The listener is re-installed on each keystroke, which is cheap for a window listener. It's the right answer when re-synchronising is cheap.
3. **A ref holding the latest value.** Before React 19.2 this was the standard trick: keep the value in a ref, update the ref in an effect (never during render), and read `ref.current` inside the listener. [Chapter 4](#react-refs) covers refs; [Chapter 6](#react-custom-hooks) uses this pattern where Effect Events aren't allowed.
4. **`useEffectEvent`**, the modern answer when some code inside an effect must read the latest values without causing re-synchronisation.

> **Boundary check:** stale closures aren't a React invention; every JavaScript callback captures its scope. React just makes them visible, because each render creates fresh variables. Functional updates fix only the state you're setting; they can't help a callback read a prop.

**Edge cases and exceptions:**

- **After an `await`, you're still in the old render.** `await placeOrder(); if (draft) ...` reads the draft from the click, even 5 seconds later. Read the newest value from a ref.
- **Callbacks registered once with a library** (a ChartKit `on("hover", fn)`) go stale the same way. Route them through an Effect Event.

> **Mini-challenge:** Why does the stale-closure bug never appear in the *cleanup* of the chat effect, even though cleanup also reads `roomId` from an old render?

<details><summary>Answer</summary>

Because reading the old value is exactly what cleanup **should** do. The cleanup for room `general` must disconnect `general`, not whatever room is current now. A closure over an old snapshot is only "stale" when you wanted the latest value. In cleanup, you want the value that setup used, and the closure guarantees it.

</details>

### 8. `useEffectEvent`: separating "react to this" from "read this"

**In plain English:** some code inside an effect needs today's values but must not restart the effect when they change. `useEffectEvent` wraps that code so it reads fresh values and never counts as a dependency.

**The everyday analogy:** a radio transmitter stays tuned to one frequency (the room), while the presenter reads the latest running order (the sound setting) each time a caller comes on. Rewriting the running order doesn't retune the transmitter.

Look at the chat effect's message handler. When a message mentions Kunal, it should play a ping, but only if he hasn't turned sounds off:

```tsx
useEffect(() => {
  const connection = createChatConnection({ serverUrl, roomId });
  connection.onMessage((message) => {
    if (soundOn && message.mentions.includes(viewerHandle)) playMentionSound();
  });
  connection.connect();
  return () => connection.disconnect();
}, [serverUrl, roomId, soundOn, viewerHandle]); // the linter insists
```

The linter is right that the effect reads `soundOn`. But now toggling sound **reconnects to the chat server**. That's absurd: the connection should depend on the room, not on a sound setting.

The trouble is that this effect mixes two kinds of logic:

- **Reactive logic:** "connect to this room". When `roomId` changes, re-synchronise.
- **Non-reactive logic:** "when a message arrives, check the current sound setting". When `soundOn` changes, nothing should happen; we just want the latest value at the moment a message arrives.

`useEffectEvent`, stable since **React 19.2**, extracts the non-reactive part:

```tsx
import { useEffect, useEffectEvent } from "react";

const onMessage = useEffectEvent((message: ChatMessage) => {
  if (soundOn && message.mentions.includes(viewerHandle)) playMentionSound();
});

useEffect(() => {
  const connection = createChatConnection({ serverUrl, roomId });
  connection.onMessage((message) => onMessage(message));
  connection.connect();
  return () => connection.disconnect();
}, [serverUrl, roomId]); // onMessage is not a dependency
```

An **Effect Event** is a function that always sees the **latest** props and state when it's called, but isn't reactive, so it never belongs in a dependency array. A recent `eslint-plugin-react-hooks` understands this and won't ask you to list it.

The rules (from react.dev's `useEffectEvent` reference):

- **Only call it from inside effects**, including callbacks your effect sets up (socket handlers, timers, listeners). Calling it during render throws.
- **Don't pass it to other components or hooks.** Declare it right next to the effect that uses it.
- **Don't use it to hide real dependencies.** If the effect *should* re-run when a value changes, that value is reactive. `useEffectEvent` isn't a lint silencer.

> **Aha!** The question to ask about every value in an effect: "If this changes, should the external system re-synchronise?" `roomId` changes → yes, reconnect. `soundOn` changes → no, just use the new value next time. Yes means dependency; no means Effect Event.

Here's the split at work: muting leaves the connection alone, switching rooms doesn't.

```mermaid
sequenceDiagram
  participant K as Kunal
  participant R as React
  participant E as Chat effect
  participant S as Chat server
  participant EV as onMessage Effect Event
  K->>R: turns sound off
  R->>R: render and commit, serverUrl and roomId unchanged
  Note over E,S: no cleanup, no reconnect
  S->>E: a message mentioning Kunal
  E->>EV: onMessage with that message
  EV->>EV: reads the latest soundOn, now false, so no ping
  K->>R: switches room
  R->>E: cleanup, then setup with the new roomId
  E->>S: disconnect from the old room, connect to the new one
```

**A real-life worked example: one Drop, before and after.** During a Drop, Kunal mutes and unmutes four times and switches room twice (illustrative). With `soundOn` in the deps, that's six reconnects, six "Connecting to chat…" flashes and six gaps where messages can be missed. With the Effect Event, it's two: only the real room switches.

> **Boundary check:** `useEffectEvent` is for *non-reactive reads*, not for making an effect run less. If the external system should re-synchronise when a value changes, that value is a dependency. It needs React 19.2 or later; before that, the latest-value ref from section 7 does the job.

**Edge cases and exceptions:**

- **It reads the latest values, even when called from cleanup.** Logging "left room" from cleanup would see the *new* room. Pass reactive values in as arguments: `onLeave(roomId)`.
- **Timers and `await` are fine.** Calling it 10 seconds later reads the values at that moment, which is usually the point.

> **Mini-challenge:** Mihir logs `track("profile_view", { creatorId, cartSize })` in an effect with `[creatorId, cartSize]`. Adding a product to the cart logs another view. Fix it with `useEffectEvent`: which value is passed as an argument?

<details><summary>Answer</summary>

`const onView = useEffectEvent((id: string) => track("profile_view", { creatorId: id, cartSize }));` and `useEffect(() => { onView(creatorId); }, [creatorId]);`. A new profile is a new view, so `creatorId` stays reactive and is passed in, guaranteeing the event logs the ID this run was for. `cartSize` is only read.

</details>

> **Watch out!** Effect Events are for code that runs **from an effect**. A debounced function you call from an `onChange` handler is not that. For those, keep the latest-callback ref pattern, which [Chapter 6](#react-custom-hooks) builds into `useDebouncedCallback`.

### 9. Strict Mode's double run is a feature

**In plain English:** in development only, React starts, stops and restarts each effect once on mount, to flush out forgotten cleanups.

**The everyday analogy:** a fire drill. A building that empties cleanly in a drill will empty cleanly in a fire. Where the analogy breaks: drills are rare; Strict Mode drills every mount in development, so read the double run as information, not noise.

In development, `<StrictMode>` deliberately does extra work to surface bugs. For components that mount, React:

1. calls the component function **twice** and throws one result away (impure render code shows up as inconsistent output);
2. runs every effect's **setup → cleanup → setup** before carrying on.

It never does this in production builds.

Why the extra cycle? Because a correct effect can survive being stopped and started at any time. Users navigate away and back. Fast Refresh remounts components while you edit. And `<Activity mode="hidden">` (React 19.2, covered in [Chapter 11](#react-performance)) keeps a hidden component's state but **cleans up its effects**, then sets them up again when it becomes visible. Strict Mode is a free rehearsal for all of that. If setup → cleanup → setup breaks something, your cleanup is incomplete, and production would break eventually too.

So what about Mihir's "double" `profile_view`?

- **In production** it fires once. Nothing was ever double-counted.
- **In development**, either ignore it or skip sending analytics in dev builds. react.dev recommends leaving such code alone.
- **Don't add a `hasLogged` ref guard.** A ref guard doesn't fix a missing cleanup; it hides it. It also breaks the moment a component is legitimately shown again (by `<Activity>`, or by navigation that reuses the component).

**A real-life worked example: the same page, two builds.** When Tejas opens Anushka's profile:

| Signal | Development with Strict Mode | Production |
|---|---|---|
| Stats request on mount | 2, the first marked cancelled | 1 |
| Chat socket | connect, disconnect, connect | connect |
| `profile_view` in the console | 2 | 1 |

> **Boundary check:** Strict Mode rehearses one thing: stop-and-start on mount. It doesn't simulate slow networks, races or re-synchronisation with new values. Passing it proves your cleanup mirrors your setup, not that the effect is correct.

**Edge cases and exceptions:**

- **Setups that cost money or start server jobs** run twice in development. Move them to the handler the user triggers, or make the server deduplicate by key.
- **Two connects and no disconnect in the console** means the cleanup is missing, not that Strict Mode is weird. Production would leak one connection per room switch.

If you see two requests in the Network panel in development, and the first one is marked as cancelled, **celebrate**: your `AbortController` cleanup works.

> **Watch out!** One legitimate "run once" case exists: true application start-up (reading a config, initialising an SDK). That doesn't belong in a component effect at all. Do it at module level in your entry file, or behind a module-level `let didInit = false` flag. Not in a ref.

### 10. `useLayoutEffect` and `useInsertionEffect`, briefly

**In plain English:** same shape as `useEffect`, earlier moment: before the screen is painted.

**The everyday analogy:** a theatre. `useLayoutEffect` is the stagehand moving a prop while the curtain is still down; `useEffect` is the usher handing out programmes after it rises. Where the analogy breaks: the curtain waits for the stagehand, so a slow layout effect holds up the whole audience.

React has two more effect hooks with the same shape and different timing:

```mermaid
flowchart LR
  R["Render<br/>pure, no DOM"] --> C["Commit<br/>DOM updated, refs attached"]
  C --> L["useLayoutEffect<br/>measure before paint"]
  L --> P["Browser paints"]
  P --> E["useEffect<br/>sync with the outside world"]
  I["useInsertionEffect<br/>inject style tags"] -.->|"runs during commit, before layout effects"| C
```

- **`useLayoutEffect`** runs synchronously after the DOM is updated and **before the browser paints**. Use it when you must measure layout and adjust before the user sees anything: positioning a tooltip, or the comment panel measuring its height in [Chapter 4](#react-refs). It blocks painting, so keep it short. It doesn't run on the server.
- **`useInsertionEffect`** exists for CSS-in-JS **library authors**, to insert `<style>` tags before any layout effect reads layout. It can't update state, and refs aren't attached yet when it runs. If you're not writing a styling library, you don't need it.

**A real-life worked example: the follower-count tooltip.** Its position depends on the count's measured width. With `useEffect`, the browser paints the tooltip at its default spot, then the effect measures and moves it: a one-frame jump. With `useLayoutEffect`, React measures before the first paint and the jump disappears, at the cost of a slightly later paint.

> **Boundary check:** a layout effect blocks painting while it runs, so a 50 ms layout effect is 50 ms of frozen screen. Setting state inside it forces a synchronous re-render before paint: fine once, expensive in a loop.

**Edge cases and exceptions:**

- **Server rendering.** Layout effects don't run on the server, so the HTML shows the unmeasured position until hydration. Render a sensible default, or the tooltip only on the client.

Default to `useEffect`. Reach for `useLayoutEffect` only when you see a visible flicker that measurement-before-paint would fix.

### 11. Subscribing to external stores: `useSyncExternalStore`

**In plain English:** when data lives outside React and changes on its own, this hook lets every component read the same value and re-render when it changes.

**The everyday analogy:** a departure board at a station. Everyone reads the same board and sees a platform change together. Copying it into your notebook (state set by an effect) means your notes can be out of date, and two passengers can disagree.

Some "outside systems" are really **data sources** your UI reads: `navigator.onLine`, a media query, `localStorage`, a store from a library. The tempting way:

```tsx
const [isOnline, setIsOnline] = useState(true);
useEffect(() => {
  const update = () => setIsOnline(navigator.onLine);
  update();
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => { /* remove both */ };
}, []);
```

It works, mostly. But it shows a wrong value for one render, and during concurrent rendering ([Chapter 11](#react-performance)) different components could read the store at different moments and show inconsistent values, a glitch called **tearing**.

`useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)` is built for exactly this:

- **`subscribe(callback)`** starts listening and returns an unsubscribe function. Define it outside the component (or memoise it), or React resubscribes on every render.
- **`getSnapshot()`** returns the current value. It must return the **same value** if nothing changed. Returning a new object every call (`return { online: navigator.onLine }`) makes React think the store changed constantly; React detects this and errors. Return primitives or cached objects.
- **`getServerSnapshot()`** returns the value to use during server rendering and hydration, so the server HTML and the first client render match.

**A real-life worked example: the banner and the Send button.** Both read connectivity. Kunal's train enters a tunnel during a slow transition render. With the effect version, the banner could show "online" while the button acts "offline". With `useSyncExternalStore`, React re-checks the snapshot before committing, sees it changed, and re-renders synchronously, so both agree.

> **Boundary check:** react.dev notes that if the store changes during a non-blocking transition, React falls back to a blocking update. A store that changes 60 times a second re-renders its readers 60 times a second, so throttle fast data such as viewer counts at the source.

**Edge cases and exceptions:**

- **No `getServerSnapshot` when server rendering** throws. Give one that matches the client's first render.
- **`localStorage`'s `storage` event fires only in *other* tabs.** A `useLocalStorage` hook must notify its own tab when it writes ([Chapter 6](#react-custom-hooks)).

The production code below includes `useOnlineStatus`, and [Chapter 6](#react-custom-hooks) builds `useLocalStorage` and `useMediaQuery` the same way.

### 12. You might not need an effect

This is the most important section in the chapter. On the Friday afternoon, you and Tejas grep the codebase: **212 `useEffect` calls**. You go through them one by one and ask, "What external system does this synchronise with?" For **118** of them, the honest answer is "none". They were moving data from one piece of React state to another, which React already does for free by re-rendering.

**In plain English:** you need an effect only when React must talk to something outside itself. Moving data between pieces of React state, or reacting to a click, needs no effect.

**The everyday analogy:** a recipe step that says "every five minutes, copy the oven temperature onto this card". You don't need the card; look at the oven.

**A real-life worked example: sorting the 118** (split illustrative):

| What the effect really did | Count | Where it went |
|---|---|---|
| Copied derived data into state | 46 | Computed during render (a, b) |
| Ran logic caused by a click or submit | 29 | Event handlers (e) |
| Reset or adjusted state on a prop change | 17 | `key`, or store an ID (c, d) |
| Told a parent, or pushed data up | 14 | Same handler, or lift state (g, h) |
| Copied a browser store into state | 8 | `useSyncExternalStore` (k) |
| Chained into another effect | 4 | One handler or reducer (f) |

The other 94 talk to real systems (sockets, fetches, observers) and stay, with their cleanups checked.

> **Boundary check:** "compute during render" assumes the computation is pure: `Date.now()` or `Math.random()` in render gives different answers on server and client. And fetching in an effect isn't wrong, just laborious; it moves to TanStack Query for caching.

**Edge cases and exceptions:**

- **A `key` resets the DOM too.** Focus, scroll position and uncontrolled inputs inside are lost. Use it only when you want everything fresh.
- **Adjusting state during render must be guarded** by a comparison with the previous value, or React stops with "Too many re-renders".

> **Mini-challenge:** which case is each, and where does the code go?
>
> 1. `useEffect(() => { setTotal(items.reduce((sum, i) => sum + i.price * i.qty, 0)); }, [items]);`
> 2. `useEffect(() => { if (submitted) createDrop(form); }, [submitted]);`

<details><summary>Answer</summary>

1 is derived data (case a): compute `total` during render. 2 is event logic (case e): call `createDrop(form)` in the submit handler. As an effect, it fires again if the component remounts with `submitted` still true, creating a second Drop.

</details>

Here are the cases, in the order you'll meet them.

#### a. Data you can calculate from props or state

```tsx
// Before: two renders, and state that can drift out of sync
const [visible, setVisible] = useState<Product[]>([]);
useEffect(() => {
  setVisible(products.filter((p) => p.category === category));
}, [products, category]);

// After: one render, always correct
const visible = products.filter((p) => p.category === category);
```

The "before" renders with stale `visible`, commits it to the screen, runs the effect, then renders again. The "after" is one line and can never be wrong. **If you can compute it from what you have, compute it during render.**

#### b. Expensive calculations

If the filter really is slow (measure first, as Tejas would say), wrap it in `useMemo(() => ..., [products, category])`. With the React Compiler on, it does this memoisation for you ([Chapter 11](#react-performance)). Either way, not an effect.

#### c. Resetting all state when an identity changes

When Kunal moves from one video to another, the comment draft should clear. Don't watch `videoId` in an effect and reset state by hand. Give the component a **key**: `<CommentComposer key={videoId} videoId={videoId} />`. A new key means React treats it as a different component, so all its state (and its children's state) starts fresh. [Chapter 3](#react-state) introduced this; refactor 2 below applies it.

#### d. Adjusting some state when a prop changes

Usually the answer is **store less**. Instead of storing the selected variant **object** and patching it when the product changes, store its **ID** and derive the object during render. Refactor 3 below shows this. In the rare case you truly need to adjust state based on a previous prop, you can do it during render by keeping the previous value in state and comparing (react.dev shows the pattern). It's still better than an effect, which would render the wrong thing first.

#### e. Logic caused by a specific event

"After the order is placed, show a toast and log `purchase_completed`." That logic is caused by the **Buy click**, not by the component displaying an order. Put it in the handler, right after the `await`. In an effect, it re-fires whenever the component remounts with an order already in state. Refactor 4 below.

#### f. Chains of effects

Effect A sets state that triggers effect B, which sets state that triggers effect C. Each link is a separate render and commit, and the logic is spread across the file. Compute the whole next state in the event handler (or in a reducer) in one go.

#### g. Notifying a parent about a change

```tsx
// Before
useEffect(() => { onFollowChange(isFollowing); }, [isFollowing, onFollowChange]);
```

This fires on mount (the parent hears about a follow that never happened) and whenever the parent passes a new inline `onFollowChange`. Call `onFollowChange` **in the same handler that changes the state**, or lift the state into the parent and make the child controlled. Refactor 5 below.

#### h. Passing data up to a parent

A child fetches data and pushes it to the parent through an effect. Data in React flows down. Let the parent fetch and pass it down.

#### i. Initialising the application

Covered in section 9: module level, not a component effect.

#### j. Fetching data

Fetching in an effect is legal and, with cleanup, correct. But it's the hard way:

- effects don't run on the server, so the first HTML is empty;
- parent and child effects fetch in **waterfalls**;
- there's no cache, so Back refetches everything;
- there's no deduplication, retrying or background refresh;
- you write the race handling yourself, every time.

Prefer, in order: your **framework's data loading** (route loaders, Server Components in [Chapter 12](#react-server-components)), a **client cache** such as TanStack Query ([Chapter 8](#react-server-state)), or `use()` with a promise that's created outside render and cached. If you do fetch in an effect, always clean up.

#### k. Subscribing to an external store

Use `useSyncExternalStore` (section 11), not an effect that copies the store into state.

#### Where analytics events belong

The "fires twice" panic taught PulseStream a simple placement rule:

| Event | Where it goes | Why |
|---|---|---|
| `profile_view` | One effect keyed on the profile ID, or the router's page-view hook | It's caused by the page being shown |
| `buy_clicked` | The click handler | It's caused by a click |
| `purchase_completed` | The handler, after the order succeeds; ideally also server-side | It's caused by a successful action, and the server knows for sure |
| `video_impression` | An IntersectionObserver hook ([Chapter 6](#react-custom-hooks)) | It's caused by the video becoming visible |

#### The decision flowchart

```mermaid
flowchart TB
  Q1["Something should happen"] --> Q2{"Caused by a specific<br/>user interaction?"}
  Q2 -->|"yes"| H["Event handler"]
  Q2 -->|"no"| Q3{"Can it be calculated from<br/>props or state?"}
  Q3 -->|"yes"| D["Calculate during render<br/>useMemo if slow"]
  Q3 -->|"no"| Q4{"Resetting state when<br/>an identity changes?"}
  Q4 -->|"yes"| K["Put a key on the component"]
  Q4 -->|"no"| Q5{"Reading an external store?"}
  Q5 -->|"yes"| S["useSyncExternalStore"]
  Q5 -->|"no"| Q6{"Fetching data?"}
  Q6 -->|"yes"| F["Framework loader, RSC<br/>or TanStack Query"]
  Q6 -->|"no"| Q7{"Syncing an outside system<br/>while the component shows?"}
  Q7 -->|"yes"| E["useEffect with cleanup"]
  Q7 -->|"no"| N["You don't need an effect"]
```

## Trade-offs and anti-patterns

### The effect-family hooks compared

| Tool | Why it exists | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `useEffect` | Synchronise with outside systems after commit | Sockets, timers, browser APIs, widgets, analytics page views | Derived data, event logic, resetting state, notifying parents | Doesn't block paint; one place for setup and cleanup | Easy to misuse; deps and closures need care |
| `useLayoutEffect` | Read layout and adjust before paint | Measuring, positioning tooltips, avoiding visible flicker | Anything that doesn't need layout before paint | No flicker | Blocks painting; doesn't run on the server |
| `useInsertionEffect` | Insert styles before layout is read | CSS-in-JS library internals | Application code | Correct style ordering | Can't set state; no refs yet |
| `useEffectEvent` | Read latest values inside effects without re-syncing | Socket and timer callbacks that read settings or props | Calling from handlers or render; hiding real deps | Fewer reconnects; honest dependency lists | Only callable from effects; needs React 19.2 |
| `useSyncExternalStore` | Read external mutable data without tearing | Browser APIs, storage, third-party stores | React state you own | Consistent under concurrency; SSR snapshot | Snapshot must be stable; subscribe must be stable |
| Fetch in `useEffect` | It's the primitive everything else is built on | Small apps, one-off widgets, learning | Most production data loading | No dependencies | Races, waterfalls, no cache; empty SSR |

### Common mistakes

1. **Lifecycle thinking.** "Run on mount" with `[]` and a suppressed lint rule. Ask what the effect syncs with instead.
2. **Suppressing `exhaustive-deps`.** It's the number-one source of stale closures. Fix the code, not the warning.
3. **Objects, arrays or functions created in render, used as dependencies.** The effect re-runs every render; with a `setState` inside, it loops.
4. **No cleanup** for listeners, timers, sockets, observers or fetches.
5. **Ignoring races.** Any effect that fetches by a changing key needs an ignore flag or `AbortController`.
6. **Treating an `AbortError` as a failure** and showing "Something went wrong" while the user is just typing.
7. **Mirroring props into state with an effect** instead of computing during render.
8. **Ref guards against Strict Mode** (`if (ran.current) return`). They hide missing cleanups.
9. **`setState` in an effect with no dependency array.** Instant loop. React's dev warning ("Maximum update depth exceeded") catches synchronous loops, but an async loop through the network, like Mihir's, slips past it, because each update arrives later in a fresh task.
10. **`async` effect functions.** `useEffect(async () => ...)` returns a promise, not a cleanup. Define an async function inside and call it, or use `.then`.
11. **Using `useLayoutEffect` "to be safe".** It blocks paint. Use it only for measurement.

### Legacy vs modern

| Class component | Modern equivalent |
|---|---|
| `componentDidMount` + `componentDidUpdate` + `componentWillUnmount` for one subscription | One `useEffect` with setup, cleanup and deps |
| Comparing `prevProps.roomId !== this.props.roomId` by hand | The dependency array (and the linter checks it) |
| `getDerivedStateFromProps` | Calculate during render; `key` to reset; store IDs not objects |
| `this.state` read in a callback (always latest, so no stale closures, but racy) | Snapshots plus functional updates, Effect Events or refs |
| Subscriptions in `componentDidMount` with tearing risk | `useSyncExternalStore` |
| `shouldComponentUpdate` to stop effect-like work | Not needed: effects are skipped when deps are unchanged |

> **Legacy vs modern:** Classes read `this.props` and `this.state`, which always point at the *latest* values. That avoided stale closures, but it caused the opposite bug: an async callback reading props that had changed underneath it (the "follow the wrong user" bug from Dan Abramov's post "How Are Function Components Different from Classes?"). Function components chose snapshots, and gave us explicit tools for when we really want the latest value.

### Other frameworks

| Framework | Effect primitive | How dependencies are found |
|---|---|---|
| React | `useEffect` | Declared explicitly in an array; checked by lint and (for memoisation) the compiler |
| Vue 3 | `watchEffect`, `watch` | Tracked automatically from reactive reads |
| Svelte 5 | `$effect` | Tracked automatically from runes read during the effect |
| Solid | `createEffect` | Tracked automatically from signals read |
| Angular | `effect()` with signals | Tracked automatically from signals read (the Angular track covers it) |

Signal-based frameworks track dependencies automatically, so you can't "forget" one. The trade-off is that a dependency can be picked up by accident, and each needs an escape hatch (`untracked`, `untrack`) for reads that shouldn't subscribe: the same problem `useEffectEvent` solves in React. React chose explicit lists and tooling that checks them.

### How to choose

> **Rule:** Before writing `useEffect`, name the external system. If you can't, you don't need an effect: calculate during render, use a key, or move the code to an event handler. If you can, write setup and cleanup as a pair, list every reactive value, move objects inside, split non-reactive reads into an Effect Event, and prefer a library (TanStack Query, `useSyncExternalStore`) when one already solves your case.

## The production code

All files are TypeScript in strict mode for a Vite + React 19.3 SPA. Components are named-export function components with typed props and parameter defaults. There's no `React.FC`: it adds nothing that typed props don't already give you, and it used to add an implicit `children` prop ([Chapter 2](#react-components) has the full story).

### Fix 1: search without races

**src/features/search/search-api.ts**

```ts
export type VideoHit = {
  id: string;
  title: string;
  thumbnailUrl: string;
  views: number;
};

type SearchResponse = { query: string; hits: VideoHit[] };

const API_URL = import.meta.env.VITE_API_URL;

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, url: string) {
    super(`HTTP ${status} from ${url}`);
    this.name = "HttpError";
    this.status = status;
  }
}

export async function searchCreatorVideos(
  creatorId: string,
  query: string,
  signal: AbortSignal,
): Promise<VideoHit[]> {
  const url =
    `${API_URL}/creators/${encodeURIComponent(creatorId)}/videos/search` +
    `?q=${encodeURIComponent(query)}`;

  const response = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!response.ok) throw new HttpError(response.status, url);

  // Trust boundary: Chapter 10 validates responses like this with a Zod schema.
  const body = (await response.json()) as SearchResponse;
  return body.hits;
}
```

**src/features/search/CreatorVideoSearch.tsx**

```tsx
import { useEffect, useId, useState } from "react";
import { searchCreatorVideos, type VideoHit } from "./search-api";

// Every result remembers which query produced it, so the UI can tell
// "results for what you typed" from "results for an older query".
type SearchResult =
  | { status: "success"; query: string; hits: VideoHit[] }
  | { status: "error"; query: string; message: string };

type CreatorVideoSearchProps = {
  creatorId: string;
  minLength?: number;
};

export function CreatorVideoSearch({ creatorId, minLength = 2 }: CreatorVideoSearchProps) {
  const headingId = useId();
  const [text, setText] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);

  const query = text.trim();
  const isSearchable = query.length >= minLength;

  useEffect(() => {
    if (!isSearchable) return;

    const controller = new AbortController();

    searchCreatorVideos(creatorId, query, controller.signal).then(
      (hits) => {
        if (controller.signal.aborted) return; // a newer query already took over
        setResult({ status: "success", query, hits });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return; // cancelled on purpose: not an error
        setResult({
          status: "error",
          query,
          message: error instanceof Error ? error.message : "Search failed",
        });
      },
    );

    // Runs before the next query's setup and on unmount: the old request is cancelled.
    return () => controller.abort();
  }, [creatorId, query, isSearchable]);

  // Derived during render: no "loading" state to keep in sync.
  const current = result !== null && result.query === query ? result : null;
  const isLoading = isSearchable && current === null;
  const lastGoodHits = result?.status === "success" ? result.hits : [];
  const hits = !isSearchable ? [] : current?.status === "success" ? current.hits : lastGoodHits;

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>Search this creator's videos</h2>
      <input
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Try: red sneakers"
        aria-describedby={`${headingId}-status`}
      />
      <p id={`${headingId}-status`} role="status">
        {!isSearchable
          ? `Type at least ${minLength} characters`
          : isLoading
            ? "Searching…"
            : `${hits.length} videos`}
      </p>

      {current?.status === "error" ? (
        <p role="alert">We couldn't search right now. Please try again.</p>
      ) : (
        <ul aria-busy={isLoading} style={{ opacity: isLoading ? 0.6 : 1 }}>
          {hits.map((hit) => (
            <li key={hit.id}>
              <img src={hit.thumbnailUrl} alt="" width={160} height={90} />
              <span>{hit.title}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
```

The profile page renders `<CreatorVideoSearch key={creatorId} creatorId={creatorId} />`, so moving to another creator starts with an empty box. Every keystroke still sends a request (the previous one is cancelled); [Chapter 6](#react-custom-hooks) adds `useDebounce`, and [Chapter 8](#react-server-state) moves the whole thing to TanStack Query with caching.

> **Aha!** There's no `isLoading` state and no `setIsLoading(true)` at the top of the effect. Loading is **derived**: "the latest result isn't for the current query". That removes a synchronous `setState` in the effect (which the compiler-powered lint rules flag) and a whole class of "spinner stuck on" bugs.

The search box's states, all derived from `text` and `result` rather than stored:

```mermaid
stateDiagram-v2
  state "Too short · type at least 2 characters" as TooShort
  state "Searching · last good hits, dimmed" as Searching
  state "Results · hits for this query" as Results
  state "Failed · an alert for this query" as Failed
  [*] --> TooShort
  TooShort --> Searching: the query reaches minLength
  Searching --> Results: success for the current query
  Searching --> Failed: error for the current query
  Results --> Searching: text changes, the old request is aborted
  Failed --> Searching: text changes
  Searching --> TooShort: text cleared, the request is aborted
  Results --> TooShort: text cleared
  Failed --> TooShort: text cleared
```

### Fix 2: chat that connects once per room

**src/features/chat/chat-connection.ts**

```ts
export type ChatMessage = {
  id: string;
  author: string;
  text: string;
  mentions: string[];
  sentAt: string;
};

export type ConnectionStatus = "connecting" | "open" | "closed";

export type ChatConnection = {
  connect: () => void;
  disconnect: () => void;
  send: (text: string) => void;
  onMessage: (listener: (message: ChatMessage) => void) => void;
  onStatus: (listener: (status: ConnectionStatus) => void) => void;
};

type ConnectionOptions = { serverUrl: string; roomId: string };

export function createChatConnection({ serverUrl, roomId }: ConnectionOptions): ChatConnection {
  let socket: WebSocket | null = null;
  const messageListeners: Array<(message: ChatMessage) => void> = [];
  const statusListeners: Array<(status: ConnectionStatus) => void> = [];
  const emitStatus = (status: ConnectionStatus) => statusListeners.forEach((l) => l(status));

  return {
    connect() {
      emitStatus("connecting");
      socket = new WebSocket(`${serverUrl}/rooms/${encodeURIComponent(roomId)}`);
      socket.addEventListener("open", () => emitStatus("open"));
      socket.addEventListener("close", () => emitStatus("closed"));
      socket.addEventListener("message", (event) => {
        const message = JSON.parse(String(event.data)) as ChatMessage;
        messageListeners.forEach((listener) => listener(message));
      });
    },
    disconnect() {
      // Detach listeners first: a deliberate close must not report "closed"
      // into the next connection's UI (Strict Mode's re-run, a room switch).
      messageListeners.length = 0;
      statusListeners.length = 0;
      socket?.close(1000, "client left the room");
      socket = null;
    },
    send(text) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ text }));
    },
    onMessage(listener) {
      messageListeners.push(listener);
    },
    onStatus(listener) {
      statusListeners.push(listener);
    },
  };
}
```

Production adds reconnection with exponential backoff and jitter ([retries and rate limits](#sd-resilience)), and the server side of chat is in the [chat case study](#sd-case-chat).

> **Watch out!** A closed socket fires its `close` event later, in a new task. Without the two lines that empty the listener arrays, the *first* socket's late `close` from Strict Mode's re-run could mark the *second* connection "Chat disconnected" and disable Send. Cleanup must silence the old connection, not just close it.

**src/features/chat/LiveChatPanel.tsx**

```tsx
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  createChatConnection,
  type ChatConnection,
  type ChatMessage,
  type ConnectionStatus,
} from "./chat-connection";
import { playMentionSound } from "./sounds";

const CHAT_URL = import.meta.env.VITE_CHAT_URL; // module constant: never a dependency
const MAX_MESSAGES = 200;

const statusLabel: Record<ConnectionStatus, string> = {
  connecting: "Connecting to chat…",
  open: "Live",
  closed: "Chat disconnected",
};

type LiveChatPanelProps = {
  roomId: string;
  viewerHandle: string;
  soundOn: boolean;
};

// The parent renders <LiveChatPanel key={roomId} … />, so switching rooms
// starts with empty messages and a fresh "connecting" status.
export function LiveChatPanel({ roomId, viewerHandle, soundOn }: LiveChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [draft, setDraft] = useState("");
  const connectionRef = useRef<ChatConnection | null>(null);

  // Non-reactive: reads the latest soundOn and viewerHandle, never reconnects.
  const onMessage = useEffectEvent((message: ChatMessage) => {
    setMessages((previous) => [...previous.slice(-(MAX_MESSAGES - 1)), message]);
    if (soundOn && message.mentions.includes(viewerHandle)) playMentionSound();
  });

  // Reactive: one connection per room. Typing, muting or a new handle don't touch it.
  useEffect(() => {
    const connection = createChatConnection({ serverUrl: CHAT_URL, roomId });
    connection.onMessage((message) => onMessage(message));
    connection.onStatus(setStatus);
    connection.connect();
    connectionRef.current = connection;

    return () => {
      connection.disconnect();
      connectionRef.current = null;
    };
  }, [roomId]);

  function send() {
    const text = draft.trim();
    if (text === "" || connectionRef.current === null) return;
    connectionRef.current.send(text);
    setDraft("");
  }

  return (
    <aside aria-label="Live chat">
      <p role="status">{statusLabel[status]}</p>
      <ol role="log">
        {messages.map((message) => (
          <li key={message.id}>
            <strong>{message.author}</strong> {message.text}
          </li>
        ))}
      </ol>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="Message"
          maxLength={300}
        />
        <button type="submit" disabled={status !== "open"}>
          Send
        </button>
      </form>
    </aside>
  );
}
```

Notice what's in the dependency array: `roomId`. Nothing else. `setStatus` is stable, `CHAT_URL` is a module constant, `connectionRef` is a ref, and `onMessage` is an Effect Event. The appended message uses a functional update, so it never reads a stale `messages` array (war story 1 below is what happens otherwise).

### Fix 3: the 40,000-requests-a-second loop

**Before**, the bug in `src/features/creator/CreatorStatsStrip.tsx`:

```tsx
export function CreatorStatsStrip({ creatorId }: { creatorId: string }) {
  const [stats, setStats] = useState<CreatorStats | null>(null);
  const filters = { creatorId, range: "7d" }; // a new object on every render

  useEffect(() => {
    fetchCreatorStats(filters).then(setStats); // new stats object -> re-render
  }, [filters]); // -> new filters -> effect runs again -> fetch -> forever

  return <StatsView stats={stats} />;
}
```

```mermaid
flowchart LR
  R["Render<br/>new filters object"] --> C["Commit"]
  C --> E["Effect runs<br/>filters changed"]
  E --> F["fetch stats<br/>about 50 ms"]
  F --> S["setStats<br/>new object"]
  S --> R
```

Each loop takes one API round trip, about 50 ms, so each tab sends about 20 requests a second. Two thousand open profiles make 40,000. The lint rule had warned that `filters` "makes the dependencies of useEffect change on every render". It was warning number 87 of 140, and nobody read it.

**After:**

**src/lib/request-budget.ts**

```ts
// Development-only tripwire: shout when one URL is requested too often.
const WINDOW_MS = 1_000;
const LIMIT = 10;
const recentByUrl = new Map<string, number[]>();

export function checkRequestBudget(url: string): void {
  if (!import.meta.env.DEV) return;

  const now = performance.now();
  const recent = (recentByUrl.get(url) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  recentByUrl.set(url, recent);

  if (recent.length > LIMIT) {
    console.error(
      `[request-budget] ${url} was requested ${recent.length} times in 1s. ` +
        "Is an effect depending on an object or function created during render?",
    );
  }
}
```

**src/features/creator/stats-api.ts**

```ts
import { checkRequestBudget } from "../../lib/request-budget";
import { HttpError } from "../search/search-api";

export type StatsRange = "24h" | "7d" | "28d";

export type CreatorStats = {
  followers: number;
  views: number;
  range: StatsRange;
  updatedAt: string;
};

const API_URL = import.meta.env.VITE_API_URL;

export async function fetchCreatorStats(
  filters: { creatorId: string; range: StatsRange },
  signal: AbortSignal,
): Promise<CreatorStats> {
  const url = `${API_URL}/creators/${encodeURIComponent(filters.creatorId)}/stats?range=${filters.range}`;
  checkRequestBudget(url);

  const response = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!response.ok) throw new HttpError(response.status, url);
  return (await response.json()) as CreatorStats;
}
```

**src/features/creator/CreatorStatsStrip.tsx**

```tsx
import { useEffect, useState } from "react";
import { fetchCreatorStats, type CreatorStats, type StatsRange } from "./stats-api";

type StatsResult =
  | { status: "success"; key: string; stats: CreatorStats }
  | { status: "error"; key: string };

type CreatorStatsStripProps = {
  creatorId: string;
  range?: StatsRange;
};

const compact = new Intl.NumberFormat("en", { notation: "compact" });

export function CreatorStatsStrip({ creatorId, range = "7d" }: CreatorStatsStripProps) {
  const [result, setResult] = useState<StatsResult | null>(null);
  const key = `${creatorId}:${range}`;

  useEffect(() => {
    const controller = new AbortController();
    const filters = { creatorId, range }; // built INSIDE: deps are two strings
    const requestKey = `${creatorId}:${range}`;

    fetchCreatorStats(filters, controller.signal).then(
      (stats) => {
        if (!controller.signal.aborted) setResult({ status: "success", key: requestKey, stats });
      },
      () => {
        if (!controller.signal.aborted) setResult({ status: "error", key: requestKey });
      },
    );

    return () => controller.abort();
  }, [creatorId, range]); // strings: equal values never re-run the effect

  const current = result?.key === key ? result : null;

  if (current === null) return <p aria-busy="true">Loading stats…</p>;
  if (current.status === "error") return <p>Stats are unavailable right now.</p>;

  return (
    <dl>
      <dt>Followers</dt>
      <dd>{compact.format(current.stats.followers)}</dd>
      <dt>Views ({current.stats.range})</dt>
      <dd>{compact.format(current.stats.views)}</dd>
    </dl>
  );
}
```

Sid's side of the fix shipped the same night: a per-client token-bucket limit on the stats endpoint and a `Cache-Control: max-age=30` header, because follower counts don't need to be fresher than that.

> **Boundary check:** the request-budget tripwire runs in development, per tab. It catches one tab's 20 requests a second, but it can never see 2,000 tabs each sending 20 (2,000 × 20 = 40,000 a second). Only the server-side limit protects against the fleet.

### Fix 4: reading a browser store with `useSyncExternalStore`

**src/hooks/useOnlineStatus.ts**

```ts
import { useSyncExternalStore } from "react";

// Defined at module level: the same function every render, so React subscribes once.
function subscribe(onStoreChange: () => void): () => void {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

// A boolean is a primitive, so an unchanged value is always "the same snapshot".
const getSnapshot = (): boolean => navigator.onLine;

// Assume online while rendering on the server and during hydration.
const getServerSnapshot = (): boolean => true;

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
```

**src/components/OfflineBanner.tsx**

```tsx
import { useOnlineStatus } from "../hooks/useOnlineStatus";

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div role="status" className="offline-banner">
      You're offline. Chat and likes will resume when you reconnect.
    </div>
  );
}
```

What happens when Kunal's phone drops its connection:

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as React
  participant O as OfflineBanner
  R->>B: getSnapshot reads navigator.onLine, true
  R->>O: render, online, so nothing shows
  R->>B: after commit, subscribe once to online and offline
  B->>R: the offline event calls onStoreChange
  R->>B: getSnapshot again, now false
  R->>R: false differs from true, so re-render the readers
  R->>O: render the offline banner
  Note over R,O: every component reading the store sees the same value in the same render
```

> **Watch out!** `navigator.onLine === true` only means the device has *a* network connection, not that PulseStream is reachable (MDN says so explicitly). Use it for a hint banner, and let failed requests tell you the truth.

### Five refactors that delete effects

#### Refactor 1: derived data

**src/features/drops/DropProductGrid.tsx**

```tsx
// BEFORE: state that mirrors props, updated one render late
// const [visible, setVisible] = useState<Product[]>([]);
// useEffect(() => {
//   setVisible(products.filter((p) => matchesFilter(p, filter)).sort(byAvailability));
// }, [products, filter]);

import type { Product, ProductFilter } from "./types";
import { ProductCard } from "./ProductCard";

type DropProductGridProps = {
  products: readonly Product[];
  filter: ProductFilter;
};

function matchesFilter(product: Product, filter: ProductFilter): boolean {
  if (filter.size !== "all" && !product.sizes.includes(filter.size)) return false;
  if (filter.inStockOnly && product.stock === 0) return false;
  return true;
}

function byAvailability(a: Product, b: Product): number {
  return Number(a.stock === 0) - Number(b.stock === 0); // sold-out items last
}

// AFTER: computed during render. One render, never stale.
export function DropProductGrid({ products, filter }: DropProductGridProps) {
  const visible = products.filter((p) => matchesFilter(p, filter)).sort(byAvailability);

  return (
    <ul className="grid">
      {visible.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
```

(`filter` returns a new array, so sorting it doesn't mutate the `products` prop.)

#### Refactor 2: reset state with a key

**src/features/video/VideoPage.tsx**

```tsx
// BEFORE, inside CommentComposer:
// const [draft, setDraft] = useState("");
// useEffect(() => { setDraft(""); }, [videoId]);
// Bug: one render shows the old draft under the new video, and any child
// state (an open emoji picker, a mention dropdown) isn't reset at all.

import { CommentComposer } from "./CommentComposer";
import { VideoPlayer } from "./VideoPlayer";

type VideoPageProps = { videoId: string };

// AFTER: a new key is a new component instance, with all state fresh.
export function VideoPage({ videoId }: VideoPageProps) {
  return (
    <main>
      <VideoPlayer videoId={videoId} />
      <CommentComposer key={videoId} videoId={videoId} />
    </main>
  );
}
```

#### Refactor 3: store an ID, derive the object

**src/features/drops/VariantPicker.tsx**

```tsx
// BEFORE: the selected variant OBJECT was stored, then "fixed" by an effect
// const [selected, setSelected] = useState<Variant | null>(null);
// useEffect(() => { setSelected(null); }, [product.variants]);
// Bug: every stock refresh (new variants array) wiped Kunal's selection.

import { useState } from "react";
import type { Product } from "./types";

type VariantPickerProps = {
  product: Product;
  onAddToCart: (variantId: string) => void;
};

export function VariantPicker({ product, onAddToCart }: VariantPickerProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // AFTER: derive. If the chosen size sells out, it simply stops being selected.
  const selected = product.variants.find((v) => v.id === selectedId && v.stock > 0) ?? null;

  return (
    <fieldset>
      <legend>Size</legend>
      {product.variants.map((variant) => (
        <label key={variant.id}>
          <input
            type="radio"
            name={`size-${product.id}`}
            checked={selected?.id === variant.id}
            disabled={variant.stock === 0}
            onChange={() => setSelectedId(variant.id)}
          />
          {variant.label}
          {variant.stock === 0 ? " (sold out)" : null}
        </label>
      ))}
      <button type="button" disabled={selected === null} onClick={() => selected && onAddToCart(selected.id)}>
        Add to cart
      </button>
    </fieldset>
  );
}
```

#### Refactor 4: event logic in the handler, no chain

**src/features/checkout/BuyNowButton.tsx**

```tsx
// BEFORE: logic caused by a click lived in effects that watched state
// useEffect(() => {
//   if (order?.status === "placed") {
//     showToast(`Order ${order.id} placed`);
//     track("purchase_completed", { orderId: order.id });
//   }
// }, [order]);
// useEffect(() => { if (order) setSheetOpen(false); }, [order]); // a chain
// Bugs: remounting with an order in state re-fired the toast and analytics;
// two extra renders per purchase.

import { useState } from "react";
import { placeOrder } from "./checkout-api";
import { track } from "../../lib/analytics";
import { showToast } from "../../components/toast";

type BuyNowButtonProps = {
  cartId: string;
  onPlaced: () => void; // e.g. the parent closes the checkout sheet
};

type BuyState = { status: "idle" } | { status: "placing" } | { status: "failed"; message: string };

export function BuyNowButton({ cartId, onPlaced }: BuyNowButtonProps) {
  const [state, setState] = useState<BuyState>({ status: "idle" });

  // AFTER: everything caused by the click happens in the click handler.
  async function handleBuy() {
    track("buy_clicked", { cartId });
    setState({ status: "placing" });
    try {
      const order = await placeOrder(cartId);
      track("purchase_completed", { orderId: order.id });
      showToast(`Order ${order.id} placed`);
      setState({ status: "idle" });
      onPlaced();
    } catch (error: unknown) {
      setState({ status: "failed", message: error instanceof Error ? error.message : "Payment failed" });
    }
  }

  return (
    <>
      <button type="button" onClick={handleBuy} disabled={state.status === "placing"}>
        {state.status === "placing" ? "Placing order…" : "Buy now"}
      </button>
      {state.status === "failed" ? <p role="alert">{state.message}</p> : null}
    </>
  );
}
```

[Chapter 10](#react-forms) and [Chapter 12](#react-server-components) turn this into a React 19 Action with `useActionState`, but the principle stays: the click causes the work, so the click's handler (or Action) does it.

#### Refactor 5: notify the parent from the handler

**src/features/creator/FollowButton.tsx**

```tsx
// BEFORE:
// const [following, setFollowing] = useState(initialFollowing);
// useEffect(() => { onFollowChange(following); }, [following, onFollowChange]);
// Bugs: the parent heard "follow changed" on mount, and again every time it
// passed a new inline onFollowChange; one parent set state in it and looped.

type FollowButtonProps = {
  creatorName: string;
  isFollowing: boolean; // AFTER: controlled; the parent owns the truth
  onFollowChange: (next: boolean) => void;
};

export function FollowButton({ creatorName, isFollowing, onFollowChange }: FollowButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={isFollowing}
      onClick={() => onFollowChange(!isFollowing)} // notify in the event, once
    >
      {isFollowing ? `Following ${creatorName}` : `Follow ${creatorName}`}
    </button>
  );
}
```

If the button must keep its own state (say, in a design-system package), call `setFollowing(next)` **and** `onFollowChange(next)` together in the click handler. Both updates are batched into one render.

### Production guardrails

- [ ] **`eslint-plugin-react-hooks` recommended preset is on, and CI fails on warnings** (`eslint --max-warnings 0`). Warning number 87 of 140 is a warning nobody reads.
- [ ] **No `eslint-disable` for `exhaustive-deps`** without a code-review comment saying which external system the effect syncs with and why the dependency is safe to omit. Prefer `useEffectEvent`.
- [ ] **Every effect names its external system** in a short comment or in the custom hook's name. "None" means delete it.
- [ ] **Every setup has a cleanup**: timers cleared, listeners removed with the same function, sockets closed, observers disconnected.
- [ ] **Every fetch in an effect has `AbortController` or an ignore flag**, and abort rejections are never reported as errors.
- [ ] **Dependencies are primitives or known-stable references.** Objects and functions are built inside the effect.
- [ ] **Loading states are derived**, not set synchronously at the top of an effect.
- [ ] **`<StrictMode>` wraps the app in development.** Double runs are fixed with cleanup, never with ref guards.
- [ ] **Analytics placement rule**: user actions in handlers, page views in one keyed effect or the router, purchases confirmed server-side.
- [ ] **The dev request-budget tripwire** is in the shared fetch layer.
- [ ] **Every public API has a server-side rate limit** ([retries and rate limits](#sd-resilience)). The client is not a safety control.
- [ ] **New data fetching uses TanStack Query** ([Chapter 8](#react-server-state)); effect-based fetching is legacy to migrate.

## War stories

> **Production war story:** *The chat that forgot.* In month 4, before this chapter's fixes, live chat showed only **one message at a time**. Each new message replaced the last. The socket handler was registered once in an effect and did `setMessages([...messages, incoming])`. That closure captured `messages` from the first render, which was an empty array, so every message produced `[incoming]`. Locally it looked fine because test rooms were quiet. The fix was one line: `setMessages((previous) => [...previous, incoming])`. A functional update always gets the current state, so it can't go stale.

> **Production war story:** *Thirty intervals.* A "live viewers" badge on creator profiles polled every 5 seconds with `setInterval` in an effect, with no cleanup. React Router kept the badge's parent mounted between profiles, but the effect depended on `creatorId`, so each profile visit added another interval, and none was ever removed. A viewer who browsed 30 profiles had 30 intervals polling 30 creators, six requests a second from one idle tab. Battery complaints arrived before the API alerts did. One `return () => clearInterval(id)` fixed it. Strict Mode would have shown two polls on the very first page in development, if anyone had looked.

> **Production war story:** *The "run once" guard epidemic (a common public pattern).* When React 18 made Strict Mode run effects twice in development, many teams saw duplicate requests and added `const ran = useRef(false); if (ran.current) return; ran.current = true;` to their effects. It silenced the dev duplicates, and it hid real missing cleanups. Those cleanups bit later, when navigation reused mounted components, when Fast Refresh remounted them, and when hidden UI was kept alive. The React team's guidance has been consistent: fix the cleanup, and for analytics, accept the dev-only double call.

## Interview corner

**Q: What is `useEffect` for, in one sentence?**
Synchronising a component with an external system (network, browser APIs, third-party widgets) while it's on screen, with a setup that starts the synchronisation and a cleanup that stops it. It's not a lifecycle method and not for transforming data. More in [Tier 1](#react-interview-tier1).

**Q: A search box sometimes shows results for an older query. Why, and how do you fix it?**
A race: responses can arrive out of order, and the last `setState` wins. Clean up each run: an ignore flag set in cleanup, or an `AbortController` aborted in cleanup, which also cancels the request. Better still, use a data library that keys requests by query. More in [Tier 2](#react-interview-tier2).

**Q: Explain a stale closure in an effect, and three ways to fix it.**
A function created during an old render keeps reading that render's snapshot, for example an interval set up once that reads `count`. Fixes: functional updates (`setCount((c) => c + 1)`), correct dependencies so the effect re-subscribes, or `useEffectEvent` (or a latest-value ref) when the code should read the latest values without re-synchronising.

**Q: Why does my effect run twice in development? Should I stop it?**
Strict Mode runs setup, cleanup and setup once more in development to prove your cleanup is correct. It never happens in production. Don't block it with a ref; make cleanup mirror setup.

**Q: When would you use `useSyncExternalStore` instead of `useEffect` plus `useState`?**
When reading a mutable source outside React (browser APIs, storage, a third-party store). It avoids tearing under concurrent rendering, gives the correct value on the first render, and supports a server snapshot for hydration. The snapshot must be stable and `subscribe` must not change every render. The [practical round](#react-interview-practical) has a live-coding version, and [Tier 3](#react-interview-tier3) asks how it relates to concurrent rendering.

## Check your understanding

1. An effect depends on `[roomId]`. Kunal types 40 characters into chat. How many times does setup run?

<details><summary>Answer</summary>

Zero. Typing changes `draft`, not `roomId`. If the count is 40, something in the list is a new object or function every render.

</details>

2. Does cleanup see the values from the render that created it, or the latest values?

<details><summary>Answer</summary>

The render that created it. That's why the cleanup for room `general` disconnects `general` after Kunal has moved to `sneakers`.

</details>

3. A search box has a 300 ms debounce but no cleanup. Can it still show stale results?

<details><summary>Answer</summary>

Yes. If two requests escape the debounce, a slow older one can still land last. Debounce reduces requests; cleanup fixes ordering.

</details>

4. Your stats request appears twice in development, the first marked "cancelled". Bug or not?

<details><summary>Answer</summary>

Not a bug: Strict Mode ran setup, cleanup, setup, and your abort worked. Production sends one.

</details>

5. A chat handler must read the latest `soundOn` without reconnecting. What do you use on React 19.3, and what on 19.1?

<details><summary>Answer</summary>

`useEffectEvent` on 19.2 and later. On 19.1, keep `soundOn` in a ref updated by an effect and read `ref.current` in the handler.

</details>

6. For an offline banner, would you choose `useEffect` plus `useState`, or `useSyncExternalStore`?

<details><summary>Answer</summary>

`useSyncExternalStore`: correct on the first render, no tearing under concurrent rendering, and a server snapshot for hydration.

</details>

## Key takeaways

1. **An effect synchronises with an external system.** If you can't name the system, you don't need the effect.
2. **Think setup and cleanup, not mount and unmount.** Cleanup runs before every re-synchronisation and at unmount, with the old values.
3. **Dependencies are declared, not chosen.** Never suppress the linter; change the code so the dependency disappears.
4. **Objects and functions created in render are new every time.** Build them inside the effect and depend on primitives.
5. **Every async effect needs race protection**: an ignore flag or `AbortController`. Debouncing alone doesn't fix races.
6. **Stale closures** come from old snapshots. Fix them with functional updates, honest dependencies, or `useEffectEvent` (19.2) for non-reactive reads.
7. **Strict Mode's double run is a free test**, only in development. Fix cleanups; don't add guards.
8. **Most effects should be deleted**: compute during render, reset with `key`, store IDs, put event logic in handlers, notify parents from handlers, fetch with a library, and read stores with `useSyncExternalStore`.

## Sources

- react.dev, Learn: "Synchronizing with Effects" — https://react.dev/learn/synchronizing-with-effects
- react.dev, Learn: "You Might Not Need an Effect" — https://react.dev/learn/you-might-not-need-an-effect
- react.dev, Learn: "Lifecycle of Reactive Effects" — https://react.dev/learn/lifecycle-of-reactive-effects
- react.dev, Learn: "Separating Events from Effects" — https://react.dev/learn/separating-events-from-effects
- react.dev, Learn: "Removing Effect Dependencies" — https://react.dev/learn/removing-effect-dependencies
- react.dev, Reference: `useEffect` — https://react.dev/reference/react/useEffect
- react.dev, Reference: `useEffectEvent` — https://react.dev/reference/react/useEffectEvent
- react.dev, Reference: `useLayoutEffect` — https://react.dev/reference/react/useLayoutEffect
- react.dev, Reference: `useInsertionEffect` — https://react.dev/reference/react/useInsertionEffect
- react.dev, Reference: `useSyncExternalStore` — https://react.dev/reference/react/useSyncExternalStore
- react.dev, Reference: `StrictMode` — https://react.dev/reference/react/StrictMode
- React blog: "React 19.2" (Activity, useEffectEvent, Performance Tracks) — https://react.dev/blog/2025/10/01/react-19-2
- `eslint-plugin-react-hooks` — https://www.npmjs.com/package/eslint-plugin-react-hooks
- Dan Abramov, "A Complete Guide to useEffect" and "How Are Function Components Different from Classes?" — https://overreacted.io/
- TanStack Query documentation — https://tanstack.com/query/latest
- MDN: `AbortController` — https://developer.mozilla.org/en-US/docs/Web/API/AbortController
- MDN: `Navigator.onLine` — https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine
- MDN: WebSocket API — https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API
