---
title: Chapter 11 · Performance and concurrent rendering
track: React
date: 2026-12-01
summary: Priya's Mega Drop freezes live chat and the product grid on budget phones. You learn to measure first with the Profiler and Performance Tracks, understand why components re-render, use memo and the React Compiler wisely, keep typing fast with useTransition and useDeferredValue, and add virtualisation, code splitting, Activity and Web Workers.
---

Two people tap "Size 7" in the same second. On a new laptop, the button lights up at once. On Geeta's cheap phone, nothing happens, so she taps again. It's the same page and the same code. After this chapter, you can measure where the time goes, and you can repair the slow parts in a sensible order.

## Learning objectives

After reading this page, you'll be able to:

- Measure with the Profiler, the Performance panel and field data.
- Name the three reasons a component renders again.
- Explain when `memo`, `useMemo` and `useCallback` help.
- Keep typing fast with transitions, deferred values and virtual lists.
- Set a performance budget that the build can check.

## In short

React performance work is mostly **measuring**. After that, you make a few simple fixes in the right order.

1. Find out *what* re-renders (draws itself again) and *why*.
2. Make it cheaper:
   - move state down;
   - draw only what is on screen;
   - mark heavy updates as not urgent, so typing stays instant;
   - let the **React Compiler** do the memoisation (caching past results) for you.
3. Use `memo`, `useMemo` and `useCallback` only where a profile proves they help.

In this chapter, PulseStream's live chat has an INP (the delay between a tap or key and the screen changing) of about 700 ms. We bring it under 100 ms on a budget phone.

## Words you need

| Word | Simple meaning |
|---|---|
| Render | React calls your component function to work out the screen |
| Commit | React applies the changes to the page |
| DOM | The browser's tree of everything on the page |
| Main thread | The one worker that runs JavaScript and also answers taps |
| Profile | A recording that shows where the time goes |
| INP | How long the page takes to respond to a tap or key press |
| Memoisation | Keeping a result and using it again if the inputs are the same |
| Props | Values that a parent component passes to a child |
| State | Data a component remembers between renders |
| Transition | An update that React may pause, because it is not urgent |
| Virtualisation | Drawing only the list rows that are on screen |
| Lazy loading | Downloading code only when it is needed |
| Web Worker | A second thread for heavy calculations |
| Bundle | The JavaScript files the browser downloads |

## The crisis

Keep your eyes on two people in the next few minutes: Raju and Geeta. No dashboard for the servers can see what they see.

**The Mega Drop, year 3. Friday, 19:58.**

Priya has nearly 30 million followers. For three weeks, Rajesh (CEO) has advertised "the Mega Drop". It sells 2,000 numbered pairs of sneakers, live from Priya's studio. One page shows a video stream, a product grid and a live chat.

**19:58:00.** 1.1 million viewers are on the Drop page. Far more messages arrive than anyone can read. Amit's chat backend (see [the chat case study](#sd-case-chat)) sends each viewer only about 60 messages a second. The web app keeps the last **5,000 messages** in state, so people can scroll back.

**20:00:00.** "THE DROP IS LIVE." Chat explodes.

In the studio, Priya shows pair #0001 to the camera. On a million phones, fire emojis fill the chat panel very fast. Each new message causes a React render.

**20:00:20.** Raju, in Pune, types "size 9 left??" into chat. Each key press takes most of a second to appear. He cannot see what he types. He presses Enter and sends "sie 9 lft".

**20:01:05.** Geeta lives in a small town. She has a budget Android phone with weak mobile data. She taps the **Size 7** filter chip (a small button) on the product grid.

Nothing happens for 2.3 seconds. She thinks the tap failed, so she taps again. Then she taps **Under ₹5,000**.

Chrome shows "Page unresponsive". When the page works again, size 7 is sold out.

**20:03.** Suresh is the SRE (site reliability engineer) lead. He shares the real-user monitoring dashboard on the incident call.

> **Suresh:** "Look at Interaction to Next Paint on the Drop page, at the 75th percentile. It is **690 milliseconds**. Good is 200. Mid-range Android phones have long tasks of 600 to 1,900 ms."
>
> **Rajesh:** "Is the backend down?"
>
> **Amit (backend):** "API p99 is 38 ms. Chat fan-out (sending each message to all viewers) is healthy. The servers have very little to do. The problem is on the phones."

**20:06.** Rohan (junior React developer) pushes an urgent fix. He puts `memo` around `MessageRow`, `useMemo` around every array in the page and `useCallback` around every handler. Twelve minutes later, the dashboard says INP p75 is **710 ms**. It is slightly *worse*.

**20:19.** Karan (senior React developer, Web Platform lead) joins the talk.

> **Karan:** "Stop. Nobody releases another 'fix' until we have a profile. I am recording one now, with the CPU slowed down 4×."

**Monday, 10:00. The review after the incident.** Karan shows the React DevTools Profiler on the big screen.

> **Karan:** "I found three things.
>
> One: the chat input's `draft` state (the text being typed) lives in `LiveChat`. The same component renders all 5,000 messages. So every key press re-renders 5,003 components.
>
> Two: every batch of new messages also re-renders all 5,000 rows.
>
> Three: the product filter does everything in one unbroken step. It filters, sorts and renders 480 cards with images. On phones like Geeta's, the page cannot respond for 1.9 seconds."
>
> **Rohan:** "But I added `memo` to the rows. Why didn't it help?"
>
> **Karan:** "Because `LiveChat` passes `onReport={() => report(m.id)}`. That creates a new function on every render. `memo` compared the props (the inputs), saw a new function, and said 'different'. It did this 5,000 times. You paid for 5,000 comparisons and skipped nothing. That is the extra 20 ms."
>
> **Meera (CTO):** "So do we rewrite chat?"
>
> **You:** "No. We need four fixes, and we start with the cheapest.
>
> 1. **Move the draft state down** into the composer (the message box). This is free.
> 2. **Draw only the 30 messages on screen.** This is virtualisation.
> 3. **Tell React the grid can wait**, so taps stay instant. These are transitions.
> 4. Turn on the **React Compiler**, so nobody writes `useCallback` by hand again.
>
> Then we check with the same profile and with data from real users. We will not guess."

> **Aha!** The servers were fine. The problem was one thread on one phone. It did the work of 5,000 components for every key press. Frontend performance is a **main-thread budget**: while the phone is rendering, it cannot respond to a tap.

## How it works in plain English

The order matters here. Measure first, then repair what costs nothing, and only then take the stronger tools.

> [!IMPORTANT]
> A transition lets React pause heavy work. It does not make that work smaller.

### 1. Measure first: three instruments

**In plain English:** before you make anything faster, find out what is slow, for whom, and why. On Friday, the quick repair without a profile cost 20 ms more.

**The everyday analogy:** a doctor checks you before giving medicine. Field data (numbers from real users) is like temperature readings from thousands of patients at home. The Profiler is like a scan in the clinic: it shows which part has the problem. But your laptop is not a typical patient. It is much stronger than budget phones. So numbers from your laptop always look better than real life.

Karan's rule is: **profile, fix one thing, profile again.**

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

Install the React Developer Tools browser extension. Open the **Profiler** tab. Press record, type a few characters in chat, and press stop. You get:

- **The commit bar chart** at the top. A **commit** is one moment when React applies changes to the DOM. Each bar is one commit. A taller, yellower bar means a slower one.
- **The flamegraph** (a chart of components) for one commit. Each bar is a component. The width shows how long it and its children took to render. Grey bars did not render in this commit. You want most of the tree to be grey.
- **The ranked chart.** It shows the same components, sorted by their *own* render time. This is the list of the slowest ones.
- **"Why did this render?"** In the Profiler settings, turn on *Record why each component rendered while profiling*. Then hover over a component. It tells you, for example: "Props changed: `onReport`", "Hook 2 changed", or "The parent component rendered".
- **Highlight updates.** In the general settings, turn on *Highlight updates when components render*. A box then flashes around everything that renders. Type in chat and watch the whole message list flash. This picture alone usually ends the discussion.

This is roughly what Karan's profile showed for one key press (illustrative numbers):

```text
Commit 14 of 212 - 642 ms
cause: LiveChat state (draft) changed

LiveChat      ##############################  642 ms
|- MessageRow | 0.12 ms  \
|- MessageRow | 0.12 ms   |  x 5,000
|- ...                   /   "The parent component rendered"
`- textarea     0.02 ms
```

> **Watch out!** The Profiler runs on a **development** build (or a special profiling build). It is slower than production. Strict Mode also renders twice in development. So compare numbers *with each other*, before and after a fix. Do not treat them as exact. Data from real users tells you the real numbers.

#### Instrument 2: Chrome's Performance panel with React Performance Tracks

The Profiler shows what React sees. The **Performance** panel in Chrome DevTools shows what the *browser* sees:

- the main thread;
- long tasks (anything over 50 ms gets a red corner);
- layout (working out positions) and paint (drawing);
- garbage collection (freeing unused memory).

Two settings make your laptop act like Geeta's phone: **CPU throttling** (4× or 6× slower) and **network throttling**.

Since **React 19.2**, React adds its own **Performance Tracks** (extra rows) to this timeline in development builds:

- **Scheduler ⚛** shows what React is working on at each priority. "Blocking" work answers user input. "Transition" work can wait. It also shows when React gives control back to the browser.
- **Components ⚛** shows the components React is rendering and the effects it is running. They are lined up with the browser's own timeline.

So one screen can tell you: "this 640 ms long task is React rendering `LiveChat` at blocking priority, started by a key press". (Check react.dev for which builds show the tracks in your version.)

#### Instrument 3: Web Vitals and field data

Lab tools find **causes**. Field data tells you if **real users** have a problem. Google's Core Web Vitals are three speed measures. They are measured at the **75th percentile** of page visits (75 visits in 100 are this good or better):

| Metric | Measures | Good | Poor |
|---|---|---|---|
| **LCP**, Largest Contentful Paint | When the main content appears | 2.5 s or less | over 4 s |
| **INP**, Interaction to Next Paint | How fast the page responds to taps, clicks and keys, across the whole visit | 200 ms or less | over 500 ms |
| **CLS**, Cumulative Layout Shift | How much things jump around | 0.1 or less | over 0.25 |

INP replaced First Input Delay as a Core Web Vital in March 2024. INP is the measure that caught the Mega Drop problem. The delay of one interaction has three parts:

```mermaid
flowchart LR
  T["Raju presses a key"] --> D["Input delay<br/>main thread busy with other work"]
  D --> P["Processing<br/>event handlers plus React render"]
  P --> R["Presentation delay<br/>style, layout, paint"]
  R --> N["Next frame on screen"]
```

During the Mega Drop, all three parts were bad:

- input delay: the key press waited behind renders of new messages;
- processing: each key press rendered 5,000 rows;
- presentation: 5,000 DOM nodes made layout slow.

You collect field data with Google's `web-vitals` library and send it to your own server address. The production code does this, and [Chapter 16](#react-azure-deploy) sends it on to Application Insights. Public sites also appear in the Chrome UX Report (CrUX).

**A real-life worked example: Raju's key press, split into three parts (illustrative).** On a mid-range phone, the 690 ms p75 is roughly this:

| Part | Time | Cause |
|---|---|---|
| Input delay | 180 ms | Waiting behind a 600 ms message-batch render already running |
| Processing | 450 ms | `LiveChat` re-rendering 5,000 rows for one character |
| Presentation | 60 ms | Layout and paint over 5,000 DOM nodes |

Each fix in this chapter targets one row. Batching shortens the first. Moving state down removes the second. Virtualisation makes the third smaller.

> **Boundary check:** INP reports roughly the **worst** interaction of a visit. On very busy pages, it ignores some extreme ones. So one slow tap can decide the score for the whole visit. For example, Geeta taps 40 times. 39 taps are quick, and one takes 2.3 seconds. Her score is about 2.3 seconds. And field data says *that* users have a problem, never *why*. You still need a lab profile to find the cause.

**Edge cases and exceptions:**

- **A slowed laptop is not a phone.** 4× CPU throttling does not copy a budget phone's memory, its slowing when hot, or its graphics chip. Keep one real budget Android phone and test the main tasks on it.
- **Averages hide the pain.** A p50 INP of 90 ms can exist together with a p75 of 690 ms. Split field data by device type and page. If you do not, Geeta's problem is hidden inside the average.
- **The Profiler cannot see work outside React**, such as a long task from a third-party script. If the flamegraph looks fine but the page is slow, use the Performance panel.

> **Try this yourself:** Open any React app you work on. Turn on *Highlight updates* and type into a search box. If the whole page flashes, you have found your first fix.

### 2. Why a component re-renders: exactly three reasons

**In plain English:** React runs a component again only when something tells it to. Only three things can do that.

Many people misunderstand this fact about React. A component re-renders for one of **three** reasons:

1. **Its own state changed.** Code called a `useState` or `useReducer` setter with a new value. This includes state inside custom hooks it calls. It also includes outside stores it listens to with `useSyncExternalStore`.
2. **Its parent re-rendered.** By default, when a component renders, React also renders **all** of its children, and their children.
3. **A context it reads changed.** A context is data shared with many components. Every component that calls `use(SomeContext)` or `useContext(SomeContext)` re-renders when the value changes (see [Chapter 7](#react-context-state)).

**"Its props changed" is *not* on the list.** Props only change *because* the parent rendered. And when the parent renders, the child renders **even if its props are the same**. It is skipped only if something (like `memo` or the compiler) tells React to skip it.

```mermaid
flowchart TB
  S["Own state changed"] --> R["Component function runs<br/>this is the render"]
  P["Parent rendered"] --> R
  C["Context value changed"] --> R
  R --> K["Children render too<br/>unless skipped"]
  R --> D["React diffs new output<br/>against the old"]
  D --> M["Commit: touch only the<br/>DOM nodes that changed"]
```

> **Aha!** **Render is not the same as DOM update.** Rendering means React calls your function and compares the result. The commit changes only the DOM nodes that are really different. Rendering one component usually takes microseconds. It hurts when:
>
> - you render **thousands** of components;
> - you do **slow work** during render;
> - the **phone is slow**.
>
> The Mega Drop had all three.

**The everyday analogy:** a restaurant manager shouts "table 4 wants water!". Then *every* waiter goes to each of their tables to check the orders. Most find no change, but they all walked. `memo` is a waiter who reads the order note first: "same as last time, so I stay here." But only the waiters under that manager walk. A re-render goes **down** the tree from the place where state changed. It never goes up or sideways.

**A real-life worked example: the viewer count update.** The Drop page header shows "1.1M watching". The number is in `DropPage` state and changes every 2 seconds. Each change does this:

1. `DropPage` re-renders (reason 1).
2. `VideoStage`, `ProductGrid` and `LiveChat` re-render with all their children (reason 2).

None of them shows the count. Instead, move the counter into a small `ViewerBadge` that gets the number itself. Then each change re-renders one component.

> **Boundary check:** "re-render" means "your function runs again". It does not mean "the DOM changed". A component can re-render 50 times a second and give the same output. That costs CPU, but changes nothing in the DOM. Count the renders **and** time them before you call it a problem.

**Edge cases and exceptions:**

- **Setting state to the same value** usually stops early. But React may still call the component once before it knows. Do not expect "no render" for the same value. Expect "no commit".
- **Outside stores** (`useSyncExternalStore`, Zustand, Redux) count as reason 1, but only if the selected value changes. A selector (the function that picks data) that returns a new object every time re-renders on every store change.

> **Mini-challenge:** `DropPage` has `const [likes, setLikes] = useState(0)` and renders `<ProductGrid />` with **no props**. When `likes` changes, does `ProductGrid` re-render?

<details><summary>Answer</summary>

Yes. It has no props, but its parent rendered, and that is reason 2. React cannot know that `ProductGrid` does not care about `likes`.

You have to do one of these. Skip it with `memo`, or let the compiler cache the element. Or change the structure so `ProductGrid` is not a child of the component that owns `likes` (section 5).

</details>

### 3. What `memo`, `useMemo` and `useCallback` really do

**In plain English:** these three tools let React use the last result again, if nothing important has changed.

**The everyday analogy:** a box of leftover food with a label. If the label lists the same ingredients as today, you heat the food and do not cook. But you must read the label every time, and the boxes fill the fridge. And React is stricter than you are. It does not ask "the same ingredients?". It asks "the very same object?". So props that look the same can still fail the check.

All three are **caches** (stored results). They use a little memory and one comparison to skip work.

| API | Caches | Compares | Skips |
|---|---|---|---|
| `memo(Component)` | The component's last rendered output | Each prop with `Object.is` (shallow) | Re-rendering when the **parent** rendered and no prop changed |
| `useMemo(fn, deps)` | The **result** of a calculation | Each dependency with `Object.is` | Re-running the calculation |
| `useCallback(fn, deps)` | The **function itself** (its identity) | Each dependency with `Object.is` | Creating a "new" function, so children and effects see the same one |

`useCallback(fn, deps)` is the same as `useMemo(() => fn, deps)`. It does not make the function faster. It gives you **the same object** as last time.

`memo` does **not** stop re-renders caused by the component's own state or by a context it reads. It only filters reason 2.

#### Why `memo` so often silently fails

`memo` compares props with `Object.is`. For numbers and text, that means "same value". For objects, arrays and functions, it means **"the very same object in memory"**. A new object with the same content counts as *different*.

```tsx
// Rohan's hotfix: memo on the row...
const MessageRow = memo(function MessageRow({ message, onReport }: MessageRowProps) {
  /* ... */
});

// ...defeated by the parent, which creates a new function for every row on every render
{messages.map((m) => (
  <MessageRow key={m.id} message={m} onReport={() => reportMessage(m.id)} />
))}
```

This is the check `memo` runs for each of the 5,000 rows. It also shows where Rohan's inline arrow (a function written inside the JSX) failed it:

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

With `memo`, **one changing prop is enough to lose the whole benefit**. These are the common causes:

**A real-life worked example: why Rohan's fix added 20 ms.** For each of 5,000 rows, `memo` compared two props. `message` was the same. `onReport` was a new arrow every time. So every check failed, and every row rendered anyway. One comparison takes a few microseconds on a mid-range phone (illustrative). Together, that is the extra 20 ms.

| Chain-breaker (a prop that defeats `memo`) | Example | Fix |
|---|---|---|
| Inline function | `onReport={() => report(id)}` | Pass a stable (unchanging) function and let the child give the id. Or use `useCallback`, or the compiler. |
| Inline object or array | `style={{ color }}`, `filters={[a, b]}` | Move constants outside the component. Or use `useMemo`, or the compiler. |
| `children` | `<MemoCard><Price /></MemoCard>` | `children` is a prop, and `<Price />` is a new element object every render |
| Derived arrays | `items={products.filter(...)}` | `useMemo` the filtered array, or compute inside the child |

#### When these hooks genuinely help

1. **You pass values to a slow child wrapped in `memo`.** Stable props are what make `memo` work.
2. **The value is an effect dependency.** An object or function that is new on every render makes the effect run again every time. That caused the chat reconnect bug in [Chapter 5](#react-effects).
3. **The value goes into a context.** `value={{ user, logout }}` is a new object on each render, so every reader re-renders. Memoise it ([Chapter 7](#react-context-state)).
4. **The calculation is really slow.** react.dev suggests you time it (`console.time`). Consider `useMemo` when it takes about a millisecond or more on your machine. It takes far longer on Geeta's phone.

#### When they're pure overhead

In these cases they only add cost:

- The component is cheap to render (most are).
- A prop changes on almost every render anyway (a live counter), so the check always fails.
- You memoise simple values like numbers (`useMemo(() => a + b, [a, b])`).
- The dependency list changes on every render. The cache is never used, but you still pay for it.

> **Watch out!** Every `useMemo` and `useCallback` has a cost. It creates a dependency list, compares it on every render and keeps old values in memory. If you add them everywhere:
>
> - code is harder to read;
> - you get bugs from old values;
> - the app can even get *slower*.
>
> The 710 ms on that Friday proved it.

> **Boundary check:** these hooks help speed, but they promise nothing. react.dev says React may delete a cached value (for example during development edits). So your code must still be correct if the calculation runs again. Never use `useMemo` to make something happen exactly once.

**Edge cases and exceptions:**

- **A custom `arePropsEqual`** (your own compare function for `memo`) that ignores a function prop keeps an old function. The row then reports the wrong message. If you write one, compare every prop the component uses.
- **Strict Mode runs the `useMemo` calculation twice in development.** This finds impure code (code that changes things outside itself). A calculation that logs, changes data or fetches will do it twice. The bug is in your code, not in the tool.
- **`memo` does not help a component that reads a fast-changing context.** Split the context, or move the read lower. See [Ch 7 · Memoising the value, and what the React Compiler changes](#react-context-state/h-5-memoising-the-value-and-what-the-react-compiler-changes).

### 4. The React Compiler 1.0: memoisation you don't write

**React Compiler 1.0** has been stable since **7 October 2025**. It is a plugin that runs when you build the app. It reads your components and hooks and works out which values depend on which props and state. Then it adds memoisation **automatically**.

**In plain English:** the compiler adds the caching for you when you build the app. You stop writing `useMemo` and `useCallback` by hand.

**The everyday analogy:** think of a very careful colleague who reads every component. They add exactly the right `useMemo`, `useCallback` and `memo`-like caching, with correct dependency lists, and never get bored. But this colleague never asks questions. If they do not fully understand some code, they leave it alone and say nothing.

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

It becomes roughly this (illustrative pseudo-code; the real output is different and uses an internal cache hook):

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

The compiler does three things that are hard to do with hooks by hand:

- **Fine-grained caching.** It caches single values and small parts of JSX, not only whole components.
- **Conditional memoisation.** It can memoise after an early `return`. Hooks cannot, because hooks must always be called.
- **Element reuse.** Sometimes a parent re-renders but a child's inputs have not changed. Then the compiler gives React **the same element object** as last time, and React skips that child. It works like `memo` everywhere, without writing `memo`.

#### The Rules of React it relies on

The compiler can cache safely only if your code follows the **Rules of React**:

- Components and hooks are **pure** during render: same inputs, same output, and no changes to outside things.
- **Props, state and hook return values are immutable** (you never change them). You create new values instead.
- You do not change values after you pass them to JSX.
- You do not read or write `ref.current` during render (only in effects and event handlers).
- You call hooks at the top level, and only from components and other hooks.

When a component breaks a rule, the compiler **skips that component** (this is called bailing out). It does not produce wrong code. Your app still works, but that component is not made faster.

#### The lint preset tells you where it bails out

`eslint-plugin-react-hooks` **v6** includes the compiler's rules in its `recommended` preset (flat config: `reactHooks.configs.flat.recommended`). A lint preset is a ready set of code checks. You no longer need the separate `eslint-plugin-react-compiler`.

"If the compiler skips my component, does it tell me?" asks Rohan.

"No," says Karan. "But this preset does."

The rules find problems such as changing props, reading refs during render and calling `setState` during render. For example, a component sorts the product list that it got from its parent, and changes a list that isn't its own. Turn the preset on **before** the compiler. Fix what it finds, then turn on the compiler.

#### The escape hatch and incremental adoption

- **`"use no memo"`** at the top of a component or hook tells the compiler to skip it. Use it for a short time when a compiled component behaves badly. Often the cause is a hidden broken rule, or a library that returns objects it later changes. Leave a comment saying why.
- **Step-by-step adoption.** The compiler has options to compile only some code. For example, in annotation mode it compiles only functions marked `"use memo"`. You can also apply it to chosen folders. Add it one feature at a time and compare profiles. [Chapter 17](#react-architecture) shows how to adopt it safely across seven teams. (For option names, check the React Compiler docs for your version.)
- **Existing `useMemo` and `useCallback`.** For new code, trust the compiler. Keep the old ones unless you test carefully, because removing one can change what gets compiled. Writing them by hand is still useful when you need exact control, for example to keep an effect dependency stable.

#### What the compiler does NOT fix

> **Watch out!** The compiler removes work that is *not needed*. It cannot remove work that is *needed*. It also cannot fix a bad design.

- **5,000 rows in the DOM.** Even if every row is cached, 5,000 DOM nodes still use memory and layout time. You need virtualisation.
- **Slow algorithms.** An O(n²) filter (time grows with the square of the list size) is still O(n²) when it does run. For example, twice as many products take four times as long.
- **Very large bundles and network waterfalls** (requests that wait for each other). These are not about re-renders.
- **A context that changes 20 times a second** still re-renders every component that reads it.
- **Code that breaks the Rules of React.** The compiler skips it, so it stays slow.

**A real-life worked example: the old `LiveChat`, compiled (roughly; the compiler playground shows the real output).** Turn on the compiler and change nothing else.

- **A key press** still re-renders `LiveChat`. But the list of 5,000 rows depends only on `messages`. So the compiler returns the cached list, and every row is skipped.
- **A new batch of messages** is different. `messages` really changed, so the whole `map` runs again. Each row gets a new inline arrow, and all 5,000 rows render again.

"So we still need the other fixes?" asks Meera.

"Yes," says Karan. "The compiler skips work when nothing has changed. When 60 messages arrive, something really has."

That is why the team still added the stable `reportMessage` and virtualisation.

> **Boundary check:** the compiler works at build time, and only on your code. It does not change libraries in `node_modules`. It cannot make a hook stable if that hook returns a new object on every render. When it skips code, it says nothing unless the lint preset is on.

**Edge cases and exceptions:**

- **Changing data during render** (`items.sort()` on a prop) breaks the immutability rule. The lint flags it. The fix is `items.toSorted()`.
- **Code that worked by luck** can behave differently after compiling. For example, an effect may have run again only because a function was new on every render. In that case, use `"use no memo"` for a short time and open a ticket.

### 5. Zero-cost fixes: move state down, lift content up

**In plain English:** put fast-changing state next to the few components that use it. Then the rest of the page does not re-render because of it.

**The everyday analogy:** a noisy printer in the middle of an open office disturbs 50 people. Move it into a small room next to the one team that prints, and the office is quiet. It is the same printer and the same work, with no new equipment.

Before you memoise anything, **change the structure**. These two fixes cost nothing while the app runs. They work with or without the compiler.

#### Move state down (colocation)

State should live in the **lowest** component that needs it. Only the text box needed the chat `draft`, but it lived in `LiveChat`. So every key press re-rendered `LiveChat` and all its 5,000 children.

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

After the move, a key press re-renders exactly **one** small component. In Karan's second profile, 642 ms became about 1 ms. No `memo`, no hooks, no compiler.

#### Lift content up (pass children through)

Sometimes the state must live high up, but most of the tree does not care about it. Example: the Drop page makes its header smaller after you scroll 120 px.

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

> **Aha!** `CompactOnScroll` receives `children` from `DropPage`. When `CompactOnScroll` re-renders, `DropPage` does not. So `children` is the *same object* as before, and React skips those elements. The compiler does the same trick automatically. So the "children as props" pattern from [Chapter 2](#react-components) also helps speed.

**A real-life worked example:** the header becomes compact when Geeta scrolls past 120 px, perhaps a dozen times in one visit.

- Before: each change re-rendered the video stage, 480 product cards and the chat.
- After: each change re-renders one `div`.

Nothing was memoised. React was simply not asked to do the work.

> **Boundary check:** you can move state down only if nothing higher needs it. Suppose the chat list must show "Raju is typing…" using the draft. Then both parts share the draft, and it must stay high. In that case, use memoised children or the compiler.

**Edge cases and exceptions:**

- **Render props (a child given as a function) break the children trick.** `<CompactOnScroll>{(compact) => <Heavy compact={compact} />}</CompactOnScroll>` calls the function on every render. So `Heavy` re-renders each time.
- **When `DropPage` itself re-renders** (a new `dropId`), it creates new child elements. So everything renders once, which is correct. The trick avoids work for frequent updates, not for rare ones.

See also [Ch 3 · Where state lives: colocate, lift, one source of truth](#react-state/h-9-where-state-lives-colocate-lift-one-source-of-truth).

### The event loop: why the screen freezes during a calculation

The **main thread** is the single worker that runs your JavaScript, handles taps and lets the browser draw. The **event loop** is the queue system that gives it one task at a time. The browser can't draw in the middle of a running task.

So this code never shows its message on PulseBoard:

```js
status.textContent = 'Working...';
buildReport();            // takes 2 seconds
status.textContent = 'Done';
```

The page's content changes at once, but the next paint must wait. By then, the text already says "Done". Waiting on a promise that is already resolved does not help, because that continuation runs before the browser draws.

You have three fixes. Split the work into small chunks and give the thread back between them, for example with `setTimeout`. Move heavy calculation to a Web Worker, which has its own thread. Or ask whether the server can send the result ready-made.

```js
async function inChunks(items, handle) {
  for (let i = 0; i < items.length; i += 500) {
    items.slice(i, i + 500).forEach(handle);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}
```

Chunking adds a little total time, and the data may change between chunks. To check it, record a trace in the browser's Performance panel. One long block should become many short tasks, with paints and clicks between them.

### 6. Concurrent rendering: urgent work and work that can wait

**In plain English:** React can do a large render that is not urgent in small pieces. Between pieces it answers taps and key presses. It can also throw away work that is no longer needed.

Even after the fixes above, Geeta's filter tap had to render 480 product cards. That is real work. The question is: **can the phone still respond while it does this work?**

#### The kitchen analogy

Picture a chef with an order rail.

- **Old React (synchronous rendering).** The chef starts to prepare 480 plates and cannot stop. A customer asking for a glass of water must wait until every plate is done. That is the 1.9-second freeze.
- **Concurrent React.** The chef prepares the plates in small groups. Between groups, he looks at the counter. A water request (a key press or a tap) is served first. If the big order *changes* halfway ("make it size 7 *and* under ₹5,000"), he throws away the half-done group. He starts the new order and does not finish plates that nobody wants.

The chef can only look up **between** plates. If one plate takes ten minutes, nobody gets water. The same limit applies to one very large function (see Watch out below).

#### How Fiber makes this possible

You met Fiber (React's internal engine) in [Chapter 1](#react-how-it-works). Each component is one **unit of work**. Rendering has two phases:

- In the **render phase**, React calls components and compares results. It can **pause, continue or throw away** this work, because nothing on the screen changes yet.
- In the **commit phase**, React changes the DOM. This is quick and is **never interrupted**, so you never see half a screen.

Every update gets a **priority**. React calls these **lanes** internally. From most urgent to least:

1. clicks and key presses;
2. continuous input, like scrolling;
3. normal updates;
4. **transitions**;
5. idle work.

Lanes are internal and can change between versions. You control priority through the public APIs below.

While React renders a transition, it works for a few milliseconds. Then it **yields** (gives control back) to the browser, so input and drawing can happen. Then it continues. If an urgent update arrives, React renders that first. If the transition's inputs changed, React starts it again with the newest state.

```mermaid
sequenceDiagram
  participant S as Geeta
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

> **Aha!** Transitions do not make rendering **faster**. They make it possible to **interrupt** it. React still renders the same 480 cards. But the phone responds to taps in between, and old renders are thrown away.

**A real-life worked example: Geeta's two taps, with timings (illustrative, budget phone).**

| Time | Before | With a transition |
|---|---|---|
| 0 ms | Taps Size 7; waits behind a chat render | Chip highlights in about 3 ms |
| 400 ms | The 1.9 s grid render starts; her next tap queues | Taps Under ₹5,000; chip highlights; half-done grid thrown away |
| 2,300 ms | First grid appears: her "nothing for 2.3 seconds" | Final grid with both filters; the phone answered every tap |
| about 4,200 ms | Second grid, after "Page unresponsive" | Done long ago |

> **Boundary check:** only updates to React state can be transitions. An update from an outside store read with `useSyncExternalStore` always renders at once. So putting a Zustand store call inside `startTransition` does not make the grid interruptible. Keep the heavy input in React state, or delay the value with `useDeferredValue`.

#### `useTransition`: "this update can wait"

```tsx
const [isPending, startTransition] = useTransition();

function selectCategory(next: Category) {
  startTransition(() => {
    setCategory(next); // React renders this at transition priority
  });
}
```

- State updates **inside** `startTransition` are marked as not urgent. All other updates stay urgent.
- `isPending` is `true` while React renders the transition in the background. You can fade the old grid or show a small spinner.
- The function you pass runs **immediately**. It is not like `setTimeout`. React only labels the updates inside it.
- In React 19, the function can be **async**. This is what makes Actions work (see [Chapter 10](#react-forms)). But updates *after* an `await` may need their own `startTransition` to count as a transition. Check react.dev for current behaviour.
- A transition also stops React from replacing visible content with a Suspense fallback (a loading placeholder). It keeps the old screen until the new one is ready.
- You may need it outside a component, or not need `isPending`. Then import the separate `startTransition` from `react`.

> **Watch out!** You **cannot** put a controlled text input's own state update inside a transition. The input must update at once. Otherwise letters appear late and in the wrong order. When typing filters a long list, use `useDeferredValue`.

#### `useDeferredValue`: "show the old result while you work on the new one"

```tsx
const [query, setQuery] = useState("");
const deferredQuery = useDeferredValue(query); // lags behind query when React is busy
const isStale = query !== deferredQuery;
```

This happens when Raju types "j" after "air":

1. **Urgent render.** `query` is "airj", but `deferredQuery` is still "air". The input shows "airj" at once. The slow grid receives "air", the same as before. If the grid is memoised (or compiled), React skips it.
2. **Background render.** React renders again at low priority with `deferredQuery` = "airj". If Raju types another letter first, React drops this render and starts again with the newest value.

Key facts:

- **It is not a debounce** (waiting a fixed time after the last key). There is no fixed delay. On a fast laptop, the background render finishes almost at once. On Geeta's phone, it is only as late as it needs to be.
- **The slow child must be memoised or compiled.** If not, step 1 re-renders it with the old value anyway, and you gain nothing.
- **It does not reduce network requests.** If each query calls the API, you still need a debounce or a query cache ([Chapter 8](#react-server-state)).
- **Initial value (React 19).** `useDeferredValue(value, initialValue)` uses the cheap `initialValue` on the first render. Then it renders the real value in the background. This helps when a page opens with a query from the URL and you want to show a placeholder first.

| Tool | Delays | Interruptible | Fixed wait | Use for |
|---|---|---|---|---|
| `useTransition` | A state **update** you control | Yes | No | Tab switches, filter chips, sort changes, navigation |
| `useDeferredValue` | A **value** you receive, often from an input | Yes | No | Typing that drives a heavy render |
| Debounce | Calling a function | No | Yes, for example 300 ms | Network requests, analytics |
| Throttle | Calling a function | No | Yes, at most once per interval | Scroll and resize handlers |

> **Watch out!** Transitions can only pause **between** components. Sometimes one function during render takes 800 ms (reading a very large JSON, or sorting 300,000 rows). React cannot interrupt it. Split the work, cache it, or move it to a Web Worker (section 10).

**Edge cases and exceptions:**

- **`isPending` can flicker** on fast devices: the grid fades and returns in 30 ms. Delay the visual effect (a CSS transition delay of about 150 ms), so only slow transitions show it.
- **A Suspense boundary inside a transition** keeps the old content and does not show its fallback. This is good for tabs. It confuses users who expect a loading placeholder. Choose on purpose.
- **Several quick transitions** are grouped. `isPending` stays true until the last one finishes, and only the newest state renders.

> **Mini-challenge:** Search in `DropShop` uses `useDeferredValue`. Rohan proposes a 300 ms debounce instead: "fewer renders, simpler code". On Geeta's phone and on Karan's laptop, what does each approach feel like?

<details><summary>Answer</summary>

A debounce adds a fixed 300 ms everywhere. The laptop feels slow for no reason. On the phone, after the 300 ms, the grid render still blocks typing, because it cannot be interrupted.

`useDeferredValue` updates almost at once on the laptop. On the phone, it is only as late as needed, and key presses stay urgent. Use a debounce for the **network** call, if search calls the API.

</details>

> 🔗 **Deep dive:** the Fiber and lanes background is in [Ch 1 · Concurrent rendering and the 300 ms freeze](#react-how-it-works/h-10-concurrent-rendering-and-the-300-ms-freeze).

### 7. Virtualisation: render only what's on screen

Raju's phone shows about 12 chat messages at a time. The app rendered 5,000. **Virtualisation** (also called **windowing**) renders only the rows on screen or near it. A tall empty space keeps the scrollbar the right size for 5,000 rows.

**In plain English:** a long list only needs real rows where someone can see them. The rest can be empty space of the right height.

**The everyday analogy:** think of a train window. The track is many kilometres long, but you see only a few metres. The track you passed is still there, though. In a virtual list, rows that scroll away are destroyed, with any state inside them.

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

**TanStack Virtual v3** is a **headless** virtualiser: it does the calculations, and you write the HTML. You give it:

- `count`: how many items exist;
- `getScrollElement`: the scrolling container;
- `estimateSize`: a guess for each row's height;
- optionally `overscan` (extra rows above and below, so fast scrolling does not show empty space) and `getItemKey` (stable keys).

It gives back the **virtual items** to render. Each one has an `index`, a `key` and a `start` position in pixels. It also gives the **total size** for the empty space.

**Changing heights.** Chat messages are one to four lines tall, so one fixed size is wrong. Add `virtualizer.measureElement` as a ref on each row (with a `data-index` attribute). TanStack Virtual then measures the real heights with a `ResizeObserver` and corrects its guesses as you scroll.

**Chat is a reverse list** (new items appear at the bottom). This adds rules:

- **Stay at the bottom** if the viewer is already at the bottom, so new messages come into view.
- **Do not move the viewer** who scrolled up to read. Pause the feed and show a "312 new messages" button (live-streaming sites do exactly this).
- **Group incoming messages.** Sixty messages a second means sixty renders a second. Collect them and add them every 100 ms. That is ten small renders a second, and nobody can read faster than that.
- **Limit the list.** Keep the last 5,000 messages and remove older ones. Do this only while the viewer is at the bottom, so the text they are reading never moves.

These four rules give the chat list two states:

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

> **Watch out!** Virtualisation has costs:
>
> - Browser search (Ctrl+F) cannot find rows that are not rendered.
> - Screen readers (tools that read the page aloud) see only the rendered rows.
> - Restoring the scroll position needs care.
>
> For lists that are long but not very large, first try the CSS property `content-visibility: auto` (with `contain-intrinsic-size`). The browser then skips layout and paint for parts that are off screen. React still renders every component. Check that your users' browsers support it.

**A real-life worked example: the number of DOM nodes.** Raju's phone shows about 12 messages. With `overscan: 8`, the virtualiser creates about 30 rows.

- Before: 5,000 rows of roughly 5 DOM nodes each, about 25,000 nodes.
- After: about 150 nodes.

A new batch of messages re-renders 30 components, not 5,000, however long the list is.

> **Boundary check:** with virtualisation, the cost depends on the screen size, not the list length. For example, 500 messages and 5,000 messages both cost about 30 rows. It does nothing for the **data**. The 5,000 messages are still in memory, and filtering or sorting still uses all of them. So limit the list too, as the feed does.

**Edge cases and exceptions:**

- **A row loses its local state** when it scrolls out of view. A half-open "report" menu disappears. Keep such state above the list, stored by message id.
- **Images that load late change row heights** after measuring, so the list jumps. Give images fixed sizes, or let `measureElement` measure again when they load.
- **Browser scroll anchoring** (the browser keeping your place) can conflict with a reverse list's own scroll code. If rows jump when messages arrive, check the CSS `overflow-anchor` property on the scrolling box.

### 8. Code splitting: `lazy`, Suspense and preloading

The Drop page sent too much code in its first JavaScript download. It included the checkout steps, the ChartKit charts for creator stats and an emoji picker. Most viewers never open these. On weak mobile data, every extra kilobyte delays the first useful screen.

**In plain English:** do not make every visitor download code for features they may never open. Get it when they need it, or just before.

**The everyday analogy:** a restaurant does not bring the desserts to your table when you sit down. It brings them when you ask. A good waiter starts walking to the kitchen when you look at the dessert menu (this is preloading).

```tsx
const CheckoutPage = lazy(() => import("./features/checkout/CheckoutPage"));

<Suspense fallback={<PageSkeleton />}>
  <CheckoutPage />
</Suspense>
```

- `lazy` takes a function that returns a dynamic `import()` (a load on demand). The bundler (Rolldown in Vite 8, Turbopack in Next.js 16) puts that module and what it needs in a **separate chunk** (file).
- The first time React renders the lazy component, it starts the download and **suspends** (waits). The nearest `<Suspense>` boundary shows its fallback until the chunk arrives.
- `lazy` expects a module with a **default** export. We use named exports, so convert them: `import("./X").then((m) => ({ default: m.X }))`.
- Declare lazy components at the **top level of the file**, never inside a component. Inside, you create a new component type on every render and lose its state.

**Preloading** removes the wait. The import function returns a promise, and modules are cached. So you can start the download **before** the click: on hover, on focus, on `pointerdown` (finger or mouse pressed), or when the browser is free. When Raju lifts his finger from "Buy now", the checkout chunk is usually already there.

First split by **route** (page address); [Chapter 9](#react-routing) covers this. Then split **large widgets that are rarely used**: charts, text editors, emoji pickers, video editors.

"Then let's split everything," says Rohan. "Each button gets its own file."

"And Geeta's phone asks for each file over the network," says Karan. "One request for one button?"

So do not split very small components.

> **Legacy vs modern:** `React.lazy` has existed since React 16.6. The new thing is that you need it much less in Next.js. Server Components ([Chapter 12](#react-server-components)) send **zero** JavaScript to the browser for server-only parts. That is the biggest gain of all.

**A real-life worked example (illustrative sizes).** We move checkout, ChartKit and the emoji picker out of the Drop page's first download. The download goes from about 290 kB to about 170 kB compressed. That is the budget number later in this chapter. On Geeta's weak data, the video image appears almost a second sooner. Raju's "Buy now" still feels instant, because the checkout chunk starts to download on `pointerdown`, about 100 ms before the click.

> **Boundary check:** splitting turns one big download into several small ones. Each chunk is a request. A lazy component inside another lazy component makes the requests wait for each other. Split at routes and large widgets, not everywhere.

**Edge cases and exceptions:**

- **`React.lazy` remembers a failed load.** After its import fails, that lazy component keeps giving the same error. The production `lazyWithPreload` lets `preload()` try again, but full recovery usually needs a page reload (the error screen in [Ch 9's](#react-routing) code offers one).
- **A lazy component that waits during navigation** replaces the current page with the nearest fallback. This does not happen if the navigation runs in a transition. Many routers do that for you, but check yours.

### App start-up: do less before the first screen

Everything your app does before the first useful screen delays that screen. Start-up code often collects extra work: analytics, chat, maps, error tools and settings from a server. Each looks small, but they can run one after another on the main thread.

Sort each task by one question: can the user see and use the first screen without it?

- **Needed now:** for example, sign-in state and the code for the current page.
- **Soon after:** error reporting may be needed early, but analytics can often wait until after the first paint.
- **On first use:** load the chart or chat library when someone opens it.

Don't make the screen wait for remote settings. Start with safe defaults or the last saved values, then update in the background.

In PulseBoard, the support chat can load on the first click:

```js
async function openChat() {
  const { startChat } = await import('./chat');
  startChat();
}
```

Deferring has a cost: the first click on chat is slower, and events before analytics starts can be lost. Queue them if they matter. Starting everything right after the first paint can also freeze the first taps, so spread the work out.

Measure the time until the main content is usable, on a slow phone and network. Compare before and after, and look at the slow end, not only the average. Add a budget so a new library can't quietly undo the gain.

### 9. `<Activity>`: hide without forgetting

**In plain English:** `<Activity>` hides part of the screen but keeps its state. It stops its effects until the part is shown again.

**The everyday analogy:** during Act 2, a theatre does not destroy the Act 1 stage set. It moves the set to the side and turns off its lights. It is ready to use again, but nobody is acting on it. But the set still takes space, and hidden parts still use memory.

The Drop page has tabs: **Chat**, **Products** and **About**. Before React 19.2 you had two bad options:

- **Show it only when selected** (`{tab === "chat" && <LiveChat />}`). Changing tab **destroys** the tab's state. Raju loses his half-typed message and his scroll position.
- **Hide it with CSS** (`hidden` attribute or `display: none`). Everything stays alive, including **effects** (connections, timers). It also re-renders at full priority although nobody can see it.

**React 19.2** added `<Activity mode="visible">` and `<Activity mode="hidden">`:

| | Conditional render | CSS hidden | `<Activity mode="hidden">` |
|---|---|---|---|
| Keeps state | No | Yes | Yes |
| Keeps DOM | No | Yes | Yes, hidden with `display: none` |
| Effects while hidden | Unmounted | Keep running | **Cleaned up**, re-run when visible |
| Re-renders while hidden | No | Yes, full priority | Yes, at **low priority** |
| Good for | Rarely revisited screens | Tiny UI bits | Tabs, back-navigation, pre-rendering |

It has two uses:

1. **Keep state when the user changes tabs.** The hidden chat keeps its draft and messages. Its effects (like the message connection) are stopped while hidden and started again when visible.
2. **Prepare the next screen early** (pre-rendering). Render the Products tab hidden while the user watches the video. Its code, data and images start loading at low priority, and its effects do not run.

This shows use 1 over time, when Raju looks at the products and comes back:

```mermaid
sequenceDiagram
  participant K as Raju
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

> **Watch out!** Hidden means `display: none`, not "stopped". Some things in the DOM keep running. A `<video>` element keeps playing sound unless an effect cleanup pauses it (react.dev covers this). Hidden trees also use memory. Keep a few hidden screens, not fifty.

> **Boundary check:** while chat is hidden, its connection is closed, so messages sent then never reach this tab. When Raju returns, he sees the old list and then new messages, with a gap between them. For chat that is acceptable. For an order book it is not. If gaps matter, ask for the missed messages when you reconnect ("messages since id X").

**Edge cases and exceptions:**

- **Pre-rendered tabs do not run effects** until shown. So anything started in an effect waits, such as a "viewed" analytics event or a data fetch. If you want the data ready early, load it in a way that works with Suspense.
- **Focus inside a tab that gets hidden is lost.** Move focus to the tab button the user just selected.

### Animations with `<ViewTransition>`

A small movement can show what changed: a card grows into its detail page, or a new item fades in. React 19.3 made `<ViewTransition>` a stable part of React for this. It uses the browser's **View Transition API**, which takes a picture of the old screen and blends it into the new one.

**An everyday example:** when a shop assistant moves an item to another shelf in front of you, you know where it went. If it just vanishes and appears elsewhere, you have to search.

This is how it works:

1. You wrap the part that should move in `<ViewTransition>`.
2. You make the change inside a **transition** (a non-urgent update), for example `startTransition`. Updates from `<Suspense>` and `useDeferredValue` count too. A plain `setState` doesn't animate.
3. React asks the browser to start the view transition. Don't call the browser function yourself.
4. CSS decides how it looks. Without any CSS, you get a soft cross-fade.

This PulseStream list opens a drop, and the picture travels from the card to the detail view.

```tsx
import { useState, startTransition, ViewTransition } from "react";

export function Drops({ drops }: { drops: Drop[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const show = (id: string | null) => startTransition(() => setOpenId(id));

  const open = drops.find((d) => d.id === openId);
  if (open) {
    return (
      <ViewTransition name={`drop-${open.id}`}>
        <DropDetail drop={open} onClose={() => show(null)} />
      </ViewTransition>
    );
  }
  return drops.map((d) => (
    <ViewTransition key={d.id} name={`drop-${d.id}`}>
      <DropCard drop={d} onOpen={() => show(d.id)} />
    </ViewTransition>
  ));
}
```

The same `name` on the old and new element links them. Each name must be unique on the screen at one time, so build it from the id.

React doesn't switch animations off for people who asked for less movement. You do that in CSS with `@media (prefers-reduced-motion: reduce)`.

**Use it** for moves between views and for list changes a person should follow. **Don't use it** for feedback that must feel instant, such as typing, or for a live chat that changes every second.

**The mistake people make** is to put a `<div>` around `<ViewTransition>`. For enter and leave effects, it must come before any DOM element inside the changed part. It works only in the browser DOM, not in React Native.

### 10. Images, fonts, Web Workers, bundles and budgets

**In plain English:** most page weight is images, fonts and JavaScript. Most speed comes from sending less, in the right order. Also keep heavy calculations off the thread that answers taps.

**The everyday analogy:** packing for a flight. Your passport (the main image, called LCP image) goes in your pocket, not deep in a suitcase. A book for day four (images lower on the page) can go in the suitcase. And you do not carry a bag of bricks (unused libraries) because it weighs "only a few kilos".

#### Images

- The **LCP image** (usually the video image or main banner) gets `fetchPriority="high"` and is **never** lazy-loaded.
- Everything below the first screen gets `loading="lazy"` and `decoding="async"`.
- **Always** give `width` and `height` (or a CSS `aspect-ratio`). The browser then keeps the space free, and nothing jumps (CLS).
- Use modern formats (AVIF, WebP) at the right size with `srcSet` and `sizes`, from the CDN (servers close to users; see [networking and CDN](#sd-networking)).

#### Fonts

- Use `font-display: swap` (or `optional` if you prefer to skip the font on slow networks).
- Preload only the one most important font file. React 19's `preload(href, { as: "font", type: "font/woff2", crossOrigin: "" })` from `react-dom` does this from any component.
- Keep only the characters you need in the font file. Use fallback metric overrides (`size-adjust`), so the text moves less when the web font appears.

#### Web Workers

A **Web Worker** runs JavaScript on a **separate thread**. It cannot change the DOM. It can do heavy calculations without blocking taps.

During the Mega Drop, Priya's PulseBoard grouped 300,000 order events into sales totals per minute for the ChartKit chart, on every refresh. That was a 900 ms long task. With a worker, the main thread only sends a message and receives the result.

Use workers for **CPU-heavy, pure** work: adding up, reading data, searching, compressing, image processing. The cost is copying data between threads (the structured clone algorithm). For very large data, **transfer** `ArrayBuffer`s (hand over the memory) instead of copying.

**A real-life worked example (illustrative).** PulseBoard's 900 ms grouping task moved to a worker. The main thread now spends a few milliseconds sending the job and receiving about 60 totals. But copying 300,000 order objects into the worker is also main-thread work. So the team sends the same data as two typed arrays (times and amounts) and transfers them. The cost then became close to zero.

> **Boundary check:** a worker moves work, but does not remove it. On a cheap phone with few processor cores, a busy worker still competes for the CPU. And the main thread must still render whatever the worker produces.

**Edge cases and exceptions:**

- **Lazy-loading the LCP image by mistake.** This often happens in an image slider that sets `loading="lazy"` on every slide. Load the first slide at once.
- **A size check that fails at random in CI** (the automatic build checks) gets switched off. Measure compressed size from a build that gives the same result each time. Give each limit a little extra room.

#### Bundle analysis

Run your production build through a bundle visualiser. It draws a map of every module in every chunk. For Vite 8, the usual choice is `rollup-plugin-visualizer` (check its notes about Rolldown). For Next.js, check the docs for the tool that works with Turbopack. Look for:

- the same library twice;
- whole libraries imported for one function (all of lodash, or every icon);
- large date libraries;
- polyfills (code for old browsers) that modern browsers do not need.

#### A performance budget

A **budget** is a set of speed limits as numbers. The build fails if you break them. For example, the page has 165 kB, and somebody adds a date library of 20 kB. The build stops, and you talk about it before the release, not after it. These are PulseStream's (illustrative; choose your own from your field data):

| Budget | Limit | Enforced by |
|---|---|---|
| Drop page initial JavaScript | 170 kB compressed | `size-limit` in CI |
| INP, 75th percentile, Drop page | 200 ms | RUM alert |
| LCP, 75th percentile, mobile | 2.5 s | RUM alert and Lighthouse CI |
| CLS, 75th percentile | 0.1 | RUM alert |
| Long tasks during a scripted chat test | none over 100 ms at 4× throttling | Playwright trace check |

## Trade-offs and anti-patterns

Every speed technique has a cost. You pay it, or the next developer, or the phone.

### Each technique at a glance

"Eleven rows," says Rajesh. "Can't we simply do them all?"

"On Friday, we did all of rows three and four," says Karan. "That was the 710."

So read the column "When NOT to use" first.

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

1. **Changing code without a profile.** Rohan added `memo` everywhere, as many of us would, and INP got worse.
2. **Profiling a development build and trusting the exact numbers.** Compare before and after, then confirm with field data.
3. **`memo` with an inline function or object prop.** The cache is never used.
4. **Memoising cheap things.** `useMemo(() => price * qty, [price, qty])` costs more than it saves.
5. **Putting fast-changing state high in the tree.** Typing, scroll and hover state belong low.
6. **Putting a controlled input's own update in `startTransition`.** Letters are late and jump.
7. **`useDeferredValue` without a memoised or compiled child.** The urgent render still does the heavy work.
8. **Expecting transitions to fix one very large function.** React can only pause between components.
9. **Virtualising with `key={index}`.** Rows mix up their state when the list moves ([Chapter 1](#react-how-it-works)). Use stable ids.
10. **Declaring `lazy` inside a component.** It creates a new component type on every render.
11. **Lazy-loading the LCP image or a component on the first screen.** The most important thing then arrives last.
12. **Turning on the compiler without the lint preset.** It skips components that break rules and says nothing. Then you do not know why nothing got faster.

> **Legacy vs modern:** class components had `shouldComponentUpdate` and `PureComponent` (a class version of `memo`). The old `ReactDOM.render` root, removed in React 19, rendered everything in one go. None of the concurrent features in this chapter worked with it. `createRoot` turns them on. `react-window` and `react-virtualized` were the classic virtual list libraries. `react-window` is still fine for simple lists with fixed row sizes. TanStack Virtual handles changing sizes and headless rendering well.

### How other frameworks approach this

| Framework | Update model | What it means for performance |
|---|---|---|
| **React** | Re-run components, diff the output; compiler adds memoisation | Simple mental model; you manage *what* re-renders |
| **Angular** | Change detection, with `OnPush`, **signals** and `@defer` blocks (see the Angular track) | Signals give fine-grained updates; `@defer` is built-in lazy loading |
| **Vue** | Reactive proxies track which component reads which value | Only components that read changed data re-render, automatically |
| **Svelte 5 and Solid** | Signals/runes compiled to direct DOM updates | Components don't "re-render" at all; only the bound DOM node changes |

React chose to "re-render and compare", which keeps components as plain functions. Other tools update only the exact part that changed. The React Compiler is React's answer to this. You still write plain functions, and the build adds the caching.

### How to choose

> **The rule:** Measure first. Then fix in this order:
>
> 1. **change the structure** (move state down, lift content up);
> 2. **render less** (virtualise, split code);
> 3. **set priority** (transitions and deferred values);
> 4. **move work away** (workers);
> 5. let the **compiler** handle memoisation.
>
> Write `memo`, `useMemo` and `useCallback` by hand only where a profile proves it helps.

"Why is the compiler last?" asks Rohan. "It's the least work."

"Because it can't move your state," says Karan. "If the draft lives in the wrong place, every key press still starts in `LiveChat`."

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

> **Mini-challenge:** PulseBoard's orders page shows 2,000 rows with a search box. The profile shows 300 ms per key press: about 40 ms in `filterOrders` and the rest rendering rows. Follow the flowchart. What do you do, and in what order?

<details><summary>Answer</summary>

1. Check that the search state lives near the box.
2. Make the table read a deferred copy (`useDeferredValue`), with the table compiled or memoised, so typing stays urgent.
3. Virtualise the 2,000 rows, because rendering is most of the cost.

At 40 ms, `filterOrders` does not need a worker yet; memoise it. Profile again after each step.

</details>

## The production code

The team released the fixes in this order. The first one makes nothing faster. It only measures.

> [!TIP]
> Profile a production build before you spend much time on a fix. Development builds are slower in ways users never see.

These are the fixes Karan's team released before the next big Drop. At this point, PulseStream Web is still a **Vite 8 + React 19.3 SPA** (single-page application). It moves to Next.js in [Chapter 12](#react-server-components). PulseBoard is a Vite SPA too. TypeScript runs in `strict` mode with `noUncheckedIndexedAccess`.

A note on style, only once: we write the type of props on the function parameter and do not use `React.FC`. `React.FC` adds nothing useful since React 18 removed its hidden `children` prop. It also makes generic components and default values harder to write.

This shows how the new pieces fit together on the Drop page, and where each piece of state lives:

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

> **Aha!** Before, sixty messages a second meant sixty full renders a second. Now the messages go into a ref (which causes no render). Ten times a second, one state update adds them all.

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

This is the **before** version that Karan profiled, kept here as a warning:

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

Karan's Profiler numbers, step by step (illustrative, development build, 4× CPU slowdown):

| Step | Keystroke commit | Rows rendered per keystroke | New-messages commit |
|---|---|---|---|
| Before | 642 ms | 5,000 | 610 ms |
| Draft state moved into `ChatComposer` | 1.1 ms | 0 | 610 ms |
| + `memo` on rows, inline arrow still passed | 1.1 ms | 0 | 598 ms (memo defeated) |
| + stable `reportMessage` | 1.1 ms | 0 | 44 ms (only new rows render) |
| + virtualisation, about 30 rows mounted | 1.1 ms | 0 | 5 ms |
| Field INP p75 after release | | | **690 ms → 85 ms** |

> **Aha!** The biggest gain (642 ms → 1 ms per key press) came from moving one `useState` down. It used no memoisation at all.

"So was my `memo` wrong?" asks Rohan.

"No, it was early," says Karan. "Now `reportMessage` is stable, and your `memo` saves 554 ms for each batch."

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

"Geeta taps Size 7. What must happen first?" asks Simran.

"The chip must light up," says Karan. "The 480 cards can come a moment later."

Look for these two moments in the code: one is urgent, and one can wait.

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
    setSelected(next); // urgent: Geeta sees her tap instantly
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

> **Watch out!** The first version passed `dimmed={isStale}` into `ProductGrid`. During the urgent render, `isStale` changed to `true`. So the grid's props changed, and it re-rendered at once with the old values. That was exactly the work we wanted to delay. Keep values that change during the urgent render **outside** the memoised part.

> **Mini-challenge:** the code uses `selected` (urgent) and `category` (set in a transition). Which single hook could replace the second piece of state?

<details><summary>Answer</summary>

`const category = useDeferredValue(selected);`. A deferred copy of the urgent state behaves the same way. The chip updates at once, and the grid follows in a background render that can be interrupted.

Use `useTransition` when you also want `isPending`, or when the update is not a simple copy of another value. Use `useDeferredValue` when it is a simple copy.

</details>

### 7. Turning on the React Compiler

First install the lint preset and fix what it reports. Then turn on the compiler.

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

**`vite.config.ts`**: the outline only. Vite 8 with `@vitejs/plugin-react` v6 no longer uses Babel. The compiler runs through the plugin's compiler preset with `@rolldown/plugin-babel`. Check the `@vitejs/plugin-react` README for the exact export names in your version.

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

**`next.config.ts`** (for when PulseStream Web moves to Next.js in Chapter 12). `reactCompiler` is stable since Next.js 16.0. It needs `babel-plugin-react-compiler` installed as a dev dependency:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
};

export default nextConfig;
```

Config files are the one exception to our rule of named exports, because Vite and Next.js require a default export.

> **Try this yourself:** After you turn on the compiler, open React DevTools. In the Components tab, compiled components show a small "Memo ✨" label. Components without it were skipped, and the lint output tells you why.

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

**`src/app/AppRoutes.tsx`**: the outline only. Check the React Router v8 docs for your mode (Data and Framework modes can also lazy-load by route).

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

How to use it: chat keeps its draft and messages when Raju looks at products. The products tab is pre-rendered while he watches.

```tsx
<DropTabs
  tabs={[
    { id: "chat", label: "Chat", content: <LiveChat key={dropId} dropId={dropId} /> },
    { id: "products", label: "Products", content: <DropShop products={products} />, prerender: true },
    { id: "about", label: "About", content: <DropAbout dropId={dropId} /> },
  ]}
/>
```

> **Aha!** While the chat tab is hidden, `useLiveChatFeed`'s effect is cleaned up. The message connection stops, so the phone does not handle 60 messages a second for a tab nobody sees. The messages already in state are kept. When Raju comes back, the effect connects again.

### 10. A Web Worker for PulseBoard's sales buckets

The hook below sends each job with a `requestId` and keeps only the newest answer. This happens when new orders arrive during a job:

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

> **Aha!** "Computing" is not stored in state. It is **worked out** during render, by comparing the current inputs with the inputs of the last result. There is no `setState` in an effect and no ref read during render. The chart can keep showing the old totals, faded, while the worker finishes.

### 11. Enforcing the budget in CI

**`.size-limit.json`** (for the size-limit tool; check if your version measures gzip or brotli by default)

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

"Which box do people forget?" asks Suresh.

"The second one," says Karan. "Without a profile before and after, a fix is only a hope."

- [ ] **Field data first.** Collect INP, LCP and CLS from real users, split by page and device type, with alerts at the 75th percentile.
- [ ] **No speed change without a before-and-after profile** (a screenshot of the Profiler or Performance panel) in the description.
- [ ] **Profile with the CPU slowed 4× to 6×** on a build like production. Test on one real budget Android phone.
- [ ] **Typing, hover and scroll state live as low as possible.** Review new `useState` calls in big components.
- [ ] **Lint preset on** (`reactHooks.configs.flat.recommended`). Every `"use no memo"` has a comment and a ticket.
- [ ] **Virtualise lists over a few hundred rows**, with stable keys. Give another way to find items (search, pages), because browser search will not work.
- [ ] **Group fast streams of data** (chat, prices, viewer counts) before they reach state.
- [ ] **Heavy renders caused by input use `useTransition` or `useDeferredValue`.** Fade the old content outside the memoised part.
- [ ] **Lazy-load routes and large widgets**, and preload when the user shows interest. Never lazy-load the LCP element.
- [ ] **Images have sizes.** Images below the first screen are lazy. The LCP image has `fetchPriority="high"`.
- [ ] **Calculations over about 50 ms run in a worker** or are cached.
- [ ] **CI checks the bundle size budget** (`size-limit`). Review a bundle map on every major dependency change.
- [ ] **Hidden `<Activity>` trees** pause video and sound in effect cleanups, and there are only a few of them.

## War stories

A speed change can also change behaviour. Test what users see, not only the numbers.

> **Production war story:** **The video that kept playing sound.** The team added `<Activity>` to the Drop page. Weeks later, users reported: "I can hear Priya's video while I read the About tab." The ClipKit player ([Chapter 4](#react-refs)) was inside a hidden Activity. CSS `display: none` hid the `<video>` element, but nothing told it to pause. The player's effect only *created* the player and never cleaned up. Rohan added a cleanup that calls `player.pause()`. Hidden Activities clean up their effects. So the video now pauses when hidden and can continue when visible. Lesson: hiding is not stopping. Effects need a real cleanup.

> **Production war story:** **The problem that existed only in development** (a well-known public pattern). Teams often profile in development and find a component that takes 40 ms. They spend a week improving it. Then they find that it took only 4 ms in production. Development builds have extra checks, and in Strict Mode they render components twice. Use development profiles to find which parts are *slower than others*. Confirm with a production build and field data before you spend much effort.

> **Production war story:** **The chat that scrolled by itself.** The first virtual chat always called `scrollToIndex(last)` for new messages. Moderators scrolled up to find a rude message, and the screen pulled them to the bottom ten times a second. One moderator tapped the wrong row and reported the wrong user. The fix was the "paused while scrolled up" behaviour in the production code: stop adding rows, count the new messages, and let the viewer go back when ready. Lesson: a speed change also changes what users experience. Test it with the people who use the feature most.

## Interview corner

"The page is slow. What do you do?" asks the interviewer.

"I ask three things first," you say. "Which page, which phone, and which tap?"

Practise the reason behind each tool, not only its name.

**Q: Why does a component re-render? Is "its props changed" one of the reasons?**
There are three reasons: its own state changed, its parent re-rendered, or a context it reads changed. "Props changed" is not a separate reason. Props change only because the parent rendered. The child renders even with the same props, unless `memo` or the compiler lets React skip it. More in [Tier 2](#react-interview-tier2).

**Q: When does `useCallback` actually improve performance?**
It helps in three cases. The function goes to a memoised child (so `memo` can work). It is an effect dependency. Or it goes into a context value. By itself it makes nothing faster. It only keeps the same function object. With the React Compiler, new code rarely needs it. See [Tier 1](#react-interview-tier1).

**Q: What's the difference between `useTransition` and `useDeferredValue`, and how is either different from debouncing?**
`useTransition` marks a state update that you control as not urgent. `useDeferredValue` lets a value that you receive update later. Both render in the background, can be interrupted, and have no fixed delay, so they adjust to the device. A debounce waits a fixed time and does not make rendering interruptible. Use it for network calls.

**Q: The React Compiler is on. Why might the app still be slow?**
The compiler removes re-renders that are not needed. It cannot remove needed work: thousands of DOM nodes, slow algorithms, very large bundles, network waterfalls, or contexts that change all the time. It also skips components that break the Rules of React. Discussed in [Tier 3](#react-interview-tier3).

**Q: Design a live chat that stays smooth at 60 messages a second on a budget phone.**
- Group incoming messages and add them every 100 ms.
- Limit the list, and virtualise it with measured row heights.
- Keep the message box state inside the box.
- Stop adding rows while the viewer is scrolled up.
- Memoise rows and use stable functions.
- Turn `aria-live` off for this fast stream, so screen readers do not read every message.

Practise it in [the live-coding and system design page](#react-interview-practical).

## Check your understanding

1. Name the three reasons a component re-renders. Why isn't "its props changed" one of them?

<details><summary>Answer</summary>

Its own state changed, its parent rendered, or a context it reads changed. Props change only because the parent rendered, and the child renders even with the same props unless it is skipped.

</details>

2. Rohan wraps 5,000 rows in `memo` but passes `onReport={() => report(m.id)}`. What happens?

<details><summary>Answer</summary>

Every check fails because the arrow is new. So every row still renders, and you also pay for 5,000 comparisons.

</details>

3. Can you put a controlled input's own `setQuery` inside `startTransition`?

<details><summary>Answer</summary>

No. Letters would be late and in the wrong order. Keep the input urgent, and defer the value that the slow child reads.

</details>

4. The compiler is on and every row is cached. Why might the chat still be slow with 5,000 messages?

<details><summary>Answer</summary>

The 5,000 rows are still in the DOM, which costs layout time and memory. The compiler removes renders that are not needed. It does not remove DOM nodes. Virtualise the list.

</details>

5. What happens to the chat socket when its tab is hidden with `<Activity>`, and what's the catch?

<details><summary>Answer</summary>

The effect cleanup closes the connection, and the state is kept. You miss messages sent while hidden, unless you ask for them when you return.

</details>

6. A 900 ms aggregation blocks taps. Transition or Web Worker?

<details><summary>Answer</summary>

A worker. Transitions can only pause between components, not inside one long function.

</details>

## Key takeaways

1. **Measure first.** Field data tells you *if* users have a problem. The Profiler and Performance Tracks tell you *why*.
2. **There are three reasons to re-render:** own state, parent render, context change. A change of props is a result, not a cause.
3. **Change the structure before you memoise.** Moving one `useState` down fixed the worst typing delay for free.
4. **One changing prop defeats `memo`.** Inline functions, objects and `children` are the usual causes.
5. **The React Compiler 1.0 adds memoisation automatically** to code that follows the Rules of React. Turn on the lint preset first. Use `"use no memo"` rarely.
6. **Transitions let heavy rendering be interrupted. They do not make it faster.** Keep taps and typing urgent, and let grids wait.
7. **Virtualise long lists.** Treat chat as a special reverse list: group messages, limit the list, stay at the bottom, and never move a reader.
8. **Send less JavaScript:** split routes and large widgets, and preload when the user shows interest.
9. **`<Activity>` keeps state and stops effects** for hidden tabs and pre-rendering. You must pause video and sound yourself.
10. **Budgets keep the app fast.** Put numbers in CI and alerts, or it becomes slow again.

## Next steps

- [Chapter 12 · SSR, Server Components and React 19](#react-server-components)
- [Chapter 16 · Deploying React and Next.js to Azure](#react-azure-deploy)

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
- react.dev, "`<ViewTransition>`": https://react.dev/reference/react/ViewTransition
- react.dev blog, "React 19.3": https://react.dev/blog/2026/09/09/react-19-3
