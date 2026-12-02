---
title: Chapter 7 · Prop drilling, Context and client state
track: React
date: 2026-12-01
summary: Why one giant AppContext re-rendered 1,400 components every second and PulseBoard drilled props through ten layers, and how to fix both with composition, split and memoised contexts, use(Context), Zustand v5 selectors and Redux Toolkit 2.x, plus a decision tree for where every kind of state belongs.
---

## In short

State comes in kinds, and each kind has a natural home. Most "global state" disasters are the right data in the wrong home. This chapter fixes PulseStream's giant `AppContext` and PulseBoard's ten-layer prop drilling. First comes **composition**. Next is **Context done right**: split, memoised and read with `use`. Last come **external stores**: Zustand v5 for fast-changing shared state, and Redux Toolkit 2.x when a big team needs structure and an event history.

## The crisis

**Year 2, spring. 6 million users.**

PulseStream Web is no longer Ira's 1,800-line `App.tsx` from [Chapter 1](#react-how-it-works), but one early shortcut survived: `AppContext.tsx`. In month 4 the header and the comment box both needed the signed-in user, so Ira made one context. Then the theme moved in, then the cart. In month 11, Mihir added live viewer and like counts for live Drops. "Everything global goes in AppContext, right?" It was the pattern the codebase had taught him.

**AppContext.tsx (year 2, before)**

```tsx
export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [theme, setTheme] = useState<Theme>('dark')
  const [cart, setCart] = useState<CartLine[]>([])
  const [live, setLive] = useState<Record<string, LiveCounters>>({})

  useLiveSocket((tick) => setLive((prev) => ({ ...prev, [tick.streamId]: tick })))

  return (
    <AppContext.Provider value={{ user, setUser, theme, setTheme, cart, setCart, live }}>
      {children}
    </AppContext.Provider>
  )
}
```

**Saturday, 19:58.** Anushka Rathore goes live for her spring Drop. 180,000 viewers join in four minutes. Azure Web PubSub pushes a viewer-count tick for every live stream on the page, about once a second each.

**20:02.** Kunal, on the train home in Pune, types a comment. Each letter appears a beat late. Support tickets follow: "Chat is laggy." "Buy ignores my first tap."

**20:11.** Tejas Iyengar opens the React DevTools Profiler with "Highlight updates when components render" on. The whole screen flashes. Every second.

| One viewer-count tick | Value |
|---|---|
| Components rendered | 1,412 |
| Commit time, Tejas's laptop | 41 ms |
| Commit time, mid-range Android test phone (4× CPU throttle) | 160 ms |
| Components that actually show a viewer count | 4 |

> **Tejas:** "The count went from 180,412 to 180,519. That's one `<span>`. Why did the footer re-render?"
>
> **Mihir:** "Everything calls `useContext(AppContext)`. The footer reads `theme`. I even wrapped it in `memo`. It still re-renders!"
>
> **Tejas:** "So it doesn't care about viewer counts, but it's subscribed to the box that holds them."

Mihir's `memo` didn't help, and that wasn't his fault: **context changes go around `memo`**. You'll see why shortly.

PulseBoard, the creator analytics dashboard, had the opposite problem. Aarav Ghosh, its product manager, asked for a currency toggle (INR, USD, EUR) on every chart. The currency lived in `DashboardPage`; the `ValueLabel` that prints "₹4.2L" sits ten layers down:

```text
DashboardPage → DashboardLayout → MainColumn → SectionGrid → MetricSection
  → MetricCard → CardBody → ChartFrame → ChartTooltip → ValueLabel
```

The pull request touched 11 files, eight of them only to pass `currency` along. A reviewer missed one hop, and for a day the revenue tooltip showed rupee amounts labelled as dollars.

> **Aarav:** "It's one dropdown. Why is it an eleven-file PR?"

**Monday, 10:00. The post-mortem.**

> **Ira Deshpande (CTO):** "So is Context bad? Do we need Redux?"
>
> **You:** "Neither. Context is a **delivery mechanism**, not a store. In Web we used it for data that changes every second, so every reader woke up every second. In PulseBoard we carried the data down ten floors by hand."
>
> **Tejas:** "Targets, then. Under 10 renders per tick, under 2 ms per commit on the test phone, and the next 'one dropdown' touches two files."

> **Aha!** The bug isn't Context and it isn't props. It's putting **fast-changing** state somewhere that notifies **everyone**, and **widely needed** state somewhere that reaches **no one** without help.

## How it works in plain English

### 1. The five kinds of state, and where each one lives

Think of a house. Local state is in your pocket; shared client state is the kitchen noticeboard; server state is groceries (the shop owns them, your fridge holds a copy that goes stale); URL state is the address; form state is the half-filled form on your desk.

| Kind | PulseStream example | Who owns the truth? | Natural home | Chapter |
|---|---|---|---|---|
| Local UI | Is the emoji picker open? Text in the chat box | This component | `useState`, `useReducer` | [3](#react-state) |
| Shared client | Theme, session, cart draft, live viewer counts | The browser | Context if it changes rarely; a store if it changes often | This one |
| Server cache | Creator stats, Drop details, the feed | The server | TanStack Query | [8](#react-server-state) |
| URL | PulseBoard date range, selected tab, page number | The address bar | Search params | [9](#react-routing) |
| Form | The Drop-creation form while being edited | The form, until submit | React Hook Form or form Actions | [10](#react-forms) |

**Derived values**, like a cart total, aren't state at all: compute them during render ([Chapter 3](#react-state)).

The `AppContext` audit found four kinds in one box. `user` is server data, but "who is signed in" is shared client state. `theme` changes about once a month. `cart` changes a few times per visit. `live` arrives from the server by **push**, every second.

> **Aha!** In most apps, most of what people call "global state" is really **server cache**. Move it to TanStack Query ([Chapter 8](#react-server-state)) and the truly global client state often shrinks to a handful of values.

### 2. Prop drilling, and composition as the first fix

**Prop drilling** means passing a prop through components that don't use it, so a deeper one can. Two or three levels is fine: it's explicit and "Go to definition" follows it. At ten levels it taxes every change.

The first fix isn't Context. It's **composition: pass components, not data**. The page that owns `currency` renders the leaf itself and hands it down as `children` or a slot prop:

**DashboardPage.tsx (composition)**

```tsx
export function DashboardPage() {
  const [currency, setCurrency] = useState<Currency>('INR')
  return (
    <DashboardLayout toolbar={<CurrencyToggle value={currency} onChange={setCurrency} />}>
      <MetricSection title="Revenue">
        <MetricCard>
          <RevenueChart currency={currency} />
        </MetricCard>
      </MetricSection>
    </DashboardLayout>
  )
}
```

`DashboardLayout`, `MetricSection` and `MetricCard` become **frames** that render `children`, as with the slots in [Chapter 2](#react-components). Instead of passing a parcel along a line of ten people, you walk it to the person at the end; the other nine are shelves.

The two shapes side by side:

```mermaid
flowchart TB
  subgraph drill["Prop drilling · ten layers"]
    d1["DashboardPage<br/>owns currency"] --> d2["DashboardLayout"]
    d2 --> d3["MainColumn"]
    d3 --> d4["Six more layers<br/>passing currency along"]
    d4 --> d5["ValueLabel<br/>finally uses it"]
  end
  subgraph comp["Composition · walk it to the end"]
    c1["DashboardPage<br/>owns currency"] -->|"children"| c2["DashboardLayout, MetricSection<br/>and MetricCard as frames"]
    c1 -->|"currency"| c3["RevenueChart"]
    c2 -.->|"renders children"| c3
  end
```

Composition stops working when the leaf is rendered by **code you don't control** (ChartKit renders its own tooltip, where `ValueLabel` lives), or when **dozens of leaves** need the value. Then you reach for Context.

### 3. Context mechanics: what really happens

Context has three parts. `createContext(defaultValue)` makes the context. A **provider**, `<ThemeContext value={theme}>` in React 19, puts a value into a subtree. **Consumers** read it with `use(ThemeContext)` or `useContext(ThemeContext)`.

While a component renders, React records which contexts it read, as dependencies on its Fiber ([Chapter 1](#react-how-it-works)). When a provider renders again, React compares the new `value` with the old using `Object.is`:

- **Same value:** consumers are left alone.
- **Different value:** React finds every component below that read this context and schedules it to re-render, **even if a parent in between is wrapped in `memo` and bailed out**. `memo` only skips renders caused by the parent; this render is caused by the context.

A consumer re-renders as a whole, children included. Here's where 1,412 renders came from:

```mermaid
flowchart TB
  P["AppContext provider<br/>new value every second"]
  P --> H["Header<br/>reads theme"]
  P --> L["LivePlayer<br/>reads live counters"]
  P --> C["ChatPanel<br/>reads user"]
  P --> F["Feed<br/>reads nothing, skipped"]
  F --> PC["PostCard x 300<br/>each reads user"]
  H -.->|"re-renders"| HX["9 child components"]
  C -.->|"re-renders"| CX["200 message rows"]
  PC -.->|"re-renders"| PX["900 child components"]
```

`Feed` reads nothing, so it's **skipped**. That's the `children` pattern at work: `AppProvider` receives `children` from its parent, so when only the provider's own state changes, the `children` element is the same object as before and React bails out on it. Only consumers wake up.

> **Watch out!** If the component that owns the state renders the whole app inline inside the provider, instead of taking `children`, you lose that bail-out and **everything** re-renders. Keep each provider in its own component.

**Object identity.** `value={{ user, theme }}` builds a **new object on every render**, so `Object.is` says "changed" even when nothing inside changed. Every consumer re-renders whenever the provider re-renders, for any reason. It's a noticeboard that rings the bell for every new sheet of paper, even when the words are the same.

**The default value** is what consumers get when there is **no provider above them**. It is not a fallback for a provider whose `value` is `undefined`. Use a real default when one makes sense (a light theme in tests). For values that **must** be provided, like the session, use `null` plus a hook that throws a helpful error.

> **Mini-challenge:** `App` owns the theme state and renders `<ThemeContext value={{ theme, setTheme }}>` around the router. `ThemeToggle` is wrapped in `memo` and reads `ThemeContext`. Navigating re-renders `App`. Does `ThemeToggle` re-render?

<details><summary>Answer</summary>

Yes. Re-rendering `App` creates a new `{ theme, setTheme }` object, which isn't `Object.is`-equal to the old one, so every consumer re-renders, `memo` or not. Memoise the value with `useMemo` (or let the React Compiler do it), or move the theme state into its own `ThemeProvider` that takes `children`.

</details>

### 4. Splitting contexts by what changes together

The rule: **group values by how often they change and who reads them.**

**Split state from dispatch.** `dispatch` from `useReducer`, and setters from `useState`, keep the **same identity** forever. Give them their own context, and a component that only writes (an "Add to cart" button) never re-renders when the cart changes.

**Split by update frequency.** Session changes on sign-in. Theme changes on a click. Cart changes a few times per visit. Live counters change **every second**, so they don't belong in Context at all: even a dedicated `LiveContext` wakes every live consumer whenever **any** stream ticks.

```mermaid
flowchart LR
  subgraph Ctx["Context: changes rarely"]
    T["ThemeContext"]
    S["SessionContext"]
    CS["CartStateContext"]
    CD["CartDispatchContext"]
  end
  subgraph Store["External store: changes every second"]
    Z["useLiveStore<br/>Zustand"]
  end
  WS["Azure Web PubSub"] --> Z
  Z -.->|"one selector per stream"| V["ViewerCount and LikeCount"]
  T --> UI["Header and menus"]
  S --> UI
  CS --> CB["Cart badge and drawer"]
  CD --> BB["Add to cart buttons"]
```

### 5. Memoising the value, and what the React Compiler changes

```tsx
const value = useMemo(() => ({ theme, toggle }), [theme, toggle])
```

Now the object keeps its identity until `theme` changes. With **React Compiler 1.0** on ([Chapter 11](#react-performance)), this memoisation happens automatically at build time. Learn the manual version anyway: not every codebase runs the compiler, and no compiler can fix a value that **genuinely** changes every second. Memoisation stops **false alarms**, not **real** ones.

### 6. React 19: `<Context value>` as the provider, and `use(Context)`

**The context is the provider.** Write `<ThemeContext value={theme}>` instead of `<ThemeContext.Provider value={theme}>`. The old form still works, but the React 19 announcement says `Context.Provider` will be deprecated in a future version. React 19.3 also lets a `<Context>` provider be rendered from a Server Component; check react.dev for the exact rules, and see [Chapter 12](#react-server-components).

**`use(Context)` can be called conditionally.** It does the job of `useContext`, but it may be called inside `if` blocks, loops and after an early return. It must still be called in a component or a hook.

```tsx
export function Avatar({ user, showRing }: AvatarProps) {
  if (!showRing) return <img src={user.avatarUrl} alt="" />
  const { theme } = use(ThemeContext) // fine after an early return; useContext is not
  return <img src={user.avatarUrl} alt="" className={`ring ring--${theme}`} />
}
```

**Custom hooks with helpful errors.** Wrap every required context in a hook that fails loudly and names the fix, like `useSession` in the production code, instead of a baffling "cannot read properties of null".

> **Legacy vs modern:** Before hooks you read context with a `<Context.Consumer>` render prop, or `static contextType` in a class (one context per class). Before that came the **legacy context API** (`contextTypes`, `getChildContext`), which was removed in React 19. Migrate it before upgrading ([Chapter 17](#react-architecture)).

### 7. Why Context has no selectors

A consumer can't say "wake me only when `value.theme` changes". Subscription is **all or nothing** per context. Context selectors have been discussed by the React team for years, but no selector API has shipped.

Every serious store library uses the same workaround: **put a stable store object in Context, and subscribe to slices of it with selectors.** The store's identity never changes, so the context never notifies anyone. Each component subscribes through `useSyncExternalStore` ([Chapter 5](#react-effects)) with a **selector**, a function that picks its slice. On every change, each subscriber re-runs its selector, and re-renders only if the result isn't `Object.is`-equal to last time.

```mermaid
sequenceDiagram
  participant WS as Web PubSub socket
  participant S as Store
  participant A as ViewerCount for stream A
  participant B as ViewerCount for stream B
  WS->>S: tick for stream A
  S->>A: run selector, viewers changed
  A->>A: re-render one span
  S->>B: run selector, same number
  Note over B: Object.is equal, no render
```

> **Aha!** Use **Context for dependency injection** (which store, which theme, which API client) and a **store for subscriptions** (which number changed). That's exactly how `react-redux` works: its `Provider` passes a store that never changes identity, and `useSelector` subscribes.

### 8. `useReducer` plus Context for one feature

Context isn't "global"; it's **scoped** to the subtree under its provider. That makes `useReducer` plus Context ideal for state that belongs to one **feature**. PulseBoard's widget-layout editor is an example: creators drag, rename and hide widgets, then press Save, and the state matters only while the editor is open. Put the provider at the editor's root, give state and `dispatch` separate contexts, and type the actions as a discriminated union. The cart in the production code is built exactly this way, following react.dev's "Scaling Up with Reducer and Context".

### 9. External stores: the idea

An **external store** is a plain object **outside** React that holds state and lets anything subscribe; React reads it through `useSyncExternalStore`. Add selectors and you get **per-component** granularity: Context is a building-wide fire alarm, a store is a mailbox per flat. Socket handlers and tests can use it without a component, and DevTools and persistence plug in as middleware.

### 10. Zustand v5

Zustand is a tiny store with a hook-first API. Version 5 dropped default exports, needs React 18 or later, and uses React's native `useSyncExternalStore`.

```ts
import { create } from 'zustand'

type CounterState = { count: number; inc: () => void }

export const useCounter = create<CounterState>()((set) => ({
  count: 0,
  inc: () => set((s) => ({ count: s.count + 1 })),
}))
```

The double call, `create<CounterState>()(...)`, is the curried form that lets TypeScript infer types once middleware is added.

**Selectors are the whole point.** `useCounter((s) => s.count)` re-renders only when `count` changes. `useCounter()` with no selector subscribes to **everything**: the AppContext mistake again.

> **Watch out!** A selector that builds a **new object or array** on every call, like `useStore((s) => ({ a: s.a, b: s.b }))`, never returns an equal value. In v5 that can cause an infinite render loop ("Maximum update depth exceeded"). Wrap it in `useShallow` from `zustand/react/shallow`, which compares top-level keys instead.

**Middleware**, from `zustand/middleware`:
- `devtools` connects to the Redux DevTools extension. Put it **outermost** so it sees every change.
- `persist` saves to `localStorage` or any storage. Use `partialize` to pick fields, and `version` plus `migrate` to upgrade old saved shapes.
- `subscribeWithSelector` lets non-React code subscribe to one slice.
- `immer` allows "mutating" updates (needs the `immer` package).

**Slices.** A big store can be split into slice functions typed with `StateCreator` and spread together in `create`. Once middleware wraps the combined store, slice types need the middleware "mutators" listed; check the Zustand TypeScript guide for the exact generics.

#### Server rendering: one store per request

In a Vite SPA a module-level store is fine: each tab has its own copy of the module. On a **Node.js server** (Next.js, [Chapter 12](#react-server-components)) a module is loaded once per process and shared by **every request**, so a module-level store can hold one viewer's data while the server renders another viewer's page. The fix uses everything above: **create a store per request and inject it with Context.**

What goes wrong with a module-level store on a server:

```mermaid
sequenceDiagram
  participant N as Node.js server process
  participant M as Module-level store
  participant A as Render for viewer A
  participant B as Render for viewer B
  N->>M: module loaded once, shared by every request
  A->>M: write viewer A's data
  B->>M: read while rendering viewer B's page
  M-->>B: viewer A's data, now in viewer B's HTML
  Note over A,B: the fix creates a store per mounted tree in useState and passes it down with Context
```

**drop-room-store.tsx (Next.js; shape only, check the Zustand Next.js guide)**

```tsx
'use client'
import { createContext, use, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

type DropRoomState = { dropId: string; size: string | null; selectSize: (size: string) => void }

const createDropRoomStore = (dropId: string) =>
  createStore<DropRoomState>()((set) => ({ dropId, size: null, selectSize: (size) => set({ size }) }))

const DropRoomContext = createContext<StoreApi<DropRoomState> | null>(null)

export function DropRoomProvider({ dropId, children }: { dropId: string; children: ReactNode }) {
  const [store] = useState(() => createDropRoomStore(dropId)) // one store per mounted tree
  return <DropRoomContext value={store}>{children}</DropRoomContext>
}

export function useDropRoom<T>(selector: (s: DropRoomState) => T): T {
  const store = use(DropRoomContext)
  if (!store) throw new Error('useDropRoom must be used inside <DropRoomProvider>.')
  return useStore(store, selector)
}
```

### 11. Redux Toolkit 2.x

Redux keeps shared client state in **one store**. Every change is a plain **action** object, like `{ type: 'filters/currencyChanged', payload: 'USD' }`. Pure **reducers** compute the next state. **Redux Toolkit** (RTK) is the official way to write Redux today:

- **`configureStore`** sets up the store, adds thunks, connects Redux DevTools, and in development adds checks for accidental mutation and non-serialisable values.
- **`createSlice`** generates action creators from reducer functions. You write "mutating" code and Immer makes it immutable ([Chapter 3](#react-state)). In 2.x a slice can also declare `selectors`.
- **Typed hooks:** `useDispatch.withTypes<AppDispatch>()` and `useSelector.withTypes<RootState>()`, created once.
- **`createAsyncThunk`** runs async workflows with pending, fulfilled and rejected actions. For **server data**, prefer **RTK Query** (built in) or TanStack Query; loading flags in thunks are how teams build a bad cache by accident.
- **`createEntityAdapter`** stores collections normalised as `{ ids, entities }`, with ready-made reducers (`addOne`, `upsertMany`, `removeOne`) and memoised selectors. PulseBoard's saved views use one: `createEntityAdapter<SavedView>({ sortComparer: (a, b) => a.name.localeCompare(b.name) })`.
- **Redux DevTools** shows every action and the state diff it caused, and can "time travel".
- **Listener middleware** (`createListenerMiddleware`) runs side effects when actions happen: analytics, debounced saves, cross-slice syncing. It's a lighter alternative to sagas.

One action's trip through a Redux Toolkit store:

```mermaid
flowchart LR
  ui["CurrencyToggle<br/>dispatch currencyChanged"] -->|"action"| red["filtersSlice reducer<br/>Immer turns mutations into a new state"]
  red --> st["Store<br/>new state object"]
  st -->|"selector result changed"| a["ValueLabel and other<br/>currency readers re-render"]
  st -.->|"selector result equal"| b["Other subscribers<br/>skip the render"]
  st -.->|"after the reducer"| lis["Listener middleware<br/>analytics, debounced saves"]
  st -.->|"action and diff"| dt["Redux DevTools<br/>log and time travel"]
```

**When does the structure pay off?** With **big teams** needing shared conventions; when you need an **event history** (the action log answers "why did the filters change?", and undo falls out of it); for **cross-cutting workflows**; and in an **existing Redux codebase** (migrate it, don't rewrite it).

PulseBoard had all four. Three teams build its widgets, Aarav wanted "undo my last filter change", and support wanted a sanitised action log on bug reports. So PulseBoard's client state went to RTK, and PulseStream Web's live counters went to Zustand: **one library per app, each chosen on purpose.**

> **Legacy vs modern:** Classic Redux meant action-type constants, giant `switch` reducers, hand-spread updates and the `connect(mapStateToProps)` higher-order component (HOC), which hides where props come from. RTK replaces all of it; the original `createStore` is now marked deprecated.

### 12. Jotai and signals, briefly

**Jotai** builds state **bottom-up** from **atoms**: `const compactAtom = atom(true)`, with derived atoms like `atom((get) => get(priceAtom) * get(qtyAtom))`. A component re-renders only when an atom it reads changes, which suits **many small, independent** pieces, like per-widget settings. Recoil, an earlier atom library from Meta, is no longer maintained.

**Signals** (Solid, Preact Signals, Angular) are fine-grained reactive values: only the exact expressions reading one update, often without re-running a component. React deliberately re-runs components and diffs; signal adapters for React work around that model, so check their notes on concurrent rendering and the React Compiler.

### 13. How Angular does it

In the [Angular track](#ng-story), shared state usually lives in a **service** registered with dependency injection, often holding **signals**: `count = signal(0)` and `double = computed(() => this.count() * 2)`. A template reading `count()` updates only where it's read. Vue, Svelte 5 and Solid are similarly fine-grained by default.

React's Context is the **DI half** of that picture without the reactive half. Context answers "**which** instance?"; a store with selectors answers "**what changed**, and who cares?" Together they give you services-with-signals ergonomics in React.

## Trade-offs and anti-patterns

### Each tool on one page

| Tool | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Props (shallow) | Explicit data flow | Two or three levels | Ten levels, or 50 readers | Traceable, type-checked | Churn as chains grow |
| Composition | Removes middle layers | The owner can render the leaf | Leaf is inside a library | No new concepts, no cost | Rethinks boundaries |
| Context | Dependency injection | Theme, session, locale, compound components | Values changing many times a second | Built in, scoped, testable | All-or-nothing re-renders |
| Split, memoised Context | Fewer false alarms | Several rarely changing values | Genuinely high-frequency data | Cheap, no dependency | More providers; easy to forget a memo |
| `useReducer` plus Context | Feature state machine | Editor-style features | App-wide fast state | Event-like actions, testable | Boilerplate for tiny features |
| Zustand v5 | Selector subscriptions | Frequently changing shared state | When many teams need strict conventions | Minimal code, works outside React | Can grow into a "god store" |
| Redux Toolkit 2.x | Structure, events, tooling | Big teams, undo, audit, workflows | Small apps, a few booleans | DevTools, listeners, RTK Query | More concepts and files |
| Jotai | Bottom-up atoms | Many independent or derived pieces | One cohesive domain object | Very granular, little code | Atoms scatter across files |

### Context vs Zustand vs Redux Toolkit vs Jotai

| | Context | Zustand v5 | Redux Toolkit 2.x | Jotai |
|---|---|---|---|---|
| Re-render granularity | Every consumer | Per selector | Per selector | Per atom |
| DevTools | React DevTools | Redux DevTools via `devtools` | Redux DevTools built in, time travel | Its own; check the docs |
| Server data | Not its job | Not its job: TanStack Query | RTK Query built in | Prefer TanStack Query |
| Usable outside React | No | Yes: `getState`, `setState` | Yes: `dispatch`, `getState` | Yes, via a Jotai store |
| SSR caution | Safe: scoped to the tree | Per-request store via Context | Per-request `makeStore` | Provider per request |
| Best fit | Rare, app-wide values | Fast shared client state | Big teams, event history | Many small atoms |

### Legacy vs modern

| Legacy | Modern | Note |
|---|---|---|
| `contextTypes`, `getChildContext` | `createContext`, `<Context value>` | Removed in React 19 |
| `<Context.Consumer>` render prop | `use(Context)` or `useContext` | Consumer still works |
| `<Context.Provider value>` | `<Context value>` | Deprecation planned |
| `connect(mapStateToProps)` HOC | Typed `useSelector` hooks | HOCs hide data flow |
| `switch` reducers, `createStore` | `createSlice`, `configureStore` | `createStore` marked deprecated |
| Server data in thunks with flags | RTK Query or TanStack Query | See [Chapter 8](#react-server-state) |

### Common mistakes

1. **One context for everything.** Every reader pays for every change.
2. **An unmemoised object literal as the provider value** (with no compiler).
3. **Fast data in Context:** live counters, cursor or scroll positions, timers.
4. **Expecting `memo` to stop context re-renders.**
5. **Calling a Zustand store without a selector**, or with a selector that returns new objects and no `useShallow`.
6. **Server data copied into a client store** and kept fresh by hand. That's [Chapter 8](#react-server-state)'s crisis.
7. **Shareable state in a store instead of the URL** ([Chapter 9](#react-routing)).
8. **Module-level stores on a server**, leaking data between requests.
9. **App-root providers for feature-only state.** Scope them low.
10. **Non-serialisable values in Redux** (class instances, sockets, `Date` objects). Store IDs and ISO strings.

### How to choose

```mermaid
flowchart TB
  Q1["A new piece of state"] --> Q2["Does the server own it?"]
  Q2 -->|"yes"| A1["TanStack Query<br/>Chapter 8"]
  Q2 -->|"no"| Q3["Should a link or the Back button<br/>restore it?"]
  Q3 -->|"yes"| A2["URL search params<br/>Chapter 9"]
  Q3 -->|"no"| Q4["Is it a form being edited?"]
  Q4 -->|"yes"| A3["Form library or form Actions<br/>Chapter 10"]
  Q4 -->|"no"| Q5["Used by one component<br/>or one small subtree?"]
  Q5 -->|"yes"| A4["useState or useReducer<br/>lift, compose, scoped Context"]
  Q5 -->|"no"| Q6["Changes rarely?<br/>theme, session, locale"]
  Q6 -->|"yes"| A5["Context, split and memoised"]
  Q6 -->|"no"| Q7["Big team, event history,<br/>strict conventions?"]
  Q7 -->|"yes"| A6["Redux Toolkit"]
  Q7 -->|"no"| A7["Zustand with selectors<br/>or Jotai for many small atoms"]
```

> **The rule:** Server → Query. Shareable → URL. Being typed → form. Local → `useState`. Rare and app-wide → Context. Frequent and shared → a store with selectors. Choose RTK over Zustand only when you can name the structure you're buying: conventions, history or listeners.

## The production code

TypeScript + TSX for React 19.3 in Vite (both apps are Vite SPAs in year 2). Components are plain functions with typed props, never `React.FC`: it adds nothing a typed parameter doesn't, it historically implied an undeclared `children` prop, and it makes generic components awkward.

### 1. The split-context fix, with measurements

**src/state/session-context.tsx**

```tsx
import { createContext, use, useMemo, useState, type ReactNode } from 'react'

export type SessionUser = { id: string; handle: string; avatarUrl: string }
export type Session = { status: 'signed-out' } | { status: 'signed-in'; user: SessionUser }
export type SessionApi = { session: Session; signIn: (user: SessionUser) => void; signOut: () => void }

// null default: the session MUST be provided, and useSession says so loudly.
const SessionContext = createContext<SessionApi | null>(null)
SessionContext.displayName = 'SessionContext'

type SessionProviderProps = { initial?: Session; children: ReactNode }

export function SessionProvider({ initial = { status: 'signed-out' }, children }: SessionProviderProps) {
  const [session, setSession] = useState<Session>(initial)
  const api = useMemo<SessionApi>(
    () => ({
      session,
      signIn: (user) => setSession({ status: 'signed-in', user }),
      signOut: () => setSession({ status: 'signed-out' }),
    }),
    [session],
  )
  return <SessionContext value={api}>{children}</SessionContext>
}

export function useSession(): SessionApi {
  const ctx = use(SessionContext)
  if (ctx === null) {
    throw new Error('useSession must be used inside <SessionProvider>. Wrap the app root, and your test render, in it.')
  }
  return ctx
}
```

The signed-in user comes from the auth layer ([Chapter 15](#react-security)); this context only **distributes** it.

**src/state/theme-context.tsx**

```tsx
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Theme = 'light' | 'dark'
export type ThemeApi = { theme: Theme; toggle: () => void }

// A real default: Storybook stories and unit tests without a provider get the light theme.
export const ThemeContext = createContext<ThemeApi>({ theme: 'light', toggle: () => {} })

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  )
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const api = useMemo<ThemeApi>(
    () => ({ theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }),
    [theme],
  )
  return <ThemeContext value={api}>{children}</ThemeContext>
}

export function useTheme(): ThemeApi {
  return use(ThemeContext)
}
```

`ThemeContext` is exported so a component can call `use(ThemeContext)` conditionally, as `Avatar` does. `useTheme` is a hook, so lint won't let you call it after an early return.

**src/state/cart-context.tsx** (state and dispatch split)

```tsx
import { createContext, use, useReducer, type Dispatch, type ReactNode } from 'react'

export type CartLine = { sku: string; title: string; unitPriceMinor: number; qty: number }
export type CartState = { lines: CartLine[] }
export type CartAction =
  | { type: 'added'; line: Omit<CartLine, 'qty'> }
  | { type: 'removed'; sku: string }
  | { type: 'cleared' }

function assertNever(x: never): never {
  throw new Error(`Unhandled cart action: ${JSON.stringify(x)}`)
}

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'added': {
      const exists = state.lines.some((l) => l.sku === action.line.sku)
      return {
        lines: exists
          ? state.lines.map((l) => (l.sku === action.line.sku ? { ...l, qty: Math.min(10, l.qty + 1) } : l))
          : [...state.lines, { ...action.line, qty: 1 }],
      }
    }
    case 'removed':
      return { lines: state.lines.filter((l) => l.sku !== action.sku) }
    case 'cleared':
      return { lines: [] }
    default:
      return assertNever(action)
  }
}

const CartStateContext = createContext<CartState | null>(null)
const CartDispatchContext = createContext<Dispatch<CartAction> | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, { lines: [] })
  // No useMemo: `state` changes only when the reducer returns a new object; `dispatch` never changes.
  return (
    <CartDispatchContext value={dispatch}>
      <CartStateContext value={state}>{children}</CartStateContext>
    </CartDispatchContext>
  )
}

export function useCart(): CartState {
  const ctx = use(CartStateContext)
  if (ctx === null) throw new Error('useCart must be used inside <CartProvider>.')
  return ctx
}

export function useCartDispatch(): Dispatch<CartAction> {
  const ctx = use(CartDispatchContext)
  if (ctx === null) throw new Error('useCartDispatch must be used inside <CartProvider>.')
  return ctx
}
```

**src/app/providers.tsx**

```tsx
import type { ReactNode } from 'react'
import { LiveCountersBridge } from '../live/LiveCountersBridge'
import { CartProvider } from '../state/cart-context'
import { SessionProvider } from '../state/session-context'
import { ThemeProvider } from '../state/theme-context'

export function AppProviders({ liveUrl, children }: { liveUrl: string; children: ReactNode }) {
  return (
    <ThemeProvider>
      <SessionProvider>
        <CartProvider>
          <LiveCountersBridge url={liveUrl} />
          {children}
        </CartProvider>
      </SessionProvider>
    </ThemeProvider>
  )
}
```

**The measurements** (Anushka's live page, 50 streams on screen, Profiler with "Record why each component rendered" on):

| Step | Renders per tick | Commit, laptop | Commit, Android (4× throttle) |
|---|---|---|---|
| Before: one `AppContext` | 1,412 | 41 ms | 160 ms |
| 1: memoised value only | 1,412 | 41 ms | 160 ms |
| 2: split contexts, live data in its own context | 338 | 9 ms | 38 ms |
| 3: live counters in Zustand, per-stream selectors | 4 | 0.3 ms | 1.4 ms |

Step 1 changed nothing for ticks because the live data **really** changed. Step 2 still woke every live consumer whenever **any** stream ticked. Only Step 3 made the work proportional to what changed. Real-user 75th-percentile input delay on live pages fell from 310 ms to 60 ms.

> **Try this yourself:** In the Profiler's settings, turn on "Record why each component rendered while profiling". Record five seconds and click any bar: "Context changed" or "Parent component rendered" tells you which fix you need ([Chapter 11](#react-performance)).

### 2. The Zustand live-counters store, with selectors and persist

**src/state/live-store.ts**

```ts
import { create } from 'zustand'
import { createJSONStorage, devtools, persist } from 'zustand/middleware'

export type LiveCounters = { viewers: number; likes: number; updatedAt: number }
export type LiveTick = LiveCounters & { streamId: string }
type PersistedPrefs = { mutedStreamIds: string[]; compactNumbers: boolean }

type LiveState = PersistedPrefs & {
  counters: Record<string, LiveCounters>
  applyTicks: (ticks: LiveTick[]) => void
  toggleMuted: (streamId: string) => void
  setCompactNumbers: (on: boolean) => void
}

export const useLiveStore = create<LiveState>()(
  devtools(
    persist(
      (set) => ({
        counters: {},
        mutedStreamIds: [],
        compactNumbers: true,
        // One set() per batch: one store notification for 50 streams.
        applyTicks: (ticks) =>
          set(
            (state) => {
              const next = { ...state.counters }
              for (const { streamId, ...counters } of ticks) {
                const prev = next[streamId]
                if (prev && prev.updatedAt >= counters.updatedAt) continue // drop out-of-order ticks
                next[streamId] = counters
              }
              return { counters: next }
            },
            undefined,
            'live/applyTicks',
          ),
        toggleMuted: (id) =>
          set(
            (s) => ({
              mutedStreamIds: s.mutedStreamIds.includes(id)
                ? s.mutedStreamIds.filter((m) => m !== id)
                : [...s.mutedStreamIds, id],
            }),
            undefined,
            'prefs/toggleMuted',
          ),
        setCompactNumbers: (on) => set({ compactNumbers: on }, undefined, 'prefs/setCompactNumbers'),
      }),
      {
        name: 'pulsestream-live-prefs',
        version: 2,
        storage: createJSONStorage(() => localStorage),
        // Persist preferences only: live counters are stale the moment they're saved.
        partialize: (s): PersistedPrefs => ({ mutedStreamIds: s.mutedStreamIds, compactNumbers: s.compactNumbers }),
        // Version 1 stored { muted: string[] }. Never trust the shape of old saved data.
        migrate: (persisted): PersistedPrefs => {
          const old = (persisted ?? {}) as { muted?: unknown; mutedStreamIds?: unknown; compactNumbers?: unknown }
          const ids = Array.isArray(old.mutedStreamIds) ? old.mutedStreamIds : Array.isArray(old.muted) ? old.muted : []
          return {
            mutedStreamIds: ids.filter((x): x is string => typeof x === 'string'),
            compactNumbers: typeof old.compactNumbers === 'boolean' ? old.compactNumbers : true,
          }
        },
      },
    ),
    { name: 'LiveStore', enabled: import.meta.env.DEV },
  ),
)

// Selectors live next to the store, so components never write inline selectors that return new objects.
export const selectViewers = (streamId: string) => (s: LiveState) => s.counters[streamId]?.viewers
export const selectCompact = (s: LiveState) => s.compactNumbers
```

**src/live/live-socket.ts**

```ts
import { useLiveStore, type LiveTick } from '../state/live-store'

function isLiveTick(x: unknown): x is LiveTick {
  if (typeof x !== 'object' || x === null) return false
  const t = x as Record<string, unknown>
  return typeof t.streamId === 'string' && typeof t.viewers === 'number'
    && typeof t.likes === 'number' && typeof t.updatedAt === 'number'
}

/** Feeds the store in 100 ms batches. The URL comes from your Web PubSub negotiate endpoint (check its docs). */
export function connectLiveCounters(url: string): () => void {
  let socket: WebSocket | null = null
  let buffer: LiveTick[] = []
  let flushTimer: ReturnType<typeof setTimeout> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let attempt = 0
  let stopped = false

  const flush = () => {
    flushTimer = undefined
    const ticks = buffer
    buffer = []
    if (ticks.length > 0) useLiveStore.getState().applyTicks(ticks)
  }

  const open = () => {
    socket = new WebSocket(url)
    socket.onopen = () => { attempt = 0 }
    socket.onmessage = (event: MessageEvent<string>) => {
      try {
        const parsed: unknown = JSON.parse(event.data)
        if (!isLiveTick(parsed)) return
        buffer.push(parsed)
        flushTimer ??= setTimeout(flush, 100)
      } catch {
        // malformed frame: count it in telemetry, never crash the page
      }
    }
    socket.onclose = () => {
      if (stopped) return
      // Backoff with jitter, capped at 30 s, so 180,000 tabs don't reconnect in lockstep.
      const base = Math.min(30_000, 1_000 * 2 ** attempt++)
      retryTimer = setTimeout(open, base / 2 + Math.random() * (base / 2))
    }
  }

  open()
  return () => {
    stopped = true
    clearTimeout(flushTimer)
    clearTimeout(retryTimer)
    socket?.close()
  }
}
```

The socket's lifecycle, backoff included:

```mermaid
stateDiagram-v2
  state "Waiting · backoff doubles, capped at 30 s, with jitter" as Waiting
  [*] --> Connecting
  Connecting --> Open: onopen resets attempt to 0
  Open --> Open: a tick is buffered and flushed to the store within 100 ms
  Open --> Waiting: onclose
  Connecting --> Waiting: onclose
  Waiting --> Connecting: the retry timer fires
  Connecting --> Stopped: cleanup
  Open --> Stopped: cleanup closes the socket
  Waiting --> Stopped: cleanup clears the retry timer
  Stopped --> [*]
```

**src/live/LiveCountersBridge.tsx** and **src/live/ViewerCount.tsx**

```tsx
import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { selectCompact, selectViewers, useLiveStore } from '../state/live-store'
import { connectLiveCounters } from './live-socket'

export function LiveCountersBridge({ url }: { url: string }) {
  useEffect(() => connectLiveCounters(url), [url]) // the cleanup closes the socket
  return null
}

const compactFormat = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })
const fullFormat = new Intl.NumberFormat()

export function ViewerCount({ streamId }: { streamId: string }) {
  const viewers = useLiveStore(selectViewers(streamId)) // re-renders only when THIS stream changes
  const compact = useLiveStore(selectCompact)
  if (viewers === undefined) return <span className="viewer-count">…</span>
  return <span className="viewer-count">{(compact ? compactFormat : fullFormat).format(viewers)} watching</span>
}

export function LiveStatsBar({ streamId }: { streamId: string }) {
  // Two values from one selector: useShallow compares keys, not object identity.
  const { viewers, likes } = useLiveStore(
    useShallow((s) => ({ viewers: s.counters[streamId]?.viewers ?? 0, likes: s.counters[streamId]?.likes ?? 0 })),
  )
  return <p className="live-stats">{fullFormat.format(viewers)} watching · {fullFormat.format(likes)} likes</p>
}
```

`selectViewers(streamId)` creates a new selector function each render. That's fine: Zustand compares the **selected value**, not the function.

### 3. Redux Toolkit for PulseBoard's filters

PulseBoard's filter panel has **applied** filters (what the charts show), a **draft** (being edited before Apply), and undo. In [Chapter 9](#react-routing) the applied filters move into the URL so the Back button and shared links work; the draft and undo history stay here.

**src/store/filters-slice.ts**

```ts
import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export type Currency = 'INR' | 'USD' | 'EUR'
export type Channel = 'video' | 'live' | 'drops'
export type DateRange =
  | { kind: 'preset'; preset: 'last-7-days' | 'last-28-days' | 'last-90-days' }
  | { kind: 'custom'; from: string; to: string } // ISO dates, never Date objects
export type Filters = { range: DateRange; currency: Currency; channels: Channel[] }
export type FiltersState = { applied: Filters; draft: Filters; undo: Filters[] }

const MAX_UNDO = 20
const initialFilters: Filters = {
  range: { kind: 'preset', preset: 'last-28-days' },
  currency: 'INR',
  channels: ['video', 'live', 'drops'],
}
// Immer expects a tree: never let one object sit in two places (applied, draft, undo). Copy instead.
const copy = (f: Filters): Filters => ({ ...f, range: { ...f.range }, channels: [...f.channels] })
const same = (a: Filters, b: Filters) => JSON.stringify(a) === JSON.stringify(b)

const initialState: FiltersState = { applied: initialFilters, draft: copy(initialFilters), undo: [] }

function pushUndo(state: FiltersState) {
  state.undo.push(copy(state.applied))
  if (state.undo.length > MAX_UNDO) state.undo.shift()
}

export const filtersSlice = createSlice({
  name: 'filters',
  initialState,
  reducers: {
    draftRangeChanged(state, action: PayloadAction<DateRange>) {
      state.draft.range = action.payload
    },
    draftChannelToggled(state, action: PayloadAction<Channel>) {
      const i = state.draft.channels.indexOf(action.payload)
      if (i === -1) state.draft.channels.push(action.payload)
      else if (state.draft.channels.length > 1) state.draft.channels.splice(i, 1) // never zero channels
    },
    filtersApplied(state) {
      if (same(state.applied, state.draft)) return
      pushUndo(state)
      state.applied = copy(state.draft)
    },
    // Aarav's toggle applies instantly: no Apply button for currency.
    currencyChanged(state, action: PayloadAction<Currency>) {
      if (state.applied.currency === action.payload) return
      pushUndo(state)
      state.applied.currency = action.payload
      state.draft.currency = action.payload
    },
    undone(state) {
      const previous = state.undo.pop()
      if (previous) {
        state.applied = previous
        state.draft = copy(previous)
      }
    },
  },
  selectors: {
    selectCurrency: (state) => state.applied.currency,
    selectIsDirty: (state) => !same(state.applied, state.draft),
    selectCanUndo: (state) => state.undo.length > 0,
  },
})

export const { draftRangeChanged, draftChannelToggled, filtersApplied, currencyChanged, undone } =
  filtersSlice.actions
export const { selectCurrency, selectIsDirty, selectCanUndo } = filtersSlice.selectors
```

Actions are named as **events** ("currencyChanged"), not commands ("setCurrency"), as the Redux style guide advises. The DevTools log then reads like a story.

**src/store/listeners.ts**

```ts
import { createListenerMiddleware } from '@reduxjs/toolkit'
import { trackEvent } from '../lib/telemetry' // wired to Application Insights in Chapter 16
import { filtersApplied } from './filters-slice'
import type { AppDispatch, RootState } from './store'

export const listenerMiddleware = createListenerMiddleware()
export const startAppListening = listenerMiddleware.startListening.withTypes<RootState, AppDispatch>()

// Analytics on every applied change, debounced: a newer Apply cancels this run.
startAppListening({
  actionCreator: filtersApplied,
  effect: async (_action, api) => {
    api.cancelActiveListeners()
    await api.delay(500)
    const { applied } = api.getState().filters
    trackEvent('pulseboard_filters_applied', {
      range: applied.range.kind === 'preset' ? applied.range.preset : 'custom',
      channels: applied.channels.length,
    })
  },
})
```

**src/store/store.ts** and **src/store/hooks.ts**

```ts
import { combineSlices, configureStore } from '@reduxjs/toolkit'
import { useDispatch, useSelector } from 'react-redux'
import { filtersSlice } from './filters-slice'
import { listenerMiddleware } from './listeners'

const rootReducer = combineSlices(filtersSlice) // add more slices here, e.g. saved views
export type RootState = ReturnType<typeof rootReducer>

// A factory, not a singleton: every test (and any server request) gets its own store.
export function makeStore(preloadedState?: Partial<RootState>) {
  return configureStore({
    reducer: rootReducer,
    preloadedState,
    middleware: (getDefault) => getDefault().prepend(listenerMiddleware.middleware),
    devTools: import.meta.env.DEV,
  })
}

export type AppStore = ReturnType<typeof makeStore>
export type AppDispatch = AppStore['dispatch']

// hooks.ts
export const useAppDispatch = useDispatch.withTypes<AppDispatch>()
export const useAppSelector = useSelector.withTypes<RootState>()
```

In `main.tsx`, create the store once with `makeStore()` and wrap `<App />` in `<Provider store={store}>` from `react-redux`.

**src/features/filters/CurrencyToggle.tsx**

```tsx
import { currencyChanged, selectCurrency, type Currency } from '../../store/filters-slice'
import { useAppDispatch, useAppSelector } from '../../store/hooks'

const CURRENCIES: readonly Currency[] = ['INR', 'USD', 'EUR']

export function CurrencyToggle() {
  const currency = useAppSelector(selectCurrency)
  const dispatch = useAppDispatch()
  return (
    <fieldset className="segmented">
      <legend className="visually-hidden">Currency</legend>
      {CURRENCIES.map((c) => (
        <label key={c}>
          <input type="radio" name="currency" value={c} checked={currency === c}
            onChange={() => dispatch(currencyChanged(c))} />
          {c}
        </label>
      ))}
    </fieldset>
  )
}

// Ten layers down, inside ChartKit's tooltip. No drilling: it asks the store.
export function ValueLabel({ amountMinor }: { amountMinor: number }) {
  const currency = useAppSelector(selectCurrency)
  const text = new Intl.NumberFormat(undefined, { style: 'currency', currency, notation: 'compact' })
    .format(amountMinor / 100)
  return <span className="value-label">{text}</span>
}
```

Aarav's next "one dropdown", a timezone toggle, touched two files.

> **Watch out!** `useSelector` re-runs your selector after **every** action and compares with `===`. A selector returning a new array, like `(s) => s.filters.applied.channels.filter(...)`, re-renders on every action, and react-redux warns about it in development. Use `createSelector` (memoised) for derived arrays, or select primitives.

### 4. A compound component with its own context

Compound components ([Chapter 2](#react-components)) share **implicit** state through a private context. These are PulseBoard's section tabs; keyboard handling follows the WAI-ARIA tabs pattern, which [Chapter 13](#react-a11y-design-system) covers in depth.

**src/ui/tabs.tsx**

```tsx
import { createContext, use, useId, useState, type KeyboardEvent, type ReactNode } from 'react'

type TabsContextValue = { baseId: string; selected: string; select: (value: string) => void }
const TabsContext = createContext<TabsContextValue | null>(null)

function useTabsContext(part: string): TabsContextValue {
  const ctx = use(TabsContext)
  if (ctx === null) throw new Error(`<Tabs.${part}> must be rendered inside <Tabs.Root>.`)
  return ctx
}

type RootProps = {
  defaultValue: string
  value?: string // control it from outside, e.g. from the URL in Chapter 9
  onValueChange?: (value: string) => void
  children: ReactNode
}

function Root({ defaultValue, value, onValueChange, children }: RootProps) {
  const [uncontrolled, setUncontrolled] = useState(defaultValue)
  const baseId = useId()
  const selected = value ?? uncontrolled
  const select = (next: string) => {
    if (value === undefined) setUncontrolled(next)
    onValueChange?.(next)
  }
  // No useMemo on purpose: every consumer is a descendant that re-renders with Root anyway.
  return <TabsContext value={{ baseId, selected, select }}>{children}</TabsContext>
}

function List({ label, children }: { label: string; children: ReactNode }) {
  const { select } = useTabsContext('List')
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
    const i = tabs.findIndex((tab) => tab === document.activeElement)
    if (i === -1) return
    const target =
      event.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length]
      : event.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length]
      : event.key === 'Home' ? tabs[0]
      : event.key === 'End' ? tabs[tabs.length - 1]
      : undefined
    if (!target) return
    event.preventDefault()
    target.focus()
    if (target.dataset.value) select(target.dataset.value)
  }
  return <div role="tablist" aria-label={label} onKeyDown={onKeyDown}>{children}</div>
}

function Tab({ value, children }: { value: string; children: ReactNode }) {
  const { baseId, selected, select } = useTabsContext('Tab')
  const isSelected = selected === value
  return (
    <button type="button" role="tab" data-value={value}
      id={`${baseId}-tab-${value}`} aria-controls={`${baseId}-panel-${value}`}
      aria-selected={isSelected} tabIndex={isSelected ? 0 : -1} onClick={() => select(value)}>
      {children}
    </button>
  )
}

function Panel({ value, children }: { value: string; children: ReactNode }) {
  const { baseId, selected } = useTabsContext('Panel')
  if (selected !== value) return null
  return (
    <div role="tabpanel" id={`${baseId}-panel-${value}`} aria-labelledby={`${baseId}-tab-${value}`} tabIndex={0}>
      {children}
    </div>
  )
}

export const Tabs = { Root, List, Tab, Panel }
```

Usage reads like HTML: `Tabs.Root` wraps a `Tabs.List` of `Tabs.Tab` items, followed by one `Tabs.Panel` per value.

> **Mini-challenge:** A teammate renders `<Tabs.Tab value="x">` in a Storybook story without `Tabs.Root`. What happens, and why is that better than a default context value?

<details><summary>Answer</summary>

It throws "`<Tabs.Tab>` must be rendered inside `<Tabs.Root>`." at render time, naming the fix. A default value would render a tab that silently does nothing when clicked, which is far harder to debug. Use real defaults only when they're genuinely useful (a light theme); use `null` plus a throwing hook when the provider is required.

</details>

### Production guardrails

- [ ] Every piece of state is classified: local, shared client, server, URL or form. Server data lives in TanStack Query.
- [ ] No context holds a value that changes more than about once a second.
- [ ] Contexts are split by update frequency; `dispatch` and setters have their own context.
- [ ] Provider values are memoised, or the React Compiler is on and verified in the Profiler.
- [ ] Providers are their own components taking `children`, placed as low as the feature allows.
- [ ] Every required context has a `null` default and a hook that throws a helpful error.
- [ ] Zustand: every call passes a selector; multi-value selectors use `useShallow`; `devtools` is outermost and off in production.
- [ ] Persisted stores use `partialize`, `version` and a validating `migrate`; no module-level stores in server-rendered code.
- [ ] Redux: typed hooks only, event-named actions, `createSelector` for derived arrays, serialisable state.
- [ ] "Why did this render?" in the Profiler is part of reviewing any new provider.

## War stories

> **Production war story: the store that served the wrong user.** A well-known pattern: a team moves an SPA to a server-rendering framework and keeps its module-level store. On the server, that module is shared by all requests, so one request's signed-in user is still in the store while a concurrent request renders another visitor's HTML. The page briefly shows someone else's name or basket. The fix: per-request stores injected with Context, and no user data at module scope on a server.

> **Production war story: the white screen after a "harmless" rename.** In month 14, PulseStream renamed a persisted Zustand field from `muted` to `mutedStreamIds` without bumping `version`. Returning viewers rehydrated the old shape, `mutedStreamIds.includes` threw on `undefined`, and with no Error Boundary above the player they got a blank page. CI never saw it. The fix: `version: 2` with a validating `migrate`, Error Boundaries per region, and a Playwright test seeding `localStorage` with every historical shape.

> **Production war story: 9,000 actions a minute.** PulseBoard's search box once dispatched to Redux on every keystroke, and a listener saved each one to the server. Text being typed is **local** state: `useState`, a debounce, and one `searchApplied` action. The applied search later moved to the URL ([Chapter 9](#react-routing)).

## Interview corner

**Q: A component is wrapped in `memo` but still re-renders when a context changes. Why?**
`memo` only skips re-renders caused by a parent passing equal props. A context change goes directly to every component that read it. Split the context, memoise its value, or move fast data to a store with selectors. More in [Tier 2](#react-interview-tier2).

**Q: A provider re-renders 1,400 components every second. What do you do?**
Measure with the Profiler's "why did this render". Then split contexts by frequency, separate dispatch, memoise values, and above all move the high-frequency data into a store with per-component selectors. Architecture follow-ups are in [Tier 3](#react-interview-tier3).

**Q: Zustand or Redux Toolkit for a new dashboard?**
First remove server state (TanStack Query) and URL state. If what's left is small and changes often, Zustand. Choose RTK when you can name the structure you need: shared conventions across teams, an action history or undo, listeners, or an existing Redux codebase. Practise it in the [live coding and system design bank](#react-interview-practical).

## Key takeaways

1. **Classify state before choosing a tool.** Local, shared client, server, URL and form state each have a home.
2. **Compose before you inject.** Passing components instead of data removes most prop drilling.
3. **Context is dependency injection, not a store.** A value change re-renders every consumer, straight through `memo`.
4. **Object identity is the hidden trigger.** Memoise values and keep providers in their own components.
5. **Split contexts by update frequency**, and give `dispatch` its own context.
6. **High-frequency shared state needs a store with selectors.** Zustand v5 makes it tiny; never keep one at module scope on a server.
7. **Redux Toolkit is structure you buy on purpose:** conventions, history, listeners, DevTools.

## Sources

- react.dev, "Passing Data Deeply with Context": https://react.dev/learn/passing-data-deeply-with-context
- react.dev, "Scaling Up with Reducer and Context": https://react.dev/learn/scaling-up-with-reducer-and-context
- react.dev reference: `createContext`, `useContext`, `use`, `memo`, `useSyncExternalStore`: https://react.dev/reference/react
- React blog, "React v19": https://react.dev/blog/2024/12/05/react-19
- React Compiler: https://react.dev/learn/react-compiler
- Zustand documentation (TypeScript guide, `useShallow`, slices, persist, Next.js setup, migrating to v5): https://zustand.docs.pmnd.rs/
- Redux Toolkit documentation (`createSlice`, `createEntityAdapter`, listener middleware, TypeScript usage, RTK Query): https://redux-toolkit.js.org/
- Redux Style Guide: https://redux.js.org/style-guide/
- React Redux documentation: https://react-redux.js.org/
- Mark Erikson, "Why React Context is Not a 'State Management' Tool": https://blog.isquaredsoftware.com/2021/01/context-redux-differences/
- Jotai documentation: https://jotai.org/
- Angular documentation, Signals: https://angular.dev/guide/signals
- WAI-ARIA Authoring Practices Guide, Tabs pattern: https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
- Microsoft Learn, Azure Web PubSub: https://learn.microsoft.com/azure/azure-web-pubsub/
