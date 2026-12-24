---
title: Interview bank · Tier 3, principal and architect
track: React
date: 2026-12-01
summary: Eighteen React questions at principal and architect level, from Fiber, lanes and the React Compiler to RSC caching, React2Shell patch management, version skew and large migrations. Each has model answers, red flags and hard follow-up questions from the interviewer.
---

"Where should a page be built, on the server or in the browser?" asks Meera.

"It depends," says the candidate.

"On what?"

The short answer was true, and nobody can plan with it. Eighteen questions here ask for the rest, and afterwards you can say what you'd choose, what it costs, and what would change your mind.

## Learning objectives

After reading this page, you'll be able to:

- Explain Fiber, concurrency and reconciliation, and their limits.
- Choose a rendering method for each part of a product and defend it.
- Plan state, design systems, translation and speed for many teams.
- Describe safe releases, upgrades and migrations.
- Say what each choice costs and how you would check it.

## In short

This is the hardest part of the React interview bank. [Tier 1](#react-interview-tier1) checked that you can build with React. [Tier 2](#react-interview-tier2) checked that you understand closures, rendering, state and data.

Tier 3 asks a different question: **can people trust you with the whole frontend?** Think of seven teams and two apps. Think of a CVSS 10.0 security warning (the highest score) at 2 a.m. Think of a migration that cannot stop new features.

Every answer in Q41–Q58 uses PulseStream with 100 million daily users. **PulseStream Web** runs on Next.js 16 App Router with React Server Components. **PulseBoard**, the analytics dashboard for creators, is a Vite SPA with TanStack Query and React Router. Live coding and full frontend system design rounds are on [the practical page](#react-interview-practical).

## How principal-level answers differ

Karan leads PulseStream's Web Platform team. He says it like this: *"A senior engineer tells me how `useTransition` works. A principal tells me which of our screens should use it, what it cannot fix, and how we will know in production that it helped."*

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Internals** | "Fiber makes React fast" | Explains how it works, says which parts are internal details, and links it to daily code |
| **Rendering** | "Use Next.js" | Chooses CSR, SSR, SSG or RSC **for each part of the product**, with costs: servers, attack surface (ways in for attackers), skills |
| **Performance** | "Wrap it in `useMemo`" | Real-user data at p75, a limit (budget) for each route, an owner for each budget |
| **Security** | "We validate input" | Treats Server Functions as public addresses and runs a process for updating the framework |
| **Change** | Designs the final result | Designs the way there: small replacement steps, release rings, off switches, rollback |
| **People** | Solves it in one team | Builds an easy standard way for seven teams, and writes ADRs (short records of decisions) |

```mermaid
flowchart LR
  A["Clarify<br/>which surface, which users"] --> B["Mechanism<br/>how React does it"]
  B --> C["Options<br/>at our numbers"]
  C --> D["Recommend<br/>and say why"]
  D --> E["Failure modes"]
  E --> F["Rollout<br/>reversible steps"]
  F --> G["Measure<br/>RUM, errors, budgets"]
```

> **Watch out!** Some answers talk about React internals: fiber fields, lane names, how often the scheduler pauses. These are **implementation details** that change between versions. Say this out loud: *"The idea works like this; the exact names are internal."* Claiming false exactness is a red flag. Knowing the idea and its effects is what interviewers look for.

Next.js route files and tool config files use default exports because the tools require it. Everything else uses named exports.

---

## Fiber, concurrency and reconciliation

### Q41. Walk me through React Fiber end to end. What happens between `setState` and pixels on the screen?

> **The idea:** An update is handled in two stages. First React works out the new screen and can pause, then it applies the changes without pausing.

**Short answer:** Every component on screen and every HTML element is a **fiber**: an object that is a node in a tree and also a **unit of work**. `setState` puts an update on the fiber with a **lane** (a priority) and schedules the root.

The **render phase** goes through a **work-in-progress** copy of the tree. It calls components and compares their output in small pieces, and can pause between them. The **commit phase** then makes all DOM changes in one step without pausing, swaps the two trees (double buffering) and runs layout effects. `useEffect` runs after that, usually after the browser draws.

**Full answer:**

Meera's first app froze typing for 300 ms every time the comments panel re-rendered ([Chapter 1](#react-how-it-works)). The old reconciler called itself again and again (recursion), so once it started it could not stop. Fiber changed this into a loop over linked objects.

So React can pause, give the main thread back to the browser and continue later.

**A fiber, as an idea** (simplified; the real fields differ between versions):

```ts
type Fiber = {
  type: unknown;            // component function, or "div"
  key: string | null;
  return: Fiber | null;     // parent
  child: Fiber | null;      // first child
  sibling: Fiber | null;    // next sibling
  memoizedState: unknown;   // function components: the linked list of hooks
  flags: number;            // what commit must do: place, update, delete
  lanes: number;            // pending work here
  childLanes: number;       // pending work somewhere below
  alternate: Fiber | null;  // its twin in the other tree
};
```

Two effects in daily work:

- **hooks are a linked list** matched by call order, which is the whole reason for the Rules of Hooks;
- **`childLanes`** lets React skip a part of the tree with no waiting work (a "bailout").

**Double buffering.** React keeps a **current** tree (on screen) and a **work-in-progress** tree (the next screen), linked through `alternate`. Commit changes one pointer on the root. It is like a game that draws the next picture off screen. Users never see a half-built tree.

**Render phase: pure, and it can be paused.** The concurrent work loop does one unit of work at a time. `beginWork` goes down: it calls your component and reconciles (compares) its children. `completeWork` comes up: it prepares DOM elements off screen.

Between units it checks `shouldYield()` (should I pause now?). One time slice is a few milliseconds, and the exact number is internal. Render can be paused, restarted or thrown away, so **it must be pure**.

That is why Strict Mode calls components twice in development.

**Commit phase: it cannot be paused.** The order is:

1. Mutation (DOM writes, old refs removed).
2. Swap `root.current`.
3. Layout (refs attached, `useLayoutEffect`, `componentDidMount`). All this happens before the browser draws.
4. Passive effects (`useEffect`), usually after drawing.

If a single action such as a click caused the render, React may run passive effects earlier, so the next event sees a consistent state.

**Lanes.** Each update gets one bit in a bitmask (a number where each bit is a flag). Roughly, there are lanes for single actions (click, key press), continuous input (scroll, pointer move), normal updates, transitions, Suspense retries and idle work. For example, a letter that Raju types is more urgent than the grid below it.

Bitmasks make batching cheap. They let React ask "is anything urgent waiting below here?" Urgent work may arrive during a render. Then React drops the work-in-progress and does the urgent work. Then it starts the lower-priority render again with the new state.

```mermaid
flowchart TB
  subgraph Schedule["Schedule"]
    A["setState in a handler"] --> B["Update queued<br/>with a lane"]
  end
  subgraph Render["Render phase, interruptible"]
    D["performUnitOfWork<br/>beginWork down, completeWork up"] --> F{"Time slice used up?"}
    F -->|"yes"| G["Yield to the browser"]
    G --> D
    F -->|"no, more fibers"| D
  end
  subgraph Commit["Commit phase, synchronous"]
    H["Mutation<br/>DOM writes"] --> I["Swap current tree"]
    I --> J["Layout effects, refs"]
    J --> K["Paint, then useEffect"]
  end
  B --> D
  F -->|"tree complete"| H
```

**Performance Tracks** in Chrome DevTools (React 19.2) show the scheduler's work grouped by priority, plus a Components track. With them, Karan proved that the Mega Drop chat input rendered as blocking work, while the product grid rendered as a transition ([Chapter 11](#react-performance)).

**What great candidates add:**
- They keep the **idea** (units of work, two phases, priorities) apart from the **implementation** (field names, lane bits, slice length).
- React pauses *between* fibers, not inside your function. So one component that takes 200 ms still blocks for 200 ms.
- They link internals to rules: purity (render can run again), hook order (a linked list), keys (the identity of a fiber).

**Red flags:**
- "Fiber makes React multi-threaded." It's all on the main thread.
- "The virtual DOM comparison makes React fast." The comparison is a cost. The gain is doing less work and planning it well.
- Thinking that commit can be interrupted.

**Follow-up:** *A transition render is halfway done when Raju types in chat. What happens to the half-built tree?*

**Answer:** The key press gets a high-priority input lane, which is above the transition. At the next pause point React **throws away the work-in-progress tree** (it was never visible, so nothing leaks). It renders and commits the key press, then starts the transition again from the new current tree.

If urgent updates never stop, the transition may wait for a long time. React in the end treats lanes that waited too long as expired and forces them through, but do not depend on exact timing.

**Follow-up:** *Why isn't commit interruptible? Wouldn't that help INP?*

**Answer:** The DOM must never show a half-done update, because refs and layout effects would see a mixed tree. Commit is usually short, because render already worked out the changes. A slow commit usually means **too many DOM changes** (5,000 chat messages) or heavy layout effects.

Fix it with virtualisation, or move work out of `useLayoutEffect` ([Chapter 4](#react-refs)).

---

### Q42. How do concurrent rendering and transitions actually work, and where do they surprise teams?

> **The idea:** A transition tells React that an update may wait. It keeps the screen responsive, but the work itself stays just as big.

**Short answer:** `startTransition` marks updates as **not blocking**. React renders them in a transition lane, pauses them for urgent input, and keeps visible content on screen (not Suspense fallbacks) until the new content is ready. `useDeferredValue` gives a copy of a value that lags behind, so the expensive part renders in the background. The surprises:

- transitions do not make slow code fast;
- a text box that you control cannot be updated in a transition;
- `setState` after `await` needs its own `startTransition`;
- **external stores can tear** (show two different values at once) unless you read them through `useSyncExternalStore`, which makes their updates blocking.

**Full answer:**

During the Mega Drop, chat INP on cheap phones reached about 700 ms, because typing and the product-grid filter shared one urgent render ([Chapter 11](#react-performance)). The fix separated urgent from not urgent:

**DropGrid.tsx**
```tsx
import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { filterAndSort, type SortKey } from "./filterAndSort";
import { ProductGrid } from "./ProductGrid"; // memoised, or compiled by React Compiler
import type { Product } from "./types";

type DropGridProps = { products: Product[] };

export function DropGrid({ products }: DropGridProps) {
  const [query, setQuery] = useState("");        // urgent: the input echoes every key
  const deferredQuery = useDeferredValue(query);  // lags behind on slow devices
  const [sort, setSort] = useState<SortKey>("new");
  const [isPending, startTransition] = useTransition();
  const visible = useMemo(() => filterAndSort(products, deferredQuery, sort), [products, deferredQuery, sort]);

  return (
    <section aria-busy={isPending || query !== deferredQuery}>
      <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search this Drop" />
      <button onClick={() => startTransition(() => setSort("price"))}>Sort by price</button>
      <ProductGrid products={visible} />
    </section>
  );
}
```

```mermaid
sequenceDiagram
  participant K as Raju
  participant R as React
  participant D as DOM
  K->>R: types s, urgent lane
  R->>D: commit input s, grid skipped
  R->>R: background render, grid for s
  K->>R: types n, urgent lane
  R->>R: abandon grid for s
  R->>D: commit input sn
  R->>R: background render, grid for sn
  R->>D: commit grid for sn
```

Geeta's slow phone just skips the grid in between. A fast laptop shows each one.

"We put the filter into a transition, and now it's fast," says the candidate.

"Is it fast?" asks Meera. "Or does it only wait politely?"

The candidate looks at the numbers again. "It takes just as long. But Geeta can type while it works." Teams meet more surprises of this kind:

| Surprise | What happens | Fix |
|---|---|---|
| "Transitions made it fast" | Each component still renders without pause inside itself | Make it cheaper, virtualise it, split it |
| A controlled text input set inside a transition | Characters appear late, and the cursor jumps | Keep the input state urgent. Delay the part that uses it |
| `useDeferredValue` with a child that is not memoised | The urgent render renders the slow child anyway | Memoise the child, or use React Compiler |
| `setState` after `await` in an async transition | Not marked as a transition; renders as blocking | Wrap it in `startTransition` again (react.dev documents this) |
| A **newly mounted** Suspense boundary in a transition | Its fallback still shows | Place boundaries with care; use `isPending` |
| An external store that changes in place | **Tearing** | `useSyncExternalStore` |

**Tearing, in plain English.** React pauses between fibers during a concurrent render. Say components read a changeable store (a viewer count fed by a WebSocket, kept in a module variable). The store can change during a pause. Components rendered before it show 41,200 viewers, and components after it show 41,350. One screen, two different truths. `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)` notices that the value changed during render, and renders again **without pausing**, so the whole tree agrees.

The trade-off that principals mention: the React docs say that if a store changes during a non-blocking transition, React does a **blocking** render instead. Current versions of Zustand and Redux use `useSyncExternalStore`. So you get reads with no tearing, but not transition behaviour for store updates.

If an update from a store must not block, pass the selected value through `useDeferredValue`.

**What great candidates add:**
- `getSnapshot` must return a **cached** value. Returning `state.drops.filter(...)` creates a new array each call and loops forever. Use selectors that compare results, such as `useShallow` in Zustand or `createSelector` in Redux.
- `useDeferredValue(value, initialValue)` (React 19) gives a cheap first render.
- Transitions are about **priority**, not about threads or delaying.

**Red flags:**
- Wrapping every `setState` in `startTransition` "for performance".
- Reading a global mutable store directly during render.
- "`useDeferredValue` reduces network requests." It only delays rendering.

**Follow-up:** *Isn't `useDeferredValue` just a debounce?*

**Answer:** No. A debounce always waits a fixed time, even on fast devices. `useDeferredValue` has no fixed delay.

On Karan's laptop the background render finishes almost at once. On Geeta's phone it lags and skips values. It can be interrupted, and it does not touch the network.

For search against Amit's API you still debounce the **fetch**, or cancel it with `AbortController`, and delay the **render**.

**Follow-up:** *One transition updates both React state and a Zustand store. What does the user see?*

**Answer:** The React state part renders as a transition. The store tells its subscribers at once, and their render is blocking. Users can briefly see the new store value next to the old React state, and the transition may stop being non-blocking.

Keep the data that drives a transition in **one place**. Then test with a slowed CPU, because the problem appears mostly on slow devices.

---

### Q43. Explain React's reconciliation heuristics. Where do they break down?

> **The idea:** React does not compare trees perfectly. It uses two quick rules, and you need to know where those rules give surprising results.

**Short answer:** A general tree comparison costs about O(n³). React gets close to O(n) with two rules of thumb:

- elements of a **different type** give a different subtree (remove it and build again);
- among siblings, **keys** say which child is which.

Same type in the same position, or same key, means "update in place and keep state".

There are limits. State cannot move between parents. Changing a wrapper creates the child again. Components defined inside components are created again on every render. Index keys put state on the wrong item. Some reorders move more DOM elements than needed.

**Full answer:**

```mermaid
flowchart TB
  A["New element at this position"] --> B{"Same type<br/>as the fiber?"}
  B -->|"no"| C["Unmount old subtree<br/>mount a new one"]
  B -->|"yes"| D{"Same key?"}
  D -->|"no"| C
  D -->|"yes"| E["Reuse the fiber<br/>update props, keep state"]
  E --> F["Reconcile the children"]
```

**Where this hurts in a large codebase:**

1. **No moves between parents.** A creator pins a comment, and it moves from the main list to a "Pinned" section. The parent is different, so React removes it and creates it again, and Raju's half-typed reply is gone. Render both sections from one keyed list, or keep each comment's UI state outside the component, stored by ID.
2. **Changing a wrapper creates the child again.** `isLive ? <LiveFrame><Player /></LiveFrame> : <Player />` moves `Player` to a different depth when the Drop goes live, and ClipKit restarts the video. Keep the shape of the tree the same, and pass `isLive` as a prop.
3. **Components defined inside components** get a new type on every render:

```tsx
export function CreatorTabs({ creatorId }: { creatorId: string }) {
  function Stats() { // bug: a new component type on every render
    return <StatsPanel creatorId={creatorId} />;
  }
  return <Stats />; // remounts every time: state and effects reset
}
```

4. **Index keys.** The [Chapter 1](#react-how-it-works) bug: delete one comment, and the half-typed reply jumps to the comment next to it.
5. **Unstable keys** such as `key={crypto.randomUUID()}` create every item again on every render and lose focus.
6. **The cost of reordering.** React goes through the list once, from left to right. It remembers the highest old position that it kept in place, and moves the items that now come before it. Moving the **last** item to the **front** can move every other item, but moving the first to the end costs one move. The result is correct, but not the smallest number of moves. A leaderboard with 500 rows that re-sorts every second shows this in the Profiler.

**What great candidates add:**
- Keys as a **planned reset** (`key={creatorId}` on a profile editor), in place of an effect that clears state.
- `<Activity mode="hidden">` (19.2) keeps hidden state without `display: none` tricks.
- Hydration is reconciliation against HTML from the server. There, a mismatch is an error, not a silent update.

**Red flags:**
- "React compares the whole DOM."
- "Keys are just for performance." They're about **identity**, so correctness.
- `key={index}` on lists that reorder, insert or delete.

**Follow-up:** *Why not a real minimal tree-edit algorithm?*

**Answer:** It costs about n³. On a tree with 10,000 nodes, that is far too slow for every update. The rules of thumb are almost always right in real screens.

When they are not, keys and moving state up give you control. It is a choice on purpose: predictable work that grows in a straight line and a few rules, not a perfect but slow result.

**Follow-up:** *Two lists render `CommentCard` with the same keys under different parents. Do they share state?*

**Answer:** No. Keys are compared only **among siblings of one parent**. They needn't be globally unique, and they can't teleport state.

**Follow-up:** *The chat drawer renders through a portal into `document.body`. How is it reconciled?*

**Answer:** By its place in the **React** tree. Context flows in, state is kept, and events move up through React parents. So a click in the drawer reaches an `onClick` on a React parent whose HTML is somewhere else. That is why "click outside" handlers and focus traps need care with portals ([Chapter 4](#react-refs)).

---

### Q44. How does the React Compiler work conceptually? How would you adopt it across a large codebase, and what can't it fix?

> **The idea:** The compiler adds the saving of results for you when you build. It only helps code that follows React's rules, so adopt it in steps.

**Short answer:** React Compiler 1.0 (stable since 7 October 2025) is a tool that changes your code at **build time**. It studies each component and hook, works out which values depend on which props, state and context, and adds detailed memoisation of JSX, calculated values and callbacks.

It does this even where you cannot write `useMemo` by hand (after an early return, for example). It only improves code that follows the Rules of React. Start with lint, then turn it on package by package, with measurements.

It cannot fix slow algorithms, huge DOMs, waterfalls, bundle size or code that breaks the rules.

**Full answer:**

**How it works, in plain English.** Think of a spreadsheet. Each cell knows its inputs and recalculates only when they change. At build time the compiler:

1. follows the **data flow** from props, state and context to calculated values;
2. works out **mutability**: where a value is created, where it might be changed, and where it becomes fixed (for example, after you pass it to JSX);
3. groups code into **reactive scopes** that share inputs;
4. writes code that saves each scope's result for each component on screen, and reuses it while the inputs do not change.

When nothing changed, a child gets the **same element with the same props**, so React can skip it. This is what `memo`, `useMemo` and `useCallback` did by hand, but done everywhere. For example, a new theme colour doesn't calculate the total of an order again. The generated code is an internal detail, not an API.

**The adoption plan for seven teams** ([Chapter 17](#react-architecture)):

| Phase | What | Exit criteria |
|---|---|---|
| 0 · Baseline | Real-user INP and LCP for each route, Profiler records of the 10 most used interactions | Numbers saved before any config change |
| 1 · Lint | `eslint-plugin-react-hooks` v6, `reactHooks.configs.flat.recommended`, everywhere | No new violations; old ones tracked per team |
| 2 · Pilot | One package (PulseBoard's chart widgets), or opted-in components | E2E green, no Profiler regressions |
| 3 · Rings | Package by package: PulseBoard, then PulseStream Web | Errors and INP for each app version |
| 4 · Clean-up | Remove manual memoisation only where you have measured and it is safe | No change in behaviour |

**next.config.ts**
```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = { reactCompiler: true }; // stable since Next.js 16.0
export default nextConfig;
```

**eslint.config.js**
```js
import reactHooks from "eslint-plugin-react-hooks";

export default [reactHooks.configs.flat.recommended]; // v6 includes the compiler-powered rules
```

On Vite 8, `@vitejs/plugin-react` v6 removed Babel. So PulseBoard turns on the compiler through its preset with `@rolldown/plugin-babel` (shape only; check the plugin docs). There is also an opt-in annotation mode and a `"use no memo"` way out. Check the exact spelling for your version.

| Can't fix | Why | What does |
|---|---|---|
| 5,000 chat messages in the DOM | Skipping renders does not make the DOM smaller | TanStack Virtual |
| An O(n²) filter per keystroke | It still runs when inputs change | A better algorithm, `useDeferredValue`, a worker |
| A Context value that changes every second | Everything that reads it re-renders when it changes | Split contexts, or a store with selectors |
| Request waterfalls, bundle size | It only improves rendering | Loaders, RSC, code splitting |
| Code that breaks the rules, or hooks that return a new object on every call | It skips unsafe code. Inputs that always change never reuse the saved result | Fix the code or the library |

**What great candidates add:**
- Some code **depended by accident on new objects** on every render. It behaves differently once values stay the same. Test effects in the pilot.
- Where an effect's dependencies need manual memoisation, keep it until you have checked.
- Apps do not compile `node_modules`. Libraries may ship code that is already compiled.

**Red flags:**
- "Turn it on everywhere on Friday and delete every `useMemo`."
- "The compiler makes broken rules safe." It depends on the rules being followed.
- No starting measurement, so nobody can say if it helped.

**Follow-up:** *After enabling it, Rohan's "refresh stats" effect stopped firing when Priya changes the date range. Why?*

**Answer:** The effect probably depended on an object that was **new on every render**. So it ran after every render, including the render after the date range changed. Now that object changes only when its real inputs change. The date range was not one of them (the code read it from a ref or a changeable variable).

Make the dependency honest (`range.from`, `range.to`), or move the data loading into TanStack Query with the range in the key. The compiler showed a bug that was already there.

**Follow-up:** *How do you prove to Meera it was worth it?*

**Answer:** Compare the same interactions before and after:

- Profiler commit counts and times;
- real-user INP at p75 by route and device type;
- errors by version during the rollout.

If INP does not change, say so. "1,200 manual memo calls deleted and one kind of old-callback bug gone, speed the same" is still a win. So is the effect on the teams: "rules that we hope people follow" become "rules that the build checks".

---

## Server Components, Server Functions and rendering strategy

### Q45. Explain the RSC architecture end to end: the payload, the boundary, serialisation, server waterfalls and the caching layers in Next.js 16.

> **The idea:** Some components run only on the server and send their result, not their code. The key is the line where data crosses to the browser.

**Short answer:** Server Components run only on the server. They produce the **RSC payload**: a streamed description of the tree. It holds the output of Server Components, **references** to Client Components (module, export, chunks) and the **props** passed to them.

The browser builds the screen from it without downloading Server Component code. `"use client"` marks where the browser's module tree starts, and everything that crosses this line must be serialisable (able to be sent as data).

`await` calls inside one another create server waterfalls. In Next.js 16 with Cache Components, you turn caching on yourself. Use `"use cache"` with `cacheLife` and tags, and `cache()` for one request. You also have a prerendered shell, the router cache and the CDN.

**Full answer:**

PulseStream Web moved to the App Router because creator profiles sent a 2.1 MB bundle and an empty page frame ([Chapter 12](#react-server-components)):

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Next.js server
  participant A as PulseStream API
  B->>N: GET /c/priya
  N->>A: profile and top posts, in parallel
  A-->>N: data
  N->>N: Server Components to RSC payload
  N->>N: payload and Client Components to HTML
  N-->>B: streamed HTML with the payload inlined
  B->>B: hydrate Client Components only
  B->>N: client navigation to /c/priya/drops
  N-->>B: RSC payload only
```

**The payload** is included in the first HTML response, so React can hydrate without a second request. Page changes in the browser load only the payload. So on the first load you pay twice for props passed to Client Components (in the HTML and in the payload). For example, a list of 200 comments travels twice. Big props make every page change slower.

**The boundary and serialisation.** `"use client"` makes a module, and everything that it imports, browser code. You can still pass Server Components **into** Client Components as `children` (the "donut" pattern), and they arrive already rendered. Props that cross the line must be serialisable: simple values, plain objects and arrays, `Date`, `Map`, `Set`, typed arrays, Promises, JSX and **Server Functions** as references. Class objects and normal functions are refused. Two points that principals make:

- **Sending too much leaks data.** If you pass the creator's database row, the payout account ID is in the page source. So copy only what you need into a DTO (a small data object).
- **Promises can cross**, so a Client Component can `use()` a data load that the server already started.

**Server waterfalls.** Say the page waits for `getDrop` (120 ms) and only then renders `<Stock>`, which waits for `getStock` (90 ms). That is 210 ms in total. Start independent work first:

```tsx
const dropPromise = getDrop(id);   // both requests start now
const stockPromise = getStock(id);
const drop = await dropPromise;    // ~120 ms total; Stock receives stockPromise inside Suspense
```

Wrap `getDrop` in React's `cache()`, so the page and `generateMetadata` share one call for each request.

**Caching layers** with `cacheComponents: true` (the default for new Next.js 16.4 projects):

| Layer | Scope | Controlled by | PulseStream use |
|---|---|---|---|
| React `cache()` | One request | Wrapping a function | `getDrop` called twice, loaded once |
| `"use cache"` | Across requests, server | Directive, `cacheLife`, `cacheTag` | Creator header, hours, tag `creator:priya` |
| Prerendered shell | Build and refresh | Everything outside dynamic Suspense holes | Layout, menu, Drop description |
| Router cache | One browser tab | Next.js page changes | Back to a profile without loading again |
| Front Door | Everyone | Cache headers | Hashed JS, CSS, images |

**lib/creators.ts**
```ts
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { api } from "@/lib/api";
import type { CreatorHeaderDto } from "@/lib/dto";

export async function getCreatorHeader(handle: string): Promise<CreatorHeaderDto> {
  "use cache";
  cacheLife("hours");
  cacheTag(`creator:${handle}`);
  const c = await api.getCreator(handle);
  return { handle: c.handle, displayName: c.displayName, bio: c.bio }; // a DTO, never the row
}
```

After a bio change, Vivek's Server Action calls `updateTag` with the same tag, so the editor sees their own change at once. `revalidateTag` now takes a profile as its second argument (the form with one argument is deprecated). Shape only: check the Next.js 16 docs.

**What great candidates add:**
- You cannot read `cookies()` and `headers()` inside a `"use cache"` block. Read them outside and pass them as arguments. The arguments become part of the cache key.
- **Data for one user never goes into a shared cache entry.**
- With `import "server-only"`, the build fails if browser code imports code that touches secrets.

**Red flags:**
- "Server Components are just SSR." SSR creates HTML. RSC creates a payload, with or without SSR.
- Passing database rows to Client Components.
- "Next.js caches fetch by default." With Cache Components, you turn caching on yourself.

**Follow-up:** *Priya gains 3,000 followers a minute. Someone calls `updateTag("creator:priya")` on every follow. What happens?*

**Answer:** Her cached profile is cleared 50 times a second, so the cache is never filled. You create your own flood of requests on Amit's API ([Caching](#sd-caching)). Treat "see my own change" and "keep data fresh" separately:

- The follower's own "Following" state is personal. It lives in a dynamic hole and changes at once with `useOptimistic`.
- The public count is approximate ("40.1M"), with a short `cacheLife` and no clearing on each follow.
- Tags are for important changes, such as a new bio.

**Follow-up:** *How do you find server waterfalls in production?*

**Answer:** Trace the render. Next.js supports OpenTelemetry through `instrumentation.ts`. In Application Insights, the fetch steps look like stairs (one after another) or like a comb (at the same time). Add a review rule: at most two backend calls one after another before the shell is sent (Q54 covers tracing).

---

### Q46. After React2Shell, how do you secure Server Functions and govern patching across every React app?

> **The idea:** There are two separate risks: flaws in your own functions, and flaws in the framework. You need checks for the first and fast updates for the second.

**Short answer:** There are two problems.

- **Your code:** every Server Function is a public HTTP address. So, inside the function, check sign-in and permission, and check input with a schema. Limit the request rate and make writes safe to repeat. Return only what the caller may see.
- **The platform:** React2Shell (CVE-2025-55182, 3 December 2025, CVSS 10.0) let anyone, without signing in, run code on the server. The hole was in React's own RSC packages and was reached through Server Function addresses. No checks in your code could stop it.

The second problem needs **patch governance** (a process for updating fast). You need a list of your apps, an SBOM (a list of every package in a build) and alerts. You need a target to patch and redeploy within hours. Use WAF rules only as a short-term help.

**Full answer:**

**What happened** ([Chapter 15](#react-security)):

| Date | Event |
|---|---|
| 3 Dec 2025 | CVE-2025-55182: remote code execution through Server Function addresses in `react-server-dom-webpack`, `-parcel` and `-turbopack` (19.0, 19.1.0–19.1.1, 19.2.0). It also reached frameworks that include them, such as Next.js 15 and 16 |
| Days later | More CVEs in the same code. The first fixed versions (19.0.1, 19.1.2, 19.2.1) were still open to attack |
| 11 Dec 2025 | CVE-2025-55184 and CVE-2025-67779 (DoS), CVE-2025-55183 (source-code exposure) |
| 26 Jan 2026 | CVE-2026-23864 (DoS) |
| Baseline | 19.0.4, 19.1.5, 19.2.4 and later |

The lesson: **your framework includes React's server packages**. Later warnings changed the safe version after the first fix, so you had to patch **again**, and fast.

**Layer 1: protect every Server Function.** Vivek's checkout reservation:

**app/actions/reserve.ts**
```ts
"use server";

import "server-only";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { canBuyFromDrop } from "@/lib/policy";
import { rateLimit } from "@/lib/rate-limit";
import { checkoutApi } from "@/lib/checkout-api";

const ReserveInput = z.object({
  dropId: z.uuid(),
  variantId: z.uuid(),
  quantity: z.int().min(1).max(2),
  idempotencyKey: z.uuid(),
});

export type ReserveResult =
  | { ok: true; reservationId: string; expiresAt: string }
  | { ok: false; reason: "unauthenticated" | "invalid" | "rate-limited" | "forbidden" | "sold-out" };

export async function reserveDropItem(input: unknown): Promise<ReserveResult> {
  const session = await getSession();                                // 1. who is calling?
  if (!session) return { ok: false, reason: "unauthenticated" };
  const parsed = ReserveInput.safeParse(input);                      // 2. never trust the shape
  if (!parsed.success) return { ok: false, reason: "invalid" };
  if (!(await rateLimit(`reserve:${session.userId}`, { max: 5, windowMs: 10_000 }))) {
    return { ok: false, reason: "rate-limited" };                    // 3. bots call actions directly
  }
  const { dropId, variantId, quantity, idempotencyKey } = parsed.data;
  if (!(await canBuyFromDrop(session.userId, dropId))) {             // 4. this user, this Drop
    return { ok: false, reason: "forbidden" };
  }
  const r = await checkoutApi.reserve({ userId: session.userId, dropId, variantId, quantity, idempotencyKey });
  if (r.status === "sold-out") return { ok: false, reason: "sold-out" }; // 5. idempotent write
  return { ok: true, reservationId: r.id, expiresAt: r.expiresAt };      // 6. only what's needed
}
```

Standard rules for all teams:

- A hidden button is not a permission check (action IDs are in the browser bundle).
- `proxy.ts` is only a rough gate, not the real check.
- Do not capture secrets in actions defined inline.
- Keep Next.js's origin checks for Server Actions on, and keep its allowed-origins setting strict (check the docs).

**Layer 2: patch governance.** Suresh's rule since December 2025: *"A critical security warning in a framework that faces the internet is an incident, not a ticket."*

```mermaid
flowchart LR
  A["Advisory published"] --> B["Alerts and<br/>SBOM query"]
  B --> C["Hit list<br/>every app and environment"]
  C --> D["Stopgap<br/>Azure Front Door WAF rule"]
  C --> E["Patch and rebuild"]
  E --> F["Canary, all slots,<br/>preview environments"]
  F --> G["Verify fleet<br/>version telemetry"]
```

"Which of our apps are open to it?" asks Suresh.

"PulseStream Web is. PulseBoard isn't," says the candidate. "And who looks after the small marketing site?"

Nobody answers. "Good question for a quiet day," says Suresh.

You need these before a warning arrives:

- an SBOM for every deployed app (CycloneDX or SPDX), made by CI;
- an owner for every app, including the forgotten small marketing site;
- a CI check that blocks versions with known holes;
- servers that report their framework versions to Application Insights at startup;
- an internal target ("critical and on the internet: patched in production within 24 hours"), practised in drills.

**What great candidates add:**
- PulseBoard is an SPA that runs only in the browser and does not use React's server packages, so it was **not exposed**. Where attackers can get in is a design choice (Q48).
- Preview environments and idle slots are also on the internet.
- They read the list of affected versions themselves, and do not say "we are on 19, we are fine".

**Red flags:**
- "Our actions check input, so we were not affected."
- "The WAF rule is in place. We will patch next sprint."
- Nobody knows which app runs which framework version.

**Follow-up:** *`npm ls react-server-dom-webpack` shows nothing in your Next.js app. Safe?*

**Answer:** Not always. Next.js includes compiled copies of React's server packages inside `next`, so they may not appear in the tree. Check the framework's security warning for the fixed `next` versions, and make the SBOM record the React version that is built in. "Not in the lockfile" does not mean "not in the build".

**Follow-up:** *The patch breaks one checkout E2E test at 11 p.m. Ship or wait?*

**Answer:** Write down both risks and compare them. Code execution without sign-in is worse than a broken feature. So:

- ship the patch;
- keep the WAF rule;
- switch off the affected feature with a flag if the break is real;
- fix it afterwards.

If the test is flaky (fails randomly), prove it with a ten-minute manual run. Never leave a CVSS 10.0 hole open overnight because CI is red.

**Follow-up:** *How do you make the next one less painful?*

**Answer:** Reduce what can be attacked and the time to fix. Use Server Functions only where they are really useful, keep RSC out of apps that do not need it, and put a WAF in front of everything.

Then add automatic dependency PRs, a pipeline where a patch takes an hour, canaries that take minutes, and a practice drill for a framework CVE every quarter.

---

### Q47. What are the real trade-offs between SSR, streaming SSR and partial prerendering?

> **The idea:** All three send real HTML before the browser code runs. They differ in when each part of the page is made and sent.

**Short answer:**

- **SSR** creates HTML for each request. First view and SEO are good, but TTFB (time to first byte) waits for the slowest data, and every request costs server power.
- **Streaming SSR** sends the page frame at once and then streams each Suspense boundary as its data arrives. **Selective hydration** handles first the parts that the user touches. But the status code is fixed before the content exists.
- **Partial prerendering** sends a **static shell** built earlier and fills **dynamic holes** in the same response. You get fast TTFB with personal content, if you are careful about what is static.

All three still pay for hydration.

**Full answer:**

The Mega Drop page has parts that rarely change (photos, description, creator header) and parts that change (live stock, Raju's price, his cart, his follow state). With classic SSR, for example, all the quick parts wait for the slowest one.

| | Classic SSR | Streaming SSR | Partial prerendering |
|---|---|---|---|
| **TTFB** | Slowest data source | Fast | Fastest: shell built earlier |
| **Server cost** | Full render per request | Full render per request | Only the holes |
| **Status codes** | Easy | Fixed once the shell is sent | Decide before holes are streamed |
| **Main risk** | One slow API slows everything | Page jumps, parts appearing one by one | A request-time read that makes the shell dynamic, or personal data in it |

```mermaid
sequenceDiagram
  participant B as Geeta on a slow network
  participant F as Azure Front Door
  participant N as Next.js on App Service
  B->>F: GET /drops/mega
  F->>N: forward
  N-->>B: static shell, hero image, skeletons
  Note over B: first paint, LCP image loading
  N-->>B: chunk with live stock
  N-->>B: chunk with personal price and cart
  Note over B: selective hydration, tapped areas first
```

React's building blocks are: streaming renderers (`renderToPipeableStream`, `renderToReadableStream`), selective hydration, grouped Suspense reveals during SSR (19.2), and the `prerender` and `resume` APIs (19.2) behind partial prerendering. In Next.js 16, Cache Components gives the model: cached and static work goes into the shell. Anything that reads request data sits inside Suspense.

PulseStream's rules for the Drop page:

- decide **if the page exists and who may see it** before anything is streamed (a missing Drop is `notFound()`, a real 404);
- fallbacks have the **same size** as their content;
- **few boundaries, each with a purpose** (buy box, social proof);
- the main large image (LCP hero image) is in the shell with `fetchPriority="high"`;
- personal data is only in holes.

**What great candidates add:**
- Check that **every step on the way streams**. A proxy that collects the whole response, or a compression setting, can silently turn streaming into slow SSR. Test through Front Door.
- Streaming helps Geeta most: the page frame arrives while Amit's API is still working.
- Every Client Component still downloads and hydrates.

**Red flags:**
- "Streaming fixes slow APIs." It only hides them behind grey loading boxes.
- A boundary around every component, so the page flickers in thirty pieces.
- No idea what happens to the status code when a streamed part fails.

**Follow-up:** *The stock service throws after the shell went out with a 200. What do users and crawlers see?*

**Answer:** The 200 stays. During SSR, React sends the fallback of that boundary and tries again in the browser. If it fails again, the nearest error boundary shows "Stock unavailable, retrying".

Search engines index the shell. That is why you check that the page exists **before** the shell: a missing Drop must be a 404, not a 200 with an error box.

**Follow-up:** *Why not prerender everything and fetch dynamic parts on the client?*

**Answer:** This works, but it has costs. It needs a second trip to the server after JavaScript loads (painful for Geeta). It sends the data-loading code to the browser. It also needs sign-in for the API in the browser. Partial prerendering fills the holes in the **same response**, close to the API.

PulseBoard is behind a login and needs no SEO, so loading data in the browser is still right there (Q48).

**Follow-up:** *Hydration errors spike after a release, all on "2 min ago" timestamps. Fix?*

**Answer:** The server and the browser calculated "now" at different moments or in different time zones. Show a fixed time on the server and change to "2 min ago" after hydration. Or pass one fixed "now" from the server. Or use `suppressHydrationWarning` on that one text item, as a written exception ([Chapter 12](#react-server-components)).

---

### Q48. How do you choose CSR, SSR, SSG or RSC per surface? Defend the choices for PulseStream Web and PulseBoard.

> **The idea:** Don't pick one rendering method for everything. Look at each part of the product and who uses it.

**Short answer:** Decide **for each part of the product**. Ask about:

- SEO and link previews;
- the slowest important user;
- how personal the content is;
- how interactive it is, and how long people stay;
- what a server costs in money, work and attack surface.

PulseStream Web (public, needs SEO, mobile) uses Next.js App Router with RSC, streaming and a prerendered shell. It uses Client Components only for video, chat and checkout. PulseBoard (private, full of data, used for hours) stays a Vite SPA on Static Web Apps with TanStack Query. Marketing pages are static.

**Full answer:**

"One way for both apps would be simpler," says Meera.

"For us, yes," says the candidate. "But Geeta opens one link on the way home. Priya leaves her dashboard open for days."

"And if I ask you for one word?"

"Then I'd say two." The table gives the reasons:

| Question | PulseStream Web | PulseBoard |
|---|---|---|
| SEO, link previews | Critical | None: behind a login |
| Slowest important user | Geeta on a budget Android | Creator teams on laptops |
| Personalisation | Mixed | Total |
| Interactivity | Small interactive parts: player, chat, buy box | Everywhere |
| Sessions | Short visits from shared links | Long; tabs open for days |
| Attack surface | Accepted, with patch governance (Q46) | Small: static files plus Amit's APIs |

```mermaid
flowchart TB
  A["New surface"] --> B{"Needs SEO or<br/>link previews?"}
  B -->|"no"| C{"Behind login, long sessions,<br/>dense interaction?"}
  C -->|"yes"| D["CSR SPA<br/>Vite on Static Web Apps"]
  C -->|"no"| E{"Content mostly static?"}
  B -->|"yes"| E
  E -->|"yes"| F["SSG or a prerendered shell"]
  E -->|"no"| G["RSC with streaming<br/>Next.js on App Service"]
```

Hosting follows from this ([Chapter 16](#react-azure-deploy)). PulseBoard runs on **Azure Static Web Apps** with `navigationFallback`, Entra ID roles and a preview environment for each PR. PulseStream Web runs on **App Service** (Linux, Node) or **Container Apps** with `output: "standalone"` behind **Azure Front Door**.

The reason: Next.js hybrid rendering on Static Web Apps is still in preview, with limits such as a 250 MB app size.

**staticwebapp.config.json** (PulseBoard)
```json
{
  "navigationFallback": { "rewrite": "/index.html", "exclude": ["/assets/*"] },
  "routes": [{ "route": "/*", "allowedRoles": ["creator"] }],
  "responseOverrides": { "401": { "redirect": "/.auth/login/aad", "statusCode": 302 } }
}
```

**What great candidates add:**
- **Using one method everywhere also has a cost.** Two rendering models are fine. This is because the monorepo shares the design system, API client, schemas, query keys and lint rules.
- If PulseBoard ever needs public pages, they become Next.js routes. The dashboard does not move.
- SSR for millions of visitors who are not signed in means a big server bill. A prerendered shell keeps most of it cheap.

**Red flags:**
- "Everything should be Next.js." react.dev recommends a framework for new apps, or a build tool such as Vite, Parcel or Rsbuild. This is advice, not a law.
- "SPAs are slow." PulseBoard loads once and lives for hours.
- Ignoring hosting and security consequences.

**Follow-up:** *Mohan wants a public, shareable "creator year in review" page in PulseBoard. Where does it go?*

**Answer:** In PulseStream Web. It is public, needs link previews and is mostly static. So make a prerendered route with `"use cache"`, a long `cacheLife` and one tag for each creator. PulseBoard links to it. Choose the rendering model for the **part of the product**, not for the team that asked.

**Follow-up:** *PulseBoard's first load takes 4 seconds on a creator's old laptop. Move to SSR?*

**Answer:** Measure first. It is almost always JavaScript size plus a request waterfall. Fix these much more cheaply than with new servers and new ways for attackers to get in. Split code by route. Load route data at the same time as code (router loaders). Make the first chunk smaller.

**Follow-up:** *Could you use RSC without SSR?*

**Answer:** In theory yes. RSC decides where components run. SSR creates the HTML for the first load. A browser app can draw RSC payloads without server HTML. React Router's RSC support is still marked unstable, so it is not ready for PulseBoard in production today (check the React Router v8 docs).

---

## Architecture for seven teams

### Q49. Design the state architecture for seven frontend teams across two apps. What lives in the server cache, client stores and the URL?

> **The idea:** First ask where the true value of each piece of data lives. Then give it one home and one owner.

**Short answer:** Sort state by **where its true value lives**, and give each kind one home and one owner.

- Server data lives in a **server cache** (RSC and `"use cache"` in PulseStream Web, TanStack Query in PulseBoard). Never copy it into a client store.
- Anything that users share, bookmark or return to with Back lives in the **URL**, with types and checks.
- Form drafts live in the form library.
- UI state stays **local**.
- A small Zustand store holds the client state that is really global.

Enforce this with shared factory functions, lint and package boundaries.

**Full answer:**

In year 2, one `AppContext` re-rendered 1,400 components on every viewer count change ([Chapter 7](#react-context-state)). PulseBoard loaded one address six times ([Chapter 8](#react-server-state)). Back erased its filters ([Chapter 9](#react-routing)). With seven teams, the risk is seven different ideas about where state goes.

| Kind | Home | Example |
|---|---|---|
| **Server data** | TanStack Query (PulseBoard), RSC + cache (Web) | Drops, Nisha's revenue-by-day data |
| **URL state** | Typed search params | Filters, date range, sort, tab |
| **Form state** | React Hook Form + Zod | The 40-field Drop editor |
| **Local UI** | `useState`, `useReducer` | Is this menu open? |
| **Live data** | Query cache updates, or a `useSyncExternalStore` store | Viewer counts, live stock |
| **Global client** | Zustand, small, sliced by feature | Theme, chat drawer, cart draft |

```mermaid
flowchart TB
  A["New piece of state"] --> B{"Server owns it?"}
  B -->|"yes"| C["Server cache"]
  B -->|"no"| D{"Should Back or<br/>a shared link keep it?"}
  D -->|"yes"| E["URL, validated with Zod"]
  D -->|"no"| F{"A form draft?"}
  F -->|"yes"| G["React Hook Form"]
  F -->|"no"| H{"Needed far away?"}
  H -->|"no"| I["Local useState"]
  H -->|"yes"| J["Zustand slice"]
```

**packages/data/src/drops/queries.ts**
```ts
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { dropsApi } from "../client";

export const DropFilters = z.object({
  status: z.enum(["draft", "scheduled", "live", "ended"]).catch("live"),
  sort: z.enum(["revenue", "date"]).catch("date"),
  page: z.coerce.number().int().min(1).catch(1),
}); // .catch(): an old or hand-edited URL falls back to defaults instead of crashing
export type DropFilters = z.infer<typeof DropFilters>;

export const dropKeys = {
  all: ["drops"] as const,
  list: (filters: DropFilters) => [...dropKeys.all, "list", filters] as const,
};

export const dropListQuery = (filters: DropFilters) =>
  queryOptions({
    queryKey: dropKeys.list(filters),
    queryFn: ({ signal }) => dropsApi.list(filters, { signal }),
    staleTime: 30_000,
  });
```

Rules that CI enforces:

- no API clients in store files;
- query keys only from `@pulse/data` factory functions, so one team's invalidation works for everyone;
- no importing another team's store;
- teams talk to each other through the URL, the server cache or typed events;
- new global client state needs a Web Platform review. It should feel a little annoying.

**What great candidates add:**
- Calculated values (totals, filtered lists) are calculated and never stored.
- Socket messages update the affected query with `setQueryData`, at a limited rate. Do not keep a second store for the same data.
- URL params are a **public contract**: they need checks, defaults and migration plans.

**Red flags:**
- "Put everything in Redux so it is predictable."
- Two server caches in one app (RTK Query **and** TanStack Query).
- Filters kept in component state, lost on Back.

**Follow-up:** *Team Commerce wants Redux Toolkit in PulseBoard, which uses TanStack Query. Allow it?*

**Answer:** RTK for data that is really client state, maybe. **RTK Query next to TanStack Query**, no. Two caches for the same data mean two ways of invalidating, and old numbers after changes. "One server cache for each app" is a platform rule. Changing it needs an ADR for the whole app.

**Follow-up:** *Viewer counts arrive 20 times a second. Where do they go?*

**Answer:** Never into Context or React state high in the tree. Use a very small external store fed by the socket. The two components that show the number read it with `useSyncExternalStore`. Update the visible number only a few times a second. Profile on a device like Geeta's.

**Follow-up:** *Someone renames the `sort` URL param to `order`, breaking bookmarks. How do you avoid that?*

**Answer:** Accept both names for a fixed period. Write the new name back with a `replace` page change. Count uses of the old name in real-user data, and remove the old one when the count is zero. The `.catch()` defaults in the schema mean old values never crash the page.

---

### Q50. How do you build a design system, and accessibility, that scale across seven teams?

> **The idea:** A design system works when the accessible choice is also the easiest one. Each layer needs a clear owner.

**Short answer:** Build layers, each with an owner:

1. **tokens** (Tailwind v4 `@theme`, shared as CSS variables);
2. **headless primitives** (parts with behaviour and accessibility but no styling: React Aria or Radix UI);
3. **styled components** in `@pulse/ui`;
4. **patterns** (data table, Drop card).

Make the accessible way the easy way: components that are accessible by default, lint, axe in CI, and manual screen-reader tests. Run it like a product with an owner (Simran), version numbers, codemods, a way for teams to contribute and numbers that show adoption.

**Full answer:**

In year 3, three teams had three Button styles, and the custom dropdown could not be used with a keyboard ([Chapter 13](#react-a11y-design-system)). The fix was **layers and ownership**, not more components.

```mermaid
flowchart TB
  T["Design tokens"] --> C["Components<br/>Button, Dialog, Combobox"]
  H["Headless primitives<br/>focus, keyboard, ARIA"] --> C
  C --> P["Patterns<br/>DataTable, DropCard"]
  P --> W["PulseStream Web"]
  P --> B["PulseBoard"]
```

**packages/ui/src/tokens.css**
```css
@import "tailwindcss";

@theme {
  --color-brand-600: oklch(0.55 0.2 25);
  --color-surface: oklch(0.99 0 0);
  --radius-card: 0.75rem;
}
```

Shared components solve problems that no single team would solve. Screen readers said nothing when live stock changed. So `@pulse/ui` owns one announcer with a limited rate:

**packages/ui/src/LiveAnnouncer.tsx**
```tsx
import { useEffect, useRef, useState } from "react";

type LiveAnnouncerProps = { message: string; minIntervalMs?: number };

export function LiveAnnouncer({ message, minIntervalMs = 5_000 }: LiveAnnouncerProps) {
  const [announced, setAnnounced] = useState(message);
  const lastAt = useRef(0);

  useEffect(() => {
    const wait = Math.max(0, lastAt.current + minIntervalMs - Date.now());
    const id = window.setTimeout(() => {
      lastAt.current = Date.now();
      setAnnounced(message); // the latest message, at most once per interval
    }, wait);
    return () => window.clearTimeout(id);
  }, [message, minIntervalMs]);

  return <div role="status" aria-atomic="true" className="sr-only">{announced}</div>;
}
```

| Layer | Check | Catches |
|---|---|---|
| Components | Headless primitives, role-based tests, axe per story | Missing names, wrong roles, broken keyboard patterns |
| Lint and CI | `eslint-plugin-jsx-a11y`, `@axe-core/playwright` on key journeys | `onClick` on a `div`, contrast, labels |
| Manual | Keyboard, plus tests with NVDA, VoiceOver and TalkBack | Focus order, meaning, quality of announcements |
| Governance | WCAG 2.2 AA, one champion in each team, checks before launch | Slowly getting worse |

Automatic tools find only some problems. They cannot judge if the focus order makes sense or if an announcement helps.

**What great candidates add:**
- **Planned ways to extend** (composition, slots, `asChild`-style APIs), so teams extend components and do not copy them ([Chapter 2](#react-components)).
- Tokens for Figma and for code are created from one source.
- Measures: share of the UI that comes from `@pulse/ui`, copies found, accessibility problems per release, and time from request to release.

**Red flags:**
- "We will build our own accessible combobox from the start."
- "axe passes, so we are accessible."
- No owner, no versions and no rule for removing old things.

**Follow-up:** *Team Checkout forked `Button` because the system "was too slow to add a variant". What do you do?*

**Answer:** Treat it as a warning sign. Find out what they needed and how long they waited. Add the variant or a place to extend, and publish a codemod that moves them back to the official component.

Set a target time for requests and show each team's copies. If the system cannot keep up, fix the number of people or the contribution rules. Do not just ban with lint.

**Follow-up:** *Your first fix announced every stock change and screen-reader users complained. Why?*

**Answer:** Stock changes several times a second during a Drop, so the screen reader talks all the time. Use a polite status area, limit the rate (as above) and announce **limits** ("Fewer than 10 left", "Sold out"). The visible number still updates silently. Test the timing with real screen-reader users.

**Follow-up:** *A token rename touches 4,000 usages across seven teams. Plan it.*

**Answer:** Expand, then contract:

1. Add the new token, and make the old one point to it.
2. Run a codemod through automatic PRs, one per team.
3. Warn with lint on the old name, and track its use.
4. Remove the old name in a major version when its use is zero.

Visual tests (comparing screenshots) prove that nothing moved.

---

### Q51. Design i18n for PulseStream in 30 locales.

> **The idea:** Keep words, number and date formats, and the language in the address as three separate jobs. Plan for longer and right-to-left text early.

**Short answer:** Keep three things separate: **messages**, **formatting** and **language routing** (the locale means language and region).

- Messages use ICU MessageFormat with fixed IDs. CI collects them, a translation system translates them, and they are compiled and loaded for each language and page.
- Formatting uses `Intl`, never joining text pieces.
- Public pages have the language in the URL (for SEO, `hreflang`). Signed-in users have a saved choice. `Accept-Language` is only a hint on the first visit.
- With RSC, translate on the server, so those messages are never sent to the browser.
- From day one, plan for RTL (right-to-left languages), longer text and large fonts.

**Full answer:**

PulseStream launched Spanish, Japanese and Hindi in year 3 ([Chapter 13](#react-a11y-design-system)) and reached 30 locales in year 4.

```mermaid
flowchart LR
  A["Message with ID<br/>and description"] --> B["CI extracts and<br/>validates ICU"]
  B --> C["Translation management<br/>with screenshots"]
  C --> D["Bundles per<br/>locale and route"]
  D --> E["Server Components<br/>translate on the server"]
  D --> F["Client Components<br/>load only their messages"]
```

Rules for plurals differ between languages. Japanese does not change nouns for number, and CLDR (the shared language data) gives Hindi and Spanish their own rules. `Intl.PluralRules` knows these rules. `count === 1 ? "pair" : "pairs"` does not.

**components/StockLeft.tsx**
```tsx
"use client";

import { FormattedMessage } from "react-intl";

export function StockLeft({ count }: { count: number }) {
  return (
    <FormattedMessage
      id="drop.stockLeft"
      description="Buy box during a live Drop"
      defaultMessage="{count, plural, =0 {Sold out} one {# pair left} other {# pairs left}}"
      values={{ count }}
    />
  );
}
```

```ts
new Intl.NumberFormat("hi-IN", { style: "currency", currency: "INR" }).format(129999);
// "₹1,29,999.00": Indian digit grouping
```

| Decision | PulseStream's choice | Why |
|---|---|---|
| Library | FormatJS (`react-intl`); i18next is equally valid | One ICU syntax for web, server and email |
| Locale in URL | `/es/c/priya` with `hreflang` | Each language indexed; shared links keep it |
| Locale vs currency vs region | Separate settings | A Hindi speaker in Madrid may want euros |
| Fallback | `es-MX` → `es` → `en` | Partly translated pages still make sense |
| Layout and fonts | CSS logical properties, `dir` on `html`; split fonts with `unicode-range` | Right-to-left later without a rewrite. Geeta does not download huge Chinese, Japanese and Korean fonts |

There are three safety checks. Run pseudo-localisation in CI (fake translations with accents and 30–40% longer text). Count missing keys for each language in real-user data. Help translators with `description` and screenshots.

**What great candidates add:**
- **Hydration safety:** server and browser format with the same language **and time zone**, passed in openly. A plain `toLocaleString()` uses the server's language on the server and the device's language in the browser.
- Translations loaded from a CDN without a deploy need versions, like an API.
- Set `lang` on `html` (and on foreign words inside the text), so screen readers pronounce them correctly.

**Red flags:**
- `"You have " + n + " items"`.
- Choosing the language from the IP address, with no way to change it.
- One huge JSON file with every language, loaded everywhere.

**Follow-up:** *German strings are longer and a button breaks. Whose bug is it?*

**Answer:** The design system's. Components must still work when text gets longer: no fixed widths for text, planned line breaks or cutting, and visual tests with the pseudo-localised text. Fix it once in `@pulse/ui`.

**Follow-up:** *Raju's account says Hindi, but he opens a friend's link to `/es/drops/mega`. Which language?*

**Answer:** The URL wins for that page, because it is what was shared, and search engines need fixed URLs. Show a small "View in Hindi?" message that does not block the page, and remember his choice. Never redirect automatically on every visit.

**Follow-up:** *How do you stop bundle size growing with each locale?*

**Answer:** Load one language, split by page. Compile messages in advance, so the browser does not need the message parser (FormatJS supports this; check its docs). Translate in Server Components where text is not interactive. In CI, set a size limit for messages on each page.

---

### Q52. Seven teams, two apps: micro-frontends or a monorepo modular monolith?

> **The idea:** The real question is which problem you're solving. Separate releases at runtime cost a lot, so choose them only when teams cannot share a release.

**Short answer:** For PulseStream, use a **monorepo modular monolith**. Use pnpm workspaces with Turborepo or Nx, and one package per feature with enforced boundaries. Add CODEOWNERS, CI that runs only what changed with a remote cache, and feature flags. Then deploy and release are separate.

Micro-frontends (Module Federation) give you **separate deploys at runtime**. You pay a price. You need one shared React and must keep versions the same. Some failures appear only when parts join. You get duplicated code and harder testing.

They are worth it when teams really cannot share one release. Examples are a company you bought, a different framework, an old app that you are replacing, or dozens of teams.

**Full answer:**

"We need micro-frontends," says a team lead. "We always wait for the others."

"What do you wait for?" asks the candidate.

"For their tests."

"Then let's repair the waiting first."

Ask which problem you are solving. "Teams get in each other's way" has cheaper fixes than joining apps at runtime:

| Problem | Monorepo fix | Micro-frontend fix |
|---|---|---|
| Slow CI | Affected-only builds, remote caching | Separate pipelines |
| Unclear ownership | CODEOWNERS, a package per feature | A repo per team |
| Teams import each other's internals | Boundary lint fails the build | Runtime contracts |
| Release waits for others | One main branch, a merge queue, flags | Separate deploys |
| A different framework or an old technology | Hard | **Where micro-frontends do well** |

The costs, in detail:

- Two copies of React on a page cause "invalid hook call" errors and contexts that do not connect.
- To share one React, every remote must match the host's version. So the React 19 upgrade (Q57) needs teams to work together anyway.
- A remote can ship a breaking change at 3 p.m. and break the host in production, without any failed build.
- Duplicate libraries cost Geeta data.
- Two versions of `@pulse/ui` can appear on one page.

The decision as a flowchart. It checks the cheaper fixes first:

```mermaid
flowchart TB
  p["Teams step on each other"] --> q1{"Slow CI, unclear ownership<br/>or teams importing internals?"}
  q1 -->|"yes"| mono["Monorepo modular monolith<br/>boundaries, affected CI, CODEOWNERS"]
  q1 -->|"no, releases wait for others"| q2{"Can the teams share one train<br/>with a merge queue and flags?"}
  q2 -->|"yes"| mono
  q2 -->|"no, an acquisition, another framework,<br/>a legacy strangle or dozens of teams"| route["Route-level split first<br/>Front Door path routing"]
  route --> mfe["Component-level Module Federation<br/>only for a real product need"]
```

What PulseStream built ([Chapter 17](#react-architecture)):

- one pnpm workspace with Turborepo;
- `apps/web` (Next.js) and `apps/board` (Vite);
- feature packages for each team, and shared `ui`, `data` and `schemas` packages;
- lint rules: features may import shared packages, but not each other;
- flags in **Azure App Configuration**.

The only split similar to a micro-frontend was the old CRA admin during its move (Q56). It was served under `/admin` with Front Door path routing: a **vertical split** by path, with no shared runtime.

**What great candidates add:**
- **Conway's law**: draw package boundaries to match the team structure that you want.
- Health of boundaries: checks of the dependency graph, circular dependencies, and the share of PRs that touch the packages of several teams.
- Split by page path first, before joining components at runtime.

**Red flags:**
- "Micro-frontends, because we have microservices."
- Forgetting that there must be only one React.
- A monorepo without boundaries: a big mess that builds quickly.

**Follow-up:** *Team Insights says, "We can't deploy because Team Checkout's tests are broken." Fix it without micro-frontends.*

**Answer:** Pipelines that run only what is affected run Insights' tests, plus the users of any changed shared package. They do not run Checkout's tests. A merge queue keeps broken code off the main branch. Flaky tests (random failures) are set aside with an owner and a deadline ([Chapter 14](#react-testing)).

**Follow-up:** *PulseStream acquires a company whose checkout is written in Vue. Now?*

**Answer:** Now joining separate apps makes sense: a different framework, team and release process. Start by splitting by path through Front Door. Share design tokens as CSS variables, and sign-in through the BFF cookie. Join at component level only if the product really needs it.

**Follow-up:** *How do you stop shared packages becoming a dumping ground?*

**Answer:** Each shared package has an owner team. It has a public API exported only through `index.ts` (enforced by lint). It has a "rule of two": code becomes shared when two users need it, with docs and tests. Review every quarter, and delete what nobody imports.

---

## Performance and operations

### Q53. How do you govern frontend performance across teams with Core Web Vitals and RUM in Application Insights?

> **The idea:** Speed stays good only when someone owns each number. Measure real users and stop changes that make things worse.

**Short answer:** Make speed a requirement with **owners**.

- Collect real-user LCP, INP and CLS at the 75th percentile, split by page, device type, network and app version. Send them to Application Insights.
- Set budgets (limits) for each page: Web Vitals plus JavaScript size.
- Give every page an owner team.
- Stop regressions (things getting worse) in CI with lab checks and bundle budgets.
- Review real-user data every week.

Set the budgets for Geeta, not for an average laptop.

**Full answer:**

Google's "good" limits at p75 are: **LCP** ≤ 2.5 s, **INP** ≤ 200 ms (it replaced FID as a Core Web Vital in 2024) and **CLS** ≤ 0.1. Lighthouse in CI is a **lab** test with one device and no real interactions.

Real-user monitoring (RUM) shows the truth. During the Mega Drop, lab scores were excellent, while real-user INP on cheap Android phones was about 700 ms ([Chapter 11](#react-performance)).

**src/telemetry/vitals.ts** (shape only: check the current `web-vitals` and Application Insights JavaScript SDK packages)
```ts
import { onCLS, onINP, onLCP, type Metric } from "web-vitals";
import { appInsights } from "./appInsights";
import { appVersion, deviceClass, routePattern } from "./dimensions";

function report(metric: Metric): void {
  appInsights.trackEvent({
    name: "WebVital",
    properties: {
      metric: metric.name,
      value: metric.value,
      rating: metric.rating,
      route: routePattern(window.location.pathname), // "/drops/:id", never raw URLs
      deviceClass: deviceClass(),
      appVersion,
    },
  });
}

export function startVitals(): void {
  onLCP(report);
  onINP(report);
  onCLS(report);
}
```

```kusto
customEvents
| where timestamp > ago(7d) and name == "WebVital" and tostring(customDimensions.metric) == "INP"
| extend value = todouble(customDimensions.value), route = tostring(customDimensions.route),
         device = tostring(customDimensions.deviceClass)
| summarize p75 = percentile(value, 75), samples = count() by route, device
| where samples > 500
| order by p75 desc
```

"Who looks after the speed of the Drop page?" asks Meera.

"Everybody," says the candidate.

Meera waits with her pen in her hand. "And who gets the call?"

**Governance**, which is what the interviewer is really asking about:

| Mechanism | PulseStream's version |
|---|---|
| Budgets | For each page: p75 LCP, INP, CLS on mobile, plus compressed JavaScript for the first chunk |
| Owners | A list links each page to a team. Alerts go to the owner |
| Gates | Bundle size change and Lighthouse CI on every PR. Going over budget needs a speed owner's approval |
| Real-user alerts | p75 INP over budget for two days on a top-20 page opens a ticket |
| Releases and user groups | Data tagged with `appVersion` and compared between rings. Users like Geeta have their own budget |

**What great candidates add:**
- **Keep few different values**: group page paths into patterns, or dashboards become useless and expensive.
- Check how Application Insights sampling treats custom events, and keep enough samples for pages with little traffic.
- Third-party scripts count too: marketing's tag manager is part of your INP.

**Red flags:**
- Managing speed only with the Lighthouse score.
- Averages instead of percentiles.
- "Everyone owns performance", so nobody does.

**Follow-up:** *Lab is green but field INP on the Drop page is 450 ms on low-end Android. Find the cause.*

**Answer:** Use attribution (finding the cause).

- The `web-vitals` attribution build reports which element was used and splits the time into input delay, processing and drawing.
- The Long Animation Frames API names the scripts.
- Group by element, then repeat it with a slowed CPU and React's Performance Tracks.

A long input delay usually means a long task from a third-party script. Long processing means a big re-render. A long drawing time means a large DOM update.

**Follow-up:** *Marketing wants a new tag on every page. How do you decide?*

**Answer:** Set a budget and run a test. Load the tag late, give it to part of the users (A/B test), and compare p75 INP, LCP and conversion. Say it costs 60 ms of INP on cheap phones on the Drop page.

Then it is a business trade-off that Rajesh and marketing leaders must approve, not a silent merge.

**Follow-up:** *How do you stop slow creep that no single PR causes?*

**Answer:** Weekly charts for each page, and **ratcheting budgets**: when a page gets faster, its budget gets stricter. Add a fix-it period each quarter, and a Web Platform review for new dependencies above a size limit.

---

### Q54. Design frontend observability: errors, source maps and correlation with backend traces.

> **The idea:** Catch errors at every level and give each request one ID. Then you can follow a user's tap all the way to the database.

**Short answer:** Catch errors at every level:

- React 19's root callbacks (`onCaughtError`, `onUncaughtError`, `onRecoverableError`);
- error boundaries to recover;
- global handlers for everything else.

Upload **hidden source maps** (files that map built code back to your code) for each release. Pass **W3C Trace Context** (the `traceparent` header) from the browser through the BFF to ASP.NET Core. Then one tap, its API calls and its SQL queries form one end-to-end transaction in Application Insights.

Tag everything with the app version, remove personal data (PII), and alert on new kinds of errors after deploys.

**Full answer:**

Raju taps "Buy", the spinner never stops, and he leaves. Amit's dashboards show no problem, because nothing reached the API. Frontend data shows the tap, the error or failed chunk, and any backend trace.

```mermaid
sequenceDiagram
  participant B as Browser app
  participant F as Azure Front Door
  participant A as ASP.NET Core API
  participant AI as Application Insights
  B->>F: POST with traceparent header
  F->>A: forward, header kept
  A-->>B: 409 sold out
  B->>AI: dependency and exception, same operation id
  A->>AI: request and SQL spans, same operation id
```

**src/main.tsx** (PulseBoard)
```tsx
import { createRoot } from "react-dom/client";
import { appInsights } from "./telemetry/appInsights";
import { App } from "./App";

type Kind = "uncaught" | "caught" | "recoverable";

const report = (kind: Kind) => (error: unknown, info: { componentStack?: string }) =>
  appInsights.trackException({
    exception: error instanceof Error ? error : new Error(String(error)),
    properties: { kind, componentStack: info.componentStack ?? "" },
  });

createRoot(document.getElementById("root")!, {
  onUncaughtError: report("uncaught"),       // nothing caught it
  onCaughtError: report("caught"),           // an error boundary showed a fallback
  onRecoverableError: report("recoverable"), // React recovered on its own
}).render(<App />);
```

The Application Insights JavaScript SDK (check the current package and React plugin) is set up like this:

- W3C distributed tracing;
- the API domain enabled for cross-origin linking;
- cookies off;
- a telemetry initializer (code that runs on each record) that adds the version and removes emails, tokens and query strings.

On Next.js, OpenTelemetry through `instrumentation.ts` sends render, Server Function and fetch steps into the same trace ([Observability](#services-observability)).

**Source maps:** build hidden maps (Vite `build.sourcemap: "hidden"`, so no `sourceMappingURL` is shipped). Upload them for each release to private storage, named by commit SHA. Let Application Insights use them from a storage container to show readable error stacks (check Microsoft Learn for the setup).

**What great candidates add:**
- **Release health**: the share of sessions without crashes and new error types for each version. A new error type that hits many users in the first hour alerts the team that deployed.
- The CORS policy of the API must allow `traceparent`, or the linking fails from the first day.
- Reduce noise: ignore errors from browser extensions, fix "Script error." with `crossorigin` and CORS on scripts from other domains, and limit the rate for each session.

**Red flags:**
- Source maps made public by accident.
- Logging request bodies or tokens "for debugging".
- No shared ID between frontend and backend telemetry.

**Follow-up:** *After a deploy, `ChunkLoadError` jumps to 3% of sessions. What happened?*

**Answer:** Version skew: tabs opened before the deploy ask for chunks that the deploy deleted (Q55). Tag errors with the **browser's** app version, and you will see that every failing session runs the old build.

**Follow-up:** *Browser and API spans land in separate operations. Why?*

**Answer:** Usually the API domain is not enabled for cross-origin linking, so no `traceparent` is sent. Or a gateway (APIM, Front Door rules) removes the header. Or the backend expects another format. Check the request in DevTools, then follow the header step by step.

**Follow-up:** *Legal asks whether you record what users type. How do you guarantee you don't?*

**Answer:** By design:

- no input values in events;
- a removal function in the telemetry initializer, with unit tests;
- hidden IP addresses;
- no session recording on checkout or chat;
- a written list of events, fields and how long you keep them.

Show the legal team the code, not a promise.

---

### Q55. How do you deploy PulseStream's frontends with zero downtime and handle version skew?

> **The idea:** Old and new versions run side by side during a release. Your design must let both work.

**Short answer:** Separate **deploy** from **release**, and expect old and new code to run next to each other for days.

- Keep hashed assets unchanged, and **keep the assets of old builds**.
- Serve HTML with `no-cache`.
- Change APIs with expand, then contract.
- For Next.js, use the same Server Actions encryption key on all instances, and use the framework's skew protection.
- Swap App Service slots, or move Container Apps revisions in rings.
- In the browser, notice new versions, refresh at a safe moment, and reload once if a chunk fails to load.

**Full answer:**

Manoj's problem in year 4 was a wave of errors from old tabs after every deploy ([Chapter 16](#react-azure-deploy)). Priya keeps PulseBoard open for days. **Version skew is the normal state of a web app.**

"Let's deploy at three in the night," says the candidate. "Nobody's there."

"Priya's tab is there," says Manoj. "It's been open since Monday."

| Skew | Symptom | Fix |
|---|---|---|
| Old JS asks for deleted chunks | `ChunkLoadError` | Keep hashed assets for days; reload-once handler |
| Old client, new API | 400s, missing fields | Expand, then contract. The rule: the new API still works with the previous version (N−1) |
| Old client, new Server Action IDs | Buttons that do nothing | Next.js skew protection (`deploymentId`; check the docs), a new-version message |
| Instances with different keys | Actions fail on some instances | Same build everywhere; a shared Server Actions encryption key (see the self-hosting docs) |
| Half-finished features | Broken screens during rollout | Deploy switched off; release with Azure App Configuration flags |

**src/lib/lazyWithReload.ts**
```ts
import { lazy, type ComponentType } from "react";

const KEY = "pulse:chunk-reload-at";

export function lazyWithReload<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  return lazy(async () => {
    try {
      return await load();
    } catch (error) {
      const last = Number(sessionStorage.getItem(KEY) ?? 0);
      if (Date.now() - last > 60_000) {        // at most one reload a minute: no loops
        sessionStorage.setItem(KEY, String(Date.now()));
        window.location.reload();
        return new Promise<never>(() => {});   // the page is going away
      }
      throw error;                              // the route's error boundary shows a fallback
    }
  });
}
```

Vite also fires a `vite:preloadError` event when a dynamic import fails. PulseBoard checks `/version.json` with `cache: "no-store"` every few minutes and when the tab gets focus. It shows a small "New version available" message and refreshes on the next page change.

On the server side ([Deployments](#services-deployments)):

- PulseStream Web deploys to an **App Service staging slot**, warms up, runs basic tests and swaps. Or it moves **Container Apps revisions** 5% → 25% → 100%, comparing errors and INP by version.
- PulseBoard deploys to Static Web Apps in one step. Hashed assets are also kept in storage behind Front Door. So the chunks of build 41 live longer than build 42's release (check how your host treats old files).
- Before big Drops, the team agrees with Rajesh on a period with no deploys.

**What great candidates add:**
- **N−1 in both directions**: a rollback also creates version skew. For example, a tab with build 42 then talks to the servers of build 41.
- WebSocket and SignalR clients must reconnect even when the server has a new version.
- A **minimum client version** set on the server forces a refresh when an old client would be unsafe.

**Red flags:**
- "We deploy at night." 100 million daily users live in all time zones.
- Deleting old assets on every deploy.
- A breaking API change in the same release as the client that needs it.

**Follow-up:** *Rename `price` to `priceMinor` in Amit's API. Sequence it.*

**Answer:**

1. Expand: the API returns both fields.
2. Ship a client that reads `priceMinor`, with a fallback to `price`.
3. Wait until real-user data shows no older clients, plus extra time for tabs that stay open.
4. Contract: remove `price`.

Each step is deployed and rolled back on its own.

**Follow-up:** *A bad release goes out during a Drop. How do you roll back, and what still breaks?*

**Answer:** Swap the slot back, or move the revision traffic. The old build is still running, so you only change traffic and do not rebuild. Clients that loaded the bad build may still ask for its chunks and actions.

That is why the assets of both builds stay available. With a feature flag, you would not need the rollback at all.

**Follow-up:** *Priya's tab is nine days old and the API now requires a field it doesn't send. What should happen?*

**Answer:** The API returns a clear, typed "client too old" error. The fetch wrapper saves any unsaved draft on the device and asks her to refresh. Never fail silently, and never lose a creator's draft.

---

## Migrations and big decisions

### Q56. PulseBoard's admin area is Create React App with class components. Migrate it to Vite and hooks without a feature freeze.

> **The idea:** Change one thing at a time and keep the app ready to release. Then you always know which change caused a problem.

**Short answer:** Change **one thing at a time**, and keep the main branch ready to release.

1. Change the build tool first (CRA → Vite, Jest → Vitest) with very few code changes, checked by the same end-to-end tests.
2. Then remove the APIs that React 19 dropped.
3. Then change class components to hooks **in order of priority** (how often they change × how many bugs they have), as teams work on them, with behaviour tests. Never all at once.

Error boundaries stay classes.

**Full answer:**

Create React App has been deprecated since 14 February 2025. The admin area has about 200 class components, HOCs and a slow build, and Mohan still needs three features this quarter.

```mermaid
flowchart LR
  A["E2E safety net"] --> B["CRA to Vite<br/>Jest to Vitest"]
  B --> C["Remove APIs<br/>React 19 dropped"]
  C --> D["Classes to hooks<br/>by priority"]
  D --> E["Data via<br/>TanStack Query"]
  E --> F["Delete shims"]
```

**vite.config.ts**
```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  envPrefix: ["VITE_", "REACT_APP_"],                       // temporary: old names keep working
  server: { proxy: { "/api": "http://localhost:5080" } },   // replaces src/setupProxy.js
  build: { outDir: "build", sourcemap: "hidden" },          // same folder: deploy job unchanged
});
```

`index.html` moves to the root without `%PUBLIC_URL%`, and a codemod changes `process.env.REACT_APP_*` to `import.meta.env`. Then come the things that block React 19: string refs, legacy context, `ReactDOM.render`, `defaultProps` on function components and `propTypes`.

Class components **still work in React 19**. So the goal is not to convert all of them, but to convert the ones that change often.

| Class API | Hooks | Trap |
|---|---|---|
| `componentDidMount` + `componentWillUnmount` | `useEffect` with cleanup | Strict Mode runs setup → cleanup → setup in development |
| `componentDidUpdate(prevProps)` | Effect dependencies | Most "update when a prop changes" code is really derived state or a `key` reset |
| `getDerivedStateFromProps` | Compute in render, or `key` | Copying props into state |
| `shouldComponentUpdate` | `memo`, or the React Compiler | Custom comparisons that hide bugs |
| `componentDidCatch` | **No hook equivalent** | Keep a class error boundary |

"Can't we do the build tool, React 19 and the hooks in one go?" asks Mohan.

"We can," says the candidate. "And when a button breaks, which of the three was it?"

Mohan thinks about his three features. "One after the other, please."

There is a rule that avoids a feature stop: **new code is modern; old code becomes modern when someone touches it or when it has high priority.** Each step goes to a preview environment, then an internal ring, then everyone. Feature teams keep merging.

**What great candidates add:**
- **Do not combine migrations.** CRA → Vite, 18 → 19, classes → hooks and Pages → App Router are four projects. If you combine them, every bug has four possible causes.
- Keep the old build ready to run for a week, for rollback.
- A clear "done" rule for each file, measured every week.

**Red flags:**
- "Let us rewrite it in Next.js." A rewrite loses years of fixes for rare cases, and it stops new features anyway.
- Changing `componentDidUpdate` line by line into effects that copy props.
- Changing the build without end-to-end tests to protect you.

**Follow-up:** *A converted component fires "admin_viewed" twice in development. Is the migration broken?*

**Answer:** No. Strict Mode runs setup → cleanup → setup in development and never changes production ([Chapter 5](#react-effects)). But it suggests that page-view analytics belongs in one hook at route level that removes duplicates for each page change. Do not turn off Strict Mode to hide it.

**Follow-up:** *Forty tests fail after moving from Jest to Vitest. Approach?*

**Answer:** Sort them by cause:

- module mocking (`jest.mock` → `vi.mock`, which moves code up differently);
- fake timers;
- global settings of the test environment;
- the format of snapshots.

Fix each group once, with a codemod where possible. Rewrite tests that check internal details so they check behaviour. You needed that anyway before converting classes.

**Follow-up:** *Halfway through, Mohan needs a big new admin screen. Class or hooks?*

**Answer:** Hooks, TypeScript and TanStack Query. New code never adds to the list of old work. So the old area gets smaller every sprint, without stopping new features.

---

### Q57. Govern the React 18 → 19 upgrade across seven teams and two apps.

> **The idea:** Treat a big upgrade like a planned project. Warnings come first, then fixes, then a release to small groups.

**Short answer:** Run it as a planned programme:

1. **List** the apps, shared packages, peer version ranges of third parties and uses of removed APIs.
2. Move everything to **React 18.3**, which warns about what 19 removes.
3. Fix with **codemods and lint**.
4. Make **shared packages work with both versions**.
5. Upgrade apps in **rings** (groups of users, one after another), comparing errors and INP by version.
6. Keep one React version in each app.

Use the new features of 19 **after** the upgrade, not during it.

**Full answer:**

The special point for PulseStream: **PulseStream Web already runs React 19**, because Next.js App Router includes it. PulseBoard and its admin area are on 18. So `@pulse/ui` and `@pulse/data` must work on both until the end ([Chapter 17](#react-architecture)).

What changes in real code:

- `propTypes` and `defaultProps` on function components, string refs, legacy context and `ReactDOM.render`/`hydrate` are removed;
- `react-test-renderer` is deprecated;
- errors caught by boundaries are no longer thrown again, and new root options report them;
- TypeScript types are stricter. For example, `useRef` needs an argument. Ref callbacks that return a value by accident are reported, because callbacks can now return a cleanup.

Check the upgrade guide for the full list.

```mermaid
flowchart LR
  A["Inventory"] --> B["React 18.3<br/>fix warnings"]
  B --> C["Codemods and lint"]
  C --> D["Shared packages<br/>tested on 18 and 19"]
  D --> E["Ring 1<br/>admin, staff"]
  E --> F["Ring 2<br/>beta creators"]
  F --> G["Ring 3<br/>all creators"]
```

```bash
# Shape only: check the React 19 upgrade guide for the current commands
npx codemod@latest react/19/migration-recipe ./apps/board/src
npx types-react-codemod@latest preset-19 ./apps/board/src
```

| Piece | At PulseStream |
|---|---|
| Owner | Karan's Web Platform team runs it; each team fixes its own packages |
| Single version | One React per app, pinned at the workspace level, so no page loads two |
| Shared packages | A peer range covering 18.3 and 19, with CI running both |
| Rollout | Rings by audience; error rate, crash-free sessions and INP by `appVersion` |
| Exit | Shared packages drop 18; the 18 CI job is deleted |

**What great candidates add:**
- **18.3 first**: it is 18.2 plus warnings for everything that 19 removes, so teams fix problems on a working version.
- Third-party libraries decide how long it takes. Find the slowest one on the first day.
- Anything that runs React's server packages must also have at least the React2Shell safe versions (19.0.4, 19.1.5, 19.2.4 or later).

**Red flags:**
- One huge PR across seven teams.
- No plan for shared packages, which ends with two Reacts in one bundle.
- "Tests pass, ship it to everyone."

**Follow-up:** *A charting library declares a React 18-only peer range and is unmaintained. Options?*

**Answer:** In this order:

1. Test it on 19 (often only the listed version range is old), and override it with a written exception.
2. Send the fix to the library's own project.
3. Wrap it behind an adapter (a thin layer), as with ChartKit in [Chapter 4](#react-refs), so replacing it changes one file.
4. Replace it if it uses removed APIs.

Set a time limit, so one library cannot block seven teams.

**Follow-up:** *Two weeks into Ring 2, the error rate on 19 is 0.3% higher. Roll back?*

**Answer:** Read the errors first. React 19 reports errors differently, so part of the rise may be old errors that you can **now see**. Compare the types of errors, not the numbers. For real regressions, roll the ring back (a deploy), fix and try again. Newly visible bugs are a good thing to fix.

**Follow-up:** *Swati's snapshot tests use `react-test-renderer` and flood CI with warnings. Plan?*

**Answer:** Do not block the upgrade because of them. Move to behaviour tests with React Testing Library, team by team, starting with the most broken. Delete snapshots that nobody reads. They are why checkout once broke while 1,900 tests passed ([Chapter 14](#react-testing)).

---

### Q58. A new enterprise programme is starting: an internal creator-operations platform with hundreds of forms and workflows. React or Angular?

> **The idea:** Neither framework wins on its own. Decide from the work, the people and the rules you can manage, and say what would change your answer.

**Short answer:** Both can succeed. So decide from the shape of the programme, the people and how well you can manage rules, not from personal taste.

- **Angular** includes everything and makes choices for you (router, forms, HTTP, dependency injection, CLI and update tools). So many teams work the same way, which suits large internal apps with many forms.
- **React** has a smaller core, a huge set of libraries and Next.js for public pages. But it needs a platform team to choose and enforce the set of tools.

PulseStream already has that standard way, a React design system and seven React teams. So **React** is the lower-risk answer here. Then say what would change your answer.

**Full answer:**

The interviewer is testing if you can run a **decision**. Describe the case: internal, with sign-in, forms and processes, a life of five years, no SEO, and an existing React monorepo, `@pulse/ui`, shared Zod schemas, CI and observability.

| Criterion | Weight | React (with the paved road) | Angular |
|---|---|---|---|
| Forms-heavy internal apps | High | Strong with React Hook Form and Zod, which you put together | Strong from the start: typed forms, DI, router |
| Consistency across teams | High | Needs a platform team and lint, which already exist | Strong by default |
| Reuse of existing work | High | Direct | Low: new bindings and data layer |
| Skills and hiring | Medium | Seven React teams | Retraining or hiring |
| Long-term upgrades | Medium | You coordinate many libraries | Coordinated releases and update tooling |

**Recommendation:** React, written down in an ADR. Reuse and skills matter most, and React's usual weakness, too many choices, is already solved. These would change the answer:

- an outside team that knows Angular well and React little will build most of it;
- it is a separate programme in the organisation that shares no code;
- there is already a lot of Angular code to build on ([the Angular track](#ng-story) shows a well-run Angular platform).

If it is really close, build the same small piece in both for two weeks. Use a complex form, a table with pages, a process with permissions and two languages. Then score it with the table.

**What great candidates add:**
- **Total cost over five years**: upgrades, patching, hiring, training new people, design-system work.
- The two frameworks have become more similar (signals in Angular, compiler-driven speed in React). So the choice is more about libraries and the organisation than about what each can do.
- **Working together**: shared tokens as CSS variables and, where needed, Web Components. React 19 supports custom elements well.

**Red flags:**
- Taking sides like fans: "Angular is dead" or "React cannot do enterprise".
- Deciding from a speed test.
- Ignoring the existing code, skills and design system.

**Follow-up:** *Meera says, "We always use React." The vendor team only knows Angular. What do you do?*

**Answer:** Show the trade-off instead of winning an argument. Option one: React with paid time to learn, pair work and training on the standard way. Option two: Angular with a separate design-system version and less shared code.

Write both in an ADR and let Meera decide with full information. Then budget for the weak point of the choice.

**Follow-up:** *Can both live on one page?*

**Answer:** Technically yes, through Web Components or micro-frontends, but avoid it. You would have two runtimes, two ways of detecting changes and double the upgrades. Split by application or route, with shared tokens, sign-in and navigation (Q52).

**Follow-up:** *Five years on, which choice is easier to undo?*

**Answer:** Neither is cheap to undo, so make a wrong choice less costly:

- keep business rules, Zod schemas and API clients in TypeScript packages that do not depend on a framework;
- keep tokens in CSS variables;
- write behaviour-level Playwright tests that do not care which framework drew the page.

Then a future migration rewrites only the screens, not the whole programme.

---

## Questions to ask your interviewer

- "How many teams ship to the same app, and how do they coordinate releases?"
- "What's your p75 INP on your most important route, and who owns it?"
- "How long did it take to patch React2Shell everywhere, and what changed afterwards?"
- "Which frontend architecture decision from two years ago would you undo?"

## Summary

- A principal answer compares options, recommends one and explains why.
- React can pause the render stage, but not the commit stage or your own slow function.
- Choose rendering, state and structure for each part of the product.
- Protect Server Functions, and have a plan to patch the framework fast.
- Give budgets and boundaries clear owners, and let tools check them.
- Make changes in small steps that you can undo.

## Next steps

- [Interview bank · Live coding, debugging and frontend system design](#react-interview-practical)
- [Chapter 17 · Architecture at scale and migrations](#react-architecture)

## Sources

- react.dev: *Preserving and Resetting State*, *useTransition*, *useDeferredValue*, *useSyncExternalStore*, *Activity*, *Rules of React*, *React Compiler*, *Server Components*, *Server Functions*, *createRoot*: https://react.dev
- React blog: *React 19*, *React 19 Upgrade Guide*, *React 19.2*, *React Compiler v1.0*, *Sunsetting Create React App*, and the December 2025 React Server Components security posts: https://react.dev/blog
- Andrew Clark, *React Fiber Architecture*: https://github.com/acdlite/react-fiber-architecture
- Next.js docs (Cache Components, `use cache`, `cacheLife`, `updateTag`, Server Actions, `instrumentation.ts`, self-hosting): https://nextjs.org/docs; *How to Think About Security in Next.js*: https://nextjs.org/blog/security-nextjs-server-components-actions
- NVD, CVE-2025-55182: https://nvd.nist.gov/vuln/detail/CVE-2025-55182
- web.dev, *Web Vitals* and *Interaction to Next Paint*: https://web.dev/articles/vitals, https://web.dev/articles/inp; `web-vitals`: https://github.com/GoogleChrome/web-vitals
- Microsoft Learn: Application Insights JavaScript SDK, Static Web Apps configuration, App Service deployment slots, Container Apps revisions, App Configuration feature flags, Front Door WAF: https://learn.microsoft.com/azure/
- TanStack Query: https://tanstack.com/query/latest; Zod: https://zod.dev; Vite: https://vite.dev
- FormatJS: https://formatjs.github.io; MDN `Intl`: https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Intl
- WAI-ARIA APG: https://www.w3.org/WAI/ARIA/apg/; WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Module Federation: https://module-federation.io; Turborepo: https://turborepo.com; Nx: https://nx.dev; CycloneDX: https://cyclonedx.org; Angular: https://angular.dev
