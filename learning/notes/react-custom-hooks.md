---
title: Chapter 6 · Building reusable custom hooks
track: React
date: 2026-12-01
summary: How PulseStream replaced eleven copy-pasted, subtly different bits of debounce, localStorage and IntersectionObserver logic with a small, tested hooks library — the rules of hooks and why they exist, hook API design, useSyncExternalStore-based storage and media queries, retiring useFetch, hooks with the React Compiler, and testing with renderHook.
---

## In short

A custom hook is a function whose name starts with `use` and that calls other hooks. It lets components **share stateful logic** (a debounce timer, a storage subscription, an observer) without sharing the **state** itself: every component that calls it gets its own copy.

This chapter turns PulseStream's eleven copy-pasted variants of the same three ideas, each with its own bug, into a small hooks library. It explains the rules of hooks by showing how React stores hooks inside each component, how to design a hook's inputs and outputs, how to build `useLocalStorage` and `useMediaQuery` correctly on `useSyncExternalStore`, why you should retire `useFetch`, and how to test hooks with `renderHook`.

## The crisis

**Month 8. Monday.**

PulseStream Web is bigger now. Ishaan Kapoor, the CEO, has booked a campaign with Anushka Rathore for **Friday**: the launch of the new infinite **For You** feed. Everyone is shipping fast, and "shipping fast" has meant copying whatever worked last time.

**10:15.** Kunal scrolls the For You feed on his phone in Pune and sees the same three videos twice. Then three times. He reports it with a screen recording.

In the recording you can hear the train announcement behind him, and see his thumb hesitate: a sneaker clip, a cooking clip, a dance clip, then the sneaker clip again, as if the feed has hiccups.

**11:40.** The error tracker lights up: `SyntaxError: "undefined" is not valid JSON` in the search page, **2,300 sessions** with a white screen. Some old code once called `localStorage.setItem("recentSearches", JSON.stringify(undefined))`, which stores the literal string `"undefined"`. The new "recent searches" panel reads it with a bare `JSON.parse`.

**14:05.** Sid (Siddharth Nair), who owns the APIs, pings the frontend channel:

> **Sid:** "The global search bar sends one request per keystroke. I thought it was debounced?"

It is "debounced". Someone wrote `const search = debounce(runSearch, 300)` directly in the component body. Every render creates a brand-new debounced function with its own fresh timer, so nothing is ever cancelled.

**16:30.** Kunal mutes a video in the main player. The mini-player in the corner keeps blaring. Both read `"muted"` from `localStorage`, once, when they mount, and never hear about each other's changes.

**Tuesday, 09:00.** Tejas Iyengar, the senior React developer, runs a few greps across the codebase and posts a table in the team channel:

| # | Component | Logic | Its bug |
|---|---|---|---|
| 1 | `CreatorVideoSearch` | debounce | `setTimeout` without `clearTimeout`: every keystroke fires, just 300 ms late |
| 2 | `GlobalSearchBar` | debounce | `debounce()` called during render: a new timer every render, so no debouncing at all |
| 3 | `DropFilterInput` | debounce | The timer callback reads a stale `filters` object from an old render |
| 4 | `HashtagPicker` | debounce | Timer not cleared on unmount; reopening the picker shows the old query's results |
| 5 | `RecentSearches` | localStorage | Bare `JSON.parse` on `"undefined"`: white screen |
| 6 | `ThemeToggle` | localStorage | Reads once; other tabs never update |
| 7 | `MuteButton` (two copies) | localStorage | Two components with the same key don't sync in the same tab |
| 8 | `CheckoutAddressDraft` | localStorage | `setItem` throws `QuotaExceededError` when storage is full; checkout crashes |
| 9 | `ForYouFeed` | IntersectionObserver | Never disconnects: 140 observers alive after 20 minutes; the next page is fetched 3 times |
| 10 | `VideoAutoplay` | IntersectionObserver | An inline threshold array in the dependencies: a new observer every render |
| 11 | `LazyThumbnail` | IntersectionObserver | Observes `ref.current` in a `[]` effect: thumbnails that mount later never load |

**Tuesday, 10:00.**

> **Mihir Agarwal (junior React developer):** "I fixed the debounce in the search box last month. Then I copied that fix into the hashtag picker."
>
> **Tejas:** "Which fix? There are four debounces and they're all different. You fixed one and copied a different one."
>
> **Ira Deshpande (CTO):** "So it's one bug, eleven times?"
>
> **You:** "It's three pieces of logic written eleven times, with eleven different bugs. We don't need eleven fixes. We need a handful of hooks, each written once, tested once and used everywhere."
>
> **Ishaan:** "The For You feed launches on Friday."
>
> **You:** "Then `useIntersectionObserver` goes first."

> **Aha!** Copy-paste doesn't copy code. It copies **one moment** of the code, bugs included, and then every copy evolves on its own. A custom hook is how React lets you keep one copy of the *logic* while every component keeps its own *state*.

## How it works in plain English

### 1. A custom hook shares logic, not state

**In plain English:** a custom hook packages "how to do something" so many components can reuse it. Each component that uses it still keeps its own values.

**The everyday analogy:** a custom hook is a **recipe**, not a **meal**. If two friends follow the same cake recipe, they get two cakes. Eating one doesn't make the other disappear.
Where the analogy breaks: anything written **outside** the recipe, at module level in the hook's file, is one shared pantry. All callers use it.

When `GlobalSearchBar` and `HashtagPicker` both call `useDebounce`, they both run the same code, but each gets its own `useState` cell and its own timer:

```mermaid
flowchart TB
  subgraph Recipe["One hook definition"]
    H["useDebounce<br/>useState plus useEffect"]
  end
  subgraph A["GlobalSearchBar fiber"]
    A1["its own debounced value"]
    A2["its own timer"]
  end
  subgraph B["HashtagPicker fiber"]
    B1["its own debounced value"]
    B2["its own timer"]
  end
  H -.->|"called by"| A1
  H -.->|"called by"| B1
```

There's no magic. React doesn't even know your custom hook exists. It only sees the built-in hooks (`useState`, `useEffect`, `useSyncExternalStore`...) that your hook calls, as if you'd written them inline in the component.

So what if two components really need the **same** value, like the muted setting? Then the state must live in one place that both read: React Context or a store ([Chapter 7](#react-context-state)), or an external source such as `localStorage` that each hook *subscribes* to. Our `useLocalStorage` works that way: each call has its own subscription, but they all subscribe to the same storage.

**A real-life worked example:** Kunal types "jordan" in the global search bar while the hashtag picker, open in a side panel, still holds "#sneak". Two `useDebounce` calls, two timers: the search settles 300 ms after "n", and the picker's value never moves because its input didn't change. Neither can cancel or overwrite the other.

> **Boundary check:** "each call gets its own state" covers only what the hook stores with React's hooks. Module-level variables in the hook's file are shared by every caller, every tab component and every test. That's deliberate for `memoryFallback` in `useLocalStorage`, and a bug anywhere you didn't mean it.

**Edge cases and exceptions:**

- **One component, two calls.** `useDebounce(text, 300)` and `useDebounce(text, 1000)` in one component give two independent states. That's fine, and it's why React matches hooks by order, not by name.
- **Shared module state in tests.** A module-level cache in a hook survives between tests. Expose a reset for tests, or keep state in React.

### 2. The rules of hooks, and why they exist

**In plain English:** React remembers each hook's data by the order the hooks were called, so that order must be identical on every render. The two rules exist only to protect that order.

The two rules, from react.dev:

1. **Only call hooks at the top level** of a component or custom hook. Not inside conditions, loops, nested functions, `try`/`catch` blocks, event handlers, or after an early `return`.
2. **Only call hooks from React function components or other custom hooks.** Not from plain functions or class components.

(`use()`, from React 19, is the one exception to rule 1: it can be called inside conditions and loops. It still has to be called from a component or hook.)

The rules make sense once you see where React keeps hook state. Every component instance on screen has a **fiber** ([Chapter 1](#react-how-it-works)). The fiber keeps a simple **list of hook cells**, in the order the hooks were called. React doesn't know hook names. It identifies each hook purely by **position**: "the first hook call gets cell 1, the second gets cell 2".

Here's the search panel's fiber after its first render:

```text
SearchPanel fiber: hooks list, in call order

cell  called by                stores
1     useState                 text = "jordan"
2     useDebounce              debounced = "jord"
        > useState
3     useDebounce              the timer effect and its
        > useEffect            deps ["jordan", 300]
4     useLocalStorage          the captured fallback []
        > useState
5     useLocalStorage          the subscribe function
        > useCallback
6     useLocalStorage          the stored string
        > useSyncExternalStore
...
```

On the next render, React walks the same list, handing cell 1 to the first hook call, cell 2 to the second, and so on.

Now imagine Mihir writes this:

```tsx
const [text, setText] = useState("");
if (isSignedIn) {
  const [recent] = useLocalStorage<string[]>("recent", []); // conditional hook
}
const debounced = useDebounce(text, 300);
```

When Kunal signs out, the `useLocalStorage` calls are skipped, and every hook after them shifts up. `useDebounce`'s `useState` is handed the cell that used to belong to `useLocalStorage`. The wrong data goes to the wrong hook. React detects the mismatch and throws errors like "Rendered fewer hooks than expected" or warns that it "detected a change in the order of Hooks".

Here's the shift, cell by cell:

```mermaid
flowchart LR
  subgraph signedIn["Render while signed in"]
    a1["Cell 1<br/>useState for text"]
    a2["Next cells<br/>hooks inside useLocalStorage"]
    a3["Last cells<br/>hooks inside useDebounce"]
  end
  subgraph signedOut["Render after sign-out"]
    b1["Cell 1<br/>useState for text"]
    b2["Next cells<br/>hooks inside useDebounce"]
    b3["Last cells<br/>never reached"]
  end
  a1 -->|"same hook, same cell"| b1
  a2 -->|"useDebounce is handed the recent-searches cells"| b2
  a3 -.->|"left over, so React throws or warns"| b3
```

**The everyday analogy:** think of a **coat check with numbered tickets but no names**. You get coat number 2 because you were second in line. If someone ahead of you skips the queue one evening, everyone behind them walks home with the wrong coat.
Where the analogy breaks: a coat check might notice a mismatched coat. React notices only when the **count** of hooks changes; if two swapped hooks happen to store the same kind of value, you get silently wrong data, not an error.

**Why didn't React just use names or keys?** The React team explained the choice when hooks launched (Dan Abramov's "Why Do React Hooks Rely on Call Order?"): keys collide. If two custom hooks each use a state called `"value"`, or one component calls `useDebounce` twice, names need namespacing, and every hook calling another hook makes it worse. Call order makes composition free: any hook can call any other hook any number of times, with no naming scheme at all.

The `react-hooks/rules-of-hooks` lint rule catches violations. Keep it at error level.

> **Boundary check:** the rules are about **call order**, not values. A hook may receive different arguments every render, and that's fine. What's never fine is calling a hook only sometimes. The linter catches the common shapes, but not every dynamic one.

**Edge cases and exceptions:**

- **The early return.** `if (!drop) return <Skeleton />;` placed **above** a hook call is the most common real violation. Move every hook above the first return.
- **Choosing a hook at runtime.** `const useSource = isLive ? useLiveCount : useStaticCount; useSource(id);` keeps the count of calls but swaps their meaning when `isLive` flips, and lint may not see it. Call both, or split into two components.
- **Hooks inside `try`.** Not allowed: if the hook throws, the calls after it are skipped. Let errors go to an Error Boundary.

> **Mini-challenge:** spot the bug.
>
> ```tsx
> function DropBadge({ drop }: { drop?: Drop }) {
>   if (!drop) return null;
>   const isNarrow = useMediaQuery("(max-width: 480px)");
>   return <Badge compact={isNarrow}>{drop.title}</Badge>;
> }
> ```

<details><summary>Answer</summary>

The hook runs only when `drop` exists. When a Drop loads after a first render without one, React sees one more hook than last time and throws ("Rendered more hooks than during the previous render"). Call `useMediaQuery` before the early return.

</details>

> **Legacy vs modern:** Vue's composables and Solid's primitives don't have this rule, because their component setup function runs **once**. React re-runs the whole component function on every render, and that's exactly why it needs stable call order.

### 3. Designing a hook's API

**In plain English:** a shared hook is used by people who didn't write it, so its name, inputs and outputs must be obvious and hard to misuse, like any public API.

**The everyday analogy:** a hired car. You expect the pedals where they always are and the indicator on the left stalk; nobody reads a manual. Where the analogy breaks: a car's controls never change shape under you, but a hook that returns a new object every render quietly changes under its callers.

A hook is a small public API. Design it like one.

**Naming.**
- Start with `use` followed by a capital letter (`useOnlineStatus`). The linter and the React Compiler both recognise hooks by that prefix.
- Name **what it gives you**, not how it works: `useMediaQuery`, not `useMatchMediaEffect`.
- If a function doesn't call any hooks, **don't** prefix it with `use`. `formatViewerCount` is a plain function. Calling it `useFormatViewerCount` would make the linter enforce hook rules on something that doesn't need them.

**Inputs.**
- Required inputs are positional: `useDebounce(value, delayMs)`.
- Optional configuration goes in an **options object** with defaults: `useIntersectionObserver({ rootMargin: "800px 0px", once: true })`. Destructure it into primitives inside the hook, so the object itself never ends up in a dependency array.
- Prefer primitives. An object or array argument created inline is new every render (as [Chapter 5](#react-effects) showed).
- Callbacks you receive (`onChange`) should be called with the **latest** version without re-subscribing: an Effect Event inside effect-driven hooks, or the latest-callback ref for functions called from handlers.

**Outputs.**

| Return a... | When | Example |
|---|---|---|
| Tuple | It mirrors `useState` and callers will rename it | `const [muted, setMuted] = useLocalStorage("muted", true)` |
| Object | Three or more values, or values callers often ignore | `const { ref, isIntersecting, entry } = useIntersectionObserver()` |
| Single value | There's one thing to return | `const isOnline = useOnlineStatus()` |

- **Returned functions should be stable** (the same function every render), so callers can put them in dependency arrays safely.
- **Returned objects** that callers might pass to effects should either be memoised or documented as "new every render".
- **Generics** let TypeScript infer types from inputs: `useLocalStorage("muted", true)` returns a `boolean` without anyone writing `useLocalStorage<boolean>`.

**Never touch `window` during render.** A hook that reads `window.localStorage` in its function body crashes during server rendering ([Chapter 12](#react-server-components)) and can cause hydration mismatches. Read browser APIs in effects or through `useSyncExternalStore` with a server snapshot.

**A real-life worked example: bug 10, before and after.** `VideoAutoplay` called `useIntersectionObserver({ threshold: [0, 0.5, 1] })`. The inline array was new every render, so the effect tore down and rebuilt the observer each time the parent re-rendered: on a busy live page, several times a second (illustrative). With `threshold: 0.6`, a primitive, or a module-level constant array, the observer is built once per element.

> **Boundary check:** "stable outputs" is a promise you must keep with `useCallback`/`useMemo` (or the compiler), and document. Once a hook is shared, changing what it returns, or its identity guarantees, is a breaking change for every caller.

**Edge cases and exceptions:**

- **Generics widen literals.** `useLocalStorage("ps:theme:v1", "light")` infers `string`, so `setTheme("purple")` compiles. Pass the type: `useLocalStorage<Theme>(...)`.
- **Tuples need `as const`.** Without it, `return [value, setValue]` is inferred as an array of a union, and callers lose their types. The production hook ends with `as const`.

> **Watch out!** Don't write "lifecycle" hooks like `useMount(fn)`, `useEffectOnce(fn)` or `useUpdateEffect(fn)`. react.dev explicitly advises against them. They hide the dependency array from the linter, and they push you back into "run this on mount" thinking. Write hooks named after their purpose (`useChatRoom`, `useOnlineStatus`), not after when they run.

### 4. Debouncing a value vs debouncing a callback

**In plain English:** debouncing means "wait until things go quiet, then act once". You can debounce a **value** (show me the settled text) or a **function** (run this once typing stops).

**The everyday analogy:** a lift door that waits a few seconds after the last person steps in, and restarts its wait every time someone else arrives. Where the analogy breaks: a lift eventually leaves. A debounce under non-stop input (a live counter ticking every 200 ms into a 300 ms debounce) never fires at all; that's when you want a throttle.

Two different tools, often confused:

```text
time     key     text      useDebounce(text, 300)
0 ms     j       j         j
80 ms    o       jo        j
160 ms   r       jor       j
240 ms   d       jord      j
320 ms   a       jorda     j
400 ms   n       jordan    j
700 ms   -       jordan    jordan  (300 ms after
                                    the last key)
```

- **`useDebounce(value, delay)`** gives you a **value** that lags behind. The input stays instant; something downstream (a query key, a filter) only sees the settled value. Use it when the thing that should wait **reads a value**.
- **`useDebouncedCallback(fn, delay)`** gives you a **function** that only really runs after calls stop for `delay`. Use it when the thing that should wait is **an action you trigger from a handler**: autosaving a draft, sending a "typing…" signal, logging a search.

**A real-life worked example: requests to Sid's API for "jordan".** Six keystrokes, 80 ms apart:

| Version | Requests sent | When |
|---|---|---|
| No debounce | 6 | One per keystroke |
| Bug 1 (`setTimeout`, no `clearTimeout`) | 6 | Each 300 ms late |
| Bug 2 (`debounce()` during render) | 6 | Each 300 ms late |
| `useDebounce(text, 300)` | 1 | At 700 ms, for "jordan" |

Bug number 2 in the crisis table is the classic way to get the callback version wrong:

```tsx
function GlobalSearchBar() {
  const search = debounce(runSearch, 300); // a NEW debounced function, with a NEW timer, every render
  return <input onChange={(e) => search(e.target.value)} />;
}
```

Each keystroke updates state, causing a render, creating a fresh `search` with a fresh empty timer. Nothing is ever cancelled. A debounced function must keep the **same identity across renders**, and it must still call the **latest** `runSearch` (which may read new props). `useDebouncedCallback` solves both: a stable function created once (per delay), and a ref holding the latest callback.

> **Watch out!** You might think `useEffectEvent` ([Chapter 5](#react-effects)) is perfect for "always call the latest callback". It isn't allowed here: Effect Events may only be called from inside effects, and a debounced function is called from event handlers. For handler-driven code, the latest-callback ref pattern is still the right tool. Update the ref in a layout effect, never during render.

> **Boundary check:** debouncing delays the **first** result too: a viewer who types one word and stops still waits 300 ms. It also doesn't cancel a request already in flight; TanStack Query's `signal` does that ([Chapter 8](#react-server-state)).

**Edge cases and exceptions:**

- **Unmount with a call pending.** By default `useDebouncedCallback` drops it. For autosave, pass `flushOnUnmount: true`, or the last 800 ms of a creator's bio is lost when they navigate away.
- **The delay changes mid-wait.** A new `delayMs` creates a new debounced function, and the cleanup cancels (or flushes) the old one's pending call. Keep delays constant unless you mean it.

### 5. `useLocalStorage`, done properly

**In plain English:** `localStorage` is a small key-value box in the browser that survives reloads. Reading it safely means surviving bad data, full storage, the server (which has none) and other tabs changing it under you.

**The everyday analogy:** a whiteboard in the hallway of a block of flats. Every flatmate can read and write it. When someone writes, the doorbell rings in every **other** flat (the `storage` event), but not in the writer's own flat, so our hook rings its own bell (the same-tab event). Where the analogy breaks: a whiteboard can't throw an error when it's full. Storage can, and does.

The copies in the crisis table each did some version of this:

```tsx
const [muted, setMuted] = useState(() => JSON.parse(localStorage.getItem("muted") ?? "true"));
useEffect(() => {
  localStorage.setItem("muted", JSON.stringify(muted));
}, [muted]);
```

Count the problems:

1. **Bad JSON crashes the app** (`"undefined"`, truncated writes, values from an old version).
2. **Full or blocked storage throws** on `setItem` (`QuotaExceededError`, or storage disabled by browser settings).
3. **Server rendering crashes**: there's no `localStorage` on the server.
4. **Two components with the same key don't sync** in the same tab. Each has its own `useState`.
5. **Other tabs never sync.** The browser fires a `storage` event in *other* tabs when one tab writes, but nobody listens.
6. **Stale identity**: an inline default like `[]` is a new array every render.

The insight: **`localStorage` is an external store**, so read it with `useSyncExternalStore` ([Chapter 5](#react-effects)):

- **`subscribe`** listens to the browser's `storage` event (changes from other tabs) **and** a custom same-tab event that our setter dispatches (changes from this tab).
- **`getSnapshot`** returns the **raw string** from storage. A string is a primitive, so an unchanged value is always "the same snapshot", and React never loops.
- **`getServerSnapshot`** returns `null`, so the server and the hydrating client both render the fallback, then the client updates to the stored value right after hydration. No mismatch.
- The **parsing** happens in `useMemo` keyed on the raw string, inside a `try`/`catch`, with an optional type guard. Broken data gives you the fallback, not a white screen.

```mermaid
sequenceDiagram
  participant A as Tab A main player
  participant M as Tab A mini player
  participant S as localStorage
  participant B as Tab B player
  A->>S: setItem muted false
  A->>M: same-tab event for key muted
  M->>S: getItem muted, then re-render
  S-->>B: browser fires a storage event
  B->>S: getItem muted, then re-render
  Note over A,S: the storage event never fires in the tab that wrote
```

**A real-life worked example: the 2,300 white screens, replayed.** Storage holds the string `"undefined"` under `recentSearches`. Old code: `JSON.parse("undefined")` throws during render and the search page goes blank. New hook: `parseStored` catches it and returns `[]`, so the panel simply shows no recent searches. And because the new key is `ps:recent-searches:v1`, the poisoned old key is never read at all.

> **Boundary check:** `localStorage` is **synchronous**, so a large read or write blocks the main thread, and the quota is small and varies by browser (check MDN). It suits small preferences, not caches of feed data; that's what the 4 MB war story below learned.

**Edge cases and exceptions:**

- **Two tabs write at once.** The last write wins, and each tab then hears the other's `storage` event. Fine for "muted"; wrong for anything that must merge, such as a cart, which belongs on the server.
- **JSON can't round-trip everything.** `Date` becomes a string, `Map` becomes `{}`, `undefined` disappears inside objects. Store plain JSON shapes and validate on read.
- **Blocked storage.** Some privacy settings make every access throw. `readRaw` and `writeRaw` catch it, and the memory fallback keeps the tab working.

> **Watch out!** `localStorage` is readable by **any script on your origin**, including a compromised npm package. Store preferences (muted, theme, recent searches), never tokens or personal data. [Chapter 15](#react-security) tells the story of the dependency that went looking for them.

### 6. `useFetch`, and why to retire it

**In plain English:** a home-made data-fetching hook handles one request well, but a real app needs caching, sharing, retries and refreshing across many screens. Libraries already do that properly.

**The everyday analogy:** making your own ghee. It teaches you exactly how butter behaves, and it's satisfying, but no restaurant serving 500 covers a night makes it fresh for every dish. Where the analogy breaks: home-made ghee doesn't get worse at scale; a hand-written fetch layer does, one missing feature at a time.

Almost every React codebase grows a `useFetch(url)` hook. Writing one correctly teaches a lot: it needs an `AbortController` for races, a derived `pending` state, error handling, a `refetch`, and protection against an inline `parse` function triggering a refetch on every render. The production code below has a careful version.

Then look at what it still **doesn't** do:

| Need | Hand-written `useFetch` | TanStack Query |
|---|---|---|
| Ignore stale responses (races) | You write it, every time | Built in: results are stored per query key |
| Cache between screens | No: Back refetches everything | Yes, with `staleTime` and `gcTime` |
| Deduplicate identical requests | No: six components, six requests | Yes: one request, six subscribers |
| Retry failed requests | No | Yes, with backoff (configurable) |
| Refresh in the background | No | Refetch on focus, reconnect or interval |
| Update after a mutation | Manual `refetch` wiring | `invalidateQueries`, optimistic updates |
| Pagination, infinite scroll | Write it yourself | `useInfiniteQuery` |
| Prefetch before navigation | No | `prefetchQuery`, route loaders |
| Devtools | No | Yes |

So the rule at PulseStream became: **`useFetch` is a teaching tool. Production data fetching uses TanStack Query** ([Chapter 8](#react-server-state) covers it in depth), or Server Components once PulseStream Web moves to Next.js ([Chapter 12](#react-server-components)). A lint rule blocks new imports of `useFetch`.

**A real-life worked example:** the creator page header, follow button, stats strip, avatar, share sheet and "more from this creator" row each need the creator. With `useFetch`: 6 components, 6 identical requests, 6 loading spinners. With `useQuery(creatorQuery(handle))`: 1 request, 6 subscribers, and pressing Back shows cached data instantly.

> **Boundary check:** TanStack Query is for **server** state. Don't use it to hold client-only values such as "is the menu open"; that's `useState` or a store ([Chapter 7](#react-context-state)).

### 7. `useIntersectionObserver`: infinite scroll and autoplay

**In plain English:** instead of checking positions on every scroll, you ask the browser to tell you when an element comes into view.

**The everyday analogy:** a lifeguard watching a rope across the pool, instead of you shouting "Am I past it yet?" every second. `rootMargin: "800px 0px"` moves the rope 800 px further out, so the next page starts loading before Kunal reaches the end. Where the analogy breaks: the lifeguard sees through people. An element hidden behind a modal still counts as "visible".

`IntersectionObserver` is a browser API that tells you when an element enters or leaves the viewport (or a scrolling container), without you listening to scroll events. PulseStream uses it for three things:

- **Infinite scroll**: an invisible "sentinel" element at the bottom of the feed. When it comes within 800 px of the viewport, load the next page.
- **Autoplay**: play a video when 60% of it is visible; pause it when it scrolls away.
- **Lazy thumbnails and impressions**: load an image, or log a `video_impression`, the first time something is seen.

Three design decisions fix the three bugs in the crisis table:

1. **The element lives in state, set by a callback ref.** Bug 11 observed `ref.current` inside a `[]` effect. If the element rendered later (after data loaded), the effect had already run with `null` and never ran again. A callback ref that stores the element in state means "the element changed" is a normal state change, and the effect re-runs.
2. **Options are primitives in the dependency list.** Bug 10 passed `threshold: [0, 0.5, 1]` inline, a new array every render. A single number is a primitive; an array must be a module-level constant.
3. **Cleanup always disconnects.** Bug 9 never did, so every re-render added another observer, and each one called `fetchNextPage`.

The `onChange` callback runs through an Effect Event, so it always sees the latest `hasNextPage` and `isFetchingNextPage` without recreating the observer.

> **Aha!** When you call `observe()`, the observer reports the element's current state once, straight away. So remounting the sentinel (by giving it `key={pages.length}`) re-checks "is the bottom still visible?" after each page loads. That fixes the classic infinite-scroll stall where a short page leaves the sentinel on screen and no new event ever fires.

Here's the remount trick on a short page:

```mermaid
sequenceDiagram
  participant F as For You feed
  participant S as FeedSentinel
  participant IO as IntersectionObserver
  participant Q as useInfiniteQuery
  F->>S: render after the last video, keyed by the page count
  S->>IO: observe, with rootMargin 800px
  IO-->>S: within 800px of the viewport
  S->>Q: fetchNextPage
  Q-->>F: a short page arrives
  F->>S: the key changes, so the sentinel remounts
  S->>IO: observe the new element
  IO-->>S: reports at once, still visible
  S->>Q: fetchNextPage again, so no stall
```

**A real-life worked example: bug 9, counted.** The old `ForYouFeed` created an observer on every render and never disconnected. After 20 minutes Kunal's phone had 140 live observers on the same sentinel; one scroll past it fired 140 callbacks, and three of them got in before `isFetchingNextPage` turned true: the next page, fetched three times, is the repeated videos he recorded. With cleanup there is exactly one observer per sentinel.

> **Boundary check:** callbacks are **asynchronous** (they arrive after layout, not during the scroll), and visibility is geometric only. Use the observer for "roughly when", never for exact pixel positions or "is a human looking at this".

**Edge cases and exceptions:**

- **`display: none` never intersects.** A sentinel inside a collapsed tab won't fire until the tab opens.
- **Scrolling containers.** If the feed scrolls inside a `div`, pass that element as `root`; otherwise `rootMargin` is measured against the viewport and the 800 px head start never happens.
- **Background tabs.** Browsers may delay callbacks in hidden tabs, so an impression logged "on view" can arrive late. Timestamp impressions when they fire.

### 8. `useMediaQuery`

**In plain English:** a media query asks the browser a yes/no question about the screen or the user's settings ("is it wider than 1,024 px?", "do they want less motion?"), and the answer can change while the page is open.

**The everyday analogy:** a weather vane on the roof that everyone in the building can glance at, and that turns when the wind changes. Where the analogy breaks: on the server there is no roof. You must guess the wind, and the guess shows for a moment.

`window.matchMedia("(prefers-reduced-motion: reduce)")` is another external store: it has a current value (`.matches`) and a `change` event. So it's another job for `useSyncExternalStore`, with a server snapshot you choose.

Two rules of use:

- **Use CSS for layout.** A media query in CSS costs nothing and can't flash. Use `useMediaQuery` for **behaviour**: whether to autoplay, whether to show a bottom sheet or a side panel component, whether to load a heavy desktop-only chart.
- **Pick the server default carefully.** On the server there's no screen. If you default to `false` for `(min-width: 1024px)`, desktop users see the mobile behaviour for a moment after hydration. Choose the default that's least harmful when wrong.

**A real-life worked example:** Kunal turns on "Reduce motion" in his phone's settings while the feed is open. `matchMedia` fires `change`, `useMediaQuery` returns `true`, and every `AutoplayVideo` re-renders with `enabled: false`, disconnecting its observer. No reload, no new autoplay.

> **Boundary check:** the hook reports the **current** answer; it can't make layout decisions flash-free during server rendering. Layout belongs in CSS, where no guess is needed.

**Edge cases and exceptions:**

- **jsdom has no `matchMedia`.** Tests must mock it (see the "Try this yourself" in section 14).
- **Very old Safari.** Versions before 14 only support the deprecated `addListener`. Check your browser support list before dropping it.

### 9. `useEventListener`

**In plain English:** `useEventListener` attaches a listener when the component appears, always calls your newest handler, and removes exactly that listener when the component goes.

**The everyday analogy:** a security guard issued a numbered badge. To dismiss them you must hand back **that** badge; a different badge with the same name dismisses nobody. `removeEventListener` works the same way: same function, same capture flag. Where the analogy breaks: a guard who's never dismissed eventually goes home. A forgotten listener runs until the tab closes.

Adding a window or document listener in an effect is easy to get almost right: forget the cleanup, pass a different function to `removeEventListener`, or re-add the listener on every render because the handler is new each time. `useEventListener` packages the correct version:

- the listener is added in an effect and removed in its cleanup with the **same** function and capture flag;
- the handler goes through `useEffectEvent`, so it always sees the latest props and state, and passing an inline arrow doesn't re-add the listener;
- TypeScript overloads give you a correctly typed event: `useEventListener(window, "keydown", (event) => ...)` types `event` as `KeyboardEvent`.

Before React 19.2, libraries did the same with a ref holding the latest handler, updated in a layout effect. You'll see that version in older code and in `useDebouncedCallback`.

> **Boundary check:** a ref target is read when the effect runs, so an element that mounts later is missed unless you keep it in state. And a `passive: true` listener can't call `preventDefault()`; the browser ignores it.

**Edge cases and exceptions:**

- **Mismatched capture flag.** Adding with `{ capture: true }` and removing without it leaves the listener attached. The hook passes the same `capture` to both.
- **`once` plus cleanup.** A `once` listener removes itself after firing; removing it again in cleanup is harmless.

### 10. `usePrevious` and its caveats

**In plain English:** `usePrevious` answers "what was this value before it last changed?", which is how you draw a ▲ or ▼ next to a number.

**The everyday analogy:** a cricket scoreboard's "last over" line. It should show the score at the end of the previous over, not whatever was on the board a second ago. Where the analogy breaks: React has no "overs". If you don't define "previous" as "previous **different** value", any unrelated re-render becomes a new over.

"What was this value last time?" sounds simple. The popular version is:

```tsx
function usePrevious<T>(value: T) {
  const ref = useRef<T>(undefined);
  useEffect(() => {
    ref.current = value;
  });
  return ref.current; // reading a ref during render
}
```

It mostly works, but it **reads a ref during render**, which the Rules of React forbid: refs aren't part of the render snapshot, so with concurrent rendering or the React Compiler's memoisation the result can be wrong or stale. It also returns "the value from the previous **render**", which is often the same as the current value (any unrelated re-render updates it).

The rules-friendly version keeps the last two **different** values in state and updates them during render when the value changes. That's React's documented "adjust state while rendering" pattern: React immediately re-runs the component with the new state before rendering children. The production code below uses it.

**A real-life worked example:** the viewer count moves from 180,412 to 180,519, then the parent re-renders for an unrelated reason (the theme toggles):

| Render | `count` | Ref version returns | State version returns | Arrow |
|---|---|---|---|---|
| Tick | 180,519 | 180,412 | 180,412 | ▲ both |
| Theme toggle | 180,519 | 180,519 | 180,412 | Ref: none. State: still ▲ |

And before reaching for `usePrevious` at all, ask whether you really need the previous value. Often you're "reacting to a change", which is better done in the event handler that caused the change, or by deriving what you need during render.

> **Boundary check:** the state version costs one immediate extra render each time the value changes. Fine for a counter; think twice for a component that renders a 5,000-row list.

**Edge cases and exceptions:**

- **Objects new every render.** `usePrevious(filters)` where `filters` is rebuilt each render "changes" every time. Pass a primitive or an ID.
- **`NaN` is equal to itself here.** `Object.is(NaN, NaN)` is `true`, so a value stuck at `NaN` doesn't loop.

### 11. Hooks that wrap Context

**In plain English:** a small hook in front of a context gives callers a clear error when the provider is missing, and a single place to change things later.

**The everyday analogy:** a receptionist who says "Accounts is in the other building" instead of letting you wander the corridors. Where the analogy breaks: the receptionist can't make Accounts any faster. The hook fixes errors, not context re-render costs ([Chapter 7](#react-context-state)).

`useContext(CartContext)` returns the default value when there's no provider above, often `null`, and then something three files away crashes with `Cannot read properties of null`. A wrapping hook turns that into a helpful, immediate error:

```tsx
export function useCart(): CartContextValue {
  const cart = use(CartContext);
  if (cart === null) {
    throw new Error("useCart() must be used inside <CartProvider>. See src/app/providers.tsx.");
  }
  return cart;
}
```

Callers never import the context object. They get a non-null type, a clear error, and one place to change if the cart moves to Zustand later. [Chapter 7](#react-context-state) goes much deeper on Context (splitting contexts, memoised values, `<Context value>` as the provider).

### 12. Composing hooks

**In plain English:** hooks are functions, so they compose like functions. A feature hook can combine small generic ones:

```mermaid
flowchart TB
  C["CreatorVideoSearch component"] --> H["useCreatorSearch"]
  H --> D["useDebounce<br/>wait 300 ms"]
  H --> L["useLocalStorage<br/>recent searches"]
  H --> Q["useQuery<br/>cache, dedupe, cancel"]
  D --> S1["useState and useEffect"]
  L --> S2["useSyncExternalStore"]
  Q --> S3["TanStack Query cache"]
```

The component asks one question ("search this creator's videos") and gets one answer. The generic hooks stay generic. Similarly, `AutoplayVideo` composes `useIntersectionObserver` with `useMediaQuery("(prefers-reduced-motion: reduce)")`, so viewers who asked for less motion never get autoplay.

**A real-life worked example: Kunal searches Anushka's videos for "sneak".** `useDebounce` holds the query until 300 ms after the "k". `useQuery` sees the key `["creator-search", creatorId, "sneak"]`, finds nothing cached and fetches once; meanwhile `keepPreviousData` keeps "snea…" results on screen. When he picks a result, `remember("sneak")` writes the recent list through `useLocalStorage`, and the recent-searches panel in another tab updates too.

> **Boundary check:** composition hides cost as well as complexity. A feature hook that calls six hooks, each subscribing to something, adds six subscriptions to every component that uses it. Read what a feature hook calls before using it in a 300-item list.

Two layers work well:

| Layer | Lives in | Knows about | Examples |
|---|---|---|---|
| Generic hooks | `src/hooks/` | The browser and React only | `useDebounce`, `useLocalStorage`, `useMediaQuery` |
| Feature hooks | `src/features/<feature>/` | PulseStream's domain and APIs | `useCreatorSearch`, `useCart`, `useLiveViewerCount` |

### 13. Hooks and the React Compiler

**In plain English:** the **React Compiler** (1.0, stable since October 2025) memoises components **and hooks** at build time. PulseStream turns it on in [Chapter 11](#react-performance). What changes for hooks?

- **Hand-memoisation becomes mostly unnecessary in app code.** The `useCallback` and `useMemo` calls in the hooks below exist so returned functions stay stable. With the compiler on, it produces that stability for you. react.dev's guidance: rely on the compiler for new code, use `useMemo` and `useCallback` as escape hatches when you need precise control (an effect dependency that must stay stable), and don't rip out existing memoisation without testing.
- **Shared hooks packages are different.** If a hooks package is consumed by apps that might not run the compiler, either keep the manual memoisation or ship the package already compiled. react.dev's React Compiler docs have a section for library authors.
- **The rules matter more, not less.** The compiler assumes the Rules of React: hooks called unconditionally, no mutation of props or state, no reading refs during render. When a function breaks them, the compiler skips it, and the compiler-powered rules in `eslint-plugin-react-hooks` report why. The `"use no memo"` directive opts a function out while you fix it (shape only; check react.dev).

**The everyday analogy:** an automatic gearbox. It shifts better than most drivers, so you stop thinking about gears, but it assumes you don't drive with the handbrake on. Where the analogy breaks: when the gearbox can't trust you, it doesn't warn on the dashboard; it quietly falls back to first gear (skips the function). The lint rules are your dashboard light.

> **Aha!** Clean hooks are exactly the code the compiler optimises best. The `usePrevious` that reads a ref during render is the kind of code the compiler can't trust. The state-based version is the kind it can.

### 14. Testing hooks with `renderHook`

**In plain English:** you test a hook the way it's used: inside a component. `renderHook` from `@testing-library/react` renders a tiny test component that calls your hook and exposes the latest return value as `result.current`:

```ts
const { result, rerender, unmount } = renderHook(
  ({ value }) => useDebounce(value, 300),
  { initialProps: { value: "j" } },
);
rerender({ value: "jo" }); // re-render with new props
```

The tools you'll use:

- **`result.current`**: the hook's latest return value. Read it after each action; don't destructure it once and keep the stale copy.
- **`rerender(newProps)`**: re-render with new inputs.
- **`unmount()`**: check that cleanup ran.
- **`act(() => ...)`**: wrap anything that updates state outside React's own calls (advancing fake timers, dispatching a browser event), so React finishes processing before you assert.
- **`wrapper`**: render the hook inside providers.

```ts
const { result } = renderHook(() => useCart(), { wrapper: CartProvider });
act(() => result.current.add({ variantId: "v1", productId: "p1", title: "Drop tee", unitPriceMinor: 2_500 }));
expect(result.current.itemCount).toBe(1);
```

Test **behaviour**, not implementation: "the value updates 300 ms after the last change", not "`setTimeout` was called with 300". [Chapter 14](#react-testing) builds the full testing strategy.

> **Boundary check:** `renderHook` proves the hook's behaviour, not the UI built on it. It can't tell you the debounced search shows a spinner or that the stepper is keyboard-accessible; test those through the component.

**Edge cases and exceptions:**

- **Fake timers without `act`.** Advancing timers outside `act` updates state that React hasn't processed yet, so assertions read old values and React warns. Wrap every timer advance in `act`.
- **Destructuring `result.current` once.** `const [value] = result.current` captures one moment; after an update, read `result.current` again.

> **Try this yourself:** Write a `renderHook` test for `useMediaQuery` by mocking `window.matchMedia` (jsdom doesn't implement it). Make your mock store the `change` listener, flip `matches`, call the listener inside `act`, and assert the hook's new value.

### 15. When NOT to make a hook

**In plain English:** a hook is worth its name only when it hides stateful logic someone would otherwise copy. Everything else is a plain function or inline code.

Custom hooks are so pleasant that teams overdo them. Don't make a hook when:

- **The function calls no hooks.** `isDropLive(drop, now)`, `formatPrice(minor, currency)` and `buildShareUrl(video)` are plain functions. Plain functions can be called anywhere, including conditions and loops.
- **It's used once and isn't complicated.** Extracting a hook for one component adds a file and a name, but no reuse. Extract when the second copy appears, or when the logic is complex enough that naming it explains the component.
- **It wraps a single built-in hook and adds nothing.** `useBoolean` that returns `useState(false)` saves no thought.
- **It's really shared state.** A hook can't share state between components; Context or a store can ([Chapter 7](#react-context-state)).
- **It's really data fetching.** Write a query with TanStack Query, maybe wrapped in a tiny feature hook (`useCreator(handle)`), not a new hand-rolled fetch hook.
- **It does five unrelated things.** A `useDropPage()` returning 25 values is a component's body moved into another file. Split by concern.

> **Mini-challenge:** Mihir wants to write `useFormattedViewerCount(count)` that returns `"1.2M watching"`. Should it be a hook?

<details><summary>Answer</summary>

No. Formatting a number calls no hooks, so it's a plain function: `formatViewerCount(count)`. Naming it `use…` would make the linter enforce hook rules on it, stop you calling it inside a `.map()` callback or a condition, and mislead readers into looking for state or effects that aren't there. If the formatter needs the user's locale from Context, then a hook like `useViewerCountFormatter()` that reads the locale and returns a plain formatting function is reasonable.

</details>

## Trade-offs and anti-patterns

### Ways to share logic, compared

| Approach | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Custom hook | Share stateful logic between components | Timers, subscriptions, browser APIs, feature logic | Pure calculations; truly shared state | Composable, typed, testable with `renderHook` | Rules of hooks; easy to over-extract |
| Plain function | Share pure logic | Formatting, validation, derivations | Anything needing state or effects | Callable anywhere; trivially testable | No state, no lifecycle |
| Context plus a hook | Share one value across a subtree | Cart, theme, current user | Fast-changing values read by many components | No prop drilling; helpful errors via the hook | Re-renders every consumer on change |
| External store (`useSyncExternalStore`, Zustand) | Shared mutable state outside React | Storage, browser APIs, app-wide client state | Local component state | Selectors, no tearing | More concepts; must keep snapshots stable |
| Higher-order component (HOC) | Legacy logic sharing by wrapping | Old code; rarely, cross-cutting wrappers | New code | Works with class components | Wrapper hell, prop collisions, hidden props |
| Render prop | Share logic by passing a render function | Components that render with data they own (virtual lists) | General logic sharing in new code | Explicit data flow | Nesting pyramids |

### Common mistakes

1. **Calling hooks conditionally**, after an early `return`, or inside loops and callbacks. Breaks the hooks list.
2. **Thinking a hook shares state.** Two calls, two states. Use Context or a store to share.
3. **Returning new objects or functions every render** from a hook whose output callers put into effect dependencies. Loops and reconnects follow.
4. **Accepting options objects and putting them in dependency arrays.** Destructure into primitives first.
5. **Reading `window`, `document` or `localStorage` during render.** Crashes on the server, mismatches during hydration.
6. **Bare `JSON.parse` on storage.** Always `try`/`catch` and validate.
7. **Writing `JSON.stringify(undefined)` to storage**, which stores the string `"undefined"`.
8. **Creating a debounced or throttled function during render.** It must be stable across renders.
9. **Observing `ref.current` in a `[]` effect.** Misses elements that mount later. Store the element in state via a callback ref.
10. **Lifecycle hooks** (`useMount`, `useEffectOnce`). Name hooks after what they do.
11. **Using `use` for non-hooks**, or **not** using it for functions that call hooks (the linter can't protect you then).
12. **Testing implementation** ("`setTimeout` was called") instead of behaviour ("the value updates after 300 ms").

### Legacy vs modern

| Era | How logic was shared | What went wrong |
|---|---|---|
| `createClass` mixins | Mixins merged methods and state into a component | Name clashes, implicit dependencies between mixins; removed with `createClass` |
| Class components plus HOCs | `withRouter(connect(...)(withTheme(Component)))` | "Wrapper hell" in DevTools, prop name collisions, unclear where props came from |
| Render props | `<Mouse>{(pos) => ...}</Mouse>` | Deep nesting when combining several |
| Hooks (2019 onwards) | `const pos = useMousePosition()` | Rules of hooks to learn; dependency arrays to get right |

> **Legacy vs modern:** If you're migrating an old PulseBoard-style admin area, an HOC like `withWindowSize(Component)` becomes `useWindowSize()` (or better, `useMediaQuery`) called inside the component. [Chapter 17](#react-architecture) covers class-to-hooks migrations.

### Other frameworks

| Framework | Reusable stateful logic | Ordering rules? |
|---|---|---|
| React | Custom hooks (`useX`) | Yes: the component re-runs every render, so call order must be stable |
| Vue 3 | Composables (`useX`) called in `setup` | No: `setup` runs once |
| Svelte 5 | Runes in `.svelte.ts` modules | No: reactive state is tracked by the compiler |
| Solid | Custom primitives (`createX`) | No: components run once |
| Angular | Services and functions that use `inject()` | No call-order rule; `inject()` must run in an injection context (the Angular track covers it) |

### How to choose

> **Rule:** If it needs no hooks, write a plain function. If it needs state, effects or a subscription and appears in two places (or is complex enough to deserve a name), write a custom hook with primitive inputs, an options object for extras, stable outputs, and a `renderHook` test. If components must share the same value, put the value in Context or a store and expose it through a hook. If it fetches server data, use TanStack Query.

The rule as a decision flow:

```mermaid
flowchart TB
  q1{"Does it call any hooks?"}
  q2{"Does it fetch server data?"}
  q3{"Must components share<br/>the same value?"}
  q4{"In two places, or complex<br/>enough to deserve a name?"}
  plain["A plain function"]
  query["TanStack Query<br/>maybe in a tiny feature hook"]
  shared["Context or a store<br/>exposed through a hook"]
  hook["A custom hook<br/>primitive inputs, stable outputs<br/>and a renderHook test"]
  inline["Keep it inline for now"]
  q1 -->|"no"| plain
  q1 -->|"yes"| q2
  q2 -->|"yes"| query
  q2 -->|"no"| q3
  q3 -->|"yes"| shared
  q3 -->|"no"| q4
  q4 -->|"yes"| hook
  q4 -->|"no"| inline
```

> **Mini-challenge:** use the flow for three requests. (a) Avni wants "is the user's OS in dark mode?" in four components. (b) Aarav wants the creator's follower count in the header and the stats strip. (c) Mihir wants `isDropLive(drop, now)`.

<details><summary>Answer</summary>

(a) A custom hook: `useMediaQuery("(prefers-color-scheme: dark)")`, which calls hooks and is used in several places. (b) TanStack Query (perhaps wrapped as `useCreator(handle)`), because the server owns the number; both components share one cached request. (c) A plain function: it calls no hooks.

</details>

## The production code

TypeScript in strict mode, for PulseStream Web's Vite + React 19.3 SPA. Generic hooks live in `src/hooks/`, feature hooks next to their feature. Components are named-export function components with typed props and parameter defaults (no `React.FC`; [Chapter 2](#react-components) explains why). The React Compiler isn't on yet (that's [Chapter 11](#react-performance)), so the hooks memoise their returned functions by hand.

Timers use the global `setTimeout` with `ReturnType<typeof setTimeout>`, which type-checks whether or not Node's types are also loaded.

### `useDebounce`

**src/hooks/useDebounce.ts**

```ts
import { useEffect, useState } from "react";

/**
 * Returns `value` only after it has stopped changing for `delayMs`.
 * Pass primitives: an object created during render is "new" every render,
 * so the timer would restart forever and the value would never settle.
 *
 * @example const query = useDebounce(text.trim(), 300);
 */
export function useDebounce<T>(value: T, delayMs = 300): T {
  // Function form, so a function-typed T is stored, not called as an initializer.
  const [debounced, setDebounced] = useState<T>(() => value);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(() => value), delayMs);
    return () => clearTimeout(id); // a new keystroke (or unmount) cancels the old timer
  }, [value, delayMs]);

  return debounced;
}
```

**Usage: src/features/search/GlobalSearchBar.tsx**

```tsx
import { useState } from "react";
import { useDebounce } from "../../hooks/useDebounce";
import { SearchResults } from "./SearchResults";

export function GlobalSearchBar() {
  const [text, setText] = useState("");
  const query = useDebounce(text.trim(), 300);
  const isSettling = query !== text.trim();

  return (
    <div role="search">
      <input
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label="Search PulseStream"
      />
      {/* SearchResults uses TanStack Query keyed on the debounced query (Chapter 8). */}
      <SearchResults query={query} dimmed={isSettling} />
    </div>
  );
}
```

### `useDebouncedCallback`

**src/hooks/useDebouncedCallback.ts**

```ts
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";

export type DebouncedFunction<Args extends unknown[]> = ((...args: Args) => void) & {
  /** Drop the pending call, if any. */
  cancel: () => void;
  /** Run the pending call right now, if any. */
  flush: () => void;
  /** True while a call is waiting. */
  isPending: () => boolean;
};

type DebounceOptions = {
  /** Run a pending call on unmount instead of dropping it (autosave). */
  flushOnUnmount?: boolean;
};

export function useDebouncedCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  delayMs = 300,
  { flushOnUnmount = false }: DebounceOptions = {},
): DebouncedFunction<Args> {
  // Latest-callback pattern: the debounced function below is stable, but it always
  // calls the newest `callback`. The ref is written in a layout effect, never during render.
  const callbackRef = useRef(callback);
  useLayoutEffect(() => {
    callbackRef.current = callback;
  });

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingArgsRef = useRef<Args | null>(null);

  const debounced = useMemo(() => {
    const cancel = () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = null;
      pendingArgsRef.current = null;
    };

    const flush = () => {
      const args = pendingArgsRef.current;
      cancel();
      if (args !== null) callbackRef.current(...args);
    };

    const run = (...args: Args) => {
      pendingArgsRef.current = args;
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, delayMs);
    };

    return Object.assign(run, { cancel, flush, isPending: () => timerRef.current !== null });
  }, [delayMs]);

  // Nothing fires after unmount, unless the caller asked for a final flush.
  useEffect(() => {
    return () => {
      if (flushOnUnmount) debounced.flush();
      else debounced.cancel();
    };
  }, [debounced, flushOnUnmount]);

  return debounced;
}
```

**Usage: src/features/creator/BioEditor.tsx**

```tsx
import { useState } from "react";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback";
import { updateCreatorBio } from "./creator-api";

type SaveState = "saved" | "pending" | "error";

type BioEditorProps = {
  creatorId: string;
  initialBio: string;
};

export function BioEditor({ creatorId, initialBio }: BioEditorProps) {
  const [bio, setBio] = useState(initialBio);
  const [saveState, setSaveState] = useState<SaveState>("saved");

  // Saves 800 ms after the creator stops typing; flushes on blur and on unmount.
  const saveBio = useDebouncedCallback(
    async (next: string) => {
      try {
        await updateCreatorBio(creatorId, next);
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    },
    800,
    { flushOnUnmount: true },
  );

  return (
    <label>
      Bio
      <textarea
        value={bio}
        maxLength={280}
        onChange={(event) => {
          setBio(event.target.value);
          setSaveState("pending");
          saveBio(event.target.value);
        }}
        onBlur={() => saveBio.flush()}
      />
      <span role="status">
        {saveState === "pending" ? "Saving…" : saveState === "error" ? "Couldn't save. Keep typing to retry." : "Saved"}
      </span>
    </label>
  );
}
```

The bio editor's save status as a small state machine:

```mermaid
stateDiagram-v2
  [*] --> Saved
  Saved --> Pending: the creator types
  Pending --> Pending: more typing restarts the 800 ms timer
  Pending --> Saved: the save succeeds, 800 ms after typing stops or on blur
  Pending --> Error: the save fails
  Error --> Pending: keep typing to retry
```

### `useLocalStorage`

**src/hooks/useLocalStorage.ts**

```ts
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

type Updater<T> = T | ((previous: T) => T);

type UseLocalStorageOptions<T> = {
  /** Reject stored values with the wrong shape (old app versions, hand-edited storage). */
  validate?: (value: unknown) => value is T;
};

const SAME_TAB_EVENT = "pulsestream:local-storage";

// Used when storage is full or blocked, so the UI still works in this tab.
const memoryFallback = new Map<string, string | null>();

function readRaw(key: string): string | null {
  if (memoryFallback.has(key)) return memoryFallback.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // storage disabled by browser settings or policy
  }
}

function writeRaw(key: string, raw: string | null): void {
  try {
    if (raw === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, raw);
    memoryFallback.delete(key);
  } catch (error) {
    // QuotaExceededError or blocked storage: keep the value in memory for this tab.
    memoryFallback.set(key, raw);
    console.warn(`useLocalStorage: "${key}" is kept in memory only`, error);
  }
  // The browser's "storage" event only reaches OTHER tabs, so tell this tab ourselves.
  window.dispatchEvent(new CustomEvent<string>(SAME_TAB_EVENT, { detail: key }));
}

function parseStored<T>(raw: string | null, fallback: T, validate?: (value: unknown) => value is T): T {
  if (raw === null) return fallback;
  try {
    const value: unknown = JSON.parse(raw);
    if (validate !== undefined && !validate(value)) return fallback;
    return value as T;
  } catch {
    return fallback; // "undefined", truncated JSON, or a non-JSON value from old code
  }
}

function isUpdater<T>(next: Updater<T>): next is (previous: T) => T {
  return typeof next === "function";
}

/**
 * Like useState, but persisted to localStorage and kept in sync across
 * components in this tab and across other tabs. SSR-safe: the server and the
 * hydrating client render `initialValue`, then the stored value appears.
 * Don't store functions (an updater and a value would be ambiguous), tokens or personal data.
 *
 * @example const [muted, setMuted] = useLocalStorage("ps:player-muted:v1", true);
 */
export function useLocalStorage<T>(key: string, initialValue: T, options: UseLocalStorageOptions<T> = {}) {
  // Captured once, like useState's initial value, so an inline [] or {} can't
  // change identity on every render.
  const [config] = useState(() => ({ fallback: initialValue, validate: options.validate }));

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const onStorage = (event: StorageEvent) => {
        // Another tab wrote. key is null when that tab called localStorage.clear().
        if (event.key !== key && event.key !== null) return;
        memoryFallback.delete(key);
        onStoreChange();
      };
      const onSameTab = (event: Event) => {
        if ((event as CustomEvent<string>).detail === key) onStoreChange();
      };
      window.addEventListener("storage", onStorage);
      window.addEventListener(SAME_TAB_EVENT, onSameTab);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(SAME_TAB_EVENT, onSameTab);
      };
    },
    [key],
  );

  // The snapshot is the raw string: a primitive, so "unchanged" is always "the same".
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => null, // server and hydration: render the fallback
  );

  const value = useMemo(() => parseStored(raw, config.fallback, config.validate), [raw, config]);

  const setValue = useCallback(
    (next: Updater<T>) => {
      const previous = parseStored(readRaw(key), config.fallback, config.validate);
      const resolved = isUpdater(next) ? next(previous) : next;
      // JSON.stringify(undefined) is undefined; storing it would write the string "undefined".
      writeRaw(key, resolved === undefined ? null : JSON.stringify(resolved));
    },
    [key, config],
  );

  const removeValue = useCallback(() => writeRaw(key, null), [key]);

  return [value, setValue, removeValue] as const;
}
```

**Usage: src/features/player/MuteButton.tsx**

```tsx
import { useLocalStorage } from "../../hooks/useLocalStorage";

// The main player and the mini-player both render this; they stay in sync,
// in this tab and in every other open tab.
export function MuteButton() {
  const [muted, setMuted] = useLocalStorage("ps:player-muted:v1", true);

  return (
    <button type="button" aria-pressed={muted} onClick={() => setMuted((m) => !m)}>
      {muted ? "Unmute" : "Mute"}
    </button>
  );
}
```

**Usage: src/features/search/RecentSearches.tsx**

```tsx
import { useLocalStorage } from "../../hooks/useLocalStorage";

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

type RecentSearchesProps = { onPick: (query: string) => void };

export function RecentSearches({ onPick }: RecentSearchesProps) {
  const [recent, , clearRecent] = useLocalStorage<string[]>("ps:recent-searches:v1", [], {
    validate: isStringArray,
  });

  if (recent.length === 0) return null;

  return (
    <section aria-label="Recent searches">
      <ul>
        {recent.map((query) => (
          <li key={query}>
            <button type="button" onClick={() => onPick(query)}>
              {query}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={clearRecent}>
        Clear
      </button>
    </section>
  );
}
```

The `:v1` suffix in each key is deliberate: when the stored shape changes, bump the version and the old data is simply ignored.

### `useIntersectionObserver`

**src/hooks/useIntersectionObserver.ts**

```ts
import { useEffect, useEffectEvent, useState } from "react";

type UseIntersectionObserverOptions = {
  /** Grow or shrink the root's box, e.g. "800px 0px" to trigger early. */
  rootMargin?: string;
  /** 0 = any pixel visible, 1 = fully visible. Pass several only as a module-level array. */
  threshold?: number | number[];
  /** The scrolling container; null means the viewport. */
  root?: Element | null;
  /** Stop observing after the first time the element is visible (lazy images, impressions). */
  once?: boolean;
  /** Pause observation without unmounting (e.g. there are no more pages). */
  enabled?: boolean;
  /** Called on every change; always sees your latest props and state. */
  onChange?: (entry: IntersectionObserverEntry) => void;
};

export type IntersectionResult = {
  /** Attach to the element to watch: ref={ref}. */
  ref: (node: Element | null) => void;
  isIntersecting: boolean;
  entry: IntersectionObserverEntry | null;
};

export function useIntersectionObserver({
  rootMargin = "0px",
  threshold = 0,
  root = null,
  once = false,
  enabled = true,
  onChange,
}: UseIntersectionObserverOptions = {}): IntersectionResult {
  // The element lives in state (set by a callback ref), so the effect re-runs when
  // the element mounts, unmounts or is swapped. ref.current in a [] effect would miss that.
  const [node, setNode] = useState<Element | null>(null);
  const [entry, setEntry] = useState<IntersectionObserverEntry | null>(null);

  const handleEntry = useEffectEvent((next: IntersectionObserverEntry) => {
    setEntry(next);
    onChange?.(next);
  });

  useEffect(() => {
    if (!enabled || node === null) return;
    if (typeof IntersectionObserver === "undefined") return; // very old browsers, bare test environments

    const observer = new IntersectionObserver(
      (entries) => {
        for (const item of entries) {
          handleEntry(item);
          if (once && item.isIntersecting) observer.disconnect();
        }
      },
      { root, rootMargin, threshold },
    );
    observer.observe(node);

    return () => observer.disconnect(); // one observer per element, always cleaned up
  }, [node, root, rootMargin, threshold, once, enabled]);

  return { ref: setNode, isIntersecting: entry?.isIntersecting ?? false, entry };
}
```

**Usage: src/features/feed/FeedSentinel.tsx** (the infinite-scroll trigger)

```tsx
import { useIntersectionObserver } from "../../hooks/useIntersectionObserver";

type FeedSentinelProps = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
};

// Rendered after the last video as <FeedSentinel key={data.pages.length} … />.
// The key remounts it after each page, so a still-visible sentinel triggers again.
export function FeedSentinel({ hasNextPage, isFetchingNextPage, fetchNextPage }: FeedSentinelProps) {
  const { ref } = useIntersectionObserver({
    rootMargin: "800px 0px", // start loading about two screens early
    enabled: hasNextPage,
    onChange: (entry) => {
      if (entry.isIntersecting && !isFetchingNextPage) fetchNextPage();
    },
  });

  return <div ref={ref} aria-hidden="true" style={{ height: 1 }} />;
}
```

The feed itself uses TanStack Query's `useInfiniteQuery` ([Chapter 8](#react-server-state)), which also refuses to start a second fetch for the same page while one is in flight.

> **Mini-challenge:** a teammate "simplifies" `FeedSentinel` by removing `key={data.pages.length}` from where it's rendered. The first page of a new creator's feed has only three short videos, so the sentinel is visible as soon as the page loads. What does Kunal see?

<details><summary>Answer</summary>

The second page loads, then nothing more. The observer reported "visible" once, `fetchNextPage` ran, and the sentinel stayed visible, so no **new** intersection event ever fired. The feed stalls with the sentinel on screen. The key remounts the sentinel after each page, and `observe()` reports its current state straight away.

</details>

**Usage: src/features/feed/AutoplayVideo.tsx** (composition with `useMediaQuery`)

```tsx
import { useRef } from "react";
import { useIntersectionObserver } from "../../hooks/useIntersectionObserver";
import { useMediaQuery } from "../../hooks/useMediaQuery";

type AutoplayVideoProps = {
  src: string;
  poster: string;
  title: string;
};

export function AutoplayVideo({ src, poster, title }: AutoplayVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const { ref } = useIntersectionObserver({
    threshold: 0.6, // play when 60% is visible
    enabled: !prefersReducedMotion, // respect the viewer's motion setting
    onChange: (entry) => {
      const video = videoRef.current;
      if (video === null) return;
      if (entry.isIntersecting) {
        // Browsers may block autoplay; the visible controls let the viewer start it.
        video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    },
  });

  return (
    <div ref={ref}>
      <video ref={videoRef} src={src} poster={poster} muted playsInline controls aria-label={title} />
    </div>
  );
}
```

### `useMediaQuery`

**src/hooks/useMediaQuery.ts**

```ts
import { useCallback, useSyncExternalStore } from "react";

/**
 * Live result of a CSS media query. Use CSS for layout; use this for behaviour.
 * `serverDefault` is used on the server and during hydration: pick the least harmful guess.
 *
 * @example const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
 */
export function useMediaQuery(query: string, serverDefault = false): boolean {
  // Stable per query, so React subscribes once (and again only if the query changes).
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onStoreChange);
      return () => list.removeEventListener("change", onStoreChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches, // a boolean: always a stable snapshot
    () => serverDefault,
  );
}
```

**Usage:**

```tsx
const isDesktop = useMediaQuery("(min-width: 1024px)");
return isDesktop ? <ChatSidePanel roomId={roomId} /> : <ChatBottomSheet roomId={roomId} />;
```

### `useEventListener`

**src/hooks/useEventListener.ts**

```ts
import { useEffect, useEffectEvent, type RefObject } from "react";

type ListenerOptions = { capture?: boolean; passive?: boolean; once?: boolean };

export function useEventListener<K extends keyof WindowEventMap>(
  target: Window | null,
  type: K,
  handler: (event: WindowEventMap[K]) => void,
  options?: ListenerOptions,
): void;
export function useEventListener<K extends keyof DocumentEventMap>(
  target: Document | null,
  type: K,
  handler: (event: DocumentEventMap[K]) => void,
  options?: ListenerOptions,
): void;
export function useEventListener<K extends keyof HTMLElementEventMap>(
  target: RefObject<HTMLElement | null>,
  type: K,
  handler: (event: HTMLElementEventMap[K]) => void,
  options?: ListenerOptions,
): void;
export function useEventListener(
  target: Window | Document | RefObject<HTMLElement | null> | null,
  type: string,
  handler: (event: Event) => void,
  { capture = false, passive, once = false }: ListenerOptions = {},
): void {
  // Always runs the newest handler, so an inline arrow never re-adds the listener.
  const onEvent = useEffectEvent((event: Event) => handler(event));

  useEffect(() => {
    // A ref is read when the effect runs. For elements that mount later,
    // keep the element in state (as useIntersectionObserver does) and pass that.
    const element: EventTarget | null = target instanceof EventTarget ? target : (target?.current ?? null);
    if (element === null) return;

    const listener = (event: Event) => onEvent(event);
    element.addEventListener(type, listener, { capture, passive, once });
    return () => element.removeEventListener(type, listener, { capture });
  }, [target, type, capture, passive, once]);
}
```

**Usage: src/features/chat/ChatBottomSheet.tsx** (excerpt)

```tsx
// Escape closes the sheet. `event` is typed as KeyboardEvent by the overload.
useEventListener(window, "keydown", (event) => {
  if (event.key === "Escape" && isOpen) onClose();
});
```

### `usePrevious`

**src/hooks/usePrevious.ts**

```ts
import { useState } from "react";

/**
 * The previous DIFFERENT value of `value`, or undefined until it first changes.
 * Uses React's "adjust state while rendering" pattern, so no ref is read during render.
 * Costs one immediate extra render of this component when `value` changes.
 */
export function usePrevious<T>(value: T): T | undefined {
  const [current, setCurrent] = useState<T>(() => value);
  const [previous, setPrevious] = useState<T | undefined>(undefined);

  if (!Object.is(value, current)) {
    setPrevious(() => current);
    setCurrent(() => value);
  }

  return previous;
}
```

**Usage: src/features/live/LiveViewerCount.tsx**

```tsx
import { usePrevious } from "../../hooks/usePrevious";

const compact = new Intl.NumberFormat("en", { notation: "compact" });

type LiveViewerCountProps = { count: number };

export function LiveViewerCount({ count }: LiveViewerCountProps) {
  const previous = usePrevious(count);
  const trend = previous === undefined || previous === count ? "steady" : count > previous ? "up" : "down";

  return (
    <span data-trend={trend}>
      {compact.format(count)} watching
      <span aria-hidden="true">{trend === "up" ? " ▲" : trend === "down" ? " ▼" : ""}</span>
    </span>
  );
}
```

### `useCart`: a hook that wraps Context

**src/features/cart/cart-context.tsx**

```tsx
import { createContext, use, useMemo, useReducer, type ReactNode } from "react";

export type CartLine = {
  variantId: string;
  productId: string;
  title: string;
  unitPriceMinor: number;
  qty: number;
};

type CartAction =
  | { type: "add"; line: Omit<CartLine, "qty"> }
  | { type: "remove"; variantId: string }
  | { type: "clear" };

function cartReducer(lines: readonly CartLine[], action: CartAction): readonly CartLine[] {
  switch (action.type) {
    case "add": {
      const exists = lines.some((line) => line.variantId === action.line.variantId);
      return exists
        ? lines.map((line) => (line.variantId === action.line.variantId ? { ...line, qty: line.qty + 1 } : line))
        : [...lines, { ...action.line, qty: 1 }];
    }
    case "remove":
      return lines.filter((line) => line.variantId !== action.variantId);
    case "clear":
      return [];
  }
}

export type CartContextValue = {
  lines: readonly CartLine[];
  itemCount: number;
  subtotalMinor: number;
  add: (line: Omit<CartLine, "qty">) => void;
  remove: (variantId: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, dispatch] = useReducer(cartReducer, []);

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      itemCount: lines.reduce((count, line) => count + line.qty, 0),
      subtotalMinor: lines.reduce((sum, line) => sum + line.qty * line.unitPriceMinor, 0),
      add: (line) => dispatch({ type: "add", line }),
      remove: (variantId) => dispatch({ type: "remove", variantId }),
      clear: () => dispatch({ type: "clear" }),
    }),
    [lines],
  );

  return <CartContext value={value}>{children}</CartContext>;
}

export function useCart(): CartContextValue {
  const cart = use(CartContext);
  if (cart === null) {
    throw new Error(
      "useCart() must be used inside <CartProvider>. " +
        "Wrap the app in it (src/app/providers.tsx), or pass { wrapper: CartProvider } to renderHook in tests.",
    );
  }
  return cart;
}
```

### Composing: `useCreatorSearch`

**src/features/search/useCreatorSearch.ts**

```ts
import { useCallback } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDebounce } from "../../hooks/useDebounce";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { searchCreatorVideos } from "./search-api";

const MIN_LENGTH = 2;
const MAX_RECENT = 8;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

export function useCreatorSearch(creatorId: string, text: string) {
  const query = useDebounce(text.trim(), 300);

  const [recent, setRecent] = useLocalStorage<string[]>(`ps:recent-searches:${creatorId}:v1`, [], {
    validate: isStringArray,
  });

  // No AbortController or ignore flag here: results are cached per key, so an old
  // response can never overwrite a newer query, and the signal cancels unused requests.
  const results = useQuery({
    queryKey: ["creator-search", creatorId, query],
    queryFn: ({ signal }) => searchCreatorVideos(creatorId, query, signal),
    enabled: query.length >= MIN_LENGTH,
    placeholderData: keepPreviousData, // keep old results on screen while the next query loads
    staleTime: 30_000,
  });

  const remember = useCallback(
    (searched: string) =>
      setRecent((previous) => [searched, ...previous.filter((item) => item !== searched)].slice(0, MAX_RECENT)),
    [setRecent],
  );

  return { query, isSettling: query !== text.trim(), results, recent, remember };
}
```

Compare this with [Chapter 5](#react-effects)'s hand-written search effect: the race handling, the derived loading state and the cancellation have all moved into libraries that are tested once.

### `useFetch` (for teaching), and its replacement

**src/hooks/useFetch.ts**

```ts
import { useCallback, useEffect, useEffectEvent, useState } from "react";

export type FetchState<T> =
  | { status: "idle"; data: undefined; error: undefined }
  | { status: "pending"; data: undefined; error: undefined }
  | { status: "success"; data: T; error: undefined }
  | { status: "error"; data: undefined; error: Error };

type Settled<T> = Extract<FetchState<T>, { status: "success" | "error" }>;

/**
 * TEACHING ONLY. New code uses TanStack Query (Chapter 8).
 * Handles races, cancellation and refetch; has no cache, dedupe, retries or invalidation.
 */
export function useFetch<T>(url: string | null, parse: (json: unknown) => T): FetchState<T> & { refetch: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{ url: string; attempt: number; state: Settled<T> } | null>(null);

  // An inline `parse` is new every render; as an Effect Event it never triggers a refetch.
  const onParse = useEffectEvent(parse);

  useEffect(() => {
    if (url === null) return;
    const controller = new AbortController();

    fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
        return onParse(await response.json());
      })
      .then(
        (data) => {
          if (controller.signal.aborted) return;
          setSettled({ url, attempt, state: { status: "success", data, error: undefined } });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return; // superseded or unmounted: not an error
          const asError = error instanceof Error ? error : new Error(String(error));
          setSettled({ url, attempt, state: { status: "error", data: undefined, error: asError } });
        },
      );

    return () => controller.abort();
  }, [url, attempt]);

  const refetch = useCallback(() => setAttempt((n) => n + 1), []);

  if (url === null) return { status: "idle", data: undefined, error: undefined, refetch };

  // "Pending" is derived: we have no settled result for THIS url and attempt yet.
  if (settled === null || settled.url !== url || settled.attempt !== attempt) {
    return { status: "pending", data: undefined, error: undefined, refetch };
  }
  return { ...settled.state, refetch };
}
```

**Usage, then the replacement: src/features/creator/CreatorHeader.tsx**

```tsx
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useFetch } from "../../hooks/useFetch";

type Creator = { handle: string; displayName: string; followers: number };

const API_URL = import.meta.env.VITE_API_URL;
const creatorUrl = (handle: string) => `${API_URL}/creators/${encodeURIComponent(handle)}`;

// BEFORE: the teaching hook
export function CreatorHeaderWithUseFetch({ handle }: { handle: string }) {
  const creator = useFetch(creatorUrl(handle), (json) => json as Creator);

  if (creator.status === "idle" || creator.status === "pending") return <p aria-busy="true">Loading…</p>;
  if (creator.status === "error") {
    return (
      <button type="button" onClick={creator.refetch}>
        Couldn't load this creator. Retry
      </button>
    );
  }
  return <h1>{creator.data.displayName}</h1>;
}

// AFTER: TanStack Query, with cache, dedupe, retries and background refresh
export const creatorQuery = (handle: string) =>
  queryOptions({
    queryKey: ["creator", handle],
    queryFn: async ({ signal }): Promise<Creator> => {
      const response = await fetch(creatorUrl(handle), { signal, headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()) as Creator;
    },
    staleTime: 60_000,
  });

export function CreatorHeader({ handle }: { handle: string }) {
  const { status, data, refetch } = useQuery(creatorQuery(handle));

  if (status === "pending") return <p aria-busy="true">Loading…</p>;
  if (status === "error") {
    return (
      <button type="button" onClick={() => void refetch()}>
        Couldn't load this creator. Retry
      </button>
    );
  }
  return <h1>{data.displayName}</h1>;
}
```

### Tests with `renderHook`

These run in Vitest with a jsdom (or happy-dom) test environment and `@testing-library/react`.

**src/hooks/useDebounce.test.ts**

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useDebounce } from "./useDebounce";

describe("useDebounce", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns the first value immediately", () => {
    const { result } = renderHook(() => useDebounce("j", 300));
    expect(result.current).toBe("j");
  });

  it("publishes only the last value, after typing stops", () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 300), {
      initialProps: { value: "j" },
    });

    for (const value of ["jo", "jor", "jord", "jorda", "jordan"]) {
      rerender({ value });
      act(() => {
        vi.advanceTimersByTime(80); // typing faster than the delay
      });
    }
    expect(result.current).toBe("j"); // nothing published mid-typing

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current).toBe("jordan");
  });
});
```

**src/hooks/useLocalStorage.test.ts**

```ts
import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useLocalStorage } from "./useLocalStorage";

describe("useLocalStorage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("falls back to the initial value when stored JSON is broken", () => {
    // Exactly what the old JSON.stringify(undefined) bug left behind.
    window.localStorage.setItem("ps:recent-searches:v1", "undefined");

    const { result } = renderHook(() => useLocalStorage<string[]>("ps:recent-searches:v1", []));

    expect(result.current[0]).toEqual([]);
  });

  it("writes JSON and keeps two hooks with the same key in sync", () => {
    const mainPlayer = renderHook(() => useLocalStorage("ps:player-muted:v1", true));
    const miniPlayer = renderHook(() => useLocalStorage("ps:player-muted:v1", true));

    act(() => {
      mainPlayer.result.current[1]((muted) => !muted);
    });

    expect(window.localStorage.getItem("ps:player-muted:v1")).toBe("false");
    expect(miniPlayer.result.current[0]).toBe(false);
  });

  it("picks up a change made in another tab", () => {
    const { result } = renderHook(() => useLocalStorage("ps:theme:v1", "light"));

    act(() => {
      // Simulate another tab: it writes storage, and the browser fires "storage" here.
      window.localStorage.setItem("ps:theme:v1", JSON.stringify("dark"));
      window.dispatchEvent(new StorageEvent("storage", { key: "ps:theme:v1", newValue: JSON.stringify("dark") }));
    });

    expect(result.current[0]).toBe("dark");
  });
});
```

### Production guardrails

- [ ] **`react-hooks/rules-of-hooks` is an error, and the recommended `eslint-plugin-react-hooks` preset runs in CI** with zero warnings allowed.
- [ ] **Generic hooks live in `src/hooks/`, feature hooks beside their feature.** Generic hooks never import from features.
- [ ] **Every shared hook has a `renderHook` test** covering its main behaviour and its cleanup (unmount with something pending).
- [ ] **Every shared hook has a JSDoc comment with an `@example`**, including what its return identity guarantees ("stable", or "new every render").
- [ ] **Options objects are destructured into primitives** before any dependency array.
- [ ] **No `window`, `document` or storage access during render.** Browser APIs are read in effects or via `useSyncExternalStore` with a server snapshot.
- [ ] **Storage keys are namespaced and versioned** (`ps:<name>:v1`), every read is parsed safely and validated, and storage never holds tokens or personal data ([Chapter 15](#react-security)).
- [ ] **No lifecycle hooks** (`useMount`, `useEffectOnce`) in the codebase.
- [ ] **`useFetch` is blocked for new code** with a `no-restricted-imports` lint rule; data fetching goes through TanStack Query ([Chapter 8](#react-server-state)).
- [ ] **Hooks that take a callback** call the latest version without re-subscribing (`useEffectEvent` inside effects, the latest-callback ref for handler-driven functions).
- [ ] **When the React Compiler lands**, new hooks stop adding `useMemo`/`useCallback` by default; existing ones keep theirs until tested ([Chapter 11](#react-performance)).
- [ ] **Run hook tests under Strict Mode** too, so setup → cleanup → setup is exercised (Testing Library has a configuration option for it; check your version).

## War stories

> **Production war story:** *The address draft that broke checkout.* Copy number 8 in the crisis table saved the checkout address draft to `localStorage` on every keystroke. For one group of viewers, storage was already nearly full (another feature had cached 4 MB of feed metadata there), and `setItem` threw `QuotaExceededError` inside an effect. The error bubbled to the checkout's error boundary, and the Buy button disappeared mid-Drop. The shared `useLocalStorage` now catches write failures, keeps the value in memory for the tab, and logs a warning. The feed cache moved out of `localStorage` entirely.

> **Production war story:** *The hook that returned a new object every render (a common public pattern).* A team's `useFilters()` hook returned `{ filters, setFilter }`, built fresh on each call. Consumers did `useEffect(() => { fetchResults(filters) }, [filters])`, which ran after every render, and when the fetch set state, it looped, exactly like Mihir's stats strip in [Chapter 5](#react-effects). Many hook libraries document their return identity for this reason. The fix is to return stable pieces (memoised objects, stable callbacks) or primitives, and to say so in the docs.

> **Production war story:** *The desktop that thought it was a phone.* An early `useIsDesktop` hook used `useState(false)` plus an effect that read `matchMedia`. Every desktop page load rendered the mobile chat bottom sheet first, then swapped to the side panel a frame later: a visible flash and a layout shift. Worse, the mobile path started autoplaying a muted preview before the swap. Rebuilt on `useSyncExternalStore`, the hook returns the right value on the first client render, and the layout itself moved to CSS media queries.

## Interview corner

**Q: What is a custom hook? If two components call the same hook, do they share state?**
A function whose name starts with `use` and that calls other hooks, used to share **stateful logic**. Each call gets its own state; nothing is shared unless the hook reads from a shared source (Context, a store, `localStorage`). More in [Tier 1](#react-interview-tier1).

**Q: Why must hooks be called in the same order on every render?**
React stores each component's hook state as a list on its fiber and matches hooks to cells by call position, not by name. A conditional hook shifts every later hook onto the wrong cell. Call order was chosen over keys so hooks compose without name collisions. Follow-ups in [Tier 2](#react-interview-tier2).

**Q: How would you build a `useLocalStorage` hook that's safe with SSR and multiple tabs?**
Treat storage as an external store with `useSyncExternalStore`: subscribe to the `storage` event (other tabs) and a custom event (this tab), use the raw string as the snapshot, return `null` from the server snapshot, parse in `useMemo` with `try`/`catch` and validation, and catch write errors. The [practical round](#react-interview-practical) asks you to live-code it.

**Q: Tuple or object: how do you decide what a hook returns?**
A tuple when it mirrors `useState` and callers will rename the parts; an object when there are three or more values or callers usually need only some. Either way, keep returned functions stable and document identity.

**Q: The React Compiler is on. Do you still write `useCallback` in custom hooks?**
In app code, mostly no: the compiler memoises hooks too, and you keep `useMemo`/`useCallback` for cases where you need precise control. In a shared package used by apps that might not run the compiler, keep manual memoisation or ship compiled output. The rules of hooks still apply, and the compiler skips code that breaks them. More in [Tier 3](#react-interview-tier3).

## Check your understanding

1. The main player and the mini-player both call `useState(readMuted())`. Why don't they stay in sync, and what fixes it?

<details><summary>Answer</summary>

Each call has its own state, read once at mount. Make storage the shared source: `useLocalStorage` subscribes both to the same key through `useSyncExternalStore` and a same-tab event.

</details>

2. What happens if a hook is called only when the viewer is signed in?

<details><summary>Answer</summary>

Signing out skips it, every later hook shifts onto the wrong cell, and React throws or warns about a change in hook order.

</details>

3. Value or callback: debouncing a search query that feeds a query key, and autosaving a bio?

<details><summary>Answer</summary>

`useDebounce` for the query key (something reads a value); `useDebouncedCallback` with `flushOnUnmount` for the autosave (an action fired from a handler).

</details>

4. Why does `useLocalStorage` use the raw string as its snapshot instead of the parsed value?

<details><summary>Answer</summary>

A string is a primitive, so an unchanged value is always equal to the last snapshot. Parsing in `getSnapshot` would create a new object every call and make React re-render forever.

</details>

5. Why does `useIntersectionObserver` keep the element in state via a callback ref?

<details><summary>Answer</summary>

So the effect re-runs when the element mounts later or is swapped. Reading `ref.current` in a `[]` effect sees `null` once and never looks again, which was bug 11.

</details>

## Key takeaways

1. **Custom hooks share logic, not state.** Every call gets its own state; share values through Context, stores or a subscribed external source.
2. **The rules of hooks come from the hooks list on each fiber.** React matches hooks by call order, so the order must never change.
3. **Design hooks as public APIs**: `use` prefix only for functions that call hooks, primitive inputs, options objects for extras, stable outputs, generics for types.
4. **Debounce values with `useDebounce`, actions with `useDebouncedCallback`**, and never create a debounced function during render.
5. **Browser data sources are external stores.** `useLocalStorage` and `useMediaQuery` belong on `useSyncExternalStore`, with server snapshots and safe parsing.
6. **Retire `useFetch`.** It teaches races and cancellation; TanStack Query handles caching, dedupe, retries and invalidation for real.
7. **Store observed elements in state via callback refs**, and always disconnect observers and remove listeners.
8. **The React Compiler removes most hand-memoisation, not the rules.** Clean hooks are the ones it optimises.
9. **Test hooks with `renderHook`**: behaviour, cleanup and edge cases (broken JSON, other tabs), not implementation details.

## Sources

- react.dev, Learn: "Reusing Logic with Custom Hooks" — https://react.dev/learn/reusing-logic-with-custom-hooks
- react.dev, Reference: "Rules of Hooks" — https://react.dev/reference/rules/rules-of-hooks
- react.dev, Reference: "Rules of React" (components and hooks must be pure; don't read refs during render) — https://react.dev/reference/rules
- react.dev, Reference: `useSyncExternalStore` — https://react.dev/reference/react/useSyncExternalStore
- react.dev, Reference: `useEffectEvent` — https://react.dev/reference/react/useEffectEvent
- react.dev, Reference: `use` — https://react.dev/reference/react/use
- react.dev, Reference: `useState` ("Storing information from previous renders") — https://react.dev/reference/react/useState
- react.dev, Learn: "React Compiler" — https://react.dev/learn/react-compiler
- React blog: "React Compiler v1.0" — https://react.dev/blog
- Dan Abramov, "Why Do React Hooks Rely on Call Order?" — https://overreacted.io/why-do-hooks-rely-on-call-order/
- Testing Library: `renderHook` API — https://testing-library.com/docs/react-testing-library/api#renderhook
- Vitest: fake timers and the `vi` API — https://vitest.dev/api/vi
- TanStack Query documentation (queries, `queryOptions`, infinite queries, query cancellation) — https://tanstack.com/query/latest
- MDN: Intersection Observer API — https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API
- MDN: `Window.matchMedia()` — https://developer.mozilla.org/en-US/docs/Web/API/Window/matchMedia
- MDN: `Window: storage` event — https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event
- MDN: Web Storage API (quota and `QuotaExceededError`) — https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API
