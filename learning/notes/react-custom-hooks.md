---
title: Chapter 6 · Building reusable custom hooks
track: React
date: 2026-12-01
summary: How PulseStream replaced eleven copy-pasted, subtly different bits of debounce, localStorage and IntersectionObserver logic with a small, tested hooks library — the rules of hooks and why they exist, hook API design, useSyncExternalStore-based storage and media queries, retiring useFetch, hooks with the React Compiler, and testing with renderHook.
---

First you hear a train announcement. Then you see a thumb on a phone: a sneaker clip, a cooking clip, a dance clip, and the same sneaker clip again. The recording is a few seconds long, and it starts a very busy week. After this chapter, you can write such logic once, as a hook that everybody can use safely.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a custom hook shares and what it does not share.
- Follow the rules of hooks and say why they exist.
- Design the inputs and outputs of a hook.
- Build hooks for storage, media queries, events and scrolling.
- Test a hook with `renderHook`.

## In short

A custom hook is a function whose name starts with `use` and that calls other hooks. It lets components **share logic that uses state**. Examples are a debounce (waiting) timer, a storage subscription or an observer. The components do not share the **state** itself. Every component that calls the hook gets its own copy.

PulseStream has eleven copies of the same three ideas, each with its own bug. This chapter turns them into a small hooks library.

It also explains:

- the rules of hooks, by showing how React stores hooks inside each component;
- how to design what a hook takes in and returns;
- how to build `useLocalStorage` and `useMediaQuery` correctly on `useSyncExternalStore`;
- why you should stop using `useFetch`;
- how to test hooks with `renderHook`.

## Words you need

| Word | Simple meaning |
|---|---|
| Hook | A React function starting with `use` that adds state or effects |
| Custom hook | A hook you write yourself |
| Debounce | Wait until changes stop, then act once |
| Subscription | "Tell me when this changes" |
| `localStorage` | A small store in the browser that stays after reload |
| Observer | A browser tool that reports when something changes |
| Fiber | React's record for one component on screen |
| API of a hook | What it takes in and what it gives back |
| Stable | The same object or function on every render |
| Callback | A function you pass in, to be called later |
| External store | Data that lives outside React |
| Memoise | Save a result and reuse it |
| Sentinel | An invisible element that shows when you reach the end |

## The crisis

**Month 8. Monday.**

PulseStream Web is bigger now. Rajesh, the CEO, has booked an advertising campaign with Priya for **Friday**. It launches the new endless **For You** feed. Everyone is releasing fast. "Fast" has meant copying whatever worked last time.

**10:15.** Raju scrolls the For You feed on his phone in Pune. He sees the same three videos twice. Then three times. He reports it with a screen recording.

In the recording you can hear a train announcement, and see his thumb stop. He sees a sneaker clip, a cooking clip, a dance clip, then the sneaker clip again. The feed keeps repeating.

**11:40.** The error tracker shows `SyntaxError: "undefined" is not valid JSON` on the search page. **2,300 sessions** see a white screen. Some old code once called `localStorage.setItem("recentSearches", JSON.stringify(undefined))`. That stores the text `"undefined"`. The new "recent searches" panel reads it with a plain `JSON.parse`, with no error handling.

**14:05.** Amit, who owns the APIs, sends a message to the frontend channel:

> **Amit:** "The global search bar sends one request per keystroke. I thought it was debounced?"

It was meant to be "debounced". Someone wrote `const search = debounce(runSearch, 300)` directly inside the component. Every render creates a new debounced function with a new timer. So nothing is ever cancelled.

**16:30.** Raju mutes a video in the main player. The mini-player in the corner keeps playing sound. Both read `"muted"` from `localStorage` once, when they mount. They never hear about each other's changes.

**Tuesday, 09:00.** Karan, the senior React developer, searches the code and posts a table in the team channel:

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

> **Rohan (junior React developer):** "I fixed the debounce in the search box last month. Then I copied that fix into the hashtag picker."
>
> **Karan:** "Which fix? There are four debounces and they are all different. You fixed one and copied another."
>
> **Meera (CTO):** "So it's one bug, eleven times?"
>
> **You:** "It's three pieces of logic written eleven times, with eleven different bugs. We don't need eleven fixes. We need a handful of hooks, each written once, tested once and used everywhere."
>
> **Rajesh:** "The For You feed launches on Friday."
>
> **You:** "Then we do `useIntersectionObserver` first."

> **Aha!** Copy and paste does not copy code. It copies the code **at one moment**, with its bugs. Then every copy changes on its own. A custom hook lets you keep one copy of the *logic*, while every component keeps its own *state*.

## How it works in plain English

First come the idea and the two rules behind it. Then the useful hooks, one at a time, and the way to test them.

> [!IMPORTANT]
> A custom hook shares logic, not state. To share one value between components, use Context or a store.

### 1. A custom hook shares logic, not state

**In plain English:** a custom hook packs up "how to do something" so many components can use it. Each component that uses it still keeps its own values.

**The everyday analogy:** a custom hook is a **recipe**, not a **meal**. If two friends follow the same cake recipe, they get two cakes. Eating one does not remove the other.
But anything written **outside** the recipe, at module level in the hook's file, is one shared cupboard. All callers use it.

`GlobalSearchBar` and `HashtagPicker` both call `useDebounce`. They run the same code, but each gets its own `useState` slot and its own timer:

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

There is no magic. React does not even know your custom hook exists. It only sees the built-in hooks (`useState`, `useEffect`, `useSyncExternalStore`...) that your hook calls. It is as if you wrote them inside the component.

What if two components really need the **same** value, like the muted setting? Then the state must live in one place that both read:

- React Context or a store ([Chapter 7](#react-context-state)); or
- an outside source such as `localStorage`, that each hook *subscribes* to.

Our `useLocalStorage` works the second way. Each call has its own subscription, but all of them watch the same storage.

**A real-life worked example:** Raju types "jordan" in the global search bar. The hashtag picker, open in a side panel, still holds "#sneak". There are two `useDebounce` calls and two timers. The search value updates 300 ms after the "n". The picker's value does not move, because its input did not change. Neither one can cancel or replace the other.

> **Boundary check:** "each call gets its own state" is true only for what the hook stores with React's hooks. Variables at module level in the hook's file are shared by every caller, every component and every test. This is on purpose for `memoryFallback` in `useLocalStorage`. Anywhere else, it is a bug.

**Edge cases and exceptions:**

- **One component, two calls.** `useDebounce(text, 300)` and `useDebounce(text, 1000)` in one component give two separate states. That is fine. It is why React matches hooks by order, not by name.
- **Shared module data in tests.** A cache at module level in a hook stays between tests. Give the tests a way to reset it, or keep the state in React.

### 2. The rules of hooks, and why they exist

**In plain English:** React remembers each hook's data by the order the hooks were called. So the order must be the same on every render. The two rules only exist to protect that order.

The two rules, from react.dev:

1. **Only call hooks at the top level** of a component or custom hook. Do not call them inside conditions, loops, inner functions, `try`/`catch` blocks or event handlers, or after an early `return`.
2. **Only call hooks from React function components or other custom hooks.** Not from normal functions or class components.

(`use()`, from React 19, is the one exception to rule 1. You can call it inside conditions and loops. You still must call it from a component or hook.)

The rules make sense when you see where React keeps hook state. Every component on screen has a **fiber** ([Chapter 1](#react-how-it-works)). The fiber keeps a simple **list of hook slots** (cells), in the order the hooks were called.

React does not know hook names. It knows each hook only by its **position**: "the first hook call gets cell 1, the second gets cell 2".

Here is the search panel's fiber after its first render:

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

On the next render, React goes through the same list. It gives cell 1 to the first hook call, cell 2 to the second, and so on.

Now imagine that Rohan writes this:

```tsx
const [text, setText] = useState("");
if (isSignedIn) {
  const [recent] = useLocalStorage<string[]>("recent", []); // conditional hook
}
const debounced = useDebounce(text, 300);
```

When Raju signs out, the `useLocalStorage` calls are skipped, and every hook after them moves up. The `useState` inside `useDebounce` gets the cell that belonged to `useLocalStorage`. Wrong data goes to the wrong hook.

React notices the mismatch. It throws errors like "Rendered fewer hooks than expected", or warns that it "detected a change in the order of Hooks".

Here is the shift, cell by cell:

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

**The everyday analogy:** a **coat check with numbers but no names**. You get coat number 2 because you were second in line. If someone ahead of you leaves the line one day, everyone behind gets the wrong coat.
But a coat check might notice a wrong coat. React notices only when the **number** of hooks changes. If two hooks swap places and store the same kind of value, you get wrong data with no error.

**Why did React not use names or keys?** The React team explained this when hooks came out (Dan Abramov's "Why Do React Hooks Rely on Call Order?"). Names would clash. Two custom hooks might both use a state called `"value"`.

One component might call `useDebounce` twice. You would need a naming system, and hooks calling hooks would make it harder. With call order, any hook can call any other hook any number of times, with no names.

The `react-hooks/rules-of-hooks` lint rule (an automatic code check) finds mistakes. Keep it at error level.

> **Boundary check:** the rules are about **call order**, not values. A hook may get different arguments on every render, and that is fine. Calling a hook only sometimes is never fine. The linter catches the common cases, but not every dynamic one.

**Edge cases and exceptions:**

- **The early return.** `if (!drop) return <Skeleton />;` placed **above** a hook call is the most common real mistake. Move every hook above the first return.
- **Choosing a hook while running.** `const useSource = isLive ? useLiveCount : useStaticCount; useSource(id);` keeps the same number of calls but changes their meaning when `isLive` changes. Lint may not see it. Call both, or split into two components.
- **Hooks inside `try`.** Not allowed. If the hook throws, the calls after it are skipped. Let errors go to an Error Boundary.

> **Mini-challenge:** find the bug.
>
> ```tsx
> function DropBadge({ drop }: { drop?: Drop }) {
>   if (!drop) return null;
>   const isNarrow = useMediaQuery("(max-width: 480px)");
>   return <Badge compact={isNarrow}>{drop.title}</Badge>;
> }
> ```

<details><summary>Answer</summary>

The hook runs only when `drop` exists. The first render has no `drop`. When the Drop loads, React sees one more hook than last time and throws ("Rendered more hooks than during the previous render"). Call `useMediaQuery` before the early return.

</details>

> **Legacy vs modern:** Vue's composables and Solid's primitives (their versions of custom hooks) do not have this rule. Their setup function runs **once**. React runs the whole component function again on every render, so it needs a stable call order.

### 3. Designing a hook's API

**In plain English:** people who did not write a shared hook will use it. So its name, inputs and outputs must be clear and hard to use wrongly, like any public API.

**The everyday analogy:** a hired car. You expect the pedals and switches in the usual places, and nobody reads a manual. But a car's controls never change by themselves. A hook that returns a new object on every render changes without its callers noticing.

A hook is a small public API. Design it like one. For example, does `useDebounce(text, 300)` wait 300 milliseconds or 300 seconds? Nobody should have to open the file to find out. The name `delayMs` answers it.

**Naming.**
- Start with `use` followed by a capital letter (`useOnlineStatus`). The linter and the React Compiler both recognise hooks by that prefix.
- Name **what it gives you**, not how it works: `useMediaQuery`, not `useMatchMediaEffect`.
- If a function calls no hooks, **do not** start its name with `use`. `formatViewerCount` is a normal function. If you call it `useFormatViewerCount`, the linter applies hook rules to something that does not need them.

**Inputs.**
- Required inputs go in order: `useDebounce(value, delayMs)`.
- Optional settings go in one **options object** with default values: `useIntersectionObserver({ rootMargin: "800px 0px", once: true })`. Inside the hook, take out the simple values, so the object itself never goes into a dependency array.
- Prefer simple values. An object or array written in the call is new on every render ([Chapter 5](#react-effects) showed this).
- Functions you receive (`onChange`) should be called in their **latest** version without subscribing again. Use an Effect Event in hooks driven by effects. Use the latest-callback ref for functions called from handlers.

**Outputs.**

| Return a... | When | Example |
|---|---|---|
| Tuple | It mirrors `useState` and callers will rename it | `const [muted, setMuted] = useLocalStorage("muted", true)` |
| Object | Three or more values, or values callers often ignore | `const { ref, isIntersecting, entry } = useIntersectionObserver()` |
| Single value | There's one thing to return | `const isOnline = useOnlineStatus()` |

- **Returned functions should be stable** (the same function on every render), so callers can safely put them in dependency arrays.
- **Returned objects** that callers might pass to effects should be memoised (saved), or documented as "new every render".
- **Generics** let TypeScript work out types from inputs: `useLocalStorage("muted", true)` returns a `boolean` without anyone writing `useLocalStorage<boolean>`.

**Never use `window` during render.** A hook that reads `window.localStorage` in its body crashes during server rendering ([Chapter 12](#react-server-components)). It can also cause hydration mismatches (server and browser output differ). Read browser APIs in effects, or through `useSyncExternalStore` with a server value.

**A real-life worked example: bug 10, before and after.** `VideoAutoplay` called `useIntersectionObserver({ threshold: [0, 0.5, 1] })`. The array was new on every render. So the effect removed and rebuilt the observer each time the parent rendered. On a busy live page, that was several times a second (illustrative). With `threshold: 0.6` (a simple value), or a constant array at module level, the observer is built once for each element.

> **Boundary check:** "stable outputs" is a promise. You must keep it with `useCallback`/`useMemo` (or the compiler), and write it down. Once a hook is shared, changing what it returns, or whether it stays the same, breaks every caller.

**Edge cases and exceptions:**

- **Generics make types too wide.** `useLocalStorage("ps:theme:v1", "light")` gives the type `string`, so `setTheme("purple")` compiles. Pass the type: `useLocalStorage<Theme>(...)`.
- **Tuples (fixed pairs) need `as const`.** Without it, TypeScript treats `return [value, setValue]` as an array of mixed types, and callers lose their types. The production hook ends with `as const`.

> **Watch out!** Do not write "lifecycle" hooks like `useMount(fn)`, `useEffectOnce(fn)` or `useUpdateEffect(fn)`. react.dev clearly advises against them. They hide the dependency array from the linter. They also bring back "run this on mount" thinking. Name hooks after their purpose (`useChatRoom`, `useOnlineStatus`), not after when they run.

### 4. Debouncing a value vs debouncing a callback

**In plain English:** debouncing means "wait until changes stop, then act once". You can debounce a **value** (give me the text after typing stops) or a **function** (run this once typing stops).

**The everyday analogy:** a lift door that waits a few seconds after the last person enters, and starts waiting again each time someone new arrives. But a lift leaves in the end. A debounce with input that never stops never fires. An example is a live counter changing every 200 ms with a 300 ms debounce. Then you want a throttle (run at most once per time period).

These are two different tools that people often mix up:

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

- **`useDebounce(value, delay)`** gives you a **value** that follows a little later. The input box stays instant. Code further on (a query key, a filter) only sees the value after it settles. Use it when the thing that should wait **reads a value**.
- **`useDebouncedCallback(fn, delay)`** gives you a **function** that really runs only after calls stop for `delay`. Use it when **an action from a handler** should wait: saving a draft automatically, sending a "typing…" signal, logging a search.

**A real-life worked example: requests to Amit's API for "jordan".** Six keystrokes, 80 ms apart:

| Version | Requests sent | When |
|---|---|---|
| No debounce | 6 | One per keystroke |
| Bug 1 (`setTimeout`, no `clearTimeout`) | 6 | Each 300 ms late |
| Bug 2 (`debounce()` during render) | 6 | Each 300 ms late |
| `useDebounce(text, 300)` | 1 | At 700 ms, for "jordan" |

Bug number 2 in the crisis table is the usual way to get the function version wrong:

```tsx
function GlobalSearchBar() {
  const search = debounce(runSearch, 300); // a NEW debounced function, with a NEW timer, every render
  return <input onChange={(e) => search(e.target.value)} />;
}
```

Each key press changes state and causes a render. That creates a new `search` with a new empty timer. Nothing is ever cancelled.

A debounced function must be **the same function on every render**. For example, when Raju types six letters, all six calls must reach the same timer. Only then can the sixth call cancel the fifth. It must also call the **latest** `runSearch`, which may read new props. `useDebouncedCallback` does both: it creates a stable function once (for each delay), and keeps the latest callback in a ref.

> **Watch out!** You might think `useEffectEvent` ([Chapter 5](#react-effects)) is ideal for "always call the latest callback". It is not allowed here. Effect Events may only be called from inside effects, and event handlers call a debounced function. For that, the latest-callback ref is still the right tool. Update the ref in a layout effect, never during render.

> **Boundary check:** debouncing also delays the **first** result. A viewer who types one word and stops still waits 300 ms. It also does not cancel a request that is already running. The `signal` from TanStack Query does that ([Chapter 8](#react-server-state)).

**Edge cases and exceptions:**

- **Unmount while a call is waiting.** By default `useDebouncedCallback` drops it. For automatic saving, pass `flushOnUnmount: true`. Without it, the last 800 ms of a creator's profile text is lost when they leave the page.
- **The delay changes while waiting.** A new `delayMs` creates a new debounced function. The cleanup cancels (or runs) the old one's waiting call. Keep delays constant unless you mean to change them.

### 5. `useLocalStorage`, done properly

**In plain English:** `localStorage` is a small box of names and values in the browser that stays after a reload. To read it safely, you must handle bad data, full storage, the server (which has none) and changes from other tabs.

**The everyday analogy:** a shared whiteboard in a block of flats. Everyone can read and write on it. When someone writes, the doorbell rings in every **other** flat (the `storage` event), but not in the writer's own flat. So our hook rings its own bell (the same-tab event). But a full whiteboard cannot throw an error. Storage can, and does.

The copies in the crisis table each did some form of this:

```tsx
const [muted, setMuted] = useState(() => JSON.parse(localStorage.getItem("muted") ?? "true"));
useEffect(() => {
  localStorage.setItem("muted", JSON.stringify(muted));
}, [muted]);
```

Count the problems:

1. **Bad JSON crashes the app** (`"undefined"`, half-written data, values from an old version).
2. **Full or blocked storage throws an error** on `setItem` (`QuotaExceededError`, or storage turned off in browser settings).
3. **Server rendering crashes**: the server has no `localStorage`.
4. **Two components with the same key do not stay in step** in the same tab. Each has its own `useState`.
5. **Other tabs never update.** The browser fires a `storage` event in *other* tabs when one tab writes, but nobody listens.
6. **The default is not stable**: a default like `[]` written in the call is a new array on every render.

> **Rohan:** "So we add a `try` and a `catch`, and we're done?"
>
> **Karan:** "That saves the search page. But does the mini-player hear that Raju has muted the main player?"
>
> **Rohan:** "No. It read the setting once, when it appeared."
>
> **Karan:** "So reading isn't enough. It must listen."

The key idea: **`localStorage` is an external store**. So read it with `useSyncExternalStore` ([Chapter 5](#react-effects)):

- **`subscribe`** listens to the browser's `storage` event (changes from other tabs). It **also** listens to our own same-tab event that the setter sends (changes from this tab).
- **`getSnapshot`** returns the **raw text** from storage. Text is a simple value, so an unchanged value always counts as "the same", and React never loops.
- **`getServerSnapshot`** returns `null`. So the server, and the browser during hydration, both show the fallback (default) value. Right after hydration, the browser updates to the stored value. No mismatch.
- The **parsing** (turning text into data) happens in `useMemo` based on the raw text, inside `try`/`catch`, with an optional type check. Broken data gives you the fallback, not a white screen.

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

**A real-life worked example: the 2,300 white screens, again.** Storage holds the text `"undefined"` under `recentSearches`.

- Old code: `JSON.parse("undefined")` throws during render, and the search page is blank.
- New hook: `parseStored` catches it and returns `[]`, so the panel just shows no recent searches.

Also, the new key is `ps:recent-searches:v1`, so the bad old key is never read.

> **Boundary check:** `localStorage` is **synchronous** (the page waits for it). So a large read or write blocks the page. The size limit is small and differs by browser (check MDN). Use it for small settings, not to cache feed data. For example, "muted" needs one short word. The feed data in the war story below needed 4 MB.

**Edge cases and exceptions:**

- **Two tabs write at the same time.** The last write wins, and each tab then hears the other's `storage` event. That is fine for "muted". It is wrong for anything that must be combined, such as a cart, which belongs on the server.
- **JSON cannot keep every type.** `Date` becomes text, `Map` becomes `{}`, and `undefined` values disappear from objects. Store plain JSON shapes and check them when you read.
- **Blocked storage.** Some privacy settings make every access throw. `readRaw` and `writeRaw` catch it, and a copy in memory keeps the tab working.

> **Watch out!** **Any script on your site** can read `localStorage`, including a hacked npm package. Store settings (muted, theme, recent searches), never tokens or personal data. [Chapter 15](#react-security) tells the story of the package that went looking for them.

### 6. `useFetch`, and why to retire it

**In plain English:** a home-made data fetching hook handles one request well. A real app needs caching, sharing, retries and refreshing across many screens. Libraries already do this properly.

**The everyday analogy:** making your own butter. It teaches you how it works, and it feels good. But a restaurant serving 500 people a night does not make it fresh for every dish. But home-made butter does not get worse when you make more. A hand-written fetch layer does, one missing feature at a time.

Almost every React project grows a `useFetch(url)` hook. Writing one correctly teaches a lot. It needs:

- an `AbortController` for races;
- a calculated `pending` state;
- error handling;
- a `refetch`;
- protection against a `parse` function written in the call, which would fetch again on every render.

The production code below has a careful version.

Then look at what it still **does not** do:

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

So PulseStream made a rule: **`useFetch` is for learning. Live data fetching uses TanStack Query** ([Chapter 8](#react-server-state) explains it fully). Later, when PulseStream Web moves to Next.js, it can use Server Components ([Chapter 12](#react-server-components)). A lint rule blocks new imports of `useFetch`.

**A real-life worked example:** six parts of the creator page need the creator: header, follow button, stats strip, avatar, share sheet and "more from this creator" row.

- With `useFetch`: 6 components, 6 identical requests, 6 loading spinners.
- With `useQuery(creatorQuery(handle))`: 1 request, 6 users of the result, and the Back button shows saved data at once.

> **Boundary check:** TanStack Query is for **server** state. Do not use it for values that exist only in the browser, such as "is the menu open". Use `useState` or a store for those ([Chapter 7](#react-context-state)).

### 7. `useIntersectionObserver`: infinite scroll and autoplay

**In plain English:** you do not check positions on every scroll. You ask the browser to tell you when an element comes into view.

**The everyday analogy:** a lifeguard who watches a rope across the pool, so you do not have to shout "Am I past it yet?" every second. `rootMargin: "800px 0px"` moves the rope 800 px further out. So the next page starts loading before Raju reaches the end. And this lifeguard sees through people: an element hidden behind a pop-up window still counts as "visible".

`IntersectionObserver` is a browser API. It tells you when an element enters or leaves the viewport (the visible area) or a scrolling box, so you do not listen to scroll events. PulseStream uses it for three things:

- **Endless scroll**: an invisible "sentinel" element sits at the bottom of the feed. When it comes within 800 px of the visible area, load the next page.
- **Autoplay**: play a video when 60% of it is visible. Pause it when it scrolls away.
- **Late-loading thumbnails and views**: load an image, or log a `video_impression`, the first time something is seen.

Three design choices fix the three bugs in the crisis table:

1. **The element lives in state, set by a callback ref.** Bug 11 watched `ref.current` inside a `[]` effect. If the element appeared later (after data loaded), the effect had already run with `null` and never ran again. A callback ref stores the element in state. So "the element changed" is a normal state change, and the effect runs again.
2. **Options in the dependency list are simple values.** Bug 10 passed `threshold: [0, 0.5, 1]` in the call, a new array on every render. A single number is a simple value. An array must be a constant at module level.
3. **Cleanup always disconnects.** Bug 9 never did. So every render added another observer, and each one called `fetchNextPage`.

The `onChange` function runs through an Effect Event. So it always sees the latest `hasNextPage` and `isFetchingNextPage`, without creating the observer again.

> **Aha!** When you call `observe()`, the observer reports the element's current state once, at once. So mounting the sentinel again (by giving it `key={pages.length}`) checks "is the bottom still visible?" after each page loads. This fixes a classic bug in endless scroll. A short page leaves the sentinel on screen, no new event fires, and loading stops.

Here is the remount method on a short page:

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

**A real-life worked example: bug 9, counted.** The old `ForYouFeed` created an observer on every render and never disconnected. After 20 minutes, Raju's phone had 140 live observers on the same sentinel. One scroll past it fired 140 callbacks. Three of them ran before `isFetchingNextPage` became true. So the next page was fetched three times: the repeated videos he recorded. With cleanup there is exactly one observer for each sentinel.

> **Boundary check:** the callbacks are **asynchronous** (they arrive after layout, not during the scroll). "Visible" only means the shapes overlap. Use the observer for "about when", never for exact pixel positions or "is a person looking at this".

**Edge cases and exceptions:**

- **`display: none` never counts as visible.** A sentinel inside a closed tab does not fire until the tab opens.
- **Scrolling boxes.** If the feed scrolls inside a `div`, pass that element as `root`. Otherwise `rootMargin` is measured from the screen, and the 800 px early start never happens.
- **Background tabs.** Browsers may delay callbacks in hidden tabs, so a "viewed" log can arrive late. Record the time when it fires.

### 8. `useMediaQuery`

**In plain English:** a media query asks the browser a yes/no question about the screen or the user's settings. For example: "is it wider than 1,024 px?" or "do they want less movement?". The answer can change while the page is open.

**The everyday analogy:** a wind arrow on a roof that everyone can see, and that turns when the wind changes. But on the server there is no roof. You must guess, and the guess shows for a moment.

`window.matchMedia("(prefers-reduced-motion: reduce)")` is another external store. It has a current value (`.matches`) and a `change` event. So this is another job for `useSyncExternalStore`, with a server value that you choose.

Two rules:

- **Use CSS for layout.** A media query in CSS costs nothing and cannot flicker. Use `useMediaQuery` for **behaviour**. Examples: whether to autoplay, or show a bottom panel or a side panel. Or whether to load a heavy chart made only for desktops.
- **Choose the server default carefully.** The server has no screen. If you default to `false` for `(min-width: 1024px)`, desktop users see the mobile behaviour for a moment after hydration. Choose the default that does least harm when it is wrong.

**A real-life worked example:** Raju turns on "Reduce motion" in his phone settings while the feed is open. `matchMedia` fires `change`, `useMediaQuery` returns `true`, and every `AutoplayVideo` renders again with `enabled: false`. It disconnects its observer. No reload, and no new autoplay.

> **Boundary check:** the hook reports the answer **now**. It cannot stop layout flicker during server rendering. Put layout in CSS, where no guess is needed.

**Edge cases and exceptions:**

- **jsdom (the fake browser used in tests) has no `matchMedia`.** Tests must fake it (see "Try this yourself" in section 14).
- **Very old Safari.** Versions before 14 only support the old `addListener`. Check which browsers you support before you remove it.

### 9. `useEventListener`

**In plain English:** `useEventListener` adds a listener when the component appears. It always calls your newest handler. It removes exactly that listener when the component goes.

**The everyday analogy:** a security guard with a numbered badge. To send him home, you must return **that** badge. A different badge with the same name does nothing. `removeEventListener` works the same way: same function, same capture flag. But a real guard goes home in the end. A forgotten listener runs until the tab closes.

> **Rohan:** "But I do remove my listener. With the same code, letter for letter."
>
> **Karan:** "The same letters, but a second function. The browser looks for the first one, and doesn't find it."

Two more mistakes are common. The cleanup is missing, or the listener is added again on every render, because the handler is new each time. `useEventListener` contains the correct version:

- it adds the listener in an effect and removes it in cleanup with the **same** function and capture flag;
- the handler goes through `useEffectEvent`, so it always sees the latest props and state, and an inline arrow function does not add the listener again;
- TypeScript overloads (several type versions) give you the right event type: `useEventListener(window, "keydown", (event) => ...)` types `event` as `KeyboardEvent`.

Before React 19.2, libraries did the same with a ref holding the latest handler, updated in a layout effect. You will see that in older code and in `useDebouncedCallback`.

> **Boundary check:** a ref target is read when the effect runs. So an element that appears later is missed unless you keep it in state. Also, a `passive: true` listener cannot call `preventDefault()`; the browser ignores it.

**Edge cases and exceptions:**

- **Capture flag does not match.** If you add with `{ capture: true }` and remove without it, the listener stays. The hook passes the same `capture` to both.
- **`once` plus cleanup.** A `once` listener removes itself after it fires. Removing it again in cleanup does no harm.

### 10. `usePrevious` and its caveats

**In plain English:** `usePrevious` answers "what was this value before it last changed?". This is how you draw a ▲ or ▼ next to a number.

**The everyday analogy:** the "last over" line on a cricket scoreboard. It should show the score at the end of the previous over, not the score a second ago. But React has no "overs". If you do not define "previous" as "the previous **different** value", any other render counts as a new over.

"What was this value last time?" sounds simple. The common version is:

```tsx
function usePrevious<T>(value: T) {
  const ref = useRef<T>(undefined);
  useEffect(() => {
    ref.current = value;
  });
  return ref.current; // reading a ref during render
}
```

It mostly works, but it **reads a ref during render**, which the Rules of React do not allow. Refs are not part of the render snapshot. So with concurrent rendering or the React Compiler, the result can be wrong or old.

It also returns "the value from the previous **render**". That is often the same as the current value, because any other render updates it.

The correct version keeps the last two **different** values in state and updates them during render when the value changes. React documents this as "adjust state while rendering". React runs the component again at once with the new state, before it renders the children. The production code below uses it.

**A real-life worked example:** the viewer count moves from 180,412 to 180,519. Then the parent renders again for another reason (the theme changes):

| Render | `count` | Ref version returns | State version returns | Arrow |
|---|---|---|---|---|
| Tick | 180,519 | 180,412 | 180,412 | ▲ both |
| Theme toggle | 180,519 | 180,519 | 180,412 | Ref: none. State: still ▲ |

Before you use `usePrevious` at all, ask if you really need the old value. Often you are "reacting to a change". It is better to do that in the event handler that caused the change, or to calculate what you need during render. For example, a "Thank you!" after a follow belongs in the click on Follow. It doesn't need a comparison of two numbers.

> **Boundary check:** the state version costs one extra render each time the value changes. That is fine for a counter. Think twice for a component that draws a list of 5,000 rows.

**Edge cases and exceptions:**

- **Objects that are new on every render.** `usePrevious(filters)`, where `filters` is rebuilt each render, "changes" every time. Pass a simple value or an ID.
- **`NaN` counts as equal to itself here.** `Object.is(NaN, NaN)` is `true`, so a value stuck at `NaN` does not loop.

### 11. Hooks that wrap Context

**In plain English:** a small hook around a context gives callers a clear error when the provider (the source) is missing. It also gives one place to change things later.

**The everyday analogy:** a front desk person who says "Accounts is in the other building", so you do not walk around lost. But this person cannot make Accounts any faster. The hook improves errors. It does not reduce context re-render cost ([Chapter 7](#react-context-state)).

`useContext(CartContext)` returns the default value when no provider is above it, often `null`. Then code three files away crashes with `Cannot read properties of null`. A small hook around it gives a helpful error at once:

```tsx
export function useCart(): CartContextValue {
  const cart = use(CartContext);
  if (cart === null) {
    throw new Error("useCart() must be used inside <CartProvider>. See src/app/providers.tsx.");
  }
  return cart;
}
```

Callers never import the context object. They get a type that is never null, a clear error, and one place to change if the cart moves to Zustand later. [Chapter 7](#react-context-state) goes much deeper into Context (splitting contexts, saved values, `<Context value>` as the provider).

### 12. Composing hooks

**In plain English:** hooks are functions, so you can combine them like functions. A feature hook can join small general ones:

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

The component asks one question ("search this creator's videos") and gets one answer. The general hooks stay general. In the same way, `AutoplayVideo` joins `useIntersectionObserver` with `useMediaQuery("(prefers-reduced-motion: reduce)")`. So viewers who asked for less movement never get autoplay.

**A real-life worked example: Raju searches Priya's videos for "sneak".**

- `useDebounce` holds the search until 300 ms after the "k".
- `useQuery` sees the key `["creator-search", creatorId, "sneak"]`, finds nothing saved and fetches once.
- While it waits, `keepPreviousData` keeps the "snea…" results on screen.
- When he picks a result, `remember("sneak")` saves it through `useLocalStorage`. The recent searches panel in another tab updates too.

> **Boundary check:** combining hooks hides cost as well as detail. A feature hook that calls six hooks, each with a subscription, adds six subscriptions to every component that uses it. Read what a feature hook calls before you use it in a list. For example, six subscriptions in each of 300 items make 1,800.

Two layers work well:

| Layer | Lives in | Knows about | Examples |
|---|---|---|---|
| Generic hooks | `src/hooks/` | The browser and React only | `useDebounce`, `useLocalStorage`, `useMediaQuery` |
| Feature hooks | `src/features/<feature>/` | PulseStream's domain and APIs | `useCreatorSearch`, `useCart`, `useLiveViewerCount` |

### 13. Hooks and the React Compiler

**In plain English:** the **React Compiler** (1.0, stable since October 2025) memoises components **and hooks** (saves and reuses results) when the code is built. PulseStream turns it on in [Chapter 11](#react-performance).

> **Rohan:** "Then the compiler repairs my hooks for me?"
>
> **Karan:** "No. It makes clean hooks faster. If a hook breaks the rules, it skips that hook, and says nothing."

What changes for hooks?

- **You rarely need to memoise by hand in app code.** The `useCallback` and `useMemo` calls in the hooks below keep returned functions stable. With the compiler on, it does this for you. react.dev advises: trust the compiler for new code. Use `useMemo` and `useCallback` when you need exact control (an effect dependency that must stay stable). Do not remove old ones without testing.
- **Shared hook packages are different.** Some apps that use your hooks package might not run the compiler. Then keep the manual memoisation, or ship the package already compiled. The React Compiler docs on react.dev have a section for library writers.
- **The rules matter more, not less.** The compiler expects the Rules of React: hooks always called, no changing props or state, no reading refs during render. When a function breaks them, the compiler skips it. The compiler-based rules in `eslint-plugin-react-hooks` tell you why. The `"use no memo"` line turns the compiler off for one function while you fix it (shape only; check react.dev).

**The everyday analogy:** an automatic car. It changes gear better than most drivers, so you stop thinking about gears. But it expects you not to drive with the handbrake on. But when the compiler cannot trust your code, it shows no warning. It just skips that function. The lint rules are your warning light.

> **Aha!** Clean hooks are exactly the code the compiler improves best. It cannot trust the `usePrevious` that reads a ref during render. It can trust the version that uses state.

### 14. Testing hooks with `renderHook`

**In plain English:** you test a hook the way you use it: inside a component. `renderHook` from `@testing-library/react` renders a tiny test component that calls your hook. The newest return value is in `result.current`:

```ts
const { result, rerender, unmount } = renderHook(
  ({ value }) => useDebounce(value, 300),
  { initialProps: { value: "j" } },
);
rerender({ value: "jo" }); // re-render with new props
```

The tools you will use:

- **`result.current`**: the hook's newest return value. Read it after each action. Do not copy it once and keep the old copy.
- **`rerender(newProps)`**: render again with new inputs.
- **`unmount()`**: check that cleanup ran.
- **`act(() => ...)`**: wrap anything that changes state from outside React (moving fake timers forward, sending a browser event), so React finishes its work before you check.
- **`wrapper`**: render the hook inside providers.

```ts
const { result } = renderHook(() => useCart(), { wrapper: CartProvider });
act(() => result.current.add({ variantId: "v1", productId: "p1", title: "Drop tee", unitPriceMinor: 2_500 }));
expect(result.current.itemCount).toBe(1);
```

Test **what it does**, not how it is built: "the value updates 300 ms after the last change", not "`setTimeout` was called with 300". [Chapter 14](#react-testing) builds the full testing plan.

> **Boundary check:** `renderHook` proves what the hook does, not the screen built on it. It cannot tell you that the debounced search shows a spinner, or that the stepper works with a keyboard. Test those through the component.

**Edge cases and exceptions:**

- **Fake timers without `act`.** If you move timers forward outside `act`, state changes that React has not processed yet. So your checks read old values, and React warns. Wrap every timer step in `act`.
- **Copying `result.current` once.** `const [value] = result.current` captures one moment. After an update, read `result.current` again.

> **Try this yourself:** Write a `renderHook` test for `useMediaQuery` with a fake `window.matchMedia` (jsdom does not have it). Make your fake keep the `change` listener. Change `matches`, call the listener inside `act`, and check the hook's new value.

### 15. When NOT to make a hook

**In plain English:** make a hook only when it hides state logic that someone would otherwise copy. Everything else is a normal function or code written in place.

Custom hooks are so nice to use that teams make too many. Do not make a hook when:

- **The function calls no hooks.** `isDropLive(drop, now)`, `formatPrice(minor, currency)` and `buildShareUrl(video)` are normal functions. You can call normal functions anywhere, including inside conditions and loops.
- **It is used once and is simple.** A hook for one component adds a file and a name, but nothing is reused. Make it when a second copy appears, or when the logic is so complex that naming it explains the component.
- **It only wraps one built-in hook and adds nothing.** A `useBoolean` that returns `useState(false)` saves no thinking.
- **It is really shared state.** A hook cannot share state between components. Context or a store can ([Chapter 7](#react-context-state)).
- **It is really data fetching.** Write a TanStack Query query, maybe inside a tiny feature hook (`useCreator(handle)`). Do not write a new fetch hook by hand.
- **It does five unrelated things.** A `useDropPage()` that returns 25 values is just the component's body moved to another file. Split it by topic.

> **Mini-challenge:** Rohan wants to write `useFormattedViewerCount(count)`, which returns `"1.2M watching"`. Should it be a hook?

<details><summary>Answer</summary>

No. Formatting a number calls no hooks, so it is a normal function: `formatViewerCount(count)`. If you name it `use…`:

- the linter applies hook rules to it;
- you cannot call it inside a `.map()` callback or a condition;
- readers look for state or effects that are not there.

If the formatter needs the user's language from Context, then a hook like `useViewerCountFormatter()` makes sense. It reads the language and returns a normal formatting function.

</details>

## Trade-offs and anti-patterns

A hook is not always the best way to share code.

### Ways to share logic, compared

> **Meera:** "So everything becomes a hook now?"
>
> **You:** "No. First ask what you want to share. Only a calculation? Then a plain function. A way to do something? A hook. One value for everybody? Context or a store."

| Approach | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Custom hook | Share state logic between components | Timers, subscriptions, browser APIs, feature logic | Pure calculations; truly shared state | Easy to combine, typed, testable with `renderHook` | Rules of hooks; easy to make too many |
| Plain function | Share pure logic | Formatting, checking, calculations | Anything that needs state or effects | Callable anywhere; very easy to test | No state, no lifecycle |
| Context plus a hook | Share one value with a part of the tree | Cart, theme, current user | Fast-changing values read by many components | No passing props through layers; helpful errors from the hook | Every user of it renders again on change |
| External store (`useSyncExternalStore`, Zustand) | Shared changing data outside React | Storage, browser APIs, app-wide browser state | Local component state | Selectors, no tearing | More ideas to learn; snapshots must stay stable |
| Higher-order component (HOC) | Old way to share logic by wrapping | Old code; rarely, wrappers used across the app | New code | Works with class components | Many wrapper layers, prop name clashes, hidden props |
| Render prop | Share logic by passing a render function | Components that draw with data they own (virtual lists) | General logic sharing in new code | Data flow is easy to see | Deep nesting |

### Common mistakes

1. **Calling hooks only sometimes**, after an early `return`, or inside loops and callbacks. This breaks the hook list.
2. **Thinking a hook shares state.** Two calls give two states. Use Context or a store to share.
3. **Returning new objects or functions on every render**, when callers put them in effect dependencies. This causes loops and reconnects.
4. **Taking options objects and putting them in dependency arrays.** Take out the simple values first.
5. **Reading `window`, `document` or `localStorage` during render.** This crashes on the server and causes hydration mismatches.
6. **Plain `JSON.parse` on storage.** Always use `try`/`catch` and check the data.
7. **Writing `JSON.stringify(undefined)` to storage**, which stores the text `"undefined"`.
8. **Creating a debounced or throttled function during render.** It must stay the same across renders.
9. **Watching `ref.current` in a `[]` effect.** It misses elements that appear later. Store the element in state with a callback ref.
10. **Lifecycle hooks** (`useMount`, `useEffectOnce`). Name hooks after what they do.
11. **Using `use` for functions that are not hooks**, or **not** using it for functions that call hooks (then the linter cannot protect you).
12. **Testing how it is built** ("`setTimeout` was called") instead of what it does ("the value updates after 300 ms").

### Legacy vs modern

| Era | How logic was shared | What went wrong |
|---|---|---|
| `createClass` mixins | Mixins added methods and state into a component | Name clashes and hidden links between mixins; removed with `createClass` |
| Class components plus HOCs | `withRouter(connect(...)(withTheme(Component)))` | "Wrapper hell" (too many layers) in DevTools, prop name clashes, unclear where props came from |
| Render props | `<Mouse>{(pos) => ...}</Mouse>` | Deep nesting when combining several |
| Hooks (2019 onwards) | `const pos = useMousePosition()` | You must learn the rules of hooks and get dependency arrays right |

> **Legacy vs modern:** you may be moving an old PulseBoard-style admin area. There, an HOC like `withWindowSize(Component)` becomes `useWindowSize()` (or better, `useMediaQuery`), called inside the component. [Chapter 17](#react-architecture) covers moving from classes to hooks.

### Other frameworks

| Framework | Reusable stateful logic | Ordering rules? |
|---|---|---|
| React | Custom hooks (`useX`) | Yes: the component runs again on every render, so call order must be stable |
| Vue 3 | Composables (`useX`) called in `setup` | No: `setup` runs once |
| Svelte 5 | Runes in `.svelte.ts` modules | No: the compiler tracks reactive state |
| Solid | Custom primitives (`createX`) | No: components run once |
| Angular | Services and functions that use `inject()` | No call-order rule; `inject()` must run in an injection context (the Angular track covers it) |

> **Rohan:** "The others don't care about the order. Why do we?"
>
> **You:** "In Vue and Solid, the setup runs once. Our function runs again on every render. React finds each hook only by its place in the line."

### How to choose

> **Rule:**
>
> - If it needs no hooks, write a normal function.
> - If it needs state, effects or a subscription, write a custom hook when it appears in two places. Also write one when it is complex enough to need a name. Give it simple inputs, an options object for extras, stable outputs and a `renderHook` test.
> - If components must share the same value, put it in Context or a store and offer it through a hook.
> - If it fetches server data, use TanStack Query.

The same rule as a decision chart:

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

> **Mini-challenge:** use the chart for three requests. (a) Simran wants "is the user's device in dark mode?" in four components. (b) Mohan wants the creator's follower count in the header and the stats strip. (c) Rohan wants `isDropLive(drop, now)`.

<details><summary>Answer</summary>

(a) A custom hook: `useMediaQuery("(prefers-color-scheme: dark)")`. It calls hooks and is used in several places. (b) TanStack Query (maybe wrapped as `useCreator(handle)`), because the server owns the number. Both components share one saved request. (c) A normal function: it calls no hooks.

</details>

## The production code

Nobody has to read these hooks from the first to the last. Read the one you need, then look at how it cleans up.

> [!TIP]
> Make a hook only when it hides state logic that you would otherwise copy. A plain function is fine for the rest.

TypeScript in strict mode, for PulseStream Web's Vite + React 19.3 SPA. General hooks live in `src/hooks/`. Feature hooks live next to their feature.

Components are functions with named exports, typed props and default parameter values (no `React.FC`; [Chapter 2](#react-components) explains why). The React Compiler is not on yet (that is [Chapter 11](#react-performance)), so these hooks memoise their returned functions by hand.

Timers use the global `setTimeout` with `ReturnType<typeof setTimeout>`. This type-checks whether or not Node's types are also loaded.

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

The save status of the profile text editor, as a small state chart:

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

Each key ends in `:v1` on purpose. When the shape of the stored data changes, raise the version number, and the old data is just ignored. For example, if each saved search later gets a date, the new key ends in `:v2`.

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

> **Rajesh:** "So the next page loads when Raju reaches the end?"
>
> **You:** "A little earlier, 800 pixels before the end. If all goes well, he never sees that there was an end."

The feed itself uses TanStack Query's `useInfiniteQuery` ([Chapter 8](#react-server-state)). It also refuses to start a second fetch for the same page while one is running.

> **Mini-challenge:** a teammate "simplifies" `FeedSentinel` by removing `key={data.pages.length}` where it is rendered. The first page of a new creator's feed has only three short videos, so the sentinel is visible as soon as the page loads. What does Raju see?

<details><summary>Answer</summary>

The second page loads, then nothing more. The observer reported "visible" once and `fetchNextPage` ran. The sentinel stayed visible, so no **new** event ever fired. The feed stops with the sentinel on screen. The key mounts the sentinel again after each page, and `observe()` reports its current state at once.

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

Compare this with the hand-written search effect in [Chapter 5](#react-effects). The race handling, the calculated loading state and the cancelling have all moved into libraries that are tested once.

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

These run in Vitest with a jsdom (or happy-dom) fake browser and `@testing-library/react`.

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

- [ ] **`react-hooks/rules-of-hooks` is an error, and the recommended `eslint-plugin-react-hooks` settings run in CI** (the automatic build) with zero warnings allowed.
- [ ] **General hooks live in `src/hooks/`, feature hooks next to their feature.** General hooks never import from features.
- [ ] **Every shared hook has a `renderHook` test** for its main behaviour and its cleanup (unmount while something is waiting).
- [ ] **Every shared hook has a JSDoc comment with an `@example`**, saying whether its return value is "stable" or "new every render".
- [ ] **Take simple values out of options objects** before any dependency array.
- [ ] **No `window`, `document` or storage access during render.** Read browser APIs in effects, or with `useSyncExternalStore` and a server value.
- [ ] **Storage keys have a prefix and a version** (`ps:<name>:v1`). Every read is parsed safely and checked. Storage never holds tokens or personal data ([Chapter 15](#react-security)).
- [ ] **No lifecycle hooks** (`useMount`, `useEffectOnce`) in the code.
- [ ] **A `no-restricted-imports` lint rule blocks `useFetch` in new code.** Data fetching goes through TanStack Query ([Chapter 8](#react-server-state)).
- [ ] **Hooks that take a function** call its latest version without subscribing again (`useEffectEvent` inside effects, the latest-callback ref for functions driven by handlers).
- [ ] **When the React Compiler arrives**, new hooks stop adding `useMemo`/`useCallback` by default. Old ones keep theirs until tested ([Chapter 11](#react-performance)).
- [ ] **Run hook tests under Strict Mode** too, so setup → cleanup → setup is tested. (Testing Library has a setting for it; check your version).

## War stories

One shared hook can carry a bug to many screens. It can also carry the repair to all of them.

> **Production war story:** *The address draft that broke checkout.* Copy number 8 in the crisis table saved the checkout address draft to `localStorage` on every key press. For one group of viewers, storage was already almost full (another feature had saved 4 MB of feed data there). `setItem` threw `QuotaExceededError` inside an effect. The error reached the checkout's error boundary, and the Buy button disappeared in the middle of a Drop. The shared `useLocalStorage` now catches write failures, keeps the value in memory for that tab and logs a warning. The feed cache was moved out of `localStorage`.

> **Production war story:** *The hook that returned a new object on every render (a common public pattern).* A team's `useFilters()` hook returned `{ filters, setFilter }`, built new on each call. Users of it wrote `useEffect(() => { fetchResults(filters) }, [filters])`. That ran after every render. When the fetch set state, it looped, just like Rohan's stats strip in [Chapter 5](#react-effects). For this reason, many hook libraries document whether their return values stay the same. The fix is to return stable parts (saved objects, stable functions) or simple values. Also say so in the docs.

> **Production war story:** *The desktop that thought it was a phone.* An early `useIsDesktop` hook used `useState(false)` plus an effect that read `matchMedia`. Every desktop page load first showed the mobile bottom chat panel, then changed to the side panel a moment later. Users saw a flash and the layout jumped. Also, the mobile path started playing a muted preview before the change. The team rebuilt it on `useSyncExternalStore`. Now the hook returns the right value on the first browser render. The layout itself moved to CSS media queries.

## Interview corner

Answer in your own words first. A small case helps. For example, two counters use the same hook: one shows 5, and the other still shows 0.

**Q: What is a custom hook? If two components call the same hook, do they share state?**
A function whose name starts with `use` and that calls other hooks. It shares **logic that uses state**. Each call gets its own state. Nothing is shared unless the hook reads from a shared source (Context, a store, `localStorage`). More in [Tier 1](#react-interview-tier1).

**Q: Why must hooks be called in the same order on every render?**
React stores each component's hook state as a list on its fiber. It matches hooks to cells by call order, not by name. A hook inside a condition moves every later hook to the wrong cell. React chose call order over names, so hooks can be combined without name clashes. More questions in [Tier 2](#react-interview-tier2).

**Q: How would you build a `useLocalStorage` hook that's safe with SSR and multiple tabs?**
Treat storage as an external store with `useSyncExternalStore`:

- subscribe to the `storage` event (other tabs) and a custom event (this tab);
- use the raw text as the snapshot;
- return `null` from the server snapshot;
- parse in `useMemo` with `try`/`catch` and checks;
- catch write errors.

The [practical round](#react-interview-practical) asks you to code it live.

**Q: Tuple or object: how do you decide what a hook returns?**
Use a tuple (fixed pair) when it looks like `useState` and callers will rename the parts. Use an object when there are three or more values, or callers usually need only some. In both cases, keep returned functions stable and say so in the docs.

**Q: The React Compiler is on. Do you still write `useCallback` in custom hooks?**
In app code, mostly no. The compiler memoises hooks too. Keep `useMemo`/`useCallback` where you need exact control. In a shared package used by apps that may not run the compiler, keep manual memoisation or ship compiled code. The rules of hooks still apply, and the compiler skips code that breaks them. More in [Tier 3](#react-interview-tier3).

## Check your understanding

1. The main player and the mini-player both call `useState(readMuted())`. Why do they not stay in step, and what fixes it?

<details><summary>Answer</summary>

Each call has its own state, read once at mount. Make storage the shared source. `useLocalStorage` subscribes both to the same key with `useSyncExternalStore` and a same-tab event.

</details>

2. What happens if a hook is called only when the viewer is signed in?

<details><summary>Answer</summary>

Signing out skips that hook. Every later hook moves to the wrong cell, and React throws or warns about a change in hook order.

</details>

3. Value or function: what do you debounce for a search text that goes into a query key, and for saving profile text automatically?

<details><summary>Answer</summary>

`useDebounce` for the query key (something reads a value). `useDebouncedCallback` with `flushOnUnmount` for the automatic save (an action started from a handler).

</details>

4. Why does `useLocalStorage` use the raw text as its snapshot, not the parsed value?

<details><summary>Answer</summary>

Text is a simple value, so an unchanged value always equals the last snapshot. Parsing inside `getSnapshot` would create a new object on every call, and React would render forever.

</details>

5. Why does `useIntersectionObserver` keep the element in state via a callback ref?

<details><summary>Answer</summary>

So the effect runs again when the element appears later or is replaced. Reading `ref.current` in a `[]` effect sees `null` once and never looks again. That was bug 11.

</details>

## Key takeaways

1. **Custom hooks share logic, not state.** Every call gets its own state. Share values with Context, stores or an outside source that you subscribe to.
2. **The rules of hooks come from the hook list on each fiber.** React matches hooks by call order, so the order must never change.
3. **Design hooks as public APIs**: use the `use` prefix only for functions that call hooks, take simple inputs and an options object for extras, and return stable outputs. Use generics for types.
4. **Debounce values with `useDebounce`, actions with `useDebouncedCallback`.** Never create a debounced function during render.
5. **Browser data sources are external stores.** Build `useLocalStorage` and `useMediaQuery` on `useSyncExternalStore`, with server values and safe parsing.
6. **Stop using `useFetch`.** It teaches races and cancelling. TanStack Query really handles caching, removing duplicates, retries and refreshing.
7. **Store watched elements in state with callback refs.** Always disconnect observers and remove listeners.
8. **The React Compiler removes most manual memoisation, not the rules.** It improves clean hooks.
9. **Test hooks with `renderHook`**: behaviour, cleanup and unusual cases (broken JSON, other tabs), not internal details.

## Next steps

- [Chapter 7 · Prop drilling, Context and client state](#react-context-state)
- [Chapter 14 · Testing strategy](#react-testing)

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
