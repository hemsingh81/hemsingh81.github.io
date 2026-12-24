---
title: Chapter 5 · Mastering useEffect, and when you don't need it
track: React
date: 2026-12-01
summary: Effects as synchronisation with systems outside React — the setup and cleanup lifecycle, dependency rules, races and AbortController, stale closures, useEffectEvent, Strict Mode's double run, useSyncExternalStore, and the long list of effects you should simply delete.
---

One Thursday evening, Amit writes in the channel: "Is someone load-testing me?" Nobody is. It's a normal evening with normal viewers, and the pages look fine. After this chapter, you can write an effect that starts and stops cleanly, and you can tell when you need no effect at all.

## Learning objectives

After reading this page, you'll be able to:

- Explain that an effect keeps an outside system matching your component.
- Write a setup and a cleanup that belong together.
- Fix bugs caused by dependencies, old values and slow responses.
- Remove effects that you do not need.
- Choose the right tool for reading data that lives outside React.

## In short

An effect keeps a component **matching something outside React**. Examples: a socket (a live connection), a timer, a browser API, a widget from another company.

It is not "run this after render". It is not `componentDidMount`. Every effect has a **setup** (start) and a **cleanup** (stop). React runs them again when the values the effect uses change.

PulseStream had four effect bugs:

- old search results replaced newer ones;
- chat reconnected on every key press;
- an effect loop hit Amit's API with 40,000 requests a second;
- an analytics event (a usage record) "fired twice".

After the repairs, about half the effects in the code go away completely. They were never needed.

## Words you need

| Word | Simple meaning |
|---|---|
| Effect | Code that keeps something outside React matching the component |
| Setup | The part of an effect that starts something |
| Cleanup | The part of an effect that stops it |
| Dependencies | The values an effect uses. When one changes, the effect restarts. |
| Render | React calls your component to work out the screen |
| Commit | React applies the changes to the page |
| Mount / unmount | A component appears on screen / leaves the screen |
| Race condition | The result depends on which answer arrives first |
| Stale closure | A function that still reads old values |
| Strict Mode | A development tool that runs things twice to find bugs |
| Primitive | A simple value: string, number or boolean |
| Derived data | Data you can calculate from other data |
| Hydration | React makes server-built HTML interactive in the browser |

## The crisis

**Month 6. A Thursday evening.**

The office in Pune is half empty. A big screen shows a countdown on Priya's profile. It reads **22:58:00** until tomorrow's sneaker Drop (a timed sale).

The advert has been at the top all week. Every viewer who taps it opens her profile. Every profile now runs a dozen effects. Nobody is watching the API graphs yet.

PulseStream Web has grown fast since [Chapter 4](#react-refs):

- creator profiles have a "search this creator's videos" box;
- Drop pages have live chat;
- Rohan, the junior React developer, has just finished a "stats strip". It shows a creator's followers and weekly views.

The app is still a Vite + React SPA (single-page app). Almost every new feature has a `useEffect` somewhere in it.

**19:02.** Raju, our regular viewer in Pune, opens Priya's profile. He types "red sneakers" quickly into the search box. The results are lipstick lessons. He clears the box, types it again slowly, and gets sneakers. He posts a screenshot and writes: "PulseStream search is drunk."

Karan, the senior React developer, opens the code:

```tsx
useEffect(() => {
  searchVideos(creatorId, query).then(setResults);
}, [creatorId, query]);
```

Then he checks the Network panel. The request for "red" (a wide search over 4,000 videos) took **900 ms**. The request for "red sneakers" took **120 ms**. The slow, old request arrived last. Whatever arrives last wins.

**19:20.** Amit, who owns the APIs, posts in the incident (live problem) channel:

> **Amit:** "Chat gateway: **1.4 million** WebSocket connects in the last hour. There are 60,000 people in chat. Is someone load-testing me?" (Load testing means sending heavy traffic on purpose.)

Karan opens a Drop page and types "hello" into chat. In the Network panel's WS tab he sees five disconnects and five connects. One for each letter.

```tsx
const options = { serverUrl, roomId };
useEffect(() => {
  const connection = createChatConnection(options);
  connection.connect();
  return () => connection.disconnect();
}, [options]);
```

**20:00.** Rohan's stats strip ships.

**20:04.** Suresh, the SRE (site reliability) lead, gets an urgent alert. The creator-stats API normally serves about 300 requests a second. It is now serving **40,000**.

Amit's rate limiter (a cap on requests) answers most of them with `429 Too Many Requests` ([retries and rate limits](#sd-resilience)). The traffic comes from about 2,000 open creator profiles. Each one asks for the same numbers about **20 times a second**.

```tsx
const filters = { creatorId, range: "7d" };
useEffect(() => {
  fetchCreatorStats(filters).then(setStats);
}, [filters]);
```

The worst part: the screen looked perfect. The same follower count was drawn again 20 times a second, with the same numbers. You cannot see a loop when the data never changes.

**20:11.** Karan removes the stats strip again. The API becomes calm within a minute.

**Friday, 09:30.** Rohan walks over with his laptop. He looks worried.

> **Rohan:** "I think we've been double-counting every profile view for six months. Look." *(The console shows `track: profile_view` twice for one page load.)* "Should I add a `hasLogged` ref so it only fires once?"
>
> **Karan:** "Check production first."

Production (live) logs show exactly one `profile_view` for each page load. It fires twice only in development. There, `<StrictMode>` runs every effect's setup, cleanup and setup again on purpose.

**Friday, 11:00. The review.**

> **Meera (CTO):** "Four effect bugs in two days. Should we just ban `useEffect`?"
>
> **You:** "Three of them are the same mistake. We have treated `useEffect` as 'run this after render'. It is really a tool for keeping things in step: *keep this outside thing matching these values*. If you think that way, the fixes are easy. The fourth is not a bug. React is testing our cleanups for us."
>
> **Amit:** "And the 40,000 requests a second?"
>
> **You:** "We fix the browser code today. But the API also needs a limit for each client. Never trust a browser to behave well."
>
> **Rajesh (CEO):** "Will search work before Priya's Drop tomorrow?"
>
> **Karan:** "Tonight."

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

> **Aha!** Each of these bugs came from the wrong question. "When should this code run?" makes you think about mount and unmount, and causes bugs. Ask this instead: "What outside system must match which values?" Then you write a correct effect, or you delete it.

## How it works in plain English

An effect starts something and stops it again. Most effect bugs are a start without a stop, or a start that nobody needed.

> [!IMPORTANT]
> If you cannot name the outside system that your effect talks to, you probably don't need the effect.

### 1. An effect synchronises; it doesn't "happen after"

**In plain English:** an effect keeps something outside React matching what your component shows right now. It can be a socket, a timer or a widget. React starts it when the component appears. It restarts it when the values it uses change. It stops it when the component goes away.

**The everyday analogy:** think of a **thermostat** (a heating control). It does not "run after you turn the dial". It keeps the room matching the dial. Turn the dial to 22, and it stops aiming for the old temperature and aims for 22. Switch it off when you leave, and it stops heating.

An effect is a thermostat for something outside React:

- **The dial** is the effect's dependencies (`roomId`, `query`).
- **Start heating** is the setup function (connect to room `drop-42`).
- **Stop heating** is the cleanup function (disconnect from room `drop-42`).

But a thermostat moves slowly towards the new temperature, and an effect does not. It stops the old work completely and starts again.

[Chapter 1](#react-how-it-works) and [Chapter 3](#react-state) said that **rendering must be pure**. That means: with the same props and state, a component returns the same JSX and changes nothing else. So where do side effects (changes to the outside world) go? There are exactly two places:

| Place | Runs because... | Example |
|---|---|---|
| **Event handler** | The user did something specific | Raju taps Buy, so you place an order |
| **Effect** | The component is on screen with certain values | While the chat panel shows room `drop-42`, stay connected to it |

So before you write any effect, ask one question: **why does this code run?**

- If the user clicked, typed or submitted, put it in a handler (the function for that action).
- If the component is on screen and must match something outside React, use an effect.

**When does an effect run?** It runs after React has rendered and **committed** the changes to the DOM (the page). Usually the browser has already painted (drawn the screen). If the update came from a click or similar action, React may run the effect before paint.

Do not depend on either order. That is what `useLayoutEffect` is for, in section 10.

**A real-life worked example: three lines from Rohan's pull request.** On Friday you ask one question about each line: *why does this code run?*

| Line | Why does it run? | Where it belongs |
|---|---|---|
| `track("buy_clicked", { cartId })` | Raju tapped Buy | Event handler |
| `connection.connect()` for room `drop-42` | The chat panel is showing `drop-42` | Effect, with a disconnect cleanup |
| `compact.format(stats.followers)` | It's needed to draw the screen | Render: it's pure |

> **Boundary check:** an effect runs only in the browser, after commit. It never runs during server rendering, so it cannot put anything into the first HTML. If something must show on the first screen, render it from props or state, or load it on the server ([Chapter 12](#react-server-components)).

**Edge cases and exceptions:**

- **Children's effects run before their parent's.** React commits from the bottom up. So a parent's effect cannot prepare something first for a child. Pass what the child needs as props. Do not depend on effect order.
- **An effect runs again when the component comes back** (a new mount, the Back button, or `<Activity>` showing it again). A message or purchase event that must fire once per action belongs in the handler.

### 2. The lifecycle of one effect: setup, cleanup, setup

Components mount, update and unmount. **Effects do not think that way.** An effect only knows how to **start** and how to **stop**. React may start and stop it many times while the component stays on screen.

**In plain English:** an effect goes start, stop, start, stop. You write the two halves. React decides when to call them.

**The everyday analogy:** a hotel key card. When you move from room 214 to 318, the desk turns off the old card (cleanup). Then it makes a new one (setup). When you leave the hotel, it turns off the last card. But the desk looks up today's booking, and React's cleanup does not. It always uses the values it was created with, which is what you want.

Here's Raju in live chat, from the chat effect's point of view:

```mermaid
sequenceDiagram
  participant K as Raju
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

Notice three things:

1. **Cleanup always runs before the next setup.** You never have two connections at the same time.
2. **Cleanup sees the old values.** React created the cleanup for room `general` while `roomId` was `general`. It keeps those values, so it disconnects the right room.
3. **Typing does not touch the connection**, if nothing in the dependency list changed.

**A real-life worked example: counting Raju's evening.** He opens room `general`, switches to `sneakers`, types 40 characters and leaves.

- In production: 2 setups and 2 cleanups.
- In development: Strict Mode adds one setup and one cleanup at mount. That makes 3 and 3.

> **Rohan:** "So chat starts when the component mounts, and stops when it unmounts?"
>
> **Karan:** "Raju changed the room once. How often did the component mount?"
>
> **Rohan:** "Once. But chat started twice!"
>
> **Karan:** "So count starts and stops, not mounts. Starts minus stops is always 0 or 1."

There are never two open connections, and none is left open. A correct effect always behaves like this.

> **Boundary check:** React promises to run cleanup while the page is alive. It cannot run cleanup when the tab is closed by force, the phone sleeps or the browser crashes. Anything that *must* end, such as a held Drop booking, also needs a time limit on the server.

**Edge cases and exceptions:**

- **Cleanup can run before async setup finishes.** The socket may still be connecting. Cleanup must stop it anyway. `WebSocket.close()` is safe while connecting.
- **`ref.current` may have changed by cleanup time.** The lint rule (an automatic code check) warns about this. Copy `const node = ref.current` inside the effect and use `node` in cleanup.

> **Legacy vs modern:** A class component needed three methods for this:
>
> - connect in `componentDidMount`;
> - compare `prevProps.roomId` and reconnect in `componentDidUpdate`;
> - disconnect in `componentWillUnmount`.
>
> The common bug was forgetting `componentDidUpdate`, so chat stayed connected to the old room. An effect with `[roomId]` covers all three with one setup and one cleanup.

### 3. Dependencies: the values your effect reacts to

**In plain English:** the dependency array lists every value the effect reads that can change between renders. If any of them is different from last time, React stops the effect and starts it again.

**The everyday analogy:** a phone map plans a new route when you change where you are going, not when you turn up the radio. The dependency list tells React which values affect the route. But the map notices a new place by itself. React notices only what you list. That is why the lint check exists.

The second argument of `useEffect` tells React when to start again:

| You write | Setup runs | Cleanup runs |
|---|---|---|
| no array | after **every** commit | before every re-run, and on unmount |
| `[]` | after the first commit only | on unmount |
| `[roomId, serverUrl]` | after the first commit, and after any commit where one of them changed | before each re-run, and on unmount |

"Changed" means `Object.is(previous, next)` is `false`. For strings, numbers and booleans, this is normal equality. For objects, arrays and functions it checks **identity**: "is this the very same object in memory?"

This rule surprises everyone: **you do not choose the dependencies. You declare them.** Every reactive value the effect reads must be in the list. "Reactive" means props, state, and anything calculated from them inside the component. The `react-hooks/exhaustive-deps` lint rule (part of `eslint-plugin-react-hooks`) reads your code and tells you what is missing.

Some values never need to be listed. React promises they stay the same, or they live outside the component:

- `setState` functions from `useState` and `dispatch` from `useReducer`;
- ref objects from `useRef` (the object is stable, even though `.current` changes);
- module-level constants and imported functions;
- Effect Events from `useEffectEvent` (section 8).

**A real-life worked example: the tab title that was behind.** Rohan sets ``document.title = `(${unread}) ${creatorName}` `` but lists only `[creatorName]`. Two mentions arrive, but the tab still says "(0) Priya". It becomes correct only when Raju opens another creator and a different value changes. If you list `unread`, it is right every time. Running a one-line effect again costs nothing.

> **Boundary check:** React compares each item only by reference (is it the same object). It never looks inside an object. The array must also keep the same length on every render. React warns in development if it does not. So never spread a list of changing length into it.

**Edge cases and exceptions:**

- **`ref.current` in the array does not help.** Changing a ref does not cause a render, so React never checks again. To react when a DOM element appears, use a callback ref or state.
- **Context values are reactive.** A value from `useContext` goes in the list, like any prop.

> **Watch out!** If you do not like a dependency, do not delete it from the array and hide the lint warning. **Change the code so it is not a dependency.** Move it inside the effect, move it out of the component, or turn it into an Effect Event. Hiding `exhaustive-deps` is how stale closures reach production.

### 4. Why objects and functions in dependencies re-run effects

**In plain English:** React asks "is this the same object?", not "does it look the same?". An object written inside the component is new on every render, so it always looks "changed".

**The everyday analogy:** two birthday cards that look the same, bought in two shops. Same picture, same words, but two different cards.

Back to the chat bug. Each render runs the component function from the top. So `const options = { serverUrl, roomId }` makes a **new object** every time:

```text
render 1         options -> object A { url, "drop-42" }
Raju types "h"   state changes, component renders again
render 2         options -> object B { url, "drop-42" }
                 same contents, different object
React compares   Object.is(A, B) -> false
React re-syncs   cleanup: disconnect drop-42
                 setup:   connect drop-42
Raju types "e"   ...and again
```

The contents are the same but the object is different, so React thinks something changed. Every key press in the chat box changes state, so every key press reconnects. With 60,000 people chatting, you get Amit's 1.4 million connects an hour.

**A real-life worked example: checking Amit's number.** 1.4 million connects an hour, shared by 60,000 people, is about 23 reconnects per person per hour. With one reconnect per key press, that is only a few short messages each ("hello" alone is five). The big number is not a load test. It is normal chatting, multiplied by a new object on every render.

**The fixes, best first:**

1. **Move the object inside the effect.** Now the effect reads two strings, so it depends on two strings.

   ```tsx
   useEffect(() => {
     const connection = createChatConnection({ serverUrl, roomId });
     connection.connect();
     return () => connection.disconnect();
   }, [serverUrl, roomId]);
   ```

2. **Move it out of the component** if it does not use props or state (`const CHAT_DEFAULTS = { heartbeatMs: 15_000 }` at module level, outside any function).
3. **Depend on primitives** (simple values). If a parent passes an `options` object, take the values out **outside** the effect (`const { roomId, serverUrl } = options;`). Build the object again inside.
4. **Call a pure function outside the effect.** If a parent passes `getOptions()`, call it during render and depend on the simple results.
5. **`useMemo` or `useCallback`.** Use these only when an object or function really must be passed between parts, and you cannot change the structure. With the React Compiler on ([Chapter 11](#react-performance)), an object built from unchanged values often stays the same object by itself. Moving it inside the effect is still clearer, because it shows exactly what the effect depends on.

Functions work the same way. `function buildUrl() { ... }` inside the component is a new function on every render. If the effect calls it, move it inside the effect.

> **Boundary check:** `useMemo` and `useCallback` are only speed hints, not promises. react.dev says to use them only to improve speed, because React may throw a saved value away. If running again would be *wrong* (a second booking, a dropped connection), fix the dependency itself.

**Edge cases and exceptions:**

- **Arrays built during render** (`picks.map((p) => p.id)`) are new every time. Depend on `ids.join(",")` and split it inside the effect.
- **An object written by a parent is your problem too.** `<Chat options={{ roomId }} />` gives the child a new object on every render. Take out the simple values before the effect.

> **Mini-challenge:** Rohan writes `const ids = picks.map((p) => p.id); useEffect(() => subscribePrices(ids), [ids]);`. Raju has picked three products and types a comment. How often does the price feed subscribe again?

<details><summary>Answer</summary>

Once for every key press. Each render builds a new `ids` array. So React unsubscribes and subscribes again, even though the IDs are the same. Depend on `const idsKey = ids.join(",")` and build the array again inside the effect.

</details>

> **Try this yourself:** Put `console.log("connect", roomId)` in a chat effect that depends on an object made during render. Type ten letters. Count the logs. Now move the object inside the effect and try again.

### 5. Cleanup: undo whatever setup did

**In plain English:** cleanup is the undo button for setup. Cleanup switches off whatever setup switched on.

**The everyday analogy:** the camping rule: leave the place as you found it. Whatever you put up, you take down before you move. But React may ask you to move many times an hour, so packing must be quick and complete.

Here is a good test for any effect. To the user, **setup → cleanup → setup should look exactly like one setup.** Cleanup must stop everything setup started. Then nobody can see the restart.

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

- **Double work.** Visit 30 creator profiles, and a repeating timer without cleanup becomes 30 timers.
- **Memory leaks** (memory that is never freed). Listeners keep functions, functions keep old state and page elements, and memory grows.
- **Ghost updates.** An answer arrives for a component that is gone, or for an old search, and still calls `setState`. React 18 removed the old "can't update an unmounted component" warning, because it usually did no harm. But a late update to a component that is *still on screen*, like the search race, is a real bug.

**A real-life worked example: the badge that multiplied.** The "live viewers" badge from war story 2 asks the server every 5 seconds: 0.2 requests a second. Without cleanup, each profile visit adds a timer. After 10 profiles, one unused tab sends 2 requests a second. After 30 it sends 6. With `clearInterval` in cleanup it stays at 0.2, however much Raju browses.

> **Boundary check:** cleanup can only undo things inside the browser. It cannot take back a request the server has handled, or return money taken from a card. Work that cannot be undone belongs in an event handler, or on the server with an idempotency key (an ID that stops a repeat from counting twice).

**Edge cases and exceptions:**

- **`removeEventListener` with a different function does nothing, and shows no error.** Pass the same function, with the same `capture` flag.
- **One `AbortController` (a browser cancel switch) can remove many listeners.** Pass `{ signal: controller.signal }` to each `addEventListener` and call `controller.abort()` in cleanup.

> **Mini-challenge:** find the bug, and say what Strict Mode shows in development.
>
> ```tsx
> useEffect(() => {
>   window.addEventListener("resize", () => setWidth(window.innerWidth));
>   return () => window.removeEventListener("resize", () => setWidth(window.innerWidth));
> }, []);
> ```

<details><summary>Answer</summary>

The two arrow functions are different objects, so nothing is removed and the listener stays (a leak). Strict Mode runs setup → cleanup → setup, so the first page already has **two** resize listeners. That is your clue. Write `function onResize()` inside the effect and pass it to both calls.

</details>

> **Aha!** Cleanup does not mean "unmount". It means "stop working with the **old** values". It runs before every restart, and once more at unmount.

### 6. Race conditions: the search bug

**In plain English:** when you send several requests, the answers can come back in any order. A race bug is when an old answer arrives last and replaces a newer one.

**The everyday analogy:** you order one coffee, then change your order, and the café makes both. If you take the cup that comes out last, you may take the wrong one. The ignore flag crosses the old coffee off your ticket. `AbortController` tells the café to stop making it. But cancelling only stops the *browser* waiting. The server may already have done the work.

Here is what happened to Raju, in time order:

```mermaid
sequenceDiagram
  participant K as Raju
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

Networks do not promise order. A fast second request can finish before a slow first one. The effect ran again correctly for each search. But **nobody told the first request that it no longer mattered**. That is the job of cleanup.

**Fix 1: the ignore flag.** Each run of the effect gets its own `ignore` variable. When the search changes, React runs the cleanup of the *old* run. That sets the *old* run's flag to true:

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

When response 1 arrives, its `ignore` is `true`, so it is thrown away. The latest effect always wins.

**A real-life worked example: Raju's two searches, with the flag** (one request per search, with the times from the story):

| Time | What happens | Run 1 `ignore` | Screen |
|---|---|---|---|
| 0 ms | "red" sent, 900 ms to answer | false | spinner |
| 200 ms | "red sneakers": run 1's cleanup, then run 2 sends | **true** | spinner |
| 320 ms | Response 2 lands | true | sneakers |
| 900 ms | Response 1 lands and is dropped | true | still sneakers |

**Fix 2: `AbortController`.** This cancels the old request itself, so you do not just ignore the answer. The browser stops downloading it, which saves data on Raju's phone. A well-written server can also stop working on it:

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

When you call `abort()`, the waiting `fetch` fails (by default with a `DOMException` named `AbortError`). In the catch, check `controller.signal.aborted`. It is the most reliable way to tell "we cancelled it" from "it failed".

| | Ignore flag | `AbortController` |
|---|---|---|
| Stops the old `setState` | Yes | Yes |
| Cancels the network request | No, the response still downloads | Yes |
| Works with any promise | Yes | Only with APIs that accept a `signal` (`fetch`, many SDKs) |
| Extra code | 3 lines | A few more, plus handling the abort rejection |
| Use it when | The async API can't be cancelled | You call `fetch` or an SDK with `signal` support |

> **Boundary check:** cleanup fixes the order *inside one copy of a component*. It does not remove duplicate requests, save results for the Back button, or protect the server. Cancelling a write does not undo it. Never cancel a `POST` and assume that nothing happened.

**Edge cases and exceptions:**

- **`controller.abort(reason)` changes the error.** If you give a reason, `fetch` fails with that reason, not an `AbortError`. Check `signal.aborted`, not `error.name`.
- **APIs that cannot take a `signal`.** Use the ignore flag. The answer will still download.

> **Watch out!** Debouncing means waiting until typing stops, for example 300 ms after the last key. [Chapter 6](#react-custom-hooks) builds it as `useDebounce`. It sends fewer requests. It does **not** fix races. Two requests can still overlap. You still need cleanup.

### 7. Stale closures: the screen says "hi", the effect reads ""

**In plain English:** a function remembers the variables from when it was created. If you keep an old function, it keeps reading old values.

**The everyday analogy:** a photo of the inside of your fridge. If you shop using the photo, you buy milk you already have. But sometimes the old photo is what you want. A cleanup *should* see the values its setup used.

[Chapter 3](#react-state) showed that every render is a **snapshot** (a fixed copy). Functions created during a render always see that render's props and state. Effects are functions created during a render. So an effect that is never created again keeps reading its first snapshot.

Rohan added a keyboard shortcut to chat: **Ctrl+Enter sends the message from anywhere on the page.** He wanted to add the listener only once:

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
Raju presses Ctrl+Enter
                        L1 runs, calls sendMessage("")
                        an empty message is sent
The input box on screen shows "hi".
The listener lives in render 1's world.
```

> **Rohan:** "I can see the word in the box. How can my code see an empty one?"
>
> **Karan:** "The box comes from the latest render. Your listener was made in the first render, when the box was empty."
>
> **Rohan:** "So it still lives in the first second of the page."

This is a **stale closure**: a function that holds values from an old snapshot.

The other common case is a repeating timer:

```tsx
useEffect(() => {
  const id = setInterval(() => setSeconds(seconds + 1), 1_000); // seconds is always 0 here
  return () => clearInterval(id);
}, []);
```

The count goes from 0 to 1 and stops, because every tick calculates `0 + 1`.

**Four fixes, from simplest to most special:**

1. **Functional updates** (pass a function to the setter), when you only need the previous state: `setSeconds((s) => s + 1)`. React gives you the current value. You need no dependency.
2. **Correct dependencies.** Put `draft` in the array and stop hiding the lint warning. The listener is added again on each key press. That is cheap for a window listener, so this is a good answer when restarting is cheap.
3. **A ref that holds the latest value.** Before React 19.2 this was the usual method. Keep the value in a ref, update the ref in an effect (never during render), and read `ref.current` inside the listener. [Chapter 4](#react-refs) explains refs. [Chapter 6](#react-custom-hooks) uses this pattern where Effect Events are not allowed.
4. **`useEffectEvent`**, the modern answer. Use it when code inside an effect must read the latest values without restarting the effect.

> **Boundary check:** stale closures did not start with React. Every JavaScript callback remembers the variables around it. React makes the problem easy to see, because each render creates new variables. Functional updates only help with the state you are setting. They cannot help a callback read a prop.

**Edge cases and exceptions:**

- **After an `await`, you are still in the old render.** Take `await placeOrder(); if (draft) ...`. It reads the draft from the moment of the click, even 5 seconds later. Read the newest value from a ref.
- **Functions given once to a library** (a ChartKit `on("hover", fn)`) get old in the same way. Send them through an Effect Event.

> **Mini-challenge:** The cleanup of the chat effect also reads `roomId` from an old render. Why does the stale-closure bug never appear there?

<details><summary>Answer</summary>

Because reading the old value is exactly what cleanup **should** do. The cleanup for room `general` must disconnect `general`, not the current room. An old value is only "stale" when you wanted the latest one. In cleanup, you want the value that setup used, and you get it.

</details>

### 8. `useEffectEvent`: separating "react to this" from "read this"

**In plain English:** some code inside an effect needs the newest values, but changes to them must not restart the effect. `useEffectEvent` wraps that code. It reads fresh values and never counts as a dependency.

**The everyday analogy:** a radio stays tuned to one channel (the room). The presenter reads the latest list of songs (the sound setting) each time someone calls. Changing the list does not change the channel.

Look at the chat effect's message handler. When a message mentions Raju, it should play a sound, but only if he has not turned sounds off:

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

The lint check is right: the effect reads `soundOn`. But now turning sound on or off **reconnects to the chat server**. That makes no sense. The connection should depend on the room, not on a sound setting.

The problem is that this effect mixes two kinds of logic:

- **Reactive logic:** "connect to this room". When `roomId` changes, connect again.
- **Non-reactive logic:** "when a message arrives, check the sound setting now". When `soundOn` changes, nothing should happen. We only want the latest value when a message arrives.

`useEffectEvent`, stable since **React 19.2**, moves out the non-reactive part:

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

An **Effect Event** is a function that always sees the **latest** props and state when you call it. It is not reactive, so it never goes in a dependency array. A recent `eslint-plugin-react-hooks` understands this and will not ask you to list it.

The rules (from the `useEffectEvent` page on react.dev):

- **Only call it from inside effects**, including functions your effect sets up (socket handlers, timers, listeners). Calling it during render throws an error.
- **Do not pass it to other components or hooks.** Declare it next to the effect that uses it.
- **Do not use it to hide real dependencies.** If the effect *should* run again when a value changes, that value is reactive. `useEffectEvent` is not a way to silence the lint check.

> **Aha!** Ask this about every value in an effect: "If this changes, should the outside system start again?"
>
> - `roomId` changes: yes, reconnect. So it is a dependency.
> - `soundOn` changes: no, just use the new value next time. So it goes in an Effect Event.

Here you can see the split working. Muting leaves the connection alone. Switching rooms does not.

```mermaid
sequenceDiagram
  participant K as Raju
  participant R as React
  participant E as Chat effect
  participant S as Chat server
  participant EV as onMessage Effect Event
  K->>R: turns sound off
  R->>R: render and commit, serverUrl and roomId unchanged
  Note over E,S: no cleanup, no reconnect
  S->>E: a message mentioning Raju
  E->>EV: onMessage with that message
  EV->>EV: reads the latest soundOn, now false, so no ping
  K->>R: switches room
  R->>E: cleanup, then setup with the new roomId
  E->>S: disconnect from the old room, connect to the new one
```

**A real-life worked example: one Drop, before and after.** During a Drop, Raju turns sound off and on four times and changes room twice (illustrative).

- With `soundOn` in the dependencies: six reconnects, six "Connecting to chat…" flashes, and six gaps where messages can be lost.
- With the Effect Event: two reconnects, only for the real room changes.

> **Boundary check:** `useEffectEvent` is for *reading values without reacting to them*. It is not for making an effect run less often. If the outside system should start again when a value changes, that value is a dependency. It needs React 19.2 or later. Before that, use the latest-value ref from section 7.

**Edge cases and exceptions:**

- **It reads the latest values, even when called from cleanup.** A "left room" log from cleanup would see the *new* room. Pass reactive values in as arguments: `onLeave(roomId)`.
- **Timers and `await` are fine.** If you call it 10 seconds later, it reads the values at that moment. That is usually what you want.

> **Mini-challenge:** Rohan logs `track("profile_view", { creatorId, cartSize })` in an effect with `[creatorId, cartSize]`. Adding a product to the cart logs another view. Fix it with `useEffectEvent`: which value do you pass as an argument?

<details><summary>Answer</summary>

`const onView = useEffectEvent((id: string) => track("profile_view", { creatorId: id, cartSize }));` and `useEffect(() => { onView(creatorId); }, [creatorId]);`. A new profile is a new view, so `creatorId` stays reactive and is passed in. This makes sure the event logs the ID for this run. `cartSize` is only read.

</details>

> **Watch out!** Effect Events are for code that runs **from an effect**. A delayed (debounced) function that you call from `onChange` is not that. For those, keep the latest-callback ref pattern, which [Chapter 6](#react-custom-hooks) builds into `useDebouncedCallback`.

### 9. Strict Mode's double run is a feature

**In plain English:** only in development, React starts, stops and starts each effect again when the component appears. This finds missing cleanups.

**The everyday analogy:** a fire drill (a practice). If a building empties well in practice, it will empty well in a real fire. But drills in a building are rare. Strict Mode drills every mount in development. So treat the double run as useful information.

In development, `<StrictMode>` does extra work on purpose to find bugs. When a component mounts, React:

1. calls the component function **twice** and throws one result away (impure render code then gives results that do not match);
2. runs every effect's **setup → cleanup → setup** before it continues.

It never does this in production.

Why the extra cycle? A correct effect can be stopped and started at any time. This happens in real life:

- users leave a page and come back;
- Fast Refresh (live reload) mounts components again while you edit;
- `<Activity mode="hidden">` (React 19.2, see [Chapter 11](#react-performance)) keeps a hidden component's state but **runs the cleanup of its effects**. It sets them up again when the component shows.

Strict Mode is a free practice run for all of these. If setup → cleanup → setup breaks something, your cleanup is not complete. Production would break one day too.

So what about Rohan's "double" `profile_view`?

- **In production** it fires once. Nothing was ever counted twice.
- **In development**, ignore it, or do not send analytics from development builds. react.dev advises leaving such code as it is.
- **Do not add a `hasLogged` ref guard** (a flag that blocks the second run). It does not fix a missing cleanup. It hides it. It also breaks when a component is correctly shown again (by `<Activity>`, or when navigation reuses the component).

**A real-life worked example: the same page, two builds.** When Karan opens Priya's profile:

| Signal | Development with Strict Mode | Production |
|---|---|---|
| Stats request on mount | 2, the first marked cancelled | 1 |
| Chat socket | connect, disconnect, connect | connect |
| `profile_view` in the console | 2 | 1 |

> **Boundary check:** Strict Mode practises one thing only: stop and start at mount. It does not copy slow networks, races or restarts with new values. Passing it proves your cleanup matches your setup. It does not prove the effect is correct.

**Edge cases and exceptions:**

- **Setups that cost money or start server jobs** run twice in development. Move them to the handler the user triggers, or let the server drop repeats by using a key.
- **Two connects and no disconnect in the console** means cleanup is missing. It is not Strict Mode being strange. Production would leave one connection open for every room change.

> **Rohan:** "The Network panel shows two stats requests, and the first one says cancelled. Did I break it again?"
>
> **Karan:** "No. **Be happy** about the cancelled one. It proves that your `AbortController` cleanup works."

> **Watch out!** There is one real "run once" case: starting the whole app (reading settings, starting an SDK). That does not belong in a component effect. Do it at module level in your entry file, or behind a module-level `let didInit = false` flag. Not in a ref.

### 10. `useLayoutEffect` and `useInsertionEffect`, briefly

**In plain English:** they look like `useEffect` but run earlier: before the screen is drawn.

**The everyday analogy:** a theatre. `useLayoutEffect` is the stage worker who moves a chair while the curtain is still closed. `useEffect` is the worker who hands out leaflets after the curtain opens. But the curtain waits for the stage worker, so a slow layout effect makes the whole audience wait.

React has two more effect hooks. They look the same but run at different times:

```mermaid
flowchart LR
  R["Render<br/>pure, no DOM"] --> C["Commit<br/>DOM updated, refs attached"]
  C --> L["useLayoutEffect<br/>measure before paint"]
  L --> P["Browser paints"]
  P --> E["useEffect<br/>sync with the outside world"]
  I["useInsertionEffect<br/>inject style tags"] -.->|"runs during commit, before layout effects"| C
```

- **`useLayoutEffect`** runs right after the page is updated and **before the browser draws it**. Use it when you must measure the layout and adjust it before the user sees it. Examples: placing a tooltip (a small pop-up hint), or the comment panel measuring its height in [Chapter 4](#react-refs). It delays drawing, so keep it short. It does not run on the server.
- **`useInsertionEffect`** is for **writers of CSS-in-JS libraries**. It adds `<style>` tags before any layout effect reads the layout. It cannot update state, and refs are not ready when it runs. If you are not writing a styling library, you do not need it.

**A real-life worked example: the follower-count tooltip.** Its position depends on the measured width of the count.

- With `useEffect`, the browser draws the tooltip in its default place. Then the effect measures and moves it. You see a small jump.
- With `useLayoutEffect`, React measures before the first draw, so there is no jump. The draw happens slightly later.

> **Boundary check:** a layout effect stops the screen from drawing while it runs. So a 50 ms layout effect means 50 ms of frozen screen. Setting state inside it forces another render before drawing: fine once, expensive in a loop.

**Edge cases and exceptions:**

- **Server rendering.** Layout effects do not run on the server. The HTML shows the unmeasured position until hydration. Render a sensible default, or show the tooltip only in the browser.

> **Meera:** "Then why not always take the early one? No flicker, anywhere."
>
> **Karan:** "Because the screen waits for each of them. Take `useEffect` first. Change it only when you see a flicker that measuring before drawing would fix."

### 11. Subscribing to external stores: `useSyncExternalStore`

**In plain English:** some data lives outside React and changes by itself. This hook lets every component read the same value and draw again when it changes.

**The everyday analogy:** a train times board at a station. Everyone reads the same board and sees a platform change together. If you copy it into your notebook (state set by an effect), your notes can be old. Then two travellers can disagree.

Some "outside systems" are really **data sources** that your screen reads: `navigator.onLine`, a media query, `localStorage`, a store from a library. The tempting way:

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

It mostly works. But it shows a wrong value for one render. Also, during concurrent rendering (React can pause and continue drawing, [Chapter 11](#react-performance)), components could read the store at different moments. They would show different values. This problem is called **tearing**.

`useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)` is built for exactly this:

- **`subscribe(callback)`** starts listening and returns a function that stops listening. Define it outside the component (or memoise it), or React subscribes again on every render.
- **`getSnapshot()`** returns the current value. It must return the **same value** if nothing changed. A new object on every call (`return { online: navigator.onLine }`) makes React think the store always changes. React detects this and shows an error. Return simple values or saved objects.
- **`getServerSnapshot()`** returns the value used during server rendering and hydration. This makes the server HTML and the first browser render match.

**A real-life worked example: the banner and the Send button.** Both read whether the phone is online. Raju's train enters a tunnel during a slow transition (low-priority) render. With the effect version, the banner could say "online" while the button acts "offline". With `useSyncExternalStore`, React checks the value again before committing. It sees the change and renders again at once, so both agree.

> **Boundary check:** react.dev says: if the store changes during a non-blocking transition, React switches to a blocking update. A store that changes 60 times a second makes its readers render 60 times a second. So slow down fast data, such as viewer counts, at the source.

**Edge cases and exceptions:**

- **Server rendering without `getServerSnapshot`** throws an error. Give one that matches the first browser render.
- **The `storage` event of `localStorage` fires only in *other* tabs.** A `useLocalStorage` hook must tell its own tab when it writes ([Chapter 6](#react-custom-hooks)).

The production code below includes `useOnlineStatus`. [Chapter 6](#react-custom-hooks) builds `useLocalStorage` and `useMediaQuery` the same way.

### 12. You might not need an effect

This is the most important section in the chapter. On Friday afternoon, you and Karan search the code and find **212 `useEffect` calls**. You check them one by one and ask, "What outside system does this keep in step?" For **118** of them, the honest answer is "none".

They only moved data from one piece of React state to another. For example, one effect waited for a new product list, and then stored how many products it had. But the list knows its own length. React already does that for free by rendering again.

**In plain English:** you need an effect only when React must talk to something outside itself. Moving data between pieces of state, or reacting to a click, needs no effect.

**The everyday analogy:** a recipe that says "every five minutes, copy the oven temperature onto this card". You do not need the card. Just look at the oven.

**A real-life worked example: sorting the 118** (split illustrative):

| What the effect really did | Count | Where it went |
|---|---|---|
| Copied derived data into state | 46 | Computed during render (a, b) |
| Ran logic caused by a click or submit | 29 | Event handlers (e) |
| Reset or adjusted state on a prop change | 17 | `key`, or store an ID (c, d) |
| Told a parent, or pushed data up | 14 | Same handler, or lift state (g, h) |
| Copied a browser store into state | 8 | `useSyncExternalStore` (k) |
| Chained into another effect | 4 | One handler or reducer (f) |

The other 94 talk to real systems (sockets, fetches, observers). They stay, and their cleanups are checked.

> **Boundary check:** "calculate during render" assumes the calculation is pure. `Date.now()` or `Math.random()` in render gives different answers on the server and in the browser. Fetching in an effect is not wrong, just a lot of work. TanStack Query does it with caching.

**Edge cases and exceptions:**

- **A `key` also resets the page elements.** Focus, scroll position and uncontrolled inputs inside are lost. Use it only when you want everything new.
- **Changing state during render must be guarded** by comparing with the previous value. Without that, React stops with "Too many re-renders".

> **Mini-challenge:** which case is each one, and where does the code go?
>
> 1. `useEffect(() => { setTotal(items.reduce((sum, i) => sum + i.price * i.qty, 0)); }, [items]);`
> 2. `useEffect(() => { if (submitted) createDrop(form); }, [submitted]);`

<details><summary>Answer</summary>

1 is derived data (case a): calculate `total` during render. 2 is event logic (case e): call `createDrop(form)` in the submit handler. As an effect, it runs again if the component mounts again while `submitted` is still true. That creates a second Drop.

</details>

Here are the cases, in the order you will meet them.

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

The "before" version draws the old `visible` list, runs the effect, then renders again. The "after" version is one line and can never be wrong. **If you can calculate it from what you have, calculate it during render.**

#### b. Expensive calculations

For example, filtering 20 products takes no time that anybody can feel. Filtering 4,000 videos may be worth a look. If the filter really is slow (measure first, as Karan would say), wrap it in `useMemo(() => ..., [products, category])`. With the React Compiler on, it does this saving for you ([Chapter 11](#react-performance)). In both cases, do not use an effect.

#### c. Resetting all state when an identity changes

When Raju moves to another video, the comment draft should become empty. Do not watch `videoId` in an effect and reset state by hand. Give the component a **key**: `<CommentComposer key={videoId} videoId={videoId} />`. A new key means React treats it as a different component. So all its state (and its children's state) starts fresh. [Chapter 3](#react-state) introduced this, and refactor 2 below uses it.

#### d. Adjusting some state when a prop changes

Usually the answer is **store less**. Do not store the chosen variant **object** and then repair it when the product changes. Store its **ID** and find the object during render. For example, remember only "the red pair, size 42". When its price changes, the lookup finds the new price by itself. Refactor 3 below shows this.

Sometimes you really must change state because a prop changed. You can do it during render: keep the previous value in state and compare (react.dev shows the pattern). It is still better than an effect, which would draw the wrong thing first.

#### e. Logic caused by a specific event

"After the order is placed, show a small message and log `purchase_completed`." The **Buy click** causes this, not the order being on screen. Put it in the handler, right after the `await`. In an effect, it runs again each time the component mounts with an order already in state. See refactor 4 below.

#### f. Chains of effects

Effect A sets state that starts effect B. B sets state that starts effect C. Each step is a separate render and commit, and the logic is spread across the file. For example, a new size sets the price, the price sets the shipping, and the shipping sets the total. That's three extra renders for one tap. Calculate the whole next state in the event handler (or in a reducer) at once.

#### g. Notifying a parent about a change

```tsx
// Before
useEffect(() => { onFollowChange(isFollowing); }, [isFollowing, onFollowChange]);
```

This runs on mount, so the parent hears about a follow that never happened. It also runs when the parent passes a new `onFollowChange` function. Call `onFollowChange` **in the same handler that changes the state**. Or move the state into the parent, so the parent controls the child. See refactor 5 below.

#### h. Passing data up to a parent

A child fetches data and sends it up to the parent through an effect. But in React, data flows down. For example, the stats strip and the page header may both need Priya's follower count. Let the parent fetch it and pass it down.

#### i. Initialising the application

See section 9: do it at module level, not in a component effect.

#### j. Fetching data

Fetching in an effect is allowed, and correct if you add cleanup. But it is the hard way:

- effects do not run on the server, so the first HTML is empty;
- parent and child effects fetch one after another (a **waterfall**);
- there is no cache, so the Back button fetches everything again;
- there is no removal of duplicate requests, no retry and no background update;
- you handle races yourself, every time.

Choose in this order:

1. your **framework's data loading** (route loaders, or Server Components in [Chapter 12](#react-server-components));
2. a **browser cache library** such as TanStack Query ([Chapter 8](#react-server-state));
3. `use()` with a promise that is created outside render and cached.

If you do fetch in an effect, always clean up.

#### k. Subscribing to an external store

Use `useSyncExternalStore` (section 11). Do not use an effect that copies the store into state.

#### Where analytics events belong

The "fires twice" panic taught PulseStream a simple rule for where to put events:

| Event | Where it goes | Why |
|---|---|---|
| `profile_view` | One effect keyed on the profile ID, or the router's page-view hook | It's caused by the page being shown |
| `buy_clicked` | The click handler | It's caused by a click |
| `purchase_completed` | The handler, after the order succeeds; ideally also server-side | It's caused by a successful action, and the server knows for sure |
| `video_impression` | An IntersectionObserver hook ([Chapter 6](#react-custom-hooks)) | It is caused by the video becoming visible |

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

Read the column "When NOT to use" first. Its first row alone covers 106 of the 118 effects without an outside system: derived data, click logic, resets and messages to a parent.

| Tool | Why it exists | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `useEffect` | Keep outside systems in step after commit | Sockets, timers, browser APIs, widgets, analytics page views | Derived data, event logic, resetting state, telling parents | Does not delay drawing; one place for setup and cleanup | Easy to misuse. Dependencies and closures need care. |
| `useLayoutEffect` | Read layout and adjust before drawing | Measuring, placing tooltips, avoiding flicker | Anything that does not need layout before drawing | No flicker | Delays drawing. Does not run on the server. |
| `useInsertionEffect` | Insert styles before layout is read | CSS-in-JS library internals | Application code | Correct style ordering | Can't set state; no refs yet |
| `useEffectEvent` | Read latest values inside effects without restarting | Socket and timer functions that read settings or props | Calling from handlers or render; hiding real dependencies | Fewer reconnects; honest dependency lists | Only callable from effects. Needs React 19.2. |
| `useSyncExternalStore` | Read changing outside data without tearing | Browser APIs, storage, third-party stores | React state you own | Same values under concurrent rendering; server value | The value and `subscribe` must be stable |
| Fetch in `useEffect` | It is the basic tool that other tools are built on | Small apps, single widgets, learning | Most data loading in live apps | No extra libraries | Races, waterfalls, no cache; empty server HTML |

### Common mistakes

1. **Thinking in mount and unmount.** "Run on mount" with `[]` and a hidden lint warning. Ask what outside thing the effect matches.
2. **Hiding `exhaustive-deps`.** This is the biggest cause of stale closures. Fix the code, not the warning.
3. **Using objects, arrays or functions made during render as dependencies.** The effect runs on every render. With a `setState` inside, it loops.
4. **No cleanup** for listeners, timers, sockets, observers or fetches.
5. **Ignoring races.** Any effect that fetches by a changing key needs an ignore flag or `AbortController`.
6. **Treating an `AbortError` as a failure** and showing "Something went wrong" while the user is only typing.
7. **Copying props into state with an effect**, when you could calculate during render.
8. **Ref guards against Strict Mode** (`if (ran.current) return`). They hide missing cleanups.
9. **`setState` in an effect with no dependency array.** This loops at once. React's development warning ("Maximum update depth exceeded") catches direct loops. It misses a loop through the network, like Rohan's, because each update arrives later, as a new task.
10. **`async` effect functions.** `useEffect(async () => ...)` returns a promise, not a cleanup. Define an async function inside and call it, or use `.then`.
11. **Using `useLayoutEffect` "to be safe".** It delays drawing. Use it only for measuring.

### Legacy vs modern

| Class component | Modern equivalent |
|---|---|
| `componentDidMount` + `componentDidUpdate` + `componentWillUnmount` for one subscription | One `useEffect` with setup, cleanup and deps |
| Comparing `prevProps.roomId !== this.props.roomId` by hand | The dependency array (and the linter checks it) |
| `getDerivedStateFromProps` | Calculate during render; `key` to reset; store IDs not objects |
| `this.state` read in a callback (always latest, so no stale closures, but open to races) | Snapshots plus functional updates, Effect Events or refs |
| Subscriptions in `componentDidMount` with tearing risk | `useSyncExternalStore` |
| `shouldComponentUpdate` to stop effect-like work | Not needed: effects are skipped when deps are unchanged |

> **Legacy vs modern:** Classes read `this.props` and `this.state`, which always hold the *latest* values. That avoided stale closures, but caused the opposite bug. A slow callback could read props that had changed in the meantime. This is the "follow the wrong user" bug from Dan Abramov's post "How Are Function Components Different from Classes?". Function components chose snapshots. They give clear tools for when you really want the latest value.

### Other frameworks

| Framework | Effect primitive | How dependencies are found |
|---|---|---|
| React | `useEffect` | Declared explicitly in an array; checked by lint and (for memoisation) the compiler |
| Vue 3 | `watchEffect`, `watch` | Tracked automatically from reactive reads |
| Svelte 5 | `$effect` | Tracked automatically from runes read during the effect |
| Solid | `createEffect` | Tracked automatically from signals read |
| Angular | `effect()` with signals | Tracked automatically from signals read (the Angular track covers it) |

> **Meera:** "The others find their dependencies by themselves. Why do we still write a list?"
>
> **You:** "They use signals, values that track who reads them. You can't forget one. But you can add one by accident."
>
> **Karan:** "For example, you only read the sound setting, and now the chat restarts with it. So they need a way out, `untracked` or `untrack`."

`useEffectEvent` solves the same problem in React. React chose written lists and tools that check them.

### How to choose

> **Rule:** Before you write `useEffect`, name the outside system. If you cannot, you do not need an effect. Calculate during render, use a key, or move the code to an event handler.
>
> If you can name it:
>
> - write setup and cleanup as a pair;
> - list every reactive value;
> - move objects inside;
> - put reads that should not restart it into an Effect Event;
> - use a library (TanStack Query, `useSyncExternalStore`) when one already solves your case.

## The production code

First come the repairs, one after another. After that, five effects leave the code completely.

> [!TIP]
> Do not hide a lint warning about dependencies. Change the code so that the value is no longer needed.

All files are TypeScript in strict mode for a Vite + React 19.3 SPA. Components are functions with named exports, typed props and default values for parameters. There is no `React.FC`. It adds nothing that typed props do not give you. It also used to add a hidden `children` prop ([Chapter 2](#react-components) explains this).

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

The profile page renders `<CreatorVideoSearch key={creatorId} creatorId={creatorId} />`. So a new creator starts with an empty box. Every key press still sends a request (the previous one is cancelled). [Chapter 6](#react-custom-hooks) adds `useDebounce`. [Chapter 8](#react-server-state) moves it all to TanStack Query with caching.

> **Aha!** There is no `isLoading` state and no `setIsLoading(true)` at the start of the effect. Loading is **calculated**: "the latest result is not for the current search". This removes a direct `setState` in the effect (which the compiler-based lint rules flag). It also removes all "spinner never stops" bugs.

The states of the search box. All are calculated from `text` and `result`, not stored:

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

The production version also reconnects with growing, slightly random delays ([retries and rate limits](#sd-resilience)). The server side of chat is in the [chat case study](#sd-case-chat).

> **Watch out!** A closed socket fires its `close` event later, as a new task. Without the two lines that empty the listener lists, the *first* socket's late `close` could mark the *second* connection "Chat disconnected" and turn Send off. This happens during Strict Mode's second run. Cleanup must silence the old connection, not only close it.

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

Look at the dependency array: only `roomId`. `setStatus` never changes, `CHAT_URL` is a module constant, `connectionRef` is a ref, and `onMessage` is an Effect Event. The new message is added with a functional update, so it never reads an old `messages` array (war story 1 below shows what happens without it).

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

Each loop takes one trip to the API, about 50 ms. So each tab sends about 20 requests a second. Two thousand open profiles make 40,000. The lint rule had warned that `filters` "makes the dependencies of useEffect change on every render". It was warning number 87 of 140, and nobody read it.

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

Amit released his part of the fix the same night: a limit for each client on the stats address. It is a token bucket: a fixed number of allowed requests that refills. He also added a `Cache-Control: max-age=30` header. Follower counts do not need to be fresher than that.

> **Boundary check:** the request-budget alarm runs only in development, for one tab. It catches one tab sending 20 requests a second. It can never see 2,000 tabs each sending 20 (2,000 × 20 = 40,000 a second). Only the server limit protects against all the tabs together.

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

What happens when Raju's phone drops its connection:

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

> **Watch out!** `navigator.onLine === true` only means the device has *a* network connection. It does not mean PulseStream can be reached (MDN says so clearly). Use it for a hint message, and let failed requests tell you the truth.

### Five refactors that delete effects

> **Rohan:** "Which effects go first?"
>
> **Karan:** "The ones that copy. If you can calculate the value, there is nothing to keep in step."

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

(`filter` returns a new array, so sorting it does not change the `products` prop.)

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
// Bug: every stock refresh (new variants array) wiped Raju's selection.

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

[Chapter 10](#react-forms) and [Chapter 12](#react-server-components) turn this into a React 19 Action with `useActionState`. The idea stays the same: the click causes the work, so the click's handler (or Action) does it.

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

The button may need to keep its own state (for example in a shared design package). Then call `setFollowing(next)` **and** `onFollowChange(next)` together in the click handler. React joins both updates into one render.

### Production guardrails

> **Rajesh:** "Twelve rules? Who will read twelve rules?"
>
> **Karan:** "Nobody, on a Friday evening. So the first rule is a machine. The build stops, even if nobody reads."

- [ ] **The recommended `eslint-plugin-react-hooks` settings are on, and CI (the automatic build) fails on warnings** (`eslint --max-warnings 0`). Nobody reads warning number 87 of 140.
- [ ] **No `eslint-disable` for `exhaustive-deps`** without a review comment. It must say which outside system the effect matches, and why leaving out the dependency is safe. Prefer `useEffectEvent`.
- [ ] **Every effect names its outside system** in a short comment or in the custom hook's name. "None" means delete it.
- [ ] **Every setup has a cleanup**: timers cleared, listeners removed with the same function, sockets closed, observers disconnected.
- [ ] **Every fetch in an effect has `AbortController` or an ignore flag**, and cancelled requests are never reported as errors.
- [ ] **Dependencies are simple values or references known to be stable.** Objects and functions are built inside the effect.
- [ ] **Loading states are calculated**, not set directly at the start of an effect.
- [ ] **`<StrictMode>` wraps the app in development.** Fix double runs with cleanup, never with ref guards.
- [ ] **Where analytics go**: user actions in handlers, page views in one keyed effect or the router, purchases confirmed on the server.
- [ ] **The development request-budget alarm** is in the shared fetch code.
- [ ] **Every public API has a rate limit on the server** ([retries and rate limits](#sd-resilience)). The browser cannot be trusted to protect you.
- [ ] **New data fetching uses TanStack Query** ([Chapter 8](#react-server-state)). Fetching in effects is old code to move over.

## War stories

The first two happened at PulseStream. The third happens in many teams.

> **Production war story:** *The chat that forgot.* In month 4, before these fixes, live chat showed only **one message at a time**. Each new message replaced the last one. The socket handler was added once in an effect and did `setMessages([...messages, incoming])`. It remembered `messages` from the first render, which was an empty array. So every message produced `[incoming]`. On a developer laptop it looked fine, because test rooms were quiet. The fix was one line: `setMessages((previous) => [...previous, incoming])`. A functional update always gets the current state, so it cannot be old.

> **Production war story:** *Thirty timers.* A "live viewers" badge on creator profiles asked the server every 5 seconds with `setInterval` in an effect, with no cleanup. React Router kept the badge's parent on screen between profiles. The effect depended on `creatorId`, so each profile visit added one more timer, and none was removed. A viewer who saw 30 profiles had 30 timers for 30 creators: six requests a second from one unused tab. Users complained about battery life before the API alerts fired. One `return () => clearInterval(id)` fixed it. Strict Mode would have shown two requests on the first page in development, if anyone had looked.

> **Production war story:** *The "run once" guard everywhere (a common public pattern).* React 18 made Strict Mode run effects twice in development. Many teams saw double requests and added `const ran = useRef(false); if (ran.current) return; ran.current = true;` to their effects. The double requests stopped, but real missing cleanups were now hidden. They caused problems later: when navigation reused components, when Fast Refresh mounted them again, and when hidden screens were kept alive. The React team has always advised: fix the cleanup, and for analytics, accept the double call in development.

## Interview corner

Say each answer aloud before you read it. Start with the outside system, for example "the chat server", and only then name the hook.

**Q: What is `useEffect` for, in one sentence?**
It keeps a component in step with an outside system (network, browser APIs, third-party widgets) while it is on screen. Setup starts the work and cleanup stops it. It is not a mount/unmount method and not for changing data shapes. More in [Tier 1](#react-interview-tier1).

**Q: A search box sometimes shows results for an older query. Why, and how do you fix it?**
This is a race: answers can arrive out of order, and the last `setState` wins. Clean up each run. Use an ignore flag set in cleanup, or an `AbortController` cancelled in cleanup, which also stops the request. Even better, use a data library that stores requests by search text. More in [Tier 2](#react-interview-tier2).

**Q: Explain a stale closure in an effect, and three ways to fix it.**
A function created during an old render keeps reading that render's values. An example is a timer set up once that reads `count`. Three fixes:

- functional updates (`setCount((c) => c + 1)`);
- correct dependencies, so the effect sets up again;
- `useEffectEvent` (or a latest-value ref), when the code should read new values without restarting.

**Q: Why does my effect run twice in development? Should I stop it?**
In development, Strict Mode runs setup, cleanup and setup again to prove your cleanup is correct. It never happens in production. Do not block it with a ref. Make cleanup match setup.

**Q: When would you use `useSyncExternalStore` instead of `useEffect` plus `useState`?**
Use it to read a changing source outside React (browser APIs, storage, a third-party store). It avoids tearing during concurrent rendering. It gives the correct value on the first render. It supports a server value for hydration. The value must be stable, and `subscribe` must not change every render. The [practical round](#react-interview-practical) has a coding version, and [Tier 3](#react-interview-tier3) asks how it relates to concurrent rendering.

## Check your understanding

1. An effect depends on `[roomId]`. Raju types 40 characters into chat. How many times does setup run?

<details><summary>Answer</summary>

Zero. Typing changes `draft`, not `roomId`. If the count is 40, something in the list is a new object or function on every render.

</details>

2. Does cleanup see the values from the render that created it, or the latest values?

<details><summary>Answer</summary>

The values from the render that created it. That is why the cleanup for room `general` disconnects `general` after Raju has moved to `sneakers`.

</details>

3. A search box has a 300 ms debounce but no cleanup. Can it still show stale results?

<details><summary>Answer</summary>

Yes. If two requests get past the debounce, a slow older one can still arrive last. Debounce sends fewer requests. Cleanup fixes the order.

</details>

4. Your stats request appears twice in development, the first marked "cancelled". Bug or not?

<details><summary>Answer</summary>

Not a bug: Strict Mode ran setup, cleanup, setup, and your cancel worked. Production sends one.

</details>

5. A chat handler must read the latest `soundOn` without reconnecting. What do you use on React 19.3, and what on 19.1?

<details><summary>Answer</summary>

`useEffectEvent` on 19.2 and later. On 19.1, keep `soundOn` in a ref that an effect updates, and read `ref.current` in the handler.

</details>

6. For an offline banner, would you choose `useEffect` plus `useState`, or `useSyncExternalStore`?

<details><summary>Answer</summary>

`useSyncExternalStore`: correct on the first render, no tearing during concurrent rendering, and a server value for hydration.

</details>

## Key takeaways

1. **An effect keeps an outside system in step.** If you cannot name the system, you do not need the effect.
2. **Think setup and cleanup, not mount and unmount.** Cleanup runs before every restart and at unmount, with the old values.
3. **You declare dependencies; you do not choose them.** Never hide the lint warning. Change the code so the dependency goes away.
4. **Objects and functions made during render are new every time.** Build them inside the effect and depend on simple values.
5. **Every async effect needs race protection**: an ignore flag or `AbortController`. Debouncing alone does not fix races.
6. **Stale closures** come from old snapshots. Fix them with functional updates, honest dependencies, or `useEffectEvent` (19.2) for reads that should not restart.
7. **Strict Mode's double run is a free test**, only in development. Fix cleanups. Do not add guards.
8. **Delete most effects.** Calculate during render, reset with `key` and store IDs. Put event logic and parent updates in handlers. Fetch with a library. Read stores with `useSyncExternalStore`.

## Next steps

- [Chapter 6 · Building reusable custom hooks](#react-custom-hooks)
- [Chapter 8 · Server state with TanStack Query](#react-server-state)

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
