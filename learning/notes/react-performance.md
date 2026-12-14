---
title: Chapter 11 · Performance and concurrent rendering
track: React
date: 2026-12-01
summary: Anushka's Mega Drop freezes live chat and the product grid on budget phones, and you learn to measure first with the Profiler and Performance Tracks, understand exactly why components re-render, use memo and the React Compiler wisely, keep typing urgent with useTransition and useDeferredValue, and ship virtualisation, code splitting, Activity and Web Workers.
---

## In short

React performance work is mostly **measuring**, then a few boring fixes in the right order. First find out *what* re-renders and *why*. Then make it cheaper: move state down, render only what's on screen, mark heavy updates as non-urgent so typing stays instant, and let the **React Compiler** do the memoisation bookkeeping. Reach for `memo`, `useMemo` and `useCallback` only where a profile proves they pay. This chapter takes PulseStream's live chat from an INP of about 700 ms to under 100 ms on a budget phone.

## The crisis

**The Mega Drop, year 3. Friday, 19:58.**

Anushka Rathore has nearly 30 million followers. For three weeks Ishaan Kapoor (CEO) has promoted "the Mega Drop": 2,000 numbered pairs of sneakers, sold live from Anushka's studio, with a video stream, a product grid and a live chat on one page.

**19:58:00.** 1.1 million viewers are on the Drop page. Sid's chat backend (see [the chat case study](#sd-case-chat)) samples the firehose down to about 60 messages a second per viewer. The web app keeps the last **5,000 messages** in state, so people can scroll back.

**20:00:00.** "THE DROP IS LIVE." Chat explodes.

In the studio, Anushka holds pair #0001 up to the camera. On a million phones, the chat panel turns into a waterfall of fire emojis, and every one of them is a React render.

**20:00:20.** Kunal, in Pune, types "size 9 left??" into chat. Each keystroke takes most of a second to appear. He types blind, hits Enter, and sends "sie 9 lft".

**20:01:05.** Savita, in her small town, on a budget Android phone with patchy data, taps the **Size 7** filter chip on the product grid. Nothing happens for 2.3 seconds. She taps again, thinking it missed. Then she taps **Under ₹5,000**. Chrome shows "Page unresponsive". By the time it recovers, size 7 is sold out.

**20:03.** Nikhil Bose (SRE lead) shares the real-user monitoring dashboard on the incident call.

> **Nikhil:** "Interaction to Next Paint on the Drop page, 75th percentile: **690 milliseconds**. Good is 200. Long tasks of 600 to 1,900 ms on mid-range Android."
>
> **Ishaan:** "Is the backend down?"
>
> **Sid (Siddharth Nair, backend):** "API p99 is 38 ms. Chat fan-out is healthy. The servers are bored. It's the phones."

**20:06.** Mihir Agarwal (junior React developer) pushes a hotfix: `memo` around `MessageRow`, `useMemo` around every array in the page, `useCallback` around every handler. Twelve minutes later the dashboard says INP p75 is **710 ms**. Slightly *worse*.

**20:19.** Tejas Iyengar (senior React developer, Web Platform lead) unmutes.

> **Tejas:** "Stop. Nobody ships another 'fix' until we have a profile. I'm recording one now with 4× CPU throttling."

**Monday, 10:00. The post-mortem.** Tejas shares the React DevTools Profiler on the big screen.

> **Tejas:** "Three findings. One: the chat input's `draft` state lives in `LiveChat`, the same component that renders all 5,000 messages. Every keystroke re-renders 5,003 components. Two: every batch of new messages re-renders all 5,000 rows too. Three: the product filter runs filter, sort and render of 480 cards with images in one synchronous block. On Savita-class phones that's 1.9 seconds where the page can't respond to anything."
>
> **Mihir:** "But I added `memo` to the rows. Why didn't it help?"
>
> **Tejas:** "Because `LiveChat` passes `onReport={() => report(m.id)}`. That's a brand-new function on every render. `memo` compared the props, saw a new function, and said 'different', 5,000 times. You paid for 5,000 comparisons and skipped nothing. That's the extra 20 ms."
>
> **Ira Deshpande (CTO):** "So do we rewrite chat?"
>
> **You:** "No. Four fixes, cheapest first. **Move the draft state down** into the composer: free. **Render only the 30 messages on screen**: virtualisation. **Tell React the grid can wait** so taps stay instant: transitions. And turn on the **React Compiler** so nobody hand-writes `useCallback` again. Then we verify with the same profile and with field data, not with vibes."

> **Aha!** The servers were fine. The bottleneck was one thread on one phone doing 5,000 components' worth of work for every key press. Frontend performance is **main-thread budget**: every millisecond you spend rendering is a millisecond the phone can't respond to a tap.

## How it works in plain English

### 1. Measure first: three instruments

**In plain English:** before you speed anything up, find out what is actually slow, for whom, and why. Guessing is how Mihir made things worse.

**The everyday analogy:** optimising without measuring is like a doctor prescribing before taking your temperature. Field data is the thermometer reading from thousands of patients at home; the Profiler is the scan in the clinic that shows which organ is the problem. Where the analogy breaks: the clinic (your laptop) is far healthier than the patients (budget phones), so lab numbers always look better than life.

Tejas's rule: **profile, fix one thing, profile again.**

```mermaid
flowchart LR
  F["Field data<br/>INP, LCP, CLS from real users"] --> L["Lab profile<br/>Profiler and Performance panel"]
  L --> H["One hypothesis<br/>for example, draft state too high"]
  H --> X["One fix"]
  X --> V["Re-profile in the lab"]
  V --> F2["Confirm in field data<br/>after release"]
  F2 -.->|"still slow"| L
```

#### Instrument 1: the React DevTools Profiler

Install the React Developer Tools browser extension. Open the **Profiler** tab, press record, type a few characters in chat, press stop. You get:

- **The commit bar chart** at the top. A **commit** is one moment when React applied changes to the DOM. Each bar is one commit; taller and yellower means slower.
- **The flamegraph** for one commit. Each bar is a component. Width is how long it and its children took to render. Grey bars didn't render at all in this commit (that's what you want for most of the tree).
- **The ranked chart.** The same components sorted by their *own* render time. This is the "who's slowest" list.
- **"Why did this render?"** In the Profiler settings, turn on *Record why each component rendered while profiling*. Hovering a component then tells you: "Props changed: `onReport`", "Hook 2 changed", or "The parent component rendered".
- **Highlight updates.** In the general settings, *Highlight updates when components render* flashes a box around everything that renders. Type in chat and watch the whole message list flash. That picture alone ends most arguments.

Here is roughly what Tejas's profile showed for a single keystroke (illustrative numbers):

```text
Commit 14 of 212 - 642 ms
cause: LiveChat state (draft) changed

LiveChat      ##############################  642 ms
|- MessageRow | 0.12 ms  \
|- MessageRow | 0.12 ms   |  x 5,000
|- ...                   /   "The parent component rendered"
`- textarea     0.02 ms
```

> **Watch out!** The Profiler runs on a **development** build (or a special profiling build), which is slower than production. Strict Mode also double-invokes renders in development. Compare numbers *relative to each other*, before and after a fix, not as absolute truths. Field data tells you the real numbers.

#### Instrument 2: Chrome's Performance panel with React Performance Tracks

The Profiler shows React's view. Chrome DevTools' **Performance** panel shows the *browser's* view: the main thread, long tasks (anything over 50 ms gets a red corner), layout, paint and garbage collection.

Two settings make your laptop behave like Savita's phone: **CPU throttling** (4× or 6× slowdown) and **network throttling**.

Since **React 19.2**, React adds its own **Performance Tracks** to this timeline in development builds:

- **Scheduler ⚛** shows what React is working on at each priority: "blocking" work for user input versus "transition" work, and when React yields back to the browser.
- **Components ⚛** shows the component tree React is rendering and the effects it is running, lined up with the browser's own timeline.

So you can see, on one screen, "this 640 ms long task is React rendering `LiveChat` at blocking priority, triggered by a keydown". (Check react.dev for which builds show the tracks in your version.)

#### Instrument 3: Web Vitals and field data

Lab tools find **causes**. Field data tells you whether **real users** suffer. Google's Core Web Vitals, measured at the **75th percentile** of page visits:

| Metric | Measures | Good | Poor |
|---|---|---|---|
| **LCP**, Largest Contentful Paint | When the main content appears | 2.5 s or less | over 4 s |
| **INP**, Interaction to Next Paint | How fast the page responds to taps, clicks and keys, across the whole visit | 200 ms or less | over 500 ms |
| **CLS**, Cumulative Layout Shift | How much things jump around | 0.1 or less | over 0.25 |

INP replaced First Input Delay as a Core Web Vital in March 2024. It is the metric that caught the Mega Drop. An interaction's latency has three parts:

```mermaid
flowchart LR
  T["Kunal presses a key"] --> D["Input delay<br/>main thread busy with other work"]
  D --> P["Processing<br/>event handlers plus React render"]
  P --> R["Presentation delay<br/>style, layout, paint"]
  R --> N["Next frame on screen"]
```

During the Mega Drop, all three were bad: input waited behind message-batch renders (input delay), each keystroke rendered 5,000 rows (processing), and 5,000 DOM nodes made layout slow (presentation).

You collect field data with Google's `web-vitals` library and send it to your own endpoint (the production code does this; [Chapter 16](#react-azure-deploy) forwards it to Application Insights). Public sites also appear in the Chrome UX Report (CrUX).

**A real-life worked example: Kunal's keystroke, split three ways (illustrative).** The 690 ms p75 breaks down roughly like this on a mid-range phone:

| Part | Time | Cause |
|---|---|---|
| Input delay | 180 ms | Waiting behind a 600 ms message-batch render already running |
| Processing | 450 ms | `LiveChat` re-rendering 5,000 rows for one character |
| Presentation | 60 ms | Layout and paint over 5,000 DOM nodes |

Each fix in this chapter attacks one row: batching shortens the first, moving state down kills the second, virtualisation shrinks the third.

> **Boundary check:** INP reports roughly the **worst** interaction of a visit (with some outliers ignored on very busy pages), so one slow tap can define a whole session. And field data says *that* users suffer, never *why*: you still need the lab profile to find the cause.

**Edge cases and exceptions:**

- **Throttled laptops aren't phones.** 4× CPU throttling doesn't mimic a budget phone's memory, thermal slowdown or GPU. Keep one real budget Android in the drawer and test the big flows on it.
- **Averages hide the pain.** A p50 INP of 90 ms can sit next to a p75 of 690 ms. Slice field data by device class and page, or Savita disappears into the mean.
- **The Profiler can't see non-React work**, such as a third-party script's long task. When the flamegraph looks innocent but the page is slow, switch to the Performance panel.

> **Try this yourself:** Open any React app you work on, enable *Highlight updates*, and type into a search box. If the whole page flashes, you've found your first fix.

### 2. Why a component re-renders: exactly three reasons

**In plain English:** React re-runs a component only when something tells it to, and there are just three things that can.

This is the most misunderstood fact in React. A component re-renders for one of **three** reasons:

1. **Its own state changed.** A `useState` or `useReducer` setter was called with a new value. That includes state inside custom hooks it calls, and external stores it subscribes to with `useSyncExternalStore`.
2. **Its parent re-rendered.** By default, when a component renders, React renders **all** of its children, recursively.
3. **A context it reads changed.** Every component that calls `use(SomeContext)` or `useContext(SomeContext)` re-renders when that context's value changes (see [Chapter 7](#react-context-state)).

Notice what's *not* on the list: **"its props changed."** Props only change *because* the parent rendered. And when the parent renders, the child renders **even if its props are identical**, unless something (like `memo` or the compiler) tells React to skip it.

```mermaid
flowchart TB
  S["Own state changed"] --> R["Component function runs<br/>this is the render"]
  P["Parent rendered"] --> R
  C["Context value changed"] --> R
  R --> K["Children render too<br/>unless skipped"]
  R --> D["React diffs new output<br/>against the old"]
  D --> M["Commit: touch only the<br/>DOM nodes that changed"]
```

> **Aha!** **Render is not the same as DOM update.** Rendering means calling your function and comparing the result. The commit only touches DOM nodes that actually changed. Rendering one component is usually microseconds. It hurts when you render **thousands** of components, do **expensive work** inside render, or run on a **slow phone**. The Mega Drop did all three.

**The everyday analogy:** a restaurant manager shouts "table 4 wants water!" and *every* waiter in the building walks to every one of their tables to re-check the orders. Most find nothing changed, but they all walked. `memo` is a waiter who glances at the order slip first: "same as last time, I'll stay put." Where the analogy breaks: the waiters only walk inside the manager's own section. A re-render goes **down** the tree from where state changed, never up or sideways.

**A real-life worked example: the viewer-count tick.** The Drop page header shows "1.1M watching", stored in `DropPage` state and updated every 2 seconds. Each tick re-renders `DropPage` (reason 1), then `VideoStage`, `ProductGrid` and `LiveChat` with all their children (reason 2), though none of them shows the count. Move the counter into a small `ViewerBadge` that subscribes itself, and each tick re-renders one component.

> **Boundary check:** "re-render" means "your function runs again", not "the DOM changed". A component that re-renders 50 times a second but returns identical output costs CPU, not DOM writes. Count renders **and** time them before you call either a problem.

**Edge cases and exceptions:**

- **Setting state to the same value** usually bails out, but React may still call the component once before it can tell. Don't rely on "no render" for identical values; rely on "no commit".
- **External stores** (`useSyncExternalStore`, Zustand, Redux) count as reason 1, but only if the selected snapshot changes. A selector that returns a new object every time re-renders on every store change.

> **Mini-challenge:** `DropPage` has `const [likes, setLikes] = useState(0)` and renders `<ProductGrid />` with **no props**. When `likes` changes, does `ProductGrid` re-render?

<details><summary>Answer</summary>

Yes. It has no props, but its parent rendered, and that is reason 2. React has no way to know `ProductGrid` doesn't care about `likes` unless you skip it with `memo`, let the compiler cache the element, or restructure so `ProductGrid` isn't a child of the component that owns `likes` (section 5).

</details>

### 3. What `memo`, `useMemo` and `useCallback` really do

**In plain English:** these three tools let React reuse what it made last time, if nothing relevant has changed.

**The everyday analogy:** a labelled box of leftovers in the fridge. If the label lists exactly today's ingredients, you reheat instead of cooking. But you check the label every time, and the fridge fills up. Where the analogy breaks: React's label check is "the very same object", not "the same ingredients", which is why identical-looking props still miss.

All three are **caches**. They trade a little memory and a comparison for skipping work.

| API | Caches | Compares | Skips |
|---|---|---|---|
| `memo(Component)` | The component's last rendered output | Each prop with `Object.is` (shallow) | Re-rendering when the **parent** rendered and no prop changed |
| `useMemo(fn, deps)` | The **result** of a calculation | Each dependency with `Object.is` | Re-running the calculation |
| `useCallback(fn, deps)` | The **function itself** (its identity) | Each dependency with `Object.is` | Creating a "new" function, so children and effects see the same one |

`useCallback(fn, deps)` is just `useMemo(() => fn, deps)`. It doesn't make the function faster. It makes it **the same object** as last time.

`memo` does **not** stop re-renders caused by the component's own state or a context it reads. It only filters reason 2.

#### Why `memo` so often silently fails

`memo` compares props with `Object.is`. For numbers and strings that means "same value". For objects, arrays and functions it means **"the very same object in memory"**. A new object with the same contents is *different*.

```tsx
// Mihir's hotfix: memo on the row...
const MessageRow = memo(function MessageRow({ message, onReport }: MessageRowProps) {
  /* ... */
});

// ...defeated by the parent, which creates a new function for every row on every render
{messages.map((m) => (
  <MessageRow key={m.id} message={m} onReport={() => reportMessage(m.id)} />
))}
```

Here's the check `memo` runs for each of the 5,000 rows, and the step where Mihir's inline arrow broke it:

```mermaid
flowchart TB
  why{"Why is MessageRow<br/>about to render?"}
  why -->|"own state or a context it reads"| run["Renders<br/>memo can't help"]
  why -->|"parent LiveChat rendered"| cmp["memo compares each prop<br/>with Object.is"]
  cmp --> msg{"message is the<br/>same object?"}
  msg -->|"no"| run2["Renders"]
  msg -->|"yes"| fn{"onReport is the<br/>same function?"}
  fn -->|"no, a new inline arrow"| run2
  fn -->|"yes, module-level reportMessage"| skip["Skipped<br/>last output reused"]
```

`memo` is a chain, and **one unstable prop breaks the whole chain**. The common chain-breakers:

**A real-life worked example: why Mihir's hotfix cost 20 ms.** For each of 5,000 rows, `memo` compared two props. `message` matched; `onReport` was a new arrow every time, so every comparison failed and every row rendered anyway. At a few microseconds per comparison on a mid-range phone (illustrative), that's the extra 20 ms on top of the work it was meant to skip.

| Chain-breaker | Example | Fix |
|---|---|---|
| Inline function | `onReport={() => report(id)}` | Pass a stable function and let the child supply the id; or `useCallback`; or the compiler |
| Inline object or array | `style={{ color }}`, `filters={[a, b]}` | Hoist constants out of the component; `useMemo`; or the compiler |
| `children` | `<MemoCard><Price /></MemoCard>` | `children` is a prop, and `<Price />` is a new element object every render |
| Derived arrays | `items={products.filter(...)}` | `useMemo` the filtered array, or compute inside the child |

#### When these hooks genuinely help

1. **Feeding a memoised, expensive child.** Stable props are what make `memo` work.
2. **Effect dependencies.** An object or function in an effect's dependency array that's new every render makes the effect re-run every render. That was the chat reconnect bug in [Chapter 5](#react-effects).
3. **Context values.** `value={{ user, logout }}` is a new object each render, so every consumer re-renders. Memoise it ([Chapter 7](#react-context-state)).
4. **Genuinely expensive calculations.** react.dev suggests timing it (`console.time`) and considering `useMemo` when it takes about a millisecond or more on your machine, which is far more on Savita's.

#### When they're pure overhead

- The component is cheap to render (most are).
- A prop changes on almost every render anyway (a live counter), so the comparison always fails.
- You memoise primitives (`useMemo(() => a + b, [a, b])`).
- The dependency list changes every render, so the cache never hits but you still pay for it.

> **Watch out!** Every `useMemo` and `useCallback` costs something: it allocates a dependency array, compares it on every render and keeps old values alive. Sprinkled everywhere, they make code harder to read, introduce stale-dependency bugs and can make things *slower*. Mihir's 710 ms was the proof.

> **Boundary check:** these are performance hints, not guarantees. react.dev says React may throw a cached value away (for example during development edits), so code must stay correct if the calculation runs again. Never use `useMemo` to make something happen exactly once.

**Edge cases and exceptions:**

- **A custom `arePropsEqual`** for `memo` that ignores a function prop keeps a stale callback: the row reports the wrong message after a re-key. If you write one, compare every prop the component uses.
- **Strict Mode calls the `useMemo` calculation twice in development** to catch impure code. A calculation that logs, mutates or fetches shows up twice; that's the bug, not the tool.
- **`memo` on a component that reads a fast-changing context** does nothing for those updates. Split the context or move the read down ([Ch 7 · Memoising the value, and what the React Compiler changes](#react-context-state/h-5-memoising-the-value-and-what-the-react-compiler-changes)).

### 4. The React Compiler 1.0: memoisation you don't write

**React Compiler 1.0** has been stable since **7 October 2025**. It's a build-time plugin that reads your components and hooks, works out which values depend on which props and state, and inserts memoisation **automatically**.

**In plain English:** the compiler reads your components when you build the app and adds the caching for you, so you stop hand-writing `useMemo` and `useCallback`.

**The everyday analogy:** think of it as a very diligent colleague who reads every component and adds exactly the right `useMemo`, `useCallback` and `memo`-like caching, with perfect dependency lists, and never gets bored. Where the analogy breaks: this colleague never asks questions. Code it doesn't fully understand, it silently leaves alone.

What you write:

```tsx
function DropHeader({ drop, viewerCount }: DropHeaderProps) {
  const title = formatDropTitle(drop);
  return (
    <header>
      <h1>{title}</h1>
      <ViewerBadge count={viewerCount} />
    </header>
  );
}
```

Roughly what it becomes (illustrative pseudo-code; the real output is different and uses an internal cache hook):

```tsx
function DropHeader({ drop, viewerCount }: DropHeaderProps) {
  const cache = useInternalCache(4); // a slot array that lives as long as the component

  let heading;
  if (cache[0] !== drop) {
    heading = <h1>{formatDropTitle(drop)}</h1>; // recomputed only when drop changes
    cache[0] = drop;
    cache[1] = heading;
  } else {
    heading = cache[1];
  }

  let badge;
  if (cache[2] !== viewerCount) {
    badge = <ViewerBadge count={viewerCount} />;
    cache[2] = viewerCount;
    cache[3] = badge;
  } else {
    badge = cache[3];
  }

  return <header>{heading}{badge}</header>;
}
```

Three things the compiler does that hand-written hooks can't easily do:

- **Fine-grained caching.** It caches individual values and JSX sub-trees, not just whole components.
- **Conditional memoisation.** It can memoise after an early `return`. Hooks can't, because hooks must be called unconditionally.
- **Element reuse.** When a parent re-renders but a child element's inputs haven't changed, the compiler hands React **the same element object** as last time, and React skips that child. The effect is like `memo` everywhere, without writing `memo`.

#### The Rules of React it relies on

The compiler can only cache safely if your code follows the **Rules of React**:

- Components and hooks are **pure** during render: same inputs, same output, no side effects in the render body.
- **Props, state and hook return values are immutable.** You never mutate them; you create new values.
- Values passed to JSX aren't mutated afterwards.
- You don't read or write `ref.current` during render (only in effects and event handlers).
- Hooks are called at the top level, only from components and other hooks.

When a component breaks a rule, the compiler **skips that component** (it bails out) rather than produce wrong code. Your app still works; that component just isn't optimised.

#### The lint preset tells you where it bails out

`eslint-plugin-react-hooks` **v6** includes the compiler-powered rules in its `recommended` preset (flat config: `reactHooks.configs.flat.recommended`). The separate `eslint-plugin-react-compiler` is no longer needed. The rules flag things like mutating props, reading refs during render and calling `setState` during render. Turn the preset on **before** the compiler, fix what it finds, then enable the compiler.

#### The escape hatch and incremental adoption

- **`"use no memo"`** at the top of a component or hook tells the compiler to skip it. Use it as a temporary escape hatch when a compiled component misbehaves (often a hidden rule violation, or a library that returns mutable objects), and leave a comment saying why.
- **Incremental adoption.** The compiler has options to compile only some code, such as an annotation mode where only functions marked `"use memo"` are compiled, or applying it to selected directories. Roll it out feature by feature and compare profiles. [Chapter 17](#react-architecture) covers adopting it safely across seven teams. (Option names: check the React Compiler docs for your version.)
- **Existing `useMemo` and `useCallback`.** For new code, rely on the compiler. Leave existing ones in place unless you test carefully: removing one can change what gets compiled. Manual hooks are still useful when you need precise control, for example an effect dependency you want to keep stable on purpose.

#### What the compiler does NOT fix

> **Watch out!** The compiler removes *unnecessary* work. It cannot remove *necessary* work, and it cannot fix architecture.

- **5,000 rows in the DOM.** Even if every row is cached, 5,000 DOM nodes still cost memory and layout time. You need virtualisation.
- **Slow algorithms.** An O(n²) filter is still O(n²) when it does need to run.
- **Huge bundles and network waterfalls.** Nothing to do with re-renders.
- **A context that changes 20 times a second** still re-renders every component that reads it.
- **Code that breaks the Rules of React.** It's skipped, so it stays slow.

**A real-life worked example: the old `LiveChat`, compiled (roughly; the compiler playground shows the real output).** Turn the compiler on and change nothing else. A keystroke still re-renders `LiveChat`, but the list of 5,000 row elements depends only on `messages`, so the compiler hands back the cached list and every row is skipped. A new batch of messages is different: `messages` really changed, the whole `map` re-runs, each row gets a fresh inline arrow, and all 5,000 rows render again. The compiler caches by inputs; it can't skip work whose inputs changed. That's why the stable `reportMessage` and virtualisation still shipped.

> **Boundary check:** the compiler works at build time on your code only. It doesn't change libraries in `node_modules`, it can't make a hook that returns a new object every render stable, and when it bails out it does so silently unless the lint preset is on.

**Edge cases and exceptions:**

- **Mutating during render** (`items.sort()` on a prop) breaks the immutability rule. The lint flags it; the fix is `items.toSorted()`.
- **Code that "worked by accident"** can change behaviour once compiled, for example an effect that relied on a function being new every render to re-run. That's the case for a temporary `"use no memo"` and a ticket.

### 5. Zero-cost fixes: move state down, lift content up

**In plain English:** put fast-changing state next to the few components that use it, so the rest of the page never hears about it.

**The everyday analogy:** a noisy office printer in the middle of the open-plan floor distracts 50 people. Move it into a cupboard next to the one team that prints, and the floor goes quiet. Same printer, same jobs, no new equipment.

Before you memoise anything, **restructure**. These two fixes cost nothing at runtime and work with or without the compiler.

#### Move state down (colocation)

State should live in the **lowest** component that needs it. The chat `draft` was only needed by the text box, but it lived in `LiveChat`, so every keystroke re-rendered `LiveChat` and all its 5,000 children.

```mermaid
flowchart TB
  subgraph Before["Before: draft state in LiveChat"]
    A1["LiveChat<br/>messages + draft state"] --> B1["5,000 MessageRow<br/>re-render per keystroke"]
    A1 --> C1["Composer textarea"]
  end
  subgraph After["After: draft state in ChatComposer"]
    A2["LiveChat<br/>messages only"] --> B2["Message list<br/>untouched by typing"]
    A2 --> C2["ChatComposer<br/>draft state lives here"]
  end
```

After the move, a keystroke re-renders exactly **one** small component. In Tejas's re-profile: 642 ms became about 1 ms. No `memo`, no hooks, no compiler.

#### Lift content up (pass children through)

Sometimes the state must live high, but most of the tree doesn't care about it. Example: the Drop page shrinks its header after you scroll 120 px.

```tsx
// ❌ Every time `compact` flips, VideoStage, ProductGrid and LiveChat re-render (reason 2).
export function DropPage({ dropId }: { dropId: string }) {
  const compact = useScrolledPast(120);
  return (
    <div className={compact ? "drop-page compact" : "drop-page"}>
      <VideoStage dropId={dropId} />
      <ProductGrid dropId={dropId} />
      <LiveChat dropId={dropId} />
    </div>
  );
}
```

```tsx
// ✅ The state lives in a thin shell. The heavy children are created by DropPage
// and passed in as `children`, so they're the same element objects when the shell re-renders.
function CompactOnScroll({ children }: { children: ReactNode }) {
  const compact = useScrolledPast(120);
  return <div className={compact ? "drop-page compact" : "drop-page"}>{children}</div>;
}

export function DropPage({ dropId }: { dropId: string }) {
  return (
    <CompactOnScroll>
      <VideoStage dropId={dropId} />
      <ProductGrid dropId={dropId} />
      <LiveChat dropId={dropId} />
    </CompactOnScroll>
  );
}
```

> **Aha!** When `CompactOnScroll` re-renders, its `children` prop is the *same object* `DropPage` created earlier, because `DropPage` didn't re-render. React sees identical elements and skips them. This is the same trick the compiler does automatically, and it's why the "children as props" composition from [Chapter 2](#react-components) is also a performance tool.

**A real-life worked example:** the header flips to compact when Savita scrolls past 120 px, perhaps a dozen times in a browsing session. Before: each flip re-rendered the video stage, 480 product cards and the chat. After: each flip re-renders one `div`. Nothing was memoised; the work simply stopped being asked for.

> **Boundary check:** you can only move state down if nothing higher needs it. If the chat list must show "Kunal is typing…" from the draft, the draft is shared and must stay high; then reach for memoised children or the compiler instead.

**Edge cases and exceptions:**

- **Render props break the children trick.** `<CompactOnScroll>{(compact) => <Heavy compact={compact} />}</CompactOnScroll>` calls the function on every render, so `Heavy` re-renders each time.
- **When `DropPage` itself re-renders** (a new `dropId`), it creates new child elements, so everything renders once, correctly. The trick saves the frequent updates, not the rare ones.

See also [Ch 3 · Where state lives: colocate, lift, one source of truth](#react-state/h-9-where-state-lives-colocate-lift-one-source-of-truth).

### 6. Concurrent rendering: urgent work and work that can wait

**In plain English:** React can do big, non-urgent rendering in small pieces, pausing to answer taps and keystrokes, and throwing away work that's no longer wanted.

Even after the fixes above, Savita's filter tap had to render 480 product cards. That's real work. The question becomes: **can the phone stay responsive while it does it?**

#### The kitchen analogy

Picture a chef with an order rail.

- **Old React (synchronous rendering).** Once the chef starts plating a 480-plate banquet, he can't stop. A customer asking for a glass of water waits until every plate is done. That's the 1.9-second freeze.
- **Concurrent React.** The chef plates the banquet in small batches. Between batches he glances at the counter. A water request (a keystroke, a tap) jumps the queue. And if the banquet order *changes* halfway ("make it size 7 *and* under ₹5,000"), he bins the half-plated batch and starts on the new order, instead of finishing plates nobody wants.

Where the analogy breaks: the chef can only glance up **between** plates. If one plate takes ten minutes, nobody gets water; that's the giant-function limit in the Watch out below.

#### How Fiber makes this possible

You met Fiber in [Chapter 1](#react-how-it-works). Each component is a **unit of work**, and rendering happens in two phases:

- The **render phase** (calling components, diffing) can be **paused, resumed or thrown away**, because it doesn't touch the screen.
- The **commit phase** (applying DOM changes) is quick and **never interrupted**, so you never see half a UI.

Every update gets a **priority**. Internally React calls these **lanes**: discrete input like clicks and key presses is the most urgent, continuous input like scrolling comes next, then default updates, then **transitions**, then idle work. (Lanes are an internal detail and can change between versions; you control priority through the public APIs below.)

When React is rendering a transition, it works for a few milliseconds, then **yields** to the browser so input events and paints can happen, then continues. If an urgent update arrives, React renders that first. If the transition's inputs changed meanwhile, React restarts it with the latest state.

```mermaid
sequenceDiagram
  participant S as Savita
  participant R as React scheduler
  participant B as Browser
  S->>R: tap Size 7 chip
  R->>B: urgent render, chip highlights, 3 ms
  R->>R: transition render of grid, first slice
  R->>B: yield, browser handles input and paints
  S->>R: tap Under 5000 chip
  R->>B: urgent render, second chip highlights
  R->>R: discard half-done grid, restart with both filters
  R->>B: commit the final grid once
```

> **Aha!** Transitions don't make rendering **faster**. They make it **interruptible**. The same 480 cards get rendered, but the phone keeps answering taps in between, and stale renders are thrown away instead of finished.

**A real-life worked example: Savita's two taps, with timings (illustrative, budget phone).**

| Time | Before | With a transition |
|---|---|---|
| 0 ms | Taps Size 7; waits behind a chat render | Chip highlights in about 3 ms |
| 400 ms | The 1.9 s grid render starts; her next tap queues | Taps Under ₹5,000; chip highlights; half-done grid thrown away |
| 2,300 ms | First grid appears: her "nothing for 2.3 seconds" | Final grid with both filters; the phone answered every tap |
| about 4,200 ms | Second grid, after "Page unresponsive" | Done long ago |

> **Boundary check:** only React state updates can be transitions. An update from an external store read with `useSyncExternalStore` always renders synchronously, so a Zustand-driven grid won't become interruptible by wrapping the store call in `startTransition`. Keep the heavy input in React state, or defer the value with `useDeferredValue`.

#### `useTransition`: "this update can wait"

```tsx
const [isPending, startTransition] = useTransition();

function selectCategory(next: Category) {
  startTransition(() => {
    setCategory(next); // React renders this at transition priority
  });
}
```

- State updates **inside** `startTransition` are marked non-urgent. Everything else stays urgent.
- `isPending` is `true` while the transition is rendering in the background, so you can dim the old grid or show a small spinner.
- The callback runs **immediately and synchronously**. It's not `setTimeout`. React just labels the updates it contains.
- In React 19, the function can be **async** (that's what powers Actions, see [Chapter 10](#react-forms)). One caveat: state updates that happen *after* an `await` may need their own `startTransition` wrapper to be marked as a transition. Check react.dev for current behaviour.
- A transition also stops React from replacing already-visible content with a Suspense fallback; it keeps the old screen until the new one is ready.
- Need it outside a component, or don't need `isPending`? Import the standalone `startTransition` from `react`.

> **Watch out!** You **can't** put a controlled text input's own state update inside a transition. The input must update urgently, or characters appear late and out of order. For "typing filters a heavy list", use `useDeferredValue` instead.

#### `useDeferredValue`: "show the old result while you work on the new one"

```tsx
const [query, setQuery] = useState("");
const deferredQuery = useDeferredValue(query); // lags behind query when React is busy
const isStale = query !== deferredQuery;
```

Here's what happens when Kunal types "j" after "air":

1. **Urgent render.** `query` is "airj", but `deferredQuery` is still "air". The input shows "airj" immediately. The expensive grid receives "air", the same as before, so if it's memoised (or compiled), React skips it.
2. **Background render.** React renders again at low priority with `deferredQuery` = "airj". If Kunal types another letter first, React abandons this render and starts over with the newest value.

Key facts:

- **It's not a debounce.** There's no fixed delay. On a fast laptop the background render finishes almost instantly. On Savita's phone it lags exactly as much as it has to.
- **The expensive child must be memoised or compiled.** Otherwise step 1 re-renders it with the old value anyway, and you've gained nothing.
- **It doesn't reduce network requests.** If each query hits the API, you still want debouncing or a query cache ([Chapter 8](#react-server-state)).
- **Initial value (React 19).** `useDeferredValue(value, initialValue)` renders the cheap `initialValue` on the very first render, then the real value in the background. Handy when a page opens with a query from the URL and you'd rather paint a skeleton first.

| Tool | Delays | Interruptible | Fixed wait | Use for |
|---|---|---|---|---|
| `useTransition` | A state **update** you control | Yes | No | Tab switches, filter chips, sort changes, navigation |
| `useDeferredValue` | A **value** you receive, often from an input | Yes | No | Typing that drives a heavy render |
| Debounce | Calling a function | No | Yes, for example 300 ms | Network requests, analytics |
| Throttle | Calling a function | No | Yes, at most once per interval | Scroll and resize handlers |

> **Watch out!** Transitions can only yield **between** components. If one function inside render takes 800 ms (parsing a giant JSON, sorting 300,000 rows), React can't interrupt it. Split the work, cache it, or move it to a Web Worker (section 10).

**Edge cases and exceptions:**

- **`isPending` can flicker** on fast devices, a dim-and-undim in 30 ms. Delay the visual (a CSS transition delay of about 150 ms) so only slow transitions show it.
- **A Suspense boundary inside a transition** keeps the old content up instead of showing its fallback. Great for tabs; confusing if the user expects a skeleton. Pick deliberately.
- **Several quick transitions** are batched: `isPending` stays true until the last one finishes, and only the latest state renders.

> **Mini-challenge:** Search in `DropShop` uses `useDeferredValue`. Mihir proposes a 300 ms debounce instead: "fewer renders, simpler code". On Savita's phone and on Tejas's laptop, what does each approach feel like?

<details><summary>Answer</summary>

The debounce adds a fixed 300 ms everywhere: the laptop feels sluggish for no reason, and on the phone, once the 300 ms ends, the grid render still blocks typing because it isn't interruptible. `useDeferredValue` updates almost instantly on the laptop and lags only as much as needed on the phone, while keystrokes stay urgent. Debounce belongs on the **network** call, if search hits the API.

</details>

> 🔗 **Deep dive:** the Fiber and lanes background is in [Ch 1 · Concurrent rendering and the 300 ms freeze](#react-how-it-works/h-10-concurrent-rendering-and-the-300-ms-freeze).

### 7. Virtualisation: render only what's on screen

Kunal's phone shows about 12 chat messages at a time. The app rendered 5,000. **Virtualisation** (also called **windowing**) renders only the rows in or near the viewport, plus a tall spacer so the scrollbar still feels like 5,000 rows.

**In plain English:** a long list only needs to exist on screen where someone can see it; the rest can be empty space with the right height.

**The everyday analogy:** it's like a train window: the track exists for kilometres, but you only ever see a few metres of it. Where the analogy breaks: on a train, the track you passed is still there if you look back. In a virtual list, rows that scroll away are destroyed, along with any state inside them.

```text
State: 5,000 messages        DOM: about 30 nodes
+-----------------------+
| msg 1 to 4,970        |  not rendered, spacer only
+-----------------------+
| msg 4,971 to 4,978    |  overscan, just above
+=======================+  <- top of viewport
| msg 4,979 to 4,992    |  visible, rendered
+=======================+  <- bottom of viewport
| msg 4,993 to 5,000    |  overscan, just below
+-----------------------+
```

**TanStack Virtual v3** is a **headless** virtualiser: it does the maths, you render the markup. You give it:

- `count`: how many items exist;
- `getScrollElement`: the scrolling container;
- `estimateSize`: a guess for each row's height;
- optionally `overscan` (extra rows above and below, so fast scrolling doesn't show blanks) and `getItemKey` (stable keys).

It gives you back the **virtual items** to render, each with an `index`, a `key` and a `start` offset in pixels, plus the **total size** for the spacer.

**Dynamic heights.** Chat messages are one to four lines tall, so a fixed size is wrong. Attach `virtualizer.measureElement` as a ref on each row (with a `data-index` attribute). TanStack Virtual measures real heights with a `ResizeObserver` and corrects its estimates as you scroll.

**Chat is a reverse list**, which brings extra rules:

- **Stick to the bottom** when the viewer is already at the bottom, so new messages scroll into view.
- **Don't yank the viewer** who scrolled up to read. Pause the feed and show a "312 new messages" pill instead (live-streaming sites do exactly this).
- **Batch incoming messages.** Sixty messages a second means sixty renders a second. Buffer them and flush every 100 ms: ten small renders a second, and nobody can read faster than that anyway.
- **Cap the list.** Keep the last 5,000 messages and drop older ones, but only while the viewer is at the bottom, so the content under their thumb never shifts.

Those four rules make the chat list a two-state machine:

```mermaid
stateDiagram-v2
  state "Following the bottom" as Following
  state "Paused, reader scrolled up" as Paused
  [*] --> Following
  Following --> Following: flush every 100 ms, append, cap at 5,000, scroll to newest
  Following --> Paused: viewer scrolls up
  Paused --> Paused: new messages counted on the pill, list untouched
  Paused --> Following: taps the pill or scrolls back to the bottom
```

> **Watch out!** Virtualisation has costs. Browser find (Ctrl+F) can't find rows that aren't rendered. Screen readers see only the rendered rows. Scroll position restoration needs care. For long but not huge lists, try the CSS property `content-visibility: auto` (with `contain-intrinsic-size`) first: the browser skips layout and paint for off-screen sections, though React still renders every component. Check browser support for your audience.

**A real-life worked example: the node count.** Kunal's phone shows about 14 messages. With `overscan: 8`, the virtualiser mounts about 30 rows. Before: 5,000 rows of roughly 5 DOM nodes each, about 25,000 nodes. After: about 150. A new batch of messages re-renders 30 components, not 5,000, whatever the list's length.

> **Boundary check:** virtualisation makes cost depend on the viewport, not the list. It does nothing for the **data**: 5,000 messages still live in memory and still get filtered or sorted in full. Cap the list too, as the feed does.

**Edge cases and exceptions:**

- **Local state in a row is lost** when it scrolls out. A half-open "report" menu vanishes; keep such state above the list, keyed by message id.
- **Late images change row heights** after measurement, so the list jumps. Give images fixed dimensions, or let `measureElement` re-measure on load.
- **Browser scroll anchoring** can fight a reverse list's own scroll logic. If rows jump when messages arrive, check the CSS `overflow-anchor` property on the scroll container.

### 8. Code splitting: `lazy`, Suspense and preloading

The Drop page shipped the checkout flow, the ChartKit charts for creator stats and an emoji picker in its first JavaScript download, though most viewers never open any of them. On patchy data, every extra kilobyte delays the first useful paint.

**In plain English:** don't make every visitor download code for features they may never open; fetch it when, or just before, they need it.

**The everyday analogy:** a restaurant doesn't wheel the dessert trolley to your table when you sit down. It brings it when you ask, and a good waiter starts towards the kitchen the moment you glance at the dessert menu (preloading).

```tsx
const CheckoutPage = lazy(() => import("./features/checkout/CheckoutPage"));

<Suspense fallback={<PageSkeleton />}>
  <CheckoutPage />
</Suspense>
```

- `lazy` takes a function that returns a dynamic `import()`. The bundler (Rolldown in Vite 8, Turbopack in Next.js 16) puts that module and its dependencies in a **separate chunk**.
- The first time React renders the lazy component, it starts the download and **suspends**. The nearest `<Suspense>` boundary shows its fallback until the chunk arrives.
- `lazy` expects a module with a **default** export. With named exports (our convention), map it: `import("./X").then((m) => ({ default: m.X }))`.
- Declare lazy components at **module top level**, never inside a component, or you'll create a new component type every render and lose its state.

**Preloading** removes the wait. The import function is just a promise, and modules are cached, so you can start the download **before** the click: on hover, on focus, on `pointerdown`, or when the browser is idle. By the time Kunal's finger lifts off "Buy now", the checkout chunk is usually there.

Split by **route** first ([Chapter 9](#react-routing) covers route-level splitting), then split **heavy, rarely used widgets**: charts, rich-text editors, emoji pickers, video editors. Don't split tiny components: each chunk is a network request.

> **Legacy vs modern:** `React.lazy` has existed since React 16.6. What's new is how much less you need it in Next.js: Server Components ([Chapter 12](#react-server-components)) ship **zero** client JavaScript for server-only parts, the biggest code-splitting win there is.

**A real-life worked example (illustrative sizes).** Moving checkout, ChartKit and the emoji picker out of the Drop page's first download takes it from about 290 kB to about 170 kB compressed, the budget figure later in this chapter. On Savita's patchy data that's the better part of a second less before the video poster appears. Kunal's "Buy now" still feels instant, because the checkout chunk starts downloading on `pointerdown`, about 100 ms before the click fires.

> **Boundary check:** splitting trades one big download for several small ones. Each chunk is a request, and a lazy component inside another lazy component is a waterfall. Split at routes and heavy widgets, not everywhere.

**Edge cases and exceptions:**

- **`React.lazy` remembers a failed load.** Once its import rejects, that lazy component keeps throwing the same error; the production `lazyWithPreload` lets `preload()` retry, but a full recovery usually means a reload ([Ch 9's](#react-routing) boundary offers one).
- **A lazy component that suspends during navigation** replaces the current page with the nearest fallback, unless the navigation runs in a transition. Many routers do that for you; check yours.

### 9. `<Activity>`: hide without forgetting

**In plain English:** `<Activity>` hides part of the UI while keeping its state, and pauses its effects until it's shown again.

**The everyday analogy:** a theatre doesn't demolish the Act 1 set during Act 2; it rolls it into the wings with the lights off. It's all still there for the encore, but nobody is acting on it. Where the analogy breaks: the set in the wings still takes up space; hidden trees still use memory.

The Drop page has tabs: **Chat**, **Products** and **About**. Before React 19.2 you had two bad options:

- **Conditional rendering** (`{tab === "chat" && <LiveChat />}`): switching away **destroys** the tab's state. Kunal's half-typed message and his scroll position are gone when he comes back.
- **CSS hiding** (`hidden` attribute or `display: none`): everything stays alive, including **effects** (sockets, timers) and full-priority re-renders for a tab nobody is looking at.

**React 19.2** added `<Activity mode="visible">` and `<Activity mode="hidden">`:

| | Conditional render | CSS hidden | `<Activity mode="hidden">` |
|---|---|---|---|
| Keeps state | No | Yes | Yes |
| Keeps DOM | No | Yes | Yes, hidden with `display: none` |
| Effects while hidden | Unmounted | Keep running | **Cleaned up**, re-run when visible |
| Re-renders while hidden | No | Yes, full priority | Yes, at **low priority** |
| Good for | Rarely revisited screens | Tiny UI bits | Tabs, back-navigation, pre-rendering |

Two uses:

1. **Keep state across tab switches.** Hidden chat keeps its draft and its messages. Its effects (like the socket subscription) are cleaned up while hidden and set up again when visible.
2. **Pre-render what's likely next.** Render the Products tab hidden while the user watches the video, so its code, data and images start loading at low priority without running its effects.

Use 1 in time order, when Kunal peeks at the products and comes back:

```mermaid
sequenceDiagram
  participant K as Kunal
  participant T as DropTabs
  participant C as Chat Activity
  participant S as Chat socket
  K->>T: opens the Products tab
  T->>C: mode becomes hidden
  C->>S: effect cleanup unsubscribes
  Note over C: display none, draft and messages kept in state
  K->>T: back to Chat
  T->>C: mode becomes visible
  C->>S: effect runs again and re-subscribes
  Note over C: the half-typed draft is still there
```

> **Watch out!** Hidden means `display: none`, not "stopped". Some DOM side effects keep going: a `<video>` element keeps playing audio unless an effect cleanup pauses it (react.dev covers this). And hidden trees still use memory: keep a handful of hidden screens, not fifty.

> **Boundary check:** while chat is hidden, its socket is unsubscribed, so messages sent during that time never reach this tab. When Kunal returns, he sees the old list and then new messages, with a gap in between. For chat that's acceptable; for an order book it isn't. Backfill on re-subscribe ("messages since id X") if gaps matter.

**Edge cases and exceptions:**

- **Pre-rendered tabs don't run effects** until shown, so anything started in an effect (analytics "viewed", a data fetch in an effect) waits. Fetch through Suspense-aware data loading if you want the data warm.
- **Focus inside a tab that gets hidden** is lost to `display: none`. Move focus to the tab button you just activated.

### 10. Images, fonts, Web Workers, bundles and budgets

**In plain English:** most page weight is images, fonts and JavaScript, and most of the speed comes from sending less, in the right order, and keeping heavy maths off the thread that answers taps.

**The everyday analogy:** packing for a flight. The passport (LCP image) goes in your pocket, not the bottom of the hold; the guidebook you'll read on day four (below-the-fold images) can travel in the hold; and you don't carry a suitcase of bricks (unused libraries) because it's "only a few kilos".

#### Images

- The **LCP image** (usually the video poster or hero) gets `fetchPriority="high"` and is **never** lazy-loaded.
- Everything below the fold gets `loading="lazy"` and `decoding="async"`.
- **Always** give `width` and `height` (or a CSS `aspect-ratio`), so the browser reserves space and nothing jumps (CLS).
- Serve modern formats (AVIF, WebP) at the right size with `srcSet` and `sizes`, from the CDN ([networking and CDN](#sd-networking)).

#### Fonts

- Use `font-display: swap` (or `optional` if you'd rather skip the font on slow networks).
- Preload only the one critical font file. React 19's `preload(href, { as: "font", type: "font/woff2", crossOrigin: "" })` from `react-dom` does this from any component.
- Subset fonts to the characters you need, and use fallback metric overrides (`size-adjust`) to reduce layout shift when the web font swaps in.

#### Web Workers

A **Web Worker** runs JavaScript on a **separate thread**. It can't touch the DOM, but it can crunch numbers without blocking taps. During the Mega Drop, Anushka's PulseBoard aggregated 300,000 order events into per-minute sales buckets for the ChartKit chart on every refresh, a 900 ms long task. In a worker, the main thread does nothing but post a message and receive the result.

Use workers for **CPU-heavy, pure** work: aggregating, parsing, searching, compressing, image processing. The cost is copying data between threads (the structured clone algorithm). For very large data, **transfer** `ArrayBuffer`s instead of copying them.

**A real-life worked example (illustrative).** PulseBoard's 900 ms bucketing task moved to a worker. The main thread now spends a few milliseconds posting the job and receiving about 60 buckets. But copying 300,000 order objects into the worker is itself work on the main thread; sending the same data as two typed arrays (timestamps and amounts) and transferring them took that cost close to zero.

> **Boundary check:** a worker moves work, it doesn't remove it. On a low-end phone with few cores, a busy worker still competes for the CPU, and anything the worker produces still has to be rendered on the main thread.

**Edge cases and exceptions:**

- **Lazy-loading the LCP image by accident**, often in a carousel component that sets `loading="lazy"` on every slide. Make the first slide eager.
- **A budget that's flaky in CI** gets switched off. Measure compressed size from a deterministic build, and give each limit a small headroom.

#### Bundle analysis

Run your production build through a bundle visualiser (a treemap of every module in every chunk). For Vite 8, `rollup-plugin-visualizer` is the usual choice (check its compatibility notes for Rolldown); for Next.js, check the docs for the analyser that works with Turbopack. Look for duplicate libraries, whole-library imports (all of lodash or every icon), heavy date libraries, and polyfills modern browsers don't need.

#### A performance budget

A **budget** turns "fast" into numbers that fail the build. PulseStream's (illustrative; pick your own from your field data):

| Budget | Limit | Enforced by |
|---|---|---|
| Drop page initial JavaScript | 170 kB compressed | `size-limit` in CI |
| INP, 75th percentile, Drop page | 200 ms | RUM alert |
| LCP, 75th percentile, mobile | 2.5 s | RUM alert and Lighthouse CI |
| CLS, 75th percentile | 0.1 | RUM alert |
| Long tasks during a scripted chat test | none over 100 ms at 4× throttling | Playwright trace check |

## Trade-offs and anti-patterns

### Each technique at a glance

| Technique | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| **Profile first** | Find the real cause | Always, before any fix | Never skip it | Fixes the right thing | Takes 10 minutes of discipline |
| **Move state down / lift content up** | Fewer components render | State used by a small part of a big tree | State genuinely shared widely | Free at runtime, simpler code | Needs some restructuring |
| **`memo`** | Skip re-render when props are equal | Expensive child, stable props, parent renders often | Cheap components, props that change every time | Big wins on heavy subtrees | One unstable prop silently defeats it |
| **`useMemo` / `useCallback`** | Stable values and cheap re-use | Feeding `memo`, effect deps, context values, costly calculations | Primitives, cheap work, deps that change every render | Precise control | Noise, stale-dependency bugs, memory |
| **React Compiler** | Automatic, fine-grained memoisation | New and existing code that follows the Rules of React | Code that breaks the rules (fix it first) | Removes manual bookkeeping | Needs clean code and lint; can't fix architecture |
| **`useTransition`** | Keep urgent updates instant | Tabs, filters, sort, navigation | Controlled input values, tiny updates | Interruptible, `isPending` for free | Doesn't make work faster |
| **`useDeferredValue`** | Let a value lag behind | Typing drives a heavy render | Network throttling (use debounce or a cache) | No fixed delay; adapts to device | Needs a memoised or compiled child |
| **Virtualisation** | Fewer DOM nodes | Hundreds to thousands of rows | Short lists; content people search with Ctrl+F | Constant cost regardless of list size | Find-in-page, accessibility and scroll edge cases |
| **`lazy` + Suspense** | Smaller first download | Routes, heavy rare widgets | Tiny components; above-the-fold content | Faster first load | Waterfalls and chunk errors if done carelessly |
| **`<Activity>`** | Keep state, pause effects | Tabs, back-navigation, pre-rendering | Dozens of hidden screens | State kept, effects paused | Memory; DOM side effects need cleanup |
| **Web Worker** | Free the main thread | Heavy pure computation | DOM work; small tasks | No jank during heavy work | Copying cost; more moving parts |

### Common mistakes

1. **Optimising without a profile.** Mihir's `memo` blanket made INP worse.
2. **Profiling a development build and trusting the absolute numbers.** Compare before and after; confirm in field data.
3. **`memo` plus an inline function or object prop.** The memo never hits.
4. **Memoising cheap things.** `useMemo(() => price * qty, [price, qty])` costs more than it saves.
5. **Putting fast-changing state high in the tree.** Typing state, scroll state and hover state belong low.
6. **Wrapping a controlled input's own update in `startTransition`.** Characters lag and jump.
7. **`useDeferredValue` without a memoised or compiled child.** The urgent render still does the heavy work.
8. **Expecting transitions to fix one giant synchronous function.** React can only yield between components.
9. **Virtualising with `key={index}`.** Rows swap state when the list shifts ([Chapter 1](#react-how-it-works)). Use stable ids.
10. **Declaring `lazy` inside a component.** A new component type every render.
11. **Lazy-loading the LCP image or the above-the-fold component.** You've made the most important thing arrive last.
12. **Turning on the compiler without the lint preset.** Rule-breaking components are skipped silently, and you wonder why nothing improved.

> **Legacy vs modern:** Class components had `shouldComponentUpdate` and `PureComponent` (a class version of `memo`). The legacy `ReactDOM.render` root, removed in React 19, rendered synchronously, so none of the concurrent features in this chapter worked with it; `createRoot` enables them. `react-window` and `react-virtualized` were the classic virtualisers; `react-window` is still fine for simple fixed-size lists, while TanStack Virtual handles dynamic sizes and headless rendering well.

### How other frameworks approach this

| Framework | Update model | What it means for performance |
|---|---|---|
| **React** | Re-run components, diff the output; compiler adds memoisation | Simple mental model; you manage *what* re-renders |
| **Angular** | Change detection, with `OnPush`, **signals** and `@defer` blocks (see the Angular track) | Signals give fine-grained updates; `@defer` is built-in lazy loading |
| **Vue** | Reactive proxies track which component reads which value | Only components that read changed data re-render, automatically |
| **Svelte 5 and Solid** | Signals/runes compiled to direct DOM updates | Components don't "re-render" at all; only the bound DOM node changes |

React deliberately chose "re-render and compare", which keeps components plain functions. The React Compiler is React's answer to fine-grained reactivity: you keep writing plain functions, and the build adds the caching.

### How to choose

> **The rule:** Measure. Then fix in this order: **restructure** (move state down, lift content up), **render less** (virtualise, split code), **prioritise** (transitions and deferred values), **offload** (workers), and let the **compiler** handle memoisation. Hand-write `memo`, `useMemo` and `useCallback` only where a profile proves it pays.

```mermaid
flowchart TB
  S["Something feels slow"] --> M["Measure: Profiler,<br/>Performance panel, field INP"]
  M --> Q1{"Many components<br/>render for no reason?"}
  Q1 -->|"yes"| A1["Move state down, lift content up,<br/>enable the React Compiler"]
  Q1 -->|"no"| Q2{"Too many items<br/>in the DOM?"}
  Q2 -->|"yes"| A2["Virtualise with<br/>TanStack Virtual"]
  Q2 -->|"no"| Q3{"Heavy render blocks<br/>taps or typing?"}
  Q3 -->|"yes"| A3["useTransition or<br/>useDeferredValue"]
  Q3 -->|"no"| Q4{"One function takes<br/>hundreds of ms?"}
  Q4 -->|"yes"| A4["Cache it or move it<br/>to a Web Worker"]
  Q4 -->|"no"| A5["Check bundle size, images,<br/>fonts and network"]
```

> **Mini-challenge:** PulseBoard's orders page shows 2,000 rows with a search box. The profile shows 300 ms per keystroke: about 40 ms in `filterOrders` and the rest rendering rows. Walk the flowchart. What do you do, in order?

<details><summary>Answer</summary>

First check the search state lives near the box and the table reads a deferred copy (`useDeferredValue`), with the table compiled or memoised so typing stays urgent. Then virtualise the 2,000 rows, since rendering is most of the cost. At 40 ms, `filterOrders` doesn't need a worker yet; memoise it. Re-profile after each step.

</details>

## The production code

The fixes Tejas's team shipped before the next big Drop. PulseStream Web is still a **Vite 8 + React 19.3 SPA** at this point (it moves to Next.js in [Chapter 12](#react-server-components)); PulseBoard is a Vite SPA too. TypeScript runs in `strict` mode with `noUncheckedIndexedAccess`.

A note on style, once: we type props on the function parameter instead of using `React.FC`. `React.FC` adds nothing useful since React 18 removed its implicit `children`, and it makes generic components and parameter defaults clumsier.

Here's how the shipped pieces fit together on the Drop page, and where each piece of state lives:

```mermaid
flowchart TB
  tabs["DropTabs<br/>active tab set in a transition"]
  tabs --> chatA["Chat Activity"]
  tabs --> prodA["Products Activity<br/>pre-rendered while hidden"]
  chatA --> live["LiveChat<br/>paused state"]
  live -.->|"calls"| feed["useLiveChatFeed<br/>messages, flushed every 100 ms"]
  live --> list["ChatMessageList<br/>virtualised, about 30 rows mounted"]
  list --> row["MessageRow<br/>memo with stable reportMessage"]
  live --> comp["ChatComposer<br/>draft state lives here"]
  prodA --> shop["DropShop<br/>urgent query and chip,<br/>category in a transition"]
  shop --> grid["ProductGrid<br/>memo, reads the deferred query"]
  grid --> card["ProductCard<br/>memo"]
```

### 1. Field data: report Web Vitals

**`src/observability/reportWebVitals.ts`**

```ts
import { onCLS, onINP, onLCP, type Metric } from "web-vitals/attribution";

type VitalPayload = {
  name: Metric["name"];
  value: number;
  rating: Metric["rating"];
  id: string;
  navigationType: Metric["navigationType"];
  page: string;
  /** CSS selector of the element the user interacted with (INP only). */
  target?: string;
};

const ENDPOINT = "/api/rum/vitals";

function send(payload: VitalPayload): void {
  const body = JSON.stringify(payload);
  // sendBeacon survives the page being closed; fall back to a keepalive fetch.
  const queued = typeof navigator.sendBeacon === "function" && navigator.sendBeacon(ENDPOINT, body);
  if (!queued) {
    void fetch(ENDPOINT, {
      method: "POST",
      body,
      keepalive: true,
      headers: { "content-type": "application/json" },
    });
  }
}

function base(metric: Metric): VitalPayload {
  return {
    name: metric.name,
    value: metric.value,
    rating: metric.rating,
    id: metric.id,
    navigationType: metric.navigationType,
    page: location.pathname.replace(/\/[0-9a-f-]{36}/g, "/:id"), // never send ids or personal data
  };
}

export function reportWebVitals(): void {
  // Attribution field names follow web-vitals v4+; check the README for your version.
  onINP((metric) => send({ ...base(metric), target: metric.attribution.interactionTarget }));
  onLCP((metric) => send(base(metric)));
  onCLS((metric) => send(base(metric)));
}
```

**`src/main.tsx`**

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { reportWebVitals } from "./observability/reportWebVitals";

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

reportWebVitals();
```

### 2. Live chat: types and the batched feed

**`src/features/live-chat/types.ts`**

```ts
export type ChatBadge = "creator" | "moderator" | "viewer";

export type ChatMessage = {
  id: string;
  author: { handle: string; badge: ChatBadge };
  text: string;
  sentAt: number;
};

/** Implemented by the WebSocket client from Chapter 5. */
export type ChatConnection = {
  subscribe(dropId: string, onMessage: (message: ChatMessage) => void): () => void;
  send(dropId: string, text: string): void;
};
```

**`src/features/live-chat/useLiveChatFeed.ts`**

```ts
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { chatConnection } from "./chatConnection";
import type { ChatMessage } from "./types";

const MAX_MESSAGES = 5_000;
const FLUSH_EVERY_MS = 100;

export type LiveChatFeed = {
  messages: readonly ChatMessage[];
  /** Messages waiting while the viewer is scrolled up. */
  unseen: number;
};

/**
 * Buffers incoming messages and flushes them at most 10 times a second.
 * While `paused` (viewer scrolled up), nothing is appended, so the list under
 * their thumb never shifts. Reset per Drop by rendering the owner with key={dropId}.
 */
export function useLiveChatFeed(dropId: string, paused: boolean): LiveChatFeed {
  const [messages, setMessages] = useState<readonly ChatMessage[]>([]);
  const [unseen, setUnseen] = useState(0);
  const pending = useRef<ChatMessage[]>([]);

  // Effect Event (React 19.2): always reads the latest `paused`
  // without making the subscription effect re-run when it changes.
  const flush = useEffectEvent(() => {
    const batch = pending.current;
    if (batch.length === 0) return;

    if (paused) {
      setUnseen(batch.length);
      return;
    }

    pending.current = [];
    setUnseen(0);
    setMessages((previous) => {
      const next = previous.concat(batch);
      return next.length > MAX_MESSAGES ? next.slice(next.length - MAX_MESSAGES) : next;
    });
  });

  useEffect(() => {
    const unsubscribe = chatConnection.subscribe(dropId, (message) => {
      const buffer = pending.current;
      buffer.push(message);
      if (buffer.length > MAX_MESSAGES) buffer.splice(0, buffer.length - MAX_MESSAGES);
    });
    const timer = window.setInterval(() => flush(), FLUSH_EVERY_MS);

    return () => {
      unsubscribe();
      window.clearInterval(timer);
      pending.current = [];
    };
  }, [dropId]);

  return { messages, unseen };
}
```

> **Aha!** Sixty socket messages a second used to mean sixty full renders a second. Now they're pushed into a ref (no render) and flushed ten times a second, in one state update each.

### 3. The composer owns its own state

**`src/features/live-chat/ChatComposer.tsx`**

```tsx
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { chatConnection } from "./chatConnection";

const MAX_LENGTH = 200;

type ChatComposerProps = { dropId: string };

export function ChatComposer({ dropId }: ChatComposerProps) {
  // The draft lives HERE, not in LiveChat. A keystroke re-renders this component only.
  const [draft, setDraft] = useState("");
  const trimmed = draft.trim();

  function send() {
    if (trimmed.length === 0) return;
    chatConnection.send(dropId, trimmed);
    setDraft("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  }

  return (
    <form className="chat-composer" onSubmit={handleSubmit}>
      <label htmlFor="chat-draft" className="visually-hidden">
        Message
      </label>
      <textarea
        id="chat-draft"
        rows={1}
        value={draft}
        maxLength={MAX_LENGTH}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Say something nice"
      />
      <button type="submit" disabled={trimmed.length === 0}>
        Send
      </button>
    </form>
  );
}
```

### 4. The message row, before and after

**`src/features/live-chat/MessageRow.tsx`**

```tsx
import { memo } from "react";
import type { ChatMessage } from "./types";

type MessageRowProps = {
  message: ChatMessage;
  /** Must be stable (module-level or memoised), or memo never hits. */
  onReport: (messageId: string) => void;
};

export const MessageRow = memo(function MessageRow({ message, onReport }: MessageRowProps) {
  return (
    <article className="message-row" data-badge={message.author.badge}>
      <span className="message-author">@{message.author.handle}</span>
      <p className="message-text">{message.text}</p>
      <button
        type="button"
        className="message-report"
        onClick={() => onReport(message.id)}
        aria-label={`Report message from ${message.author.handle}`}
      >
        ⋯
      </button>
    </article>
  );
});
```

**`src/features/live-chat/reportMessage.ts`**

```ts
// A module-level function has a stable identity for free: no useCallback needed.
export function reportMessage(messageId: string): void {
  void fetch(`/api/chat/messages/${encodeURIComponent(messageId)}/reports`, { method: "POST" });
}
```

The **before** version Tejas profiled, kept here as a warning:

```tsx
// ❌ BEFORE: draft state high up, inline callback, 5,000 mounted rows
export function LiveChatBefore({ dropId }: { dropId: string }) {
  const messages = useAllMessages(dropId); // re-renders on every socket message
  const [draft, setDraft] = useState("");   // re-renders on every keystroke
  return (
    <section>
      <ul>
        {messages.map((m) => (
          <li key={m.id}>
            <MessageRow message={m} onReport={() => reportMessage(m.id)} />
          </li>
        ))}
      </ul>
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
    </section>
  );
}
```

Tejas's Profiler numbers, step by step (illustrative, development build, 4× CPU throttling):

| Step | Keystroke commit | Rows rendered per keystroke | New-messages commit |
|---|---|---|---|
| Before | 642 ms | 5,000 | 610 ms |
| Draft state moved into `ChatComposer` | 1.1 ms | 0 | 610 ms |
| + `memo` on rows, inline arrow still passed | 1.1 ms | 0 | 598 ms (memo defeated) |
| + stable `reportMessage` | 1.1 ms | 0 | 44 ms (only new rows render) |
| + virtualisation, about 30 rows mounted | 1.1 ms | 0 | 5 ms |
| Field INP p75 after release | | | **690 ms → 85 ms** |

> **Aha!** The single biggest win (642 ms → 1 ms per keystroke) came from moving one `useState` down. No memoisation at all.

### 5. The virtualised chat list

**`src/features/live-chat/ChatMessageList.tsx`**

```tsx
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";
import { MessageRow } from "./MessageRow";
import { reportMessage } from "./reportMessage";
import type { ChatMessage } from "./types";

const AT_BOTTOM_THRESHOLD_PX = 80;

type ChatMessageListProps = {
  messages: readonly ChatMessage[];
  paused: boolean;
  unseen: number;
  onPausedChange: (paused: boolean) => void;
};

export function ChatMessageList({ messages, paused, unseen, onPausedChange }: ChatMessageListProps) {
  // Some libraries that return mutable objects have been flagged as incompatible with
  // the compiler's caching. If the lint preset flags useVirtualizer in your versions,
  // opt this one component out and remove the directive when that changes.
  "use no memo";

  const scrollRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 56,
    overscan: 8,
    getItemKey: (index) => messages[index]?.id ?? index,
  });

  const lastId = messages.at(-1)?.id;

  // Follow new messages only while the viewer is at the bottom.
  useEffect(() => {
    if (!paused && messages.length > 0) {
      virtualizer.scrollToIndex(messages.length - 1, { align: "end" });
    }
  }, [lastId, paused, messages.length, virtualizer]);

  function handleScroll() {
    const element = scrollRef.current;
    if (!element) return;
    const distanceFromBottom = element.scrollHeight - element.scrollTop - element.clientHeight;
    onPausedChange(distanceFromBottom > AT_BOTTOM_THRESHOLD_PX); // same value = no re-render
  }

  function jumpToLatest() {
    onPausedChange(false);
  }

  return (
    <div className="chat-list-frame">
      <div
        ref={scrollRef}
        className="chat-list-scroll"
        onScroll={handleScroll}
        role="log"
        aria-label="Live chat messages"
        aria-live="off" /* a 60-per-second firehose would drown screen readers; see Chapter 13 */
      >
        <div style={{ height: virtualizer.getTotalSize(), position: "relative", width: "100%" }}>
          {virtualizer.getVirtualItems().map((item) => {
            const message = messages[item.index];
            if (!message) return null;
            return (
              <div
                key={item.key}
                data-index={item.index}
                ref={virtualizer.measureElement}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${item.start}px)`,
                }}
              >
                <MessageRow message={message} onReport={reportMessage} />
              </div>
            );
          })}
        </div>
      </div>

      {paused && (
        <button type="button" className="chat-jump" onClick={jumpToLatest}>
          {unseen > 0 ? `${unseen} new messages` : "Chat paused · jump to latest"}
        </button>
      )}
    </div>
  );
}
```

**`src/features/live-chat/LiveChat.tsx`**

```tsx
import { useState } from "react";
import { ChatComposer } from "./ChatComposer";
import { ChatMessageList } from "./ChatMessageList";
import { useLiveChatFeed } from "./useLiveChatFeed";

type LiveChatProps = { dropId: string };

export function LiveChat({ dropId }: LiveChatProps) {
  const [paused, setPaused] = useState(false);
  const { messages, unseen } = useLiveChatFeed(dropId, paused);

  return (
    <section aria-label="Live chat" className="live-chat">
      <ChatMessageList messages={messages} paused={paused} unseen={unseen} onPausedChange={setPaused} />
      <ChatComposer dropId={dropId} />
    </section>
  );
}

// Usage on the Drop page: the key resets all chat state when the Drop changes (Chapter 3).
// <LiveChat key={dropId} dropId={dropId} />
```

### 6. The product grid: urgent chips, deferred results

**`src/features/drop-shop/types.ts`**

```ts
export type Category = "all" | "sneakers" | "hoodies" | "accessories";

export type StockLevel = "in-stock" | "low" | "sold-out";

export type Product = {
  id: string;
  name: string;
  category: Exclude<Category, "all">;
  pricePaise: number;
  image: { url: string; width: number; height: number };
  stock: StockLevel;
  popularity: number;
};
```

**`src/features/drop-shop/filterProducts.ts`**

```ts
import type { Category, Product, StockLevel } from "./types";

const STOCK_ORDER: Record<StockLevel, number> = { "in-stock": 0, low: 1, "sold-out": 2 };

export function filterProducts(
  products: readonly Product[],
  query: string,
  category: Category,
): readonly Product[] {
  const needle = query.trim().toLocaleLowerCase("en-IN");
  return products
    .filter((p) => category === "all" || p.category === category)
    .filter((p) => needle === "" || p.name.toLocaleLowerCase("en-IN").includes(needle))
    .toSorted((a, b) => STOCK_ORDER[a.stock] - STOCK_ORDER[b.stock] || b.popularity - a.popularity);
}
```

**`src/features/drop-shop/ProductGrid.tsx`**

```tsx
import { memo, useMemo } from "react";
import { filterProducts } from "./filterProducts";
import type { Category, Product } from "./types";

// Create formatters once per module, not once per card per render.
const price = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

type ProductCardProps = { product: Product };

const ProductCard = memo(function ProductCard({ product }: ProductCardProps) {
  return (
    <li className="product-card" data-stock={product.stock}>
      <img
        src={product.image.url}
        width={product.image.width}
        height={product.image.height}
        alt={product.name}
        loading="lazy"
        decoding="async"
      />
      <h3>{product.name}</h3>
      <p>{price.format(product.pricePaise / 100)}</p>
      {product.stock === "sold-out" && <p className="badge">Sold out</p>}
    </li>
  );
});

type ProductGridProps = {
  products: readonly Product[];
  query: string;
  category: Category;
};

// memo matters here: during the urgent render, the grid receives the OLD deferred
// values and must be skipped. With the React Compiler on, the compiler does this for you.
export const ProductGrid = memo(function ProductGrid({ products, query, category }: ProductGridProps) {
  const visible = useMemo(() => filterProducts(products, query, category), [products, query, category]);

  if (visible.length === 0) {
    return <p className="empty">Nothing matches. Try another size or category.</p>;
  }

  return (
    <ul className="product-grid">
      {visible.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </ul>
  );
});
```

**`src/features/drop-shop/DropShop.tsx`**

```tsx
import { useDeferredValue, useState, useTransition } from "react";
import { ProductGrid } from "./ProductGrid";
import type { Category, Product } from "./types";

const CATEGORIES: readonly { id: Category; label: string }[] = [
  { id: "all", label: "All" },
  { id: "sneakers", label: "Sneakers" },
  { id: "hoodies", label: "Hoodies" },
  { id: "accessories", label: "Accessories" },
];

type DropShopProps = { products: readonly Product[] };

export function DropShop({ products }: DropShopProps) {
  // Search: the input is urgent; the grid reads a deferred copy.
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  // Category: the chip highlight is urgent; the grid's category updates in a transition.
  const [selected, setSelected] = useState<Category>("all");
  const [category, setCategory] = useState<Category>("all");
  const [isPending, startTransition] = useTransition();

  function selectCategory(next: Category) {
    setSelected(next); // urgent: Savita sees her tap instantly
    startTransition(() => {
      setCategory(next); // non-urgent and interruptible: the 480-card grid
    });
  }

  const isStale = isPending || query !== deferredQuery;

  return (
    <section aria-labelledby="drop-shop-title" className="drop-shop">
      <h2 id="drop-shop-title">Shop the Drop</h2>

      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label="Search products"
        placeholder="Search sneakers, hoodies…"
      />

      <div className="chips" role="group" aria-label="Category">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={selected === c.id}
            onClick={() => selectCategory(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Dim OUTSIDE the memoised grid: passing isStale as a prop would
          change the grid's props during the urgent render and defeat memo. */}
      <div aria-busy={isStale} style={{ opacity: isStale ? 0.6 : 1, transition: "opacity 120ms" }}>
        <ProductGrid products={products} query={deferredQuery} category={category} />
      </div>
    </section>
  );
}
```

> **Watch out!** The first version passed `dimmed={isStale}` into `ProductGrid`. During the urgent render `isStale` flipped to `true`, so the grid's props changed and it re-rendered urgently with the old values: the exact work we were trying to defer. Keep things that change during the urgent render **outside** the memoised subtree.

> **Mini-challenge:** `selected` (urgent) plus `category` (set in a transition) is one way to do this. What single hook could replace the second piece of state?

<details><summary>Answer</summary>

`const category = useDeferredValue(selected);`. A deferred value of the urgent state behaves the same way: the chip updates instantly and the grid catches up in an interruptible background render. Use `useTransition` when you also want `isPending`, or when the update isn't a simple copy of another value; use `useDeferredValue` when it is.

</details>

### 7. Turning on the React Compiler

Install the lint preset first, fix what it reports, then enable the compiler.

**`eslint.config.js`**

```js
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

export default defineConfig([
  tseslint.configs.recommended,
  // v6+: includes the compiler-powered rules (purity, refs, immutability and more).
  reactHooks.configs.flat.recommended,
]);
```

**`vite.config.ts`**: shape only. Vite 8 with `@vitejs/plugin-react` v6 dropped Babel; the compiler runs through the plugin's compiler preset with `@rolldown/plugin-babel`. Check the `@vitejs/plugin-react` README for the exact export names in your version.

```ts
import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";

export default defineConfig({
  plugins: [
    react(),
    babel({
      // Start narrow, then widen: compiler options such as an annotation-only
      // compilation mode support incremental adoption. Check the compiler docs.
      presets: [reactCompilerPreset()],
    }),
  ],
});
```

**`next.config.ts`** (for when PulseStream Web moves to Next.js in Chapter 12; `reactCompiler` is stable since Next.js 16.0, and needs `babel-plugin-react-compiler` installed as a dev dependency):

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
};

export default nextConfig;
```

Config files are the exception to our named-exports rule: Vite and Next.js require a default export.

> **Try this yourself:** After enabling the compiler, open React DevTools. Compiled components show a small "Memo ✨" badge in the Components tab. Components without it were skipped; the lint output tells you why.

### 8. Lazy routes with preloading

**`src/lib/lazyWithPreload.ts`**

```ts
import { lazy, type ComponentType } from "react";

/**
 * Like React.lazy, but works with named exports and can start the download early.
 * A failed preload is forgotten, so the next preload (or the first render) retries.
 * Once React itself has seen the import fail, React.lazy keeps that error: recover with a reload (Chapter 16).
 */
export function lazyWithPreload<P extends object>(load: () => Promise<ComponentType<P>>) {
  let pending: Promise<ComponentType<P>> | undefined;

  const preload = (): Promise<ComponentType<P>> => {
    pending ??= load().catch((error: unknown) => {
      pending = undefined;
      throw error;
    });
    return pending;
  };

  const Component = lazy(async () => ({ default: await preload() }));
  return { Component, preload };
}
```

**`src/app/lazyPages.ts`**

```ts
import { lazyWithPreload } from "../lib/lazyWithPreload";

export const checkoutPage = lazyWithPreload(() =>
  import("../features/checkout/CheckoutPage").then((m) => m.CheckoutPage),
);

export const creatorStatsPage = lazyWithPreload(() =>
  import("../features/creator-stats/CreatorStatsPage").then((m) => m.CreatorStatsPage),
);
```

**`src/app/AppRoutes.tsx`**: shape only; check the React Router v8 docs for your mode (Data and Framework modes also have route-level lazy loading).

```tsx
import { Suspense } from "react";
import { Route, Routes } from "react-router";
import { DropPage } from "../features/drop/DropPage";
import { PageSkeleton } from "../ui/PageSkeleton";
import { checkoutPage, creatorStatsPage } from "./lazyPages";

export function AppRoutes() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        <Route path="/drops/:dropId" element={<DropPage />} />
        <Route path="/checkout" element={<checkoutPage.Component />} />
        <Route path="/creators/:handle/stats" element={<creatorStatsPage.Component />} />
      </Routes>
    </Suspense>
  );
}
```

**`src/features/drop/BuyNowButton.tsx`**

```tsx
import { useNavigate } from "react-router";
import { checkoutPage } from "../../app/lazyPages";

type BuyNowButtonProps = { productId: string; disabled?: boolean };

export function BuyNowButton({ productId, disabled = false }: BuyNowButtonProps) {
  const navigate = useNavigate();
  const warmUp = () => void checkoutPage.preload(); // start downloading on intent

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerEnter={warmUp}
      onFocus={warmUp}
      onPointerDown={warmUp}
      onClick={() => navigate(`/checkout?product=${encodeURIComponent(productId)}`)}
    >
      Buy now
    </button>
  );
}
```

### 9. An `<Activity>`-based tab switcher

**`src/features/drop/DropTabs.tsx`**

```tsx
import { Activity, useState, useTransition, type ReactNode } from "react";

export type DropTabId = "chat" | "products" | "about";

export type DropTab = {
  id: DropTabId;
  label: string;
  content: ReactNode;
  /** Render this tab hidden in the background before it's opened. */
  prerender?: boolean;
};

type DropTabsProps = {
  tabs: readonly DropTab[];
  initialTab?: DropTabId;
};

export function DropTabs({ tabs, initialTab = "chat" }: DropTabsProps) {
  const [active, setActive] = useState<DropTabId>(initialTab);
  const [visited, setVisited] = useState<ReadonlySet<DropTabId>>(() => new Set([initialTab]));
  const [isPending, startTransition] = useTransition();

  function open(id: DropTabId) {
    startTransition(() => {
      setActive(id);
      setVisited((previous) => (previous.has(id) ? previous : new Set(previous).add(id)));
    });
  }

  return (
    <div className="drop-tabs">
      <div role="tablist" aria-label="Drop sections" aria-busy={isPending}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={tab.id === active}
            aria-controls={`panel-${tab.id}`}
            onClick={() => open(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {tabs.map((tab) => {
        // Never-visited tabs that aren't pre-rendered stay unmounted: no memory cost.
        if (!visited.has(tab.id) && !tab.prerender) return null;
        return (
          <Activity key={tab.id} mode={tab.id === active ? "visible" : "hidden"}>
            <div role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`}>
              {tab.content}
            </div>
          </Activity>
        );
      })}
    </div>
  );
}
```

Usage: chat keeps its draft and messages when Kunal peeks at products, and the products tab is pre-rendered while he watches.

```tsx
<DropTabs
  tabs={[
    { id: "chat", label: "Chat", content: <LiveChat key={dropId} dropId={dropId} /> },
    { id: "products", label: "Products", content: <DropShop products={products} />, prerender: true },
    { id: "about", label: "About", content: <DropAbout dropId={dropId} /> },
  ]}
/>
```

> **Aha!** While the chat tab is hidden, `useLiveChatFeed`'s effect is cleaned up, so the socket subscription stops and the phone isn't processing 60 messages a second for an invisible tab. The messages already in state are kept. When Kunal comes back, the effect re-subscribes.

### 10. A Web Worker for PulseBoard's sales buckets

The hook below posts each job with a `requestId` and keeps only the latest answer. Here's what happens when new orders arrive mid-job:

```mermaid
sequenceDiagram
  participant C as ChartKit chart
  participant H as useSalesBuckets
  participant W as Worker thread
  C->>H: orders and bucketMs
  H->>W: postMessage with requestId 1
  Note over C,H: status computing, previous buckets shown dimmed
  C->>H: new orders arrive
  H->>W: postMessage with requestId 2
  W-->>H: buckets for requestId 1
  H->>H: ignored, a newer request is in flight
  W-->>H: buckets for requestId 2
  H->>H: setComputed with the matching inputs
  H-->>C: status ready with fresh buckets
```

**`src/workers/salesBuckets.types.ts`**

```ts
export type OrderEvent = { at: number; amountPaise: number };
export type SalesBucket = { start: number; totalPaise: number; orders: number };

export type BucketRequest = { requestId: number; orders: readonly OrderEvent[]; bucketMs: number };
export type BucketResponse = { requestId: number; buckets: readonly SalesBucket[] };
```

**`src/workers/salesBuckets.worker.ts`**

```ts
import type { BucketRequest, BucketResponse, SalesBucket } from "./salesBuckets.types";

function bucketise(orders: readonly { at: number; amountPaise: number }[], bucketMs: number): SalesBucket[] {
  const buckets = new Map<number, SalesBucket>();
  for (const order of orders) {
    const start = Math.floor(order.at / bucketMs) * bucketMs;
    const bucket = buckets.get(start) ?? { start, totalPaise: 0, orders: 0 };
    bucket.totalPaise += order.amountPaise;
    bucket.orders += 1;
    buckets.set(start, bucket);
  }
  return [...buckets.values()].sort((a, b) => a.start - b.start);
}

self.onmessage = (event: MessageEvent<BucketRequest>) => {
  const { requestId, orders, bucketMs } = event.data;
  const response: BucketResponse = { requestId, buckets: bucketise(orders, bucketMs) };
  self.postMessage(response);
};
```

**`src/hooks/useSalesBuckets.ts`**

```ts
import { useEffect, useRef, useState } from "react";
import type { BucketRequest, BucketResponse, OrderEvent, SalesBucket } from "../workers/salesBuckets.types";

type Computed = {
  orders: readonly OrderEvent[];
  bucketMs: number;
  buckets: readonly SalesBucket[];
};

export type SalesBucketsResult =
  | { status: "computing"; previous: readonly SalesBucket[] | null }
  | { status: "ready"; buckets: readonly SalesBucket[] }
  | { status: "error"; message: string };

export function useSalesBuckets(orders: readonly OrderEvent[], bucketMs: number): SalesBucketsResult {
  const workerRef = useRef<Worker | null>(null);
  const latestRequest = useRef(0);
  const inputsById = useRef(new Map<number, { orders: readonly OrderEvent[]; bucketMs: number }>());
  const [computed, setComputed] = useState<Computed | null>(null);
  const [error, setError] = useState<string | null>(null);

  // One worker for the component's lifetime. Vite bundles the worker from this URL pattern.
  useEffect(() => {
    const worker = new Worker(new URL("../workers/salesBuckets.worker.ts", import.meta.url), {
      type: "module",
    });
    const inputs = inputsById.current;

    worker.onmessage = (event: MessageEvent<BucketResponse>) => {
      const { requestId, buckets } = event.data;
      const requested = inputs.get(requestId);
      inputs.delete(requestId);
      if (requestId !== latestRequest.current || !requested) return; // a newer request is in flight
      setError(null);
      setComputed({ ...requested, buckets });
    };
    worker.onerror = (event) => setError(event.message || "Worker failed");

    workerRef.current = worker;
    return () => {
      worker.terminate();
      workerRef.current = null;
      inputs.clear();
    };
  }, []);

  // Post a new job whenever the inputs change. Only the latest answer is kept.
  useEffect(() => {
    const worker = workerRef.current;
    if (!worker) return;
    const requestId = ++latestRequest.current;
    inputsById.current.set(requestId, { orders, bucketMs });
    const request: BucketRequest = { requestId, orders, bucketMs };
    worker.postMessage(request);
  }, [orders, bucketMs]);

  if (error) return { status: "error", message: error };
  const fresh = computed !== null && computed.orders === orders && computed.bucketMs === bucketMs;
  return fresh
    ? { status: "ready", buckets: computed.buckets }
    : { status: "computing", previous: computed?.buckets ?? null };
}
```

> **Aha!** "Computing" isn't stored as state. It's **derived** during render by comparing the inputs with the inputs of the last result. No `setState` in an effect, no ref reads during render, and the chart can keep showing the previous buckets, dimmed, while the worker finishes.

### 11. Enforcing the budget in CI

**`.size-limit.json`** (size-limit; check whether your version measures gzip or brotli by default)

```json
[
  { "name": "Drop page entry JS", "path": "dist/assets/index-*.js", "limit": "170 kB" },
  { "name": "Checkout chunk", "path": "dist/assets/CheckoutPage-*.js", "limit": "60 kB" }
]
```

**`package.json`** (scripts only)

```json
{
  "scripts": {
    "build": "tsc -b && vite build",
    "size": "size-limit",
    "lint": "eslint ."
  }
}
```

### Production guardrails

- [ ] **Field data first.** INP, LCP and CLS are collected from real users, sliced by page and device class, with alerts at the 75th percentile.
- [ ] **No performance PR without a before-and-after profile** (Profiler or Performance panel screenshot) in the description.
- [ ] **Profile at 4× to 6× CPU throttling** on a production-like build; test on one real budget Android phone.
- [ ] **Typing, hover and scroll state live as low as possible.** Review new `useState` calls in big components.
- [ ] **Lint preset on** (`reactHooks.configs.flat.recommended`); every `"use no memo"` has a comment and a ticket.
- [ ] **Lists over a few hundred rows are virtualised**, with stable keys and an accessible alternative (search, pagination) for find-in-page.
- [ ] **High-frequency streams are batched** (chat, prices, viewer counts) before they touch state.
- [ ] **Heavy renders driven by input use `useTransition` or `useDeferredValue`**, with stale UI dimmed outside the memoised subtree.
- [ ] **Routes and heavy widgets are lazy-loaded** with preloading on intent; the LCP element is never lazy.
- [ ] **Images have dimensions**, below-the-fold images are lazy, the LCP image has `fetchPriority="high"`.
- [ ] **Computation over about 50 ms runs in a worker** or is cached.
- [ ] **Bundle budget enforced in CI** (`size-limit`), with a treemap reviewed on every major dependency change.
- [ ] **Hidden `<Activity>` trees** pause media in effect cleanups and stay few.

## War stories

> **Production war story:** **The tab that kept singing.** Weeks after `<Activity>` shipped on the Drop page, support tickets said "I can hear Anushka's video while I'm reading the About tab." The ClipKit player ([Chapter 4](#react-refs)) was inside a hidden Activity. The DOM `<video>` element was hidden with `display: none`, but nothing told it to pause: its effect only *created* the player and never cleaned up. Mihir added a cleanup that calls `player.pause()`. Since hidden Activities clean up effects, the video now pauses on hide and resumes control when visible. Lesson: hiding is not stopping; effects need real cleanup.

> **Production war story:** **The development-build ghost** (a well-known public pattern). Teams often profile in development, find a component taking 40 ms, and spend a week optimising it, only to find it took 4 ms in production. Development builds include extra checks and, under Strict Mode, render components twice. Profile in development to find *relative* hot spots, but confirm with a production build and field data before you invest serious effort.

> **Production war story:** **The chat that scrolled itself.** The first virtualised chat always called `scrollToIndex(last)` on new messages. Moderators scrolling up to find an abusive message were yanked to the bottom ten times a second, and one reported the wrong user by mis-tapping. The fix was the "paused while scrolled up" model in the production code: stop appending, count unseen messages, and let the viewer jump back when ready. Lesson: performance changes are UX changes; test them with the people who use the feature hardest.

## Interview corner

**Q: Why does a component re-render? Is "its props changed" one of the reasons?**
Three reasons: its own state changed, its parent re-rendered, or a context it reads changed. "Props changed" isn't an independent trigger; props only change because the parent rendered, and the child renders even with identical props unless `memo` or the compiler lets React skip it. More in [Tier 2](#react-interview-tier2).

**Q: When does `useCallback` actually improve performance?**
When the function is passed to a memoised child (so `memo` can hit), used as an effect dependency, or put into a context value. On its own it makes nothing faster; it only keeps the function's identity stable. With the React Compiler, new code rarely needs it. See [Tier 1](#react-interview-tier1).

**Q: What's the difference between `useTransition` and `useDeferredValue`, and how is either different from debouncing?**
`useTransition` marks a state update you control as non-urgent; `useDeferredValue` lets a value you receive lag behind. Both produce interruptible background renders with no fixed delay, so they adapt to the device. Debouncing waits a fixed time and doesn't make rendering interruptible; use it for network calls.

**Q: The React Compiler is on. Why might the app still be slow?**
The compiler removes unnecessary re-renders but can't remove necessary work: thousands of DOM nodes, slow algorithms, giant bundles, network waterfalls, or contexts that change constantly. It also skips components that break the Rules of React. Discussed in [Tier 3](#react-interview-tier3).

**Q: Design a live chat that stays smooth at 60 messages a second on a budget phone.**
Batch socket messages and flush every 100 ms; cap the list; virtualise with dynamic measurement; keep the composer's state local; pause appending while the viewer is scrolled up; memoise rows with stable callbacks; keep `aria-live` off for the firehose. Practise it in [the live-coding and system design page](#react-interview-practical).

## Check your understanding

1. Name the three reasons a component re-renders. Why isn't "its props changed" one of them?

<details><summary>Answer</summary>

Its own state, its parent rendering, or a context it reads. Props only change because the parent rendered, and the child renders even with identical props unless skipped.

</details>

2. Mihir wraps 5,000 rows in `memo` but passes `onReport={() => report(m.id)}`. What happens?

<details><summary>Answer</summary>

Every comparison fails on the new arrow, so every row still renders, plus the cost of 5,000 comparisons.

</details>

3. Can you put a controlled input's own `setQuery` inside `startTransition`?

<details><summary>Answer</summary>

No: characters would lag and arrive out of order. Keep the input urgent and defer the value the heavy child reads.

</details>

4. The compiler is on and every row is cached. Why might the chat still be slow with 5,000 messages?

<details><summary>Answer</summary>

5,000 rows still exist in the DOM, costing layout and memory. The compiler removes unnecessary renders, not necessary DOM. Virtualise.

</details>

5. What happens to the chat socket when its tab is hidden with `<Activity>`, and what's the catch?

<details><summary>Answer</summary>

The effect cleanup unsubscribes it; state is kept. Messages sent while hidden are missed unless you backfill on return.

</details>

6. A 900 ms aggregation blocks taps. Transition or Web Worker?

<details><summary>Answer</summary>

A worker. Transitions can only yield between components, not inside one long function.

</details>

## Key takeaways

1. **Measure first.** Field data tells you *whether* users suffer; the Profiler and Performance Tracks tell you *why*.
2. **Three reasons to re-render:** own state, parent render, context change. Props changing is a symptom, not a cause.
3. **Restructure before you memoise.** Moving one `useState` down fixed the worst keystroke lag for free.
4. **`memo` is a chain; one unstable prop breaks it.** Inline functions, objects and `children` are the usual culprits.
5. **The React Compiler 1.0 automates memoisation** for code that follows the Rules of React. Turn on the lint preset first; use `"use no memo"` sparingly.
6. **Transitions make heavy rendering interruptible, not faster.** Keep taps and typing urgent; let grids wait.
7. **Virtualise long lists**, and treat chat as a special reverse list: batch, cap, stick to the bottom, and never yank the reader.
8. **Ship less JavaScript:** split routes and heavy widgets, and preload on intent.
9. **`<Activity>` keeps state and pauses effects** for hidden tabs and pre-rendering; clean up media yourself.
10. **Budgets make performance stick.** Put numbers in CI and alerts, or regressions creep back.

## Sources

- react.dev, "React Developer Tools": https://react.dev/learn/react-developer-tools
- react.dev, "`<Profiler>`": https://react.dev/reference/react/Profiler
- react.dev, "memo": https://react.dev/reference/react/memo
- react.dev, "useMemo": https://react.dev/reference/react/useMemo
- react.dev, "useCallback": https://react.dev/reference/react/useCallback
- react.dev, "useTransition": https://react.dev/reference/react/useTransition
- react.dev, "useDeferredValue": https://react.dev/reference/react/useDeferredValue
- react.dev, "lazy": https://react.dev/reference/react/lazy
- react.dev, "`<Suspense>`": https://react.dev/reference/react/Suspense
- react.dev, "`<Activity>`": https://react.dev/reference/react/Activity
- react.dev, "useEffectEvent": https://react.dev/reference/react/useEffectEvent
- react.dev, "React Compiler": https://react.dev/learn/react-compiler
- react.dev, "Rules of React": https://react.dev/reference/rules
- React blog, "React 19.2" (Activity, useEffectEvent, Performance Tracks): https://react.dev/blog/2025/10/01/react-19-2
- React blog (React Compiler 1.0 announcement, October 2025): https://react.dev/blog
- eslint-plugin-react-hooks: https://www.npmjs.com/package/eslint-plugin-react-hooks
- TanStack Virtual docs: https://tanstack.com/virtual/latest
- Vite docs, features and Web Workers: https://vite.dev/guide/features
- Next.js docs, `reactCompiler`: https://nextjs.org/docs/app/api-reference/config/next-config-js/reactCompiler
- web.dev, "Web Vitals": https://web.dev/articles/vitals
- web.dev, "Interaction to Next Paint (INP)": https://web.dev/articles/inp
- web.dev, "Largest Contentful Paint (LCP)": https://web.dev/articles/lcp
- web.dev, "Cumulative Layout Shift (CLS)": https://web.dev/articles/cls
- GoogleChrome web-vitals library: https://github.com/GoogleChrome/web-vitals
- Chrome DevTools, Performance panel: https://developer.chrome.com/docs/devtools/performance
- MDN, "Using Web Workers": https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- MDN, `content-visibility`: https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility
- MDN, the image element (`loading`, `fetchpriority`, `decoding`): https://developer.mozilla.org/en-US/docs/Web/HTML/Element/img
- size-limit: https://github.com/ai/size-limit
