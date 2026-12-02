---
title: Interview bank · Tier 3, principal and architect
track: React
date: 2026-12-01
summary: Eighteen principal- and architect-level React questions, from Fiber, lanes and the React Compiler to RSC caching, React2Shell patch governance, version skew and large migrations, each with model answers, red flags and hard interviewer follow-ups.
---

## In short

This is the deep end of the React interview bank. [Tier 1](#react-interview-tier1) checked that you can build with React. [Tier 2](#react-interview-tier2) checked that you understand closures, rendering, state and data. Tier 3 asks something else: **can you be trusted with the whole frontend?** Seven teams, two apps, a CVSS 10.0 advisory at 2 a.m., and a migration that can't stop feature work.

Every answer in Q41–Q58 uses PulseStream at 100 million daily users: **PulseStream Web** on Next.js 16 App Router with React Server Components, and **PulseBoard**, the creator analytics dashboard, a Vite SPA with TanStack Query and React Router. Live coding and full frontend system design rounds are on [the practical page](#react-interview-practical).

## How principal-level answers differ

Tejas Iyengar, who leads PulseStream's Web Platform team, puts it like this: *"A senior engineer tells me how `useTransition` works. A principal tells me which of our screens should use it, what it can't fix, and how we'll know in production that it helped."*

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Internals** | "Fiber makes React fast" | Explains the mechanism, flags what's an implementation detail, and links it to everyday code |
| **Rendering** | "Use Next.js" | Picks CSR, SSR, SSG or RSC **per surface**, with costs: servers, attack surface, skills |
| **Performance** | "Wrap it in `useMemo`" | Field data at p75, budgets per route, an owner per budget |
| **Security** | "We validate input" | Treats Server Functions as public endpoints and runs patch governance for the framework |
| **Change** | Designs the end state | Designs the path: strangler steps, rings, kill switches, rollback |
| **People** | Solves it in one team | Builds a paved road for seven teams and writes ADRs |

```mermaid
flowchart LR
  A["Clarify<br/>which surface, which users"] --> B["Mechanism<br/>how React does it"]
  B --> C["Options<br/>at our numbers"]
  C --> D["Recommend<br/>and say why"]
  D --> E["Failure modes"]
  E --> F["Rollout<br/>reversible steps"]
  F --> G["Measure<br/>RUM, errors, budgets"]
```

> **Watch out!** Some answers touch React internals: fiber fields, lane names, how often the scheduler yields. These are **implementation details** that change between versions. Say so out loud: *"Conceptually it works like this; the exact names are internal."* False precision is a red flag; knowing the concept and its consequences is the signal.

Next.js route files and tool config files use default exports because the tools require it. Everything else uses named exports.

---

## Fiber, concurrency and reconciliation

### Q41. Walk me through React Fiber end to end. What happens between `setState` and pixels on the screen?

**Short answer:** Every component instance and host element is a **fiber**: an object that is both a tree node and a **unit of work**. `setState` queues an update on the fiber with a **lane** (a priority) and schedules the root. The **render phase** walks a **work-in-progress** copy of the tree, calling components and diffing their output in small units it can pause between. The **commit phase** then applies every DOM change in one synchronous pass, swaps the two trees (double buffering) and runs layout effects. `useEffect` runs afterwards, usually after paint.

**Full answer:**

Ira Deshpande's first app froze typing for 300 ms whenever the comments panel re-rendered ([Chapter 1](#react-how-it-works)). The old reconciler was recursive: once started, it couldn't stop. Fiber turned that recursion into a loop over linked objects, so React can pause, hand the main thread back to the browser, and resume.

**A fiber, conceptually** (simplified; real fields differ by version):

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

Two everyday consequences: **hooks are a linked list** matched by call order, which is the whole reason for the Rules of Hooks; and **`childLanes`** lets React skip a subtree with no pending work (a "bailout").

**Double buffering.** React keeps a **current** tree (on screen) and a **work-in-progress** tree (the next frame), linked through `alternate`. Commit swaps one pointer on the root. Like a game drawing the next frame off-screen, users never see a half-built tree.

**Render phase: pure and interruptible.** The concurrent work loop performs one unit of work at a time (`beginWork` going down calls your component and reconciles its children; `completeWork` coming up prepares DOM nodes off-screen) and checks `shouldYield()` between units. The time slice is a few milliseconds; the exact number is internal. Because render can be paused, restarted or thrown away, **it must be pure**, which is why Strict Mode calls components twice in development.

**Commit phase: synchronous.** Mutation (DOM writes, old refs detached) → swap `root.current` → layout (refs attached, `useLayoutEffect`, `componentDidMount`), all before paint → passive effects (`useEffect`), usually after paint. If a discrete interaction such as a click caused the render, React may flush passive effects earlier so the next event sees consistent state.

**Lanes.** Each update gets a bit in a bitmask. Conceptually there are lanes for discrete input, continuous input (scroll, pointer move), default updates, transitions, Suspense retries and idle work. Bitmasks make batching cheap and let React ask "is anything urgent pending below here?" When urgent work arrives mid-render, React drops the work-in-progress, does the urgent work, then restarts the lower-priority render on the new state.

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

React 19.2's **Performance Tracks** in Chrome DevTools show scheduler work grouped by priority, plus a Components track. That's how Tejas proved the Mega Drop chat input rendered as blocking work while the product grid rendered as a transition ([Chapter 11](#react-performance)).

**What great candidates add:**
- They separate the **concept** (units of work, two phases, priorities) from the **implementation** (field names, lane bits, slice length).
- React yields *between* fibers, not inside your function: one 200 ms component still blocks for 200 ms.
- They connect internals to rules: purity (render can repeat), hook order (a linked list), keys (fiber identity).

**Red flags:**
- "Fiber makes React multi-threaded." It's all on the main thread.
- "The virtual DOM diff makes React fast." The diff is a cost; the win is doing less work and scheduling it well.
- Thinking commit can be interrupted.

**Follow-up:** *A transition render is halfway done when Kunal types in chat. What happens to the half-built tree?*

**Answer:** The keystroke gets a discrete-input lane, which outranks the transition. At the next yield point React **discards the work-in-progress tree** (never visible, so nothing leaks), renders and commits the keystroke, then restarts the transition from the new current tree. If urgent updates never stop, the transition can be starved for a while; React eventually treats long-waiting lanes as expired and forces them through, but don't rely on exact timing.

**Follow-up:** *Why isn't commit interruptible? Wouldn't that help INP?*

**Answer:** The DOM must never show a half-applied update; refs and layout effects would see an inconsistent tree. Commit is normally short because render already worked out the changes. A slow commit usually means **too many DOM changes** (5,000 chat messages) or heavy layout effects: fix it with virtualisation or by moving work out of `useLayoutEffect` ([Chapter 4](#react-refs)).

---

### Q42. How do concurrent rendering and transitions actually work, and where do they surprise teams?

**Short answer:** `startTransition` marks updates as **non-blocking**: React renders them in a transition lane, interrupts them for urgent input, and keeps already-visible UI on screen (instead of Suspense fallbacks) until the new UI is ready. `useDeferredValue` gives a lagging copy of a value so the expensive part renders in the background. The surprises: transitions don't make slow code fast, controlled text inputs can't be transitions, `setState` after `await` needs its own `startTransition`, and **external stores can tear** unless read through `useSyncExternalStore`, which makes their updates blocking.

**Full answer:**

During the Mega Drop, chat INP on low-end phones hit about 700 ms because typing and the product-grid filter shared one urgent render ([Chapter 11](#react-performance)). The fix split urgent from non-urgent:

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
  participant K as Kunal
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

Savita's slow phone simply skips the intermediate grid; a fast laptop shows each one.

| Surprise | What happens | Fix |
|---|---|---|
| "Transitions made it fast" | Each component still renders synchronously | Make it cheaper, virtualise, split it |
| A controlled text input set inside a transition | Characters appear late; the caret jumps | Keep input state urgent; defer the consumer |
| `useDeferredValue` with an unmemoised child | The urgent render re-renders the slow child anyway | Memoise the child, or use React Compiler |
| `setState` after `await` in an async transition | Not marked as a transition; renders as blocking | Wrap it in `startTransition` again (react.dev documents this) |
| A **newly mounted** Suspense boundary in a transition | Its fallback still shows | Place boundaries deliberately; use `isPending` |
| A mutable external store | **Tearing** | `useSyncExternalStore` |

**Tearing, in plain English.** React yields between fibers during a concurrent render. If components read a mutable store (a WebSocket-fed viewer count in a module variable), the store can change during a yield: components rendered before it show 41,200 viewers, components after it show 41,350. One frame, two truths. `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)` detects that the snapshot changed during render and re-renders **synchronously** so the tree agrees.

The trade-off principals name: the React docs say that if a store changes during a non-blocking transition, React falls back to a **blocking** render. Zustand and Redux use `useSyncExternalStore` in current versions, so you get tear-free reads but not transition behaviour for store updates. If a store-driven update must feel non-blocking, run the selected value through `useDeferredValue`.

**What great candidates add:**
- `getSnapshot` must return a **cached** value. Returning `state.drops.filter(...)` creates a new array per call and loops; use equality-aware selectors such as Zustand's `useShallow` or Redux's `createSelector`.
- `useDeferredValue(value, initialValue)` (React 19) for a cheap first render.
- Transitions are about **priority**, not threads or debouncing.

**Red flags:**
- Wrapping every `setState` in `startTransition` "for performance".
- Reading a global mutable store directly during render.
- "`useDeferredValue` reduces network requests." It defers rendering only.

**Follow-up:** *Isn't `useDeferredValue` just a debounce?*

**Answer:** No. A debounce always waits a fixed time, even on fast devices. `useDeferredValue` has no fixed delay: on Tejas's laptop the background render finishes almost at once; on Savita's phone it lags and skips values. It's interruptible and doesn't touch the network. For search against Sid's API you still debounce, or cancel with `AbortController`, the **fetch**, and defer the **render**.

**Follow-up:** *One transition updates both React state and a Zustand store. What does the user see?*

**Answer:** The React state part renders as a transition; the store notifies subscribers at once and their render is blocking. Users can briefly see the new store value beside the old React state, and the transition may lose its non-blocking behaviour. Keep the data that drives a transition in **one place**, then test with CPU throttling, because the glitch mostly appears on slow devices.

---

### Q43. Explain React's reconciliation heuristics. Where do they break down?

**Short answer:** A general tree diff costs roughly O(n³). React gets near O(n) with two heuristics: elements of a **different type** produce a different subtree (tear down, rebuild), and among siblings, **keys** say which child is which. Same type in the same position, or same key, means "update in place and keep state". The limits: state can't move between parents, wrapper changes remount, components defined inside components remount every render, index keys put state on the wrong item, and some reorders cost more DOM moves than necessary.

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

**Where it bites in a large codebase:**

1. **No cross-parent moves.** When a creator pins a comment, it moves from the main list to a "Pinned" section. Different parent, so React unmounts and remounts it, and Kunal's half-typed reply vanishes. Render both sections from one keyed list, or keep per-comment UI state outside the component, keyed by ID.
2. **Wrapper changes remount.** `isLive ? <LiveFrame><Player /></LiveFrame> : <Player />` moves `Player` to a different depth when the Drop goes live, and ClipKit restarts the video. Keep the tree shape stable; pass `isLive` as a prop.
3. **Components defined inside components** get a new type identity on every render:

```tsx
export function CreatorTabs({ creatorId }: { creatorId: string }) {
  function Stats() { // bug: a new component type on every render
    return <StatsPanel creatorId={creatorId} />;
  }
  return <Stats />; // remounts every time: state and effects reset
}
```

4. **Index keys.** The [Chapter 1](#react-how-it-works) bug: delete one comment and the half-typed reply jumps to its neighbour.
5. **Unstable keys** such as `key={crypto.randomUUID()}` remount every item on every render and lose focus.
6. **Reorder cost.** React's list algorithm makes one left-to-right pass, remembering the furthest old position it kept in place; items that now come before it are moved. Moving the **last** item to the **front** can move every other item, while moving the first to the end costs one move. Correct, not minimal. A 500-row leaderboard re-sorting every second shows it in the Profiler.

**What great candidates add:**
- Keys as a **deliberate reset** (`key={creatorId}` on a profile editor) instead of an effect that clears state.
- `<Activity mode="hidden">` (19.2) keeps hidden state without `display: none` hacks.
- Hydration is reconciliation against server HTML, where a mismatch is an error, not a quiet update.

**Red flags:**
- "React diffs the whole DOM."
- "Keys are just for performance." They're about **identity**, so correctness.
- `key={index}` on lists that reorder, insert or delete.

**Follow-up:** *Why not a real minimal tree-edit algorithm?*

**Answer:** It's roughly cubic; on a 10,000-node tree that's far too slow per update. The heuristics are nearly always right in real UIs, and keys plus lifting state give control when they aren't. It's a deliberate trade: predictable linear work and a few rules, instead of optimal but slow.

**Follow-up:** *Two lists render `CommentCard` with the same keys under different parents. Do they share state?*

**Answer:** No. Keys are compared only **among siblings of one parent**. They needn't be globally unique, and they can't teleport state.

**Follow-up:** *The chat drawer renders through a portal into `document.body`. How is it reconciled?*

**Answer:** By its place in the **React** tree. Context flows in, state is kept, and events bubble through React ancestors, so a click in the drawer reaches an `onClick` on a React parent whose DOM is elsewhere. That's why "click outside" handlers and focus traps need care with portals ([Chapter 4](#react-refs)).

---

### Q44. How does the React Compiler work conceptually? How would you adopt it across a large codebase, and what can't it fix?

**Short answer:** React Compiler 1.0 (stable since 7 October 2025) is a **build-time** transform. It analyses each component and hook, works out which values depend on which props, state and context, and inserts fine-grained memoisation of JSX, derived values and callbacks, even where manual `useMemo` can't go (after an early return, for example). It only optimises code that follows the Rules of React. Adopt it lint-first, then package by package with measurements. It can't fix slow algorithms, huge DOMs, waterfalls, bundle size or rule-breaking code.

**Full answer:**

**How it works, in plain English.** Think of a spreadsheet: each cell knows its inputs and recalculates only when they change. At build time the compiler (1) tracks **data flow** from props, state and context to derived values; (2) infers **mutability**, meaning where a value is created, might be mutated, and becomes effectively frozen (for example once passed to JSX); (3) groups code into **reactive scopes** that share inputs; and (4) emits code that caches each scope's output per component instance and reuses it while the inputs are unchanged. When nothing changed, a child receives the **same element with the same props**, so React can skip it: what `memo`, `useMemo` and `useCallback` did by hand, applied consistently. The emitted code is an implementation detail, not an API.

**The adoption plan for seven teams** ([Chapter 17](#react-architecture)):

| Phase | What | Exit criteria |
|---|---|---|
| 0 · Baseline | Field INP and LCP per route, Profiler traces of the 10 hottest interactions | Numbers recorded before any config change |
| 1 · Lint | `eslint-plugin-react-hooks` v6, `reactHooks.configs.flat.recommended`, everywhere | No new violations; old ones tracked per team |
| 2 · Pilot | One package (PulseBoard's chart widgets), or opted-in components | E2E green, no Profiler regressions |
| 3 · Rings | Package by package: PulseBoard, then PulseStream Web | Errors and INP by app version |
| 4 · Clean-up | Remove manual memoisation only where measured and safe | No behaviour change |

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

On Vite 8, `@vitejs/plugin-react` v6 dropped Babel, so PulseBoard enables the compiler through its preset with `@rolldown/plugin-babel` (shape only; check the plugin docs). An opt-in annotation mode and the `"use no memo"` escape hatch exist; check the exact spelling for your version.

| Can't fix | Why | What does |
|---|---|---|
| 5,000 chat messages in the DOM | Skipping renders doesn't shrink the DOM | TanStack Virtual |
| An O(n²) filter per keystroke | It still runs when inputs change | A better algorithm, `useDeferredValue`, a worker |
| A Context value changing every second | Consumers re-render when the value changes | Split contexts, or a store with selectors |
| Request waterfalls, bundle size | It optimises rendering only | Loaders, RSC, code splitting |
| Rule-breaking code, or hooks returning new objects every call | It skips unsafe code; unstable inputs never hit the cache | Fix the code or the library |

**What great candidates add:**
- Code that **accidentally relied on new identities** each render behaves differently once values are stable; test effects in the pilot.
- Keep manual memoisation where an effect's dependencies rely on it until verified.
- Apps don't compile `node_modules`; libraries may ship precompiled code.

**Red flags:**
- "Switch it on everywhere on Friday and delete every `useMemo`."
- "The compiler makes rule violations safe." It depends on the rules.
- No baseline, so nobody can say whether it helped.

**Follow-up:** *After enabling it, Mihir's "refresh stats" effect stopped firing when Anushka changes the date range. Why?*

**Answer:** The effect probably depended on an object that used to be **new every render**, so it re-ran after every render, including the date-range one. Now that object changes only when its real inputs change, and the date range wasn't one of them (the code read it from a ref or a mutable variable). Make the dependency honest (`range.from`, `range.to`) or move the fetch into TanStack Query with the range in the key. The compiler exposed a latent bug.

**Follow-up:** *How do you prove to Ira it was worth it?*

**Answer:** Before-and-after on the same interactions: Profiler commit counts and durations, field INP at p75 by route and device class, and errors by version during rollout. If INP doesn't move, say so; "1,200 manual memo calls deleted and a class of stale-callback bugs gone, performance neutral" is still a win. So is the organisational effect: "rules we hope people follow" become "rules the build checks".

---

## Server Components, Server Functions and rendering strategy

### Q45. Explain the RSC architecture end to end: the payload, the boundary, serialisation, server waterfalls and the caching layers in Next.js 16.

**Short answer:** Server Components run only on the server and render to the **RSC payload**: a streamed description of the tree holding Server Component output, **references** to Client Components (module, export, chunks) and the **props** passed to them. The browser builds the UI from it without downloading Server Component code. `"use client"` marks where the client module graph starts; whatever crosses it must be serialisable. Nested `await`s create server waterfalls. In Next.js 16 with Cache Components, caching is explicit: `"use cache"` with `cacheLife` and tags, per-request `cache()`, a prerendered shell, the router cache and the CDN.

**Full answer:**

PulseStream Web moved to the App Router because creator profiles shipped a 2.1 MB bundle and an empty shell ([Chapter 12](#react-server-components)):

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Next.js server
  participant A as PulseStream API
  B->>N: GET /c/anushka
  N->>A: profile and top posts, in parallel
  A-->>N: data
  N->>N: Server Components to RSC payload
  N->>N: payload and Client Components to HTML
  N-->>B: streamed HTML with the payload inlined
  B->>B: hydrate Client Components only
  B->>N: client navigation to /c/anushka/drops
  N-->>B: RSC payload only
```

**The payload** is inlined in the first HTML response so React can hydrate without a second request; client navigations fetch only the payload. So props passed to Client Components are paid for twice on first load (as HTML and in the payload), and big props slow every navigation.

**The boundary and serialisation.** `"use client"` makes a module and everything it imports client code. Server Components can still be passed **into** Client Components as `children` (the "donut" pattern), arriving pre-rendered. Props crossing the boundary must be serialisable: primitives, plain objects and arrays, `Date`, `Map`, `Set`, typed arrays, Promises, JSX and **Server Functions** as references; class instances and ordinary functions are rejected. Two principal points: **over-serialisation leaks data** (pass the creator's DB row and the payout account ID is in the page source, so map to a DTO), and **promises can cross**, so a Client Component can `use()` a fetch the server already started.

**Server waterfalls.** If the page awaits `getDrop` (120 ms) and only then renders `<Stock>`, which awaits `getStock` (90 ms), that's 210 ms. Start independent work first:

```tsx
const dropPromise = getDrop(id);   // both requests start now
const stockPromise = getStock(id);
const drop = await dropPromise;    // ~120 ms total; Stock receives stockPromise inside Suspense
```

Wrap `getDrop` in React's `cache()` so the page and `generateMetadata` share one call per request.

**Caching layers** with `cacheComponents: true` (the default for new Next.js 16.4 projects):

| Layer | Scope | Controlled by | PulseStream use |
|---|---|---|---|
| React `cache()` | One request | Wrapping a function | `getDrop` called twice, fetched once |
| `"use cache"` | Across requests, server | Directive, `cacheLife`, `cacheTag` | Creator header, hours, tag `creator:anushka` |
| Prerendered shell | Build and revalidation | Everything outside dynamic Suspense holes | Layout, nav, Drop description |
| Router cache | One tab | Next.js navigation | Back to a profile without a refetch |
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

After a bio edit, Parth's Server Action calls `updateTag` with the same tag so the editor reads their own write; `revalidateTag` now takes a profile as its second argument (the one-argument form is deprecated). Shape only: check the Next.js 16 docs.

**What great candidates add:**
- `cookies()` and `headers()` can't be read inside a `"use cache"` scope; read outside and pass arguments, which become part of the key.
- **Per-user data never goes in a shared cache entry.**
- `import "server-only"` makes an accidental client import of secret-touching code fail the build.

**Red flags:**
- "Server Components are just SSR." SSR makes HTML; RSC makes a payload, with or without SSR.
- Passing database rows to Client Components.
- "Next.js caches fetch by default." With Cache Components, caching is opt-in.

**Follow-up:** *Anushka gains 3,000 followers a minute. Someone calls `updateTag("creator:anushka")` on every follow. What happens?*

**Answer:** Her cached profile is invalidated 50 times a second, so it's never warm: a self-inflicted stampede on Sid's API ([Caching](#sd-caching)). Separate read-your-writes from freshness. The follower's own "Following" state is per-user, lives in a dynamic hole and updates instantly via `useOptimistic`. The public count is approximate ("40.1M") with a short `cacheLife` and no per-follow invalidation. Tags are for meaningful edits, such as a new bio.

**Follow-up:** *How do you find server waterfalls in production?*

**Answer:** Trace the render. Next.js supports OpenTelemetry via `instrumentation.ts`; fetch spans in Application Insights look like a staircase (sequential) or a comb (parallel). Add a review rule: at most two sequential backend calls before the shell flushes (Q54 covers tracing).

---

### Q46. After React2Shell, how do you secure Server Functions and govern patching across every React app?

**Short answer:** Two problems. **Your code:** every Server Function is a public HTTP endpoint, so authenticate, authorise, validate with a schema, rate-limit, make writes idempotent and return only what the caller may see, inside the function. **The platform:** React2Shell (CVE-2025-55182, 3 December 2025, CVSS 10.0) was unauthenticated remote code execution in React's own RSC packages, reachable through Server Function endpoints; no validation in your code could stop it. That needs **patch governance**: an inventory, an SBOM, alerts, a patch-and-redeploy target in hours, and WAF rules only as a stopgap.

**Full answer:**

**What happened** ([Chapter 15](#react-security)):

| Date | Event |
|---|---|
| 3 Dec 2025 | CVE-2025-55182: RCE via Server Function endpoints in `react-server-dom-webpack`, `-parcel` and `-turbopack` (19.0, 19.1.0–19.1.1, 19.2.0), reaching frameworks that bundle them, including Next.js 15 and 16 |
| Days later | Follow-up CVEs in the same code; the first patched versions (19.0.1, 19.1.2, 19.2.1) were still exposed |
| 11 Dec 2025 | CVE-2025-55184 and CVE-2025-67779 (DoS), CVE-2025-55183 (source-code exposure) |
| 26 Jan 2026 | CVE-2026-23864 (DoS) |
| Baseline | 19.0.4, 19.1.5, 19.2.4 and later |

The lesson: **your framework bundles React's server packages**, and follow-up advisories moved the safe baseline after the first patch, so you had to patch **again**, fast.

**Layer 1: harden every Server Function.** Parth's checkout reservation:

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

Paved-road rules: a hidden button isn't authorisation (action IDs are in the client bundle); `proxy.ts` is a coarse gate, not the check; no secrets captured in inline action closures; keep Next.js's origin checks for Server Actions and its allowed-origins setting tight (check the docs).

**Layer 2: patch governance.** Nikhil Bose's rule since December 2025: *"A critical advisory in an internet-facing framework is an incident, not a ticket."*

```mermaid
flowchart LR
  A["Advisory published"] --> B["Alerts and<br/>SBOM query"]
  B --> C["Hit list<br/>every app and environment"]
  C --> D["Stopgap<br/>Azure Front Door WAF rule"]
  C --> E["Patch and rebuild"]
  E --> F["Canary, all slots,<br/>preview environments"]
  F --> G["Verify fleet<br/>version telemetry"]
```

Before the advisory you need: an SBOM per deployable (CycloneDX or SPDX) from CI; an owner for every app, including the forgotten marketing microsite; a CI gate on known-vulnerable versions; servers reporting framework versions to Application Insights at startup; and an internal target ("critical and internet-facing: patched in production within 24 hours") rehearsed in drills.

**What great candidates add:**
- PulseBoard, a client-only SPA that doesn't run React's server packages, **wasn't exposed**. Attack surface is an architecture choice (Q48).
- Preview environments and idle slots are internet-facing too.
- They read the affected-version list themselves instead of "we're on 19, we're fine".

**Red flags:**
- "Our actions validate input, so we weren't affected."
- "The WAF rule is in; we'll patch next sprint."
- Nobody knows which app runs which framework version.

**Follow-up:** *`npm ls react-server-dom-webpack` shows nothing in your Next.js app. Safe?*

**Answer:** Not necessarily. Next.js ships compiled copies of React's server packages inside `next`, so they may not appear in the tree. Check the framework's advisory for fixed `next` versions and make the SBOM record the vendored React version. "Not in the lockfile" isn't "not in the build".

**Follow-up:** *The patch breaks one checkout E2E test at 11 p.m. Ship or wait?*

**Answer:** Weigh both risks in writing. An unauthenticated RCE outranks a degraded feature: ship, keep the WAF rule, flag off the affected flow if the break is real, fix forward. If it's flaky, prove it with a ten-minute manual run. Never leave a CVSS 10.0 open overnight because CI is red.

**Follow-up:** *How do you make the next one less painful?*

**Answer:** Shrink surface and time. Use Server Functions only where they earn their place, keep RSC off apps that don't need it, and WAF everything. Then automated dependency PRs, a pipeline where "patch" means an hour, canaries measured in minutes, and a quarterly framework-CVE drill.

---

### Q47. What are the real trade-offs between SSR, streaming SSR and partial prerendering?

**Short answer:** **SSR** renders HTML per request: good first paint and SEO, but TTFB waits for the slowest data and every request costs compute. **Streaming SSR** flushes the shell at once and streams Suspense boundaries as data arrives, with **selective hydration** prioritising what the user touches; but status codes are fixed before content exists. **Partial prerendering** serves a prebuilt **static shell** and fills **dynamic holes** in the same response: static TTFB with personal content, if you're disciplined about what's static. All three still pay for hydration.

**Full answer:**

The Mega Drop page has static parts (photos, description, creator header) and dynamic ones (live stock, Kunal's price, his cart, his follow state).

| | Classic SSR | Streaming SSR | Partial prerendering |
|---|---|---|---|
| **TTFB** | Slowest data source | Fast | Fastest: prebuilt shell |
| **Server cost** | Full render per request | Full render per request | Only the holes |
| **Status codes** | Easy | Fixed once the shell flushes | Decide before holes stream |
| **Main risk** | One slow API slows everything | Layout shift, "popcorn" UI | A dynamic read that makes the shell dynamic, or personal data in it |

```mermaid
sequenceDiagram
  participant B as Savita on a slow network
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

React's building blocks: streaming renderers (`renderToPipeableStream`, `renderToReadableStream`), selective hydration, batched Suspense reveals during SSR (19.2), and the `prerender` and `resume` APIs (19.2) behind partial prerendering. In Next.js 16, Cache Components gives the model: cached and static work goes in the shell; anything reading request data sits inside Suspense.

PulseStream's Drop-page rules: decide **existence and access** before anything streams (a missing Drop is `notFound()`, a real 404); fallbacks are the **same size** as their content; **few, meaningful boundaries** (buy box, social proof); the LCP hero image is in the shell with `fetchPriority="high"`; personal data only in holes.

**What great candidates add:**
- Check **every hop streams**: a buffering proxy or compression setting silently turns streaming into slow SSR. Test through Front Door.
- Streaming helps Savita most: her shell arrives while Sid's API is still working.
- Every Client Component still downloads and hydrates.

**Red flags:**
- "Streaming fixes slow APIs." It hides them behind skeletons.
- A boundary around every component, so the page flickers in thirty pieces.
- No idea what happens to the status code when a streamed part fails.

**Follow-up:** *The stock service throws after the shell went out with a 200. What do users and crawlers see?*

**Answer:** The 200 stands. During SSR React sends that boundary's fallback and retries it in the browser; if it fails again, the nearest error boundary shows "Stock unavailable, retrying". Crawlers index the shell. That's why existence checks come **before** the shell: a missing Drop must be a 404, not a 200 with an error box.

**Follow-up:** *Why not prerender everything and fetch dynamic parts on the client?*

**Answer:** Valid, but it costs a second round trip after JavaScript loads (painful for Savita), ships fetching code, and needs client-side API auth. Partial prerendering fills holes in the **same response**, close to the API. For PulseBoard, behind a login with no SEO, client fetching stays right (Q48).

**Follow-up:** *Hydration errors spike after a release, all on "2 min ago" timestamps. Fix?*

**Answer:** Server and client computed "now" at different moments or in different time zones. Render an absolute time on the server and switch to relative after hydration, pass a fixed "now" from the server, or use `suppressHydrationWarning` on that one text node as a documented exception ([Chapter 12](#react-server-components)).

---

### Q48. How do you choose CSR, SSR, SSG or RSC per surface? Defend the choices for PulseStream Web and PulseBoard.

**Short answer:** Decide **per surface**: SEO and link previews, the slowest important user, how personal the content is, how interactive and long-lived sessions are, and what a server costs in money, operations and attack surface. PulseStream Web (public, SEO-critical, mobile) uses Next.js App Router with RSC, streaming and a prerendered shell, with Client Components only for video, chat and checkout. PulseBoard (private, dense, used for hours) stays a Vite SPA on Static Web Apps with TanStack Query. Marketing pages are static.

**Full answer:**

| Question | PulseStream Web | PulseBoard |
|---|---|---|
| SEO, link previews | Critical | None: behind a login |
| Slowest important user | Savita on a budget Android | Creator teams on laptops |
| Personalisation | Mixed | Total |
| Interactivity | Islands: player, chat, buy box | Everywhere |
| Sessions | Short visits from shared links | Long; tabs open for days |
| Attack surface | Accepted, with patch governance (Q46) | Small: static files plus Sid's APIs |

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

Hosting follows ([Chapter 16](#react-azure-deploy)): PulseBoard on **Azure Static Web Apps** with `navigationFallback`, Entra ID roles and per-PR preview environments; PulseStream Web on **App Service** (Linux, Node) or **Container Apps** with `output: "standalone"` behind **Azure Front Door**, because Next.js hybrid rendering on Static Web Apps is still in preview, with limits such as a 250 MB app size.

**staticwebapp.config.json** (PulseBoard)
```json
{
  "navigationFallback": { "rewrite": "/index.html", "exclude": ["/assets/*"] },
  "routes": [{ "route": "/*", "allowedRoles": ["creator"] }],
  "responseOverrides": { "401": { "redirect": "/.auth/login/aad", "statusCode": 302 } }
}
```

**What great candidates add:**
- **Uniformity has a cost too**, and two rendering models are fine because design system, API client, schemas, query keys and lint rules are shared in the monorepo.
- If PulseBoard ever needs public pages, they become Next.js routes; the dashboard doesn't move.
- SSR for millions of anonymous viewers is a compute bill; a prerendered shell keeps most of it cheap.

**Red flags:**
- "Everything should be Next.js." react.dev recommends a framework for new apps, or a build tool such as Vite, Parcel or Rsbuild. It's guidance, not law.
- "SPAs are slow." PulseBoard loads once and lives for hours.
- Ignoring hosting and security consequences.

**Follow-up:** *Aarav wants a public, shareable "creator year in review" page in PulseBoard. Where does it go?*

**Answer:** In PulseStream Web: public, preview-sensitive and mostly static, so a prerendered route with `"use cache"`, a long `cacheLife` and a per-creator tag. PulseBoard links to it. The rendering model follows the **surface**, not the team that asked.

**Follow-up:** *PulseBoard's first load takes 4 seconds on a creator's old laptop. Move to SSR?*

**Answer:** Measure first; it's nearly always JavaScript size plus a request waterfall. Route-level code splitting, loading route data in parallel with code (router loaders) and a smaller entry chunk fix it far more cheaply than new servers and a new attack surface.

**Follow-up:** *Could you use RSC without SSR?*

**Answer:** Conceptually yes: RSC decides where components run; SSR produces first-load HTML. A client app can render RSC payloads without server HTML. React Router's RSC support is still marked unstable, so it's not a production option for PulseBoard today (check the React Router v8 docs).

---

## Architecture for seven teams

### Q49. Design the state architecture for seven frontend teams across two apps. What lives in the server cache, client stores and the URL?

**Short answer:** Classify state by **where its truth lives** and give each kind one home and one owner. Server data lives in a **server cache** (RSC and `"use cache"` in PulseStream Web, TanStack Query in PulseBoard), never copied into a client store. Anything users share, bookmark or go Back to lives in the **URL**, typed and validated. Form drafts live in the form library; UI state stays **local**; a small Zustand store holds truly global client state. Enforce it with shared factories, lint and package boundaries.

**Full answer:**

In year 2 one `AppContext` re-rendered 1,400 components per viewer-count tick ([Chapter 7](#react-context-state)), PulseBoard fetched one endpoint six times ([Chapter 8](#react-server-state)), and Back wiped its filters ([Chapter 9](#react-routing)). With seven teams, the risk is seven ideas of where state goes.

| Kind | Home | Example |
|---|---|---|
| **Server data** | TanStack Query (PulseBoard), RSC + cache (Web) | Drops, Tanvi's revenue-by-day data |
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

Rules enforced in CI: no API clients in store files; query keys only from `@pulse/data` factories, so one team's invalidation works for all; no importing another team's store; cross-team communication via the URL, the server cache or typed events; and additions to global client state need Web Platform review. It should feel slightly annoying.

**What great candidates add:**
- Derived values (totals, filtered lists) are computed, never stored.
- Socket messages update the affected query with `setQueryData`, throttled, instead of a parallel store of the same entity.
- URL params are a **public contract**: validation, defaults, migrations.

**Red flags:**
- "Put everything in Redux so it's predictable."
- Two server caches in one app (RTK Query **and** TanStack Query).
- Filters in component state, lost on Back.

**Follow-up:** *Team Commerce wants Redux Toolkit in PulseBoard, which uses TanStack Query. Allow it?*

**Answer:** RTK for genuine client state, possibly. **RTK Query beside TanStack Query**, no: two caches for overlapping entities means two invalidation stories and stale numbers after edits. "One server cache per app" is a platform rule; changing it is an app-wide ADR.

**Follow-up:** *Viewer counts arrive 20 times a second. Where do they go?*

**Answer:** Never into Context or tree-wide React state. A tiny external store fed by the socket, read with `useSyncExternalStore` by the two components that show it, with visible updates throttled to a few per second. Profile on Savita's class of device.

**Follow-up:** *Someone renames the `sort` URL param to `order`, breaking bookmarks. How do you avoid that?*

**Answer:** Accept both names for a deprecation period, write the new one back with a `replace` navigation, count old-name hits in RUM, and remove the fallback at zero. The schema's `.catch()` defaults mean old values never crash the page.

---

### Q50. How do you build a design system, and accessibility, that scale across seven teams?

**Short answer:** Layers with owners: **tokens** (Tailwind v4 `@theme`, exposed as CSS variables) → **headless primitives** that own behaviour and accessibility (React Aria or Radix UI) → **styled components** in `@pulse/ui` → **patterns** (data table, Drop card). Make the accessible path the easy path: accessible-by-default components, lint, axe in CI, manual screen-reader passes. Run it as a product with an owner (Avni Chaturvedi), semver, codemods, a contribution model and adoption metrics.

**Full answer:**

In year 3 three teams had three Button styles and the custom dropdown was dead to the keyboard ([Chapter 13](#react-a11y-design-system)). The fix was **layers and ownership**, not more components.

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

Shared components solve problems no single team would. Live stock changes were silent to screen readers, so `@pulse/ui` owns one throttled announcer:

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
| Manual | Keyboard plus NVDA, VoiceOver, TalkBack passes | Focus order, meaning, announcement quality |
| Governance | WCAG 2.2 AA, a champion per team, pre-launch audits | Drift |

Automated tools catch only part of the problems; they can't judge whether focus order makes sense or an announcement helps.

**What great candidates add:**
- **Escape hatches by design** (composition, slots, `asChild`-style APIs) so teams extend rather than fork ([Chapter 2](#react-components)).
- Tokens generated from one source for Figma and code.
- Metrics: share of UI from `@pulse/ui`, forks detected, accessibility violations per release, request-to-release time.

**Red flags:**
- "We'll build our own accessible combobox from scratch."
- "axe passes, so we're accessible."
- No owner, versioning or deprecation policy.

**Follow-up:** *Team Checkout forked `Button` because the system "was too slow to add a variant". What do you do?*

**Answer:** Treat it as a signal. Find what they needed and how long they waited, ship the variant or a composition point, and publish a codemod back to the official component. Set a service level for requests and make forks visible per team. If the system can't keep up, fix capacity or contribution rules, not with a lint ban.

**Follow-up:** *Your first fix announced every stock change and screen-reader users complained. Why?*

**Answer:** Stock changes several times a second during a Drop, so the reader talks over everything. Use a polite status region, throttle it (as above), and announce **thresholds** ("Fewer than 10 left", "Sold out"), while the visible number updates silently. Test the cadence with real screen-reader users.

**Follow-up:** *A token rename touches 4,000 usages across seven teams. Plan it.*

**Answer:** Expand and contract: ship the new token with the old aliased to it, run a codemod via automated PRs per team, lint and warn on the old name, track usage, and drop the alias in a major version at zero. Visual regression tests prove nothing moved.

---

### Q51. Design i18n for PulseStream in 30 locales.

**Short answer:** Separate **messages**, **formatting** and **locale routing**. Messages use ICU MessageFormat with stable IDs, extracted in CI, translated in a translation management system, compiled and loaded per locale and route. Formatting uses `Intl`, never concatenation. Public pages carry the locale in the URL (SEO, `hreflang`); logged-in users have a saved preference; `Accept-Language` is a first-visit hint. With RSC, translate on the server so those messages never ship. Design for RTL, text expansion and heavy fonts from day one.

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

Plural rules differ by language: Japanese doesn't inflect nouns for number, and CLDR gives Hindi and Spanish their own rules. `Intl.PluralRules` knows them; `count === 1 ? "pair" : "pairs"` doesn't.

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
| Locale in URL | `/es/c/anushka` with `hreflang` | Each language indexed; shared links keep it |
| Locale vs currency vs region | Separate settings | A Hindi speaker in Madrid may want euros |
| Fallback | `es-MX` → `es` → `en` | Partial translations still read sensibly |
| Layout and fonts | CSS logical properties, `dir` on `html`; subset fonts with `unicode-range` | RTL later without a rewrite; Savita doesn't download huge CJK fonts |

Guardrails: pseudo-localisation in CI (accented, 30–40% longer strings), a missing-key counter per locale in RUM, and translator context via `description` and screenshots.

**What great candidates add:**
- **Hydration safety:** server and client format with the same locale **and time zone**, passed explicitly. A bare `toLocaleString()` uses the server's locale on the server and the device's in the browser.
- Translations loaded from a CDN without a deploy need versioning like an API.
- `lang` on `html` (and on inline foreign text) so screen readers pronounce correctly.

**Red flags:**
- `"You have " + n + " items"`.
- Language from IP address with no way to change it.
- One giant JSON with every language, loaded everywhere.

**Follow-up:** *German strings are longer and a button breaks. Whose bug is it?*

**Answer:** The design system's. Components must survive text expansion: no fixed widths on text, deliberate wrapping or truncation, and visual tests with pseudo-localised strings. Fix it once in `@pulse/ui`.

**Follow-up:** *Kunal's account says Hindi, but he opens a friend's link to `/es/drops/mega`. Which language?*

**Answer:** The URL wins for that page: it's what was shared, and crawlers need stable URLs. Offer a non-blocking "View in Hindi?" banner and remember his choice. Never auto-redirect on every visit.

**Follow-up:** *How do you stop bundle size growing with each locale?*

**Answer:** Load one locale, split by route; precompile messages so the client skips the parser (FormatJS supports this; check its docs); translate in Server Components wherever text isn't interactive; and budget message payload per route in CI.

---

### Q52. Seven teams, two apps: micro-frontends or a monorepo modular monolith?

**Short answer:** For PulseStream, a **monorepo modular monolith**: pnpm workspaces with Turborepo or Nx, a package per feature with enforced boundaries, CODEOWNERS, affected-only CI with remote caching, and feature flags so deploy and release are separate. Micro-frontends (Module Federation) buy **independent runtime deployment** and pay with a single shared React, version alignment, runtime integration failures, duplicated code and harder testing. They earn their cost when teams genuinely can't share a release train: an acquired product, a different framework, a legacy app being strangled, or dozens of teams.

**Full answer:**

Ask what problem you're solving. "Teams step on each other" has cheaper fixes than runtime composition:

| Problem | Monorepo fix | Micro-frontend fix |
|---|---|---|
| Slow CI | Affected-only builds, remote caching | Separate pipelines |
| Unclear ownership | CODEOWNERS, a package per feature | A repo per team |
| Teams import each other's internals | Boundary lint fails the build | Runtime contracts |
| Release waits for others | Trunk-based, merge queue, flags | Independent deploys |
| A different framework or legacy stack | Hard | **Where MFEs shine** |

The costs, concretely: two copies of React on a page cause "invalid hook call" errors and split contexts, and sharing React as a singleton means every remote must match the host's version, so the React 19 upgrade (Q57) needs cross-team coordination anyway. A remote can ship a breaking change at 3 p.m. and break the host in production without any build failing. Duplicate libraries cost Savita bandwidth. Two versions of `@pulse/ui` can share one page.

The decision as a flowchart, with the cheaper fixes checked first:

```mermaid
flowchart TB
  p["Teams step on each other"] --> q1{"Slow CI, unclear ownership<br/>or teams importing internals?"}
  q1 -->|"yes"| mono["Monorepo modular monolith<br/>boundaries, affected CI, CODEOWNERS"]
  q1 -->|"no, releases wait for others"| q2{"Can the teams share one train<br/>with a merge queue and flags?"}
  q2 -->|"yes"| mono
  q2 -->|"no, an acquisition, another framework,<br/>a legacy strangle or dozens of teams"| route["Route-level split first<br/>Front Door path routing"]
  route --> mfe["Component-level Module Federation<br/>only for a real product need"]
```

What PulseStream built ([Chapter 17](#react-architecture)): one pnpm workspace with Turborepo; `apps/web` (Next.js) and `apps/board` (Vite); feature packages per team; shared `ui`, `data` and `schemas` packages; lint that lets features import shared packages but not each other; flags in **Azure App Configuration**. The one micro-frontend-like split was the legacy CRA admin during its migration (Q56), served under `/admin` through Front Door path routing: a **vertical split** by route, no shared runtime.

**What great candidates add:**
- **Conway's law**: draw package boundaries along the team structure you want.
- Boundary health: dependency-graph checks, cycles, and the share of PRs touching several teams' packages.
- Route-level splits before component-level runtime composition.

**Red flags:**
- "Micro-frontends, because we have microservices."
- Ignoring the single-React requirement.
- A monorepo without boundaries: a ball of mud with a fast build.

**Follow-up:** *Team Insights says, "We can't deploy because Team Checkout's tests are broken." Fix it without micro-frontends.*

**Answer:** Affected-only pipelines run Insights' tests plus consumers of changed shared packages, not Checkout's suite. A merge queue keeps broken code off main. Flaky tests are quarantined with an owner and a deadline ([Chapter 14](#react-testing)).

**Follow-up:** *PulseStream acquires a company whose checkout is written in Vue. Now?*

**Answer:** Now composition makes sense: different framework, team and release process. Start with a route split through Front Door, share design tokens as CSS variables and auth through the BFF cookie, and go component-level only for a real product need.

**Follow-up:** *How do you stop shared packages becoming a dumping ground?*

**Answer:** Each has an owning team, a public API exported only through `index.ts` (lint-enforced), and a "rule of two": code becomes shared when two consumers need it, with docs and tests. Audit quarterly; delete what nobody imports.

---

## Performance and operations

### Q53. How do you govern frontend performance across teams with Core Web Vitals and RUM in Application Insights?

**Short answer:** Make performance a requirement with **owners**. Collect field LCP, INP and CLS at the 75th percentile, segmented by route, device class, network and app version, and send them to Application Insights. Set budgets per route (Web Vitals plus JavaScript size), give every route an owning team, gate regressions in CI with lab checks and bundle budgets, and review field data weekly. Budget for Savita, not the median laptop.

**Full answer:**

Google's "good" thresholds at p75: **LCP** ≤ 2.5 s, **INP** ≤ 200 ms (it replaced FID as a Core Web Vital in 2024), **CLS** ≤ 0.1. Lighthouse in CI is a **lab** test with one device and no real interactions; RUM is the truth. During the Mega Drop, lab scores were excellent while field INP on low-end Android was around 700 ms ([Chapter 11](#react-performance)).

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

**Governance**, which is what the interviewer is really asking about:

| Mechanism | PulseStream's version |
|---|---|
| Budgets | Per route: p75 LCP, INP, CLS on mobile, plus compressed JavaScript for the entry chunk |
| Owners | A route registry maps routes to teams; alerts go to the owner |
| Gates | Bundle-size diff and Lighthouse CI on every PR; over budget needs a performance owner's approval |
| Field alerts | p75 INP over budget for two days on a top-20 route opens a ticket |
| Releases and personas | Metrics tagged with `appVersion` and compared by ring; Savita's segment has its own budget |

**What great candidates add:**
- **Low-cardinality dimensions**: normalised routes, or dashboards become useless and expensive.
- Check how Application Insights sampling treats custom events, and keep enough samples for small routes.
- Third-party scripts count: marketing's tag manager is part of your INP.

**Red flags:**
- Governing by Lighthouse score alone.
- Averages instead of percentiles.
- "Everyone owns performance", so nobody does.

**Follow-up:** *Lab is green but field INP on the Drop page is 450 ms on low-end Android. Find the cause.*

**Answer:** Use attribution. The `web-vitals` attribution build reports the interaction target and splits time into input delay, processing and presentation; the Long Animation Frames API names the scripts. Group by target, then reproduce with CPU throttling and React's Performance Tracks. Long input delay usually means a third-party long task; long processing, a big re-render; long presentation, a large DOM update.

**Follow-up:** *Marketing wants a new tag on every page. How do you decide?*

**Answer:** A budget and an experiment: load it late, A/B it on a traffic slice, compare p75 INP, LCP and conversion. If it costs 60 ms of INP on low-end phones on the Drop page, that's a business trade-off for Ishaan and marketing's leadership to sign, not a quiet merge.

**Follow-up:** *How do you stop slow creep that no single PR causes?*

**Answer:** Weekly per-route trend charts and **ratcheting budgets**: when a route improves, its budget tightens. Add a quarterly fix-it, and Web Platform review for new dependencies above a size threshold.

---

### Q54. Design frontend observability: errors, source maps and correlation with backend traces.

**Short answer:** Capture errors at every layer: React 19's root callbacks (`onCaughtError`, `onUncaughtError`, `onRecoverableError`), error boundaries for recovery, global handlers for everything else. Upload **hidden source maps** per release. Propagate **W3C Trace Context** (`traceparent`) from the browser through the BFF to ASP.NET Core, so a tap, its API calls and its SQL queries form one end-to-end transaction in Application Insights. Tag everything with the app version, scrub PII, and alert on new error signatures after deploys.

**Full answer:**

Kunal taps "Buy", the spinner never stops, and he leaves. Sid's dashboards are clean because nothing reached the API. Frontend telemetry shows the tap, the exception or failed chunk, and any backend trace.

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

The Application Insights JavaScript SDK (check the current package and React plugin) is set to W3C distributed tracing, with the API domain enabled for cross-origin correlation, cookies off, and a telemetry initializer that stamps the version and scrubs emails, tokens and query strings. On Next.js, OpenTelemetry via `instrumentation.ts` sends render, Server Function and fetch spans into the same trace ([Observability](#services-observability)).

**Source maps:** build hidden maps (Vite `build.sourcemap: "hidden"`, so no `sourceMappingURL` ships), upload per release to private storage keyed by commit SHA, and let Application Insights unminify stacks from a storage container (check Microsoft Learn for the set-up).

**What great candidates add:**
- **Release health**: crash-free sessions and new signatures per version; a new signature hitting many users in the first hour pages the deploying team.
- The API's CORS policy must allow `traceparent`, or correlation breaks on day one.
- Noise control: ignore extension errors, fix "Script error." with `crossorigin` and CORS on cross-origin scripts, rate-limit per session.

**Red flags:**
- Public source maps by accident.
- Logging request bodies or tokens "for debugging".
- No shared ID between frontend and backend telemetry.

**Follow-up:** *After a deploy, `ChunkLoadError` jumps to 3% of sessions. What happened?*

**Answer:** Version skew: tabs opened before the deploy request chunks it deleted (Q55). Tag errors with the **client's** version and you'll see every failing session runs the old build.

**Follow-up:** *Browser and API spans land in separate operations. Why?*

**Answer:** Usually the API domain isn't enabled for cross-origin correlation, so no `traceparent` is sent; or a gateway (APIM, Front Door rules) strips the header; or the backend expects another propagation format. Check the request in DevTools, then follow the header hop by hop.

**Follow-up:** *Legal asks whether you record what users type. How do you guarantee you don't?*

**Answer:** By design: no input values in events, a unit-tested scrubber in the telemetry initializer, IP masking, no session replay on checkout or chat, and a written catalogue of events, fields and retention. Show Legal the code, not a promise.

---

### Q55. How do you deploy PulseStream's frontends with zero downtime and handle version skew?

**Short answer:** Separate **deploy** from **release**, and assume old and new code run side by side for days. Keep hashed assets immutable and **retain previous builds' assets**; serve HTML with `no-cache`. Change APIs expand-then-contract. For Next.js, share the Server Actions encryption key across instances and use the framework's skew protection. Swap App Service slots or shift Container Apps revisions in rings. In the browser, detect new versions, refresh at a safe moment, and reload once on chunk-load failures.

**Full answer:**

Dhruv's year-4 problem was a burst of errors from old tabs after every deploy ([Chapter 16](#react-azure-deploy)). Anushka keeps PulseBoard open for days. **Version skew is the normal state of a web app.**

| Skew | Symptom | Fix |
|---|---|---|
| Old JS asks for deleted chunks | `ChunkLoadError` | Retain hashed assets for days; reload-once handler |
| Old client, new API | 400s, missing fields | Expand-contract; N−1 compatibility as a rule |
| Old client, new Server Action IDs | Buttons that do nothing | Next.js skew protection (`deploymentId`; check the docs), version prompt |
| Instances with different keys | Actions fail on some instances | Same build everywhere; a shared Server Actions encryption key (see the self-hosting docs) |
| Half-finished features | Broken UI mid-rollout | Deploy dark; release with Azure App Configuration flags |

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

Vite also fires a `vite:preloadError` event when a dynamic import fails. PulseBoard polls `/version.json` with `cache: "no-store"` every few minutes and on tab focus, shows a quiet "New version available" toast, and refreshes on the next route change.

Server side ([Deployments](#services-deployments)): PulseStream Web deploys to an **App Service staging slot**, warms up, runs smoke tests and swaps, or shifts **Container Apps revisions** 5% → 25% → 100% comparing errors and INP by version. PulseBoard deploys atomically to Static Web Apps, with hashed assets also kept in retained storage behind Front Door so build 41's chunks outlive build 42 (check how your host treats old files). Big Drops get a deploy freeze agreed with Ishaan in advance.

**What great candidates add:**
- **N−1 both ways**: a rollback is a skew event too.
- WebSocket and SignalR clients need reconnects that tolerate a new server version.
- A server-side **minimum client version** forces a refresh when an old client would be unsafe.

**Red flags:**
- "We deploy at night." 100 million daily users span every time zone.
- Deleting old assets on every deploy.
- A breaking API change in the same release as the client that needs it.

**Follow-up:** *Rename `price` to `priceMinor` in Sid's API. Sequence it.*

**Answer:** Expand: the API returns both. Ship a client reading `priceMinor` with a fallback. Wait until RUM shows no older clients, plus a margin for long-lived tabs. Contract: remove `price`. Each step deploys and rolls back on its own.

**Follow-up:** *A bad release goes out during a Drop. How do you roll back, and what still breaks?*

**Answer:** Swap the slot back or move revision traffic; the old build is still running, so it's a traffic change, not a rebuild. Clients that loaded the bad build may still request its chunks and actions, which is why both builds' assets stay available. A feature flag would have avoided the rollback entirely.

**Follow-up:** *Anushka's tab is nine days old and the API now requires a field it doesn't send. What should happen?*

**Answer:** The API returns a typed "client too old" error; the fetch wrapper saves any unsaved draft locally and asks her to refresh. Never fail silently, and never lose a creator's draft.

---

## Migrations and big decisions

### Q56. PulseBoard's admin area is Create React App with class components. Migrate it to Vite and hooks without a feature freeze.

**Short answer:** Change **one variable at a time** and keep main releasable. Swap the build first (CRA → Vite, Jest → Vitest) with minimal code changes, verified by the same E2E suite. Then remove APIs React 19 dropped. Then convert class components to hooks **by priority** (churn × bug rate) as teams touch them, behind behaviour tests, never as a big bang. Error boundaries stay classes.

**Full answer:**

Create React App has been deprecated since 14 February 2025. The admin area has about 200 class components, HOCs and a slow build, and Aarav still needs three features this quarter.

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

`index.html` moves to the root without `%PUBLIC_URL%`, and a codemod rewrites `process.env.REACT_APP_*` to `import.meta.env`. Then the React 19 blockers: string refs, legacy context, `ReactDOM.render`, `defaultProps` on function components, `propTypes`.

Class components **still work in React 19**, so converting all of them isn't the goal; converting the ones that change often is.

| Class API | Hooks | Trap |
|---|---|---|
| `componentDidMount` + `componentWillUnmount` | `useEffect` with cleanup | Strict Mode runs setup → cleanup → setup in development |
| `componentDidUpdate(prevProps)` | Effect dependencies | Most "sync when a prop changes" code is derived state or a `key` reset |
| `getDerivedStateFromProps` | Compute in render, or `key` | Copying props into state |
| `shouldComponentUpdate` | `memo`, or the React Compiler | Comparators hiding bugs |
| `componentDidCatch` | **No hook equivalent** | Keep a class error boundary |

The rule that removes the freeze: **new code is modern; old code is modernised when touched or when it ranks high.** Each phase goes to a preview environment, then an internal ring, then everyone, while feature teams keep merging.

**What great candidates add:**
- **Don't combine migrations.** CRA → Vite, 18 → 19, classes → hooks and Pages → App Router are four projects; combined, every bug has four suspects.
- Keep the old build runnable for a week as a rollback.
- A per-file definition of done, measured weekly.

**Red flags:**
- "Let's rewrite it in Next.js." Rewrites lose years of edge-case fixes and freeze features anyway.
- Translating `componentDidUpdate` line by line into prop-copying effects.
- Touching the build without an E2E safety net.

**Follow-up:** *A converted component fires "admin_viewed" twice in development. Is the migration broken?*

**Answer:** No. Strict Mode runs setup → cleanup → setup in development and never affects production ([Chapter 5](#react-effects)). But it hints that page-view analytics belongs in one route-level hook that dedupes per navigation. Don't disable Strict Mode to hide it.

**Follow-up:** *Forty tests fail after moving from Jest to Vitest. Approach?*

**Answer:** Triage by cause: module mocking (`jest.mock` → `vi.mock`, with hoisting differences), fake timers, environment globals, snapshot formatting. Fix each group once, by codemod where possible. Tests asserting implementation details get rewritten to assert behaviour, which you needed before converting classes anyway.

**Follow-up:** *Halfway through, Aarav needs a big new admin screen. Class or hooks?*

**Answer:** Hooks, TypeScript and TanStack Query. New code never adds to the backlog, so the old surface shrinks every sprint without stopping feature work.

---

### Q57. Govern the React 18 → 19 upgrade across seven teams and two apps.

**Short answer:** Run it as a programme: **inventory** apps, shared packages, third-party peer ranges and removed-API usage; move everything to **React 18.3**, which warns about what 19 removes; fix with **codemods and lint**; make **shared packages support both versions**; upgrade apps in **rings**, comparing errors and INP by version; keep one React version per app. Adopt 19's features **after** the upgrade, not in it.

**Full answer:**

The PulseStream twist: **PulseStream Web already runs React 19** because Next.js App Router ships it, while PulseBoard and its admin area are on 18. So `@pulse/ui` and `@pulse/data` must work on both until the end ([Chapter 17](#react-architecture)).

What changes in real code: `propTypes` and `defaultProps` on function components, string refs, legacy context and `ReactDOM.render`/`hydrate` are gone; `react-test-renderer` is deprecated; errors caught by boundaries are no longer re-thrown, and new root options report them; TypeScript types tightened (for example, `useRef` needs an argument, and implicit returns from ref callbacks are flagged now that callbacks can return a cleanup). Check the upgrade guide for the full list.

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
| Owner | Tejas's Web Platform team runs it; each team fixes its own packages |
| Single version | One React per app, pinned at the workspace level, so no page loads two |
| Shared packages | A peer range covering 18.3 and 19, with CI running both |
| Rollout | Rings by audience; error rate, crash-free sessions and INP by `appVersion` |
| Exit | Shared packages drop 18; the 18 CI job is deleted |

**What great candidates add:**
- **18.3 first**: 18.2 plus warnings for everything 19 removes, so teams fix issues on a working version.
- Third-party libraries are the critical path; find the slowest on day one.
- Anything running React's server packages must also meet the React2Shell baselines (19.0.4, 19.1.5, 19.2.4 or later).

**Red flags:**
- One giant PR across seven teams.
- No shared-package plan, ending with two Reacts in one bundle.
- "Tests pass, ship it to everyone."

**Follow-up:** *A charting library declares a React 18-only peer range and is unmaintained. Options?*

**Answer:** In order: test it on 19 (often only the range is stale) and override with a documented exception; contribute the fix upstream; wrap it behind an adapter, as with ChartKit in [Chapter 4](#react-refs), so replacing it touches one file; replace it if it uses removed APIs. Time-box it so one library can't hold seven teams hostage.

**Follow-up:** *Two weeks into Ring 2, the error rate on 19 is 0.3% higher. Roll back?*

**Answer:** Read the errors first. React 19 reports errors differently, so part of the rise may be **newly visible** old errors. Compare signatures, not counts. Real regressions mean rolling the ring back (a deploy), fixing and retrying; newly visible bugs are a win to fix.

**Follow-up:** *Kriti's snapshot tests use `react-test-renderer` and flood CI with warnings. Plan?*

**Answer:** Don't block the upgrade on them. Move to React Testing Library behaviour tests team by team, starting with the most-broken, and delete snapshots nobody reads; they're why checkout once broke while 1,900 tests passed ([Chapter 14](#react-testing)).

---

### Q58. A new enterprise programme is starting: an internal creator-operations platform with hundreds of forms and workflows. React or Angular?

**Short answer:** Both can succeed, so decide from the programme's shape, the people and your governance capacity, not taste. **Angular** is batteries-included and opinionated (router, forms, HTTP, dependency injection, CLI and update tooling), giving many teams one way of working, which suits large forms-heavy internal apps. **React** has a smaller core, a huge ecosystem and Next.js for public surfaces, but needs a platform team to choose and enforce the stack. PulseStream already has that paved road, a React design system and seven React teams, so **React** is the lower-risk answer here. Then say what would flip it.

**Full answer:**

The interviewer is testing whether you can run a **decision**. Frame it: internal, authenticated, forms and workflows, a five-year life, no SEO, with an existing React monorepo, `@pulse/ui`, shared Zod schemas, CI and observability.

| Criterion | Weight | React (with the paved road) | Angular |
|---|---|---|---|
| Forms-heavy internal apps | High | Strong with React Hook Form and Zod, assembled by you | Strong out of the box: typed forms, DI, router |
| Consistency across teams | High | Needs a platform team and lint, which exist | Strong by default |
| Reuse of existing assets | High | Direct | Low: new bindings and data layer |
| Skills and hiring | Medium | Seven React teams | Retraining or hiring |
| Long-term upgrades | Medium | You coordinate many libraries | Coordinated releases and update tooling |

**Recommendation:** React, recorded in an ADR, because reuse and skills dominate and React's classic weakness, too many choices, is already solved. What would flip it: a vendor team with deep Angular and little React building most of it; an organisationally separate programme sharing no code; or an existing Angular estate to consolidate on ([the Angular track](#ng-story) shows a well-run Angular platform). If it's genuinely close, spike the same thin slice in both for two weeks (a complex form, a paged table, a permissioned workflow, two locales) and score it against the table.

**What great candidates add:**
- **Five-year total cost**: upgrades, patching, hiring, onboarding, design-system work.
- The frameworks have converged (signals in Angular, compiler-driven optimisation in React), so the choice is more about ecosystem and organisation than capability.
- **Interop**: shared tokens as CSS variables and, where needed, Web Components; React 19 supports custom elements properly.

**Red flags:**
- Tribalism: "Angular is dead" or "React can't do enterprise".
- Deciding from a benchmark.
- Ignoring the existing estate, skills and design system.

**Follow-up:** *Ira says, "We always use React." The vendor team only knows Angular. What do you do?*

**Answer:** Make the trade-off visible instead of winning an argument: React with funded ramp-up, pairing and paved-road onboarding, or Angular with a separate design-system binding and a smaller shared surface. Put both in an ADR and let Ira decide with full information, then budget for the winner's weak spot.

**Follow-up:** *Can both live on one page?*

**Answer:** Technically, through Web Components or micro-frontends, but avoid it: two runtimes, two change-detection models, double the upgrades. Split by application or route, with shared tokens, auth and navigation (Q52).

**Follow-up:** *Five years on, which choice is easier to undo?*

**Answer:** Neither is cheap, so reduce the cost of being wrong: business rules, Zod schemas and API clients in framework-agnostic TypeScript packages, tokens in CSS variables, and behaviour-level Playwright tests that don't care which framework rendered the page. A future migration then rewrites the view layer, not the programme.

---

## Questions to ask your interviewer

- "How many teams ship to the same app, and how do they coordinate releases?"
- "What's your p75 INP on your most important route, and who owns it?"
- "How long did it take to patch React2Shell everywhere, and what changed afterwards?"
- "Which frontend architecture decision from two years ago would you undo?"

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
