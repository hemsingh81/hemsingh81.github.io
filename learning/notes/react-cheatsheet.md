---
title: Modern React cheat sheet
track: React
date: 2026-12-01
summary: Legacy to modern React in one table, every core React 19.3 API in one line, seven decision trees, the rules of React, folder blueprints, checklists and the commands you'll actually use.
---

## In short

This is the page you keep open in a second tab. It compresses the whole React track into tables, one-liners, decision trees and checklists, each linked to the chapter that explains it properly. Everything targets **React 19.3**, **Next.js 16.4.x**, **Vite 8** and the libraries PulseStream uses in December 2026. When a line says **shape only**, the structure is right but you should check exact names in the docs for your version.

New here? Read [the PulseStream frontend story](#react-story) first. In a hurry before an interview? Start with [Legacy to modern](#h-legacy-to-modern-in-one-table) and the [Rules of thumb](#h-rules-of-thumb).

## Legacy to modern in one table

Most React code you'll inherit is older than the code you'll write. When Tejas reviews a pull request, this is the table in his head.

| Legacy | Modern (December 2026) | Why it's better | Ch |
|---|---|---|---|
| Class components | Function components + hooks | Less code; logic reuse through custom hooks | [2](#react-components), [17](#react-architecture) |
| `this.state` and `this.setState` | `useState`, or `useReducer` for state machines | State is a snapshot per render; easier to reason about | [3](#react-state) |
| `componentDidMount` + `componentWillUnmount` | `useEffect` with a cleanup, **only** for external systems | Think "stay in sync with X", not "run on mount" | [5](#react-effects) |
| `componentDidUpdate` copying props into state | Calculate the value during render | One source of truth; no stale copies | [3](#react-state) |
| `getDerivedStateFromProps` | Derive during render, or reset with a `key` | Fewer "why didn't it update?" bugs | [3](#react-state) |
| `shouldComponentUpdate`, `PureComponent` | `memo`, and then the React Compiler | Automatic and harder to get wrong | [11](#react-performance) |
| `useMemo` and `useCallback` everywhere | React Compiler 1.0, plus manual memo only where measured | Build-time memoisation; cleaner code | [11](#react-performance) |
| `eslint-plugin-react-compiler` | `eslint-plugin-react-hooks` v6+ `recommended` preset | Compiler rules now live in the hooks plugin | [11](#react-performance) |
| `forwardRef` | `ref` as a regular prop | No wrapper, simpler types | [4](#react-refs) |
| String refs (`ref="input"`) | `useRef` or a ref callback | String refs were removed in 19 | [4](#react-refs) |
| `findDOMNode` | A ref on the element, or a Fragment ref | Removed in 19 (see the upgrade guide) | [4](#react-refs) |
| `defaultProps` on function components | Parameter defaults | Ignored for function components in 19 | [2](#react-components) |
| `propTypes` | TypeScript prop types | Ignored in 19; checked at build time instead | [2](#react-components) |
| `ReactDOM.render` | `createRoot(el).render(...)` | Removed in 19; unlocks concurrent features | [1](#react-how-it-works), [17](#react-architecture) |
| `ReactDOM.hydrate` | `hydrateRoot` | Removed in 19; better hydration error diffs | [12](#react-server-components) |
| HOCs such as `withRouter` and `connect` | Hooks such as `useNavigate` and `useSelector` | No wrapper pyramids; typed | [6](#react-custom-hooks) |
| Render props for sharing logic | Custom hooks (render props stay fine for UI slots) | Flatter trees, easier testing | [2](#react-components), [6](#react-custom-hooks) |
| Legacy context (`contextTypes`) | `createContext` | Removed in 19 | [7](#react-context-state) |
| `<Context.Provider value>` | `<Context value>` | Less noise; works in Server Components in 19.3 | [7](#react-context-state) |
| One giant `AppContext` | Split contexts, or a store with selectors | Ticking counters stop re-rendering everything | [7](#react-context-state) |
| Classic Redux boilerplate | Redux Toolkit 2.x or Zustand v5 | A fraction of the code | [7](#react-context-state) |
| `useEffect` + `useState` fetching | TanStack Query v5, a route loader, a Server Component, or `use()` with a cached promise | Caching, deduplication, no races | [8](#react-server-state), [12](#react-server-components) |
| A hand-rolled `useFetch` | TanStack Query | Cancellation, retries and invalidation built in | [6](#react-custom-hooks), [8](#react-server-state) |
| Subscribing to a store in an effect | `useSyncExternalStore` | No tearing during concurrent rendering | [5](#react-effects) |
| Leaving a value out of the dependency array | `useEffectEvent` (19.2) | Latest value without lying to the linter | [5](#react-effects) |
| Filters in `useState` | URL search params | Back, refresh and shared links work | [9](#react-routing) |
| React Router v5 `Switch` and `withRouter` | React Router v8, imported from `"react-router"` | Hooks, nested layouts, loaders (shape only) | [9](#react-routing) |
| One `useState` per field + `onSubmit` | React Hook Form v7 + Zod 4, or `<form action>` + `useActionState` | Fewer re-renders; one schema for client and server | [10](#react-forms) |
| Hand-made `isSubmitting` flags | `useFormStatus`, `isPending` from `useActionState` | Built in, always correct | [10](#react-forms) |
| Hand-made optimistic state and rollback | `useOptimistic` | Reverts automatically when the action ends | [12](#react-server-components) |
| Debouncing just to keep typing smooth | `useTransition` or `useDeferredValue` | Interruptible rendering, no arbitrary delay | [11](#react-performance) |
| Unmounting hidden tabs, losing their state | `<Activity mode="hidden">` | Keeps state, deprioritises work (19.2) | [11](#react-performance) |
| react-helmet for `<title>` | Render `<title>` and `<meta>` in components, or the framework's metadata API | Hoisted into the head natively in 19 | [12](#react-server-components) |
| Create React App | Vite 8 or a framework | CRA was deprecated on 14 February 2025 | [17](#react-architecture) |
| Next.js Pages Router (`getServerSideProps`) | App Router + Server Components | Streaming, layouts, less client JS | [12](#react-server-components), [17](#react-architecture) |
| Next.js `middleware.ts` | `proxy.ts`, exporting `proxy`, on Node.js | Next.js 16; `middleware.ts` is deprecated, kept for Edge | [12](#react-server-components), [15](#react-security) |
| `revalidateTag(tag)` | `revalidateTag(tag, profile)` or `updateTag(tag)` | The one-argument form is deprecated in Next.js 16 | [12](#react-server-components) |
| Enzyme and `react-test-renderer` | React Testing Library + user-event v14 | Tests behaviour; `react-test-renderer` is deprecated | [14](#react-testing) |
| Jest + jsdom | Vitest 5 | Fast and shares your Vite config | [14](#react-testing) |
| Tokens in localStorage | httpOnly cookies through a BFF | Injected scripts can't read them | [15](#react-security) |
| Raw `dangerouslySetInnerHTML` | DOMPurify, CSP with nonces, Trusted Types | Defence in depth (Trusted Types supported in 19.3) | [15](#react-security) |
| Global CSS and BEM collisions | CSS Modules or Tailwind CSS v4 | Scoped styles; tokens with `@theme` | [2](#react-components), [13](#react-a11y-design-system) |
| A hand-built `div` dropdown | React Aria or Radix UI primitives | Keyboard and ARIA done right | [13](#react-a11y-design-system) |
| Env vars baked into the SPA bundle | Runtime `config.json`; secrets only server-side in Key Vault | One build for every environment | [16](#react-azure-deploy) |
| Micro-frontends by default | A modular monorepo first | Most teams need boundaries, not runtime composition | [17](#react-architecture) |

> **Legacy vs modern:** "Legacy" doesn't mean "broken". Class components still run in React 19.3, and `useEffect` still fetches. Migrate when code is **touched** or **hurting**, not because it's old. [Chapter 17](#react-architecture) has the playbook.

## Core APIs in one line each

Each line is one API with what it's for. Imports: hooks and components from `"react"`; `createRoot` and `hydrateRoot` from `"react-dom/client"`; `createPortal`, `flushSync`, `useFormStatus` and the resource hints from `"react-dom"`.

The same import map as a picture, with the server-rendering packages from the end of this section:

```mermaid
mindmap
  root((React 19.3 APIs by package))
    react
      Hooks for state, refs and ids
      Hooks for effects and external stores
      Hooks for concurrency, context and actions
      Suspense, Activity, ViewTransition, StrictMode
      memo, lazy, createContext, cache
    react-dom/client
      createRoot for a client app
      hydrateRoot for server HTML
    react-dom
      createPortal and flushSync
      useFormStatus
      preload, preinit and preconnect
    react-dom/server
      renderToReadableStream
      renderToPipeableStream
    react-dom/static
      prerender for static HTML
```

### Hooks: state, refs and ids

```tsx
const [qty, setQty] = useState(1);                                    // a remembered value; setting it re-renders
setQty((q) => q + 1);                                                 // functional update: correct when called 3 times in a row
const [draft, setDraft] = useState(() => loadDraft());                // lazy initial value: runs once
const [checkout, dispatch] = useReducer(checkoutReducer, { status: "idle" }); // a state machine driven by actions
const inputRef = useRef<HTMLInputElement>(null);                      // a DOM node or mutable value; changing it never re-renders
useImperativeHandle(ref, () => ({ play: () => clip.play() }), [clip]); // expose a small API instead of the DOM node
const id = useId();                                                   // a stable, SSR-safe id for label and aria pairs
```

### Hooks: effects and external systems

```tsx
useEffect(() => { const s = openChat(dropId); return () => s.close(); }, [dropId]); // sync with an outside system, clean up
useLayoutEffect(() => { setHeight(panelRef.current!.offsetHeight); }, []);           // measure layout before the browser paints
useInsertionEffect(() => { injectRules(rules); }, [rules]);                         // for CSS-in-JS library authors only
const onMessage = useEffectEvent((m: ChatMessage) => notify(m, muted));             // latest props inside an effect, not a dependency (19.2)
const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true); // read an external store without tearing
```

### Hooks: performance and concurrency

```tsx
const sorted = useMemo(() => sortRows(rows, sortBy), [rows, sortBy]);  // cache a slow calculation
const onPick = useCallback((id: string) => pick(id), [pick]);          // keep a function's identity stable
const [isPending, startTransition] = useTransition();                  // mark an update as non-urgent and interruptible
startTransition(() => setFilter(next));                                // typing stays urgent; the grid catches up
const deferredQuery = useDeferredValue(query, "");                     // a lagging copy of a value; "" on first render (19)
```

### Hooks: context, data and actions

```tsx
const theme = useContext(ThemeContext);                                // read the nearest provider
const theme2 = use(ThemeContext);                                     // same, but allowed inside if and loops
const creator = use(creatorPromise);                                  // suspend until a promise resolves; never create it in render
const [state, followAction, isPending] = useActionState(follow, { status: "idle" }); // an action plus its last result
const { pending } = useFormStatus();                                  // in a child of a form: is that form submitting?
const [likes, addLike] = useOptimistic(serverLikes, (n, delta: number) => n + delta); // show it before the server agrees
```

### Components

```tsx
<Fragment key={row.id}>{cells}</Fragment>                             // group without a DOM node; keyed in lists
<Fragment ref={groupRef}>{children}</Fragment>                        // a FragmentInstance for a group of children (19.3)
<Suspense fallback={<ChatSkeleton />}><LiveChat /></Suspense>         // a fallback while children load or stream
<StrictMode><App /></StrictMode>                                      // development only: double render and effect re-run
<Profiler id="chat" onRender={logRender}><LiveChat /></Profiler>      // render timings in code
<Activity mode={open ? "visible" : "hidden"}><Cart /></Activity>      // hide but keep state (19.2)
<ViewTransition><DropCard drop={drop} /></ViewTransition>             // animate with the View Transition API (stable in 19.3)
<ThemeContext value="dark">{children}</ThemeContext>                   // a context provider (19)
<form action={followAction}><button>Follow</button></form>            // call a function on submit; works with Server Functions
<title>{`${creator.name} · PulseStream`}</title>                      // hoisted into the document head (19)
```

### Other React APIs

```tsx
export const Row = memo(function Row({ row }: RowProps) { return <RowView row={row} />; }); // skip re-render when props are equal
const ChartPanel = lazy(() => import("./chart-panel"));               // code-split; that module needs a default export
const ThemeContext = createContext<Theme>("light");                    // a context with a default value
startTransition(() => { addTransitionType("forward"); setTab("stats"); }); // a tagged transition for ViewTransition (19.3, shape only)
const getCreator = cache(async (handle: string) => fetchCreator(handle)); // Server Components: dedupe within one request
const signal = cacheSignal();                                          // Server Components: aborts when the cache() lifetime ends (19.2, shape only)
```

### react-dom

```tsx
createRoot(document.getElementById("root")!).render(<App />);        // start a client-rendered app
hydrateRoot(document, <App />);                                       // attach to server-rendered HTML
return createPortal(<Toast />, document.body);                        // render into another DOM node, keep React context
flushSync(() => setOpen(true));                                       // force a synchronous update (rare; before measuring)
preconnect("https://media.pulsestream.example");                      // resource hints from components (19)
preload("/fonts/brand.woff2", { as: "font", type: "font/woff2" });    // fetch early, use later
preinit("https://js.payflex.example/v1.js", { as: "script" });         // fetch and execute early
```

### Server rendering (frameworks usually call these for you)

```tsx
const stream = await renderToReadableStream(<App />);                 // react-dom/server: stream HTML as web streams
const { pipe } = renderToPipeableStream(<App />, { onShellReady() { pipe(res); } }); // react-dom/server: Node streams
const { prelude } = await prerender(<App />);                         // react-dom/static: static HTML; prerender and resume power PPR (shape only)
```

### Directives and Next.js 16 caching (shape only; check the Next.js docs)

```tsx
"use client";                            // file top: this module and its imports also run in the browser
"use server";                            // file or async function top: callable from the browser as a Server Function
"use cache";                             // Next.js Cache Components: cache this function's or component's output
cacheLife("minutes");                    // how long a "use cache" entry lives (from "next/cache")
cacheTag(`creator-${handle}`);           // label the entry for targeted invalidation
updateTag(`creator-${handle}`);          // in a Server Action: expire it and read your own write
revalidateTag(`creator-${handle}`, "max"); // stale-while-revalidate invalidation with a cache profile
refresh();                               // in a Server Action: refresh the client router
import "server-only";                    // build error if a Client Component imports this module
```

> **Watch out!** `"use server"` doesn't mean "private". It means "**publicly callable over HTTP**". Every Server Function needs authentication, authorisation and input validation, exactly like an API endpoint. That's the core lesson of React2Shell and of [Chapter 15](#react-security).

## Decision trees

### Where should this state live?

```mermaid
flowchart TB
  Q1{"Does it come<br/>from the server?"}
  Q1 -->|"Yes"| L1["Server state<br/>TanStack Query or a Server Component"]
  Q1 -->|"No"| Q2{"Should it survive refresh<br/>or be shareable as a link?"}
  Q2 -->|"Yes"| L2["The URL<br/>path or search params"]
  Q2 -->|"No"| Q3{"Can you compute it from<br/>props or other state?"}
  Q3 -->|"Yes"| L3["Derive it during render<br/>no state at all"]
  Q3 -->|"No"| Q4{"Is it form input?"}
  Q4 -->|"Yes"| L4["The form<br/>React Hook Form or form Actions"]
  Q4 -->|"No"| Q5{"Who reads it?"}
  Q5 -->|"One component"| L5["useState or useReducer<br/>in that component"]
  Q5 -->|"A few neighbours"| L6["Lift it to the closest<br/>common parent"]
  Q5 -->|"Many, far apart"| Q6{"How often does it change?"}
  Q6 -->|"Rarely"| L7["Context<br/>split by concern"]
  Q6 -->|"Often"| L8["External store<br/>Zustand or Redux Toolkit"]
```

Chapters: [3](#react-state), [7](#react-context-state), [8](#react-server-state), [9](#react-routing), [10](#react-forms).

### Do I need an effect?

```mermaid
flowchart TB
  Q1{"Is the code caused by a<br/>specific user event?"}
  Q1 -->|"Yes"| A1["Run it in the event handler"]
  Q1 -->|"No"| Q2{"Is it computing a value<br/>from props or state?"}
  Q2 -->|"Yes"| A2["Calculate during render<br/>useMemo only if slow"]
  Q2 -->|"No"| Q3{"Is it fetching data?"}
  Q3 -->|"Yes"| A3["TanStack Query, a route loader<br/>or a Server Component"]
  Q3 -->|"No"| Q4{"Is it resetting state<br/>when a prop changes?"}
  Q4 -->|"Yes"| A4["Give the component a key"]
  Q4 -->|"No"| Q5{"Is it reading an external<br/>store or browser value?"}
  Q5 -->|"Yes"| A5["useSyncExternalStore"]
  Q5 -->|"No"| Q6{"Syncing with an outside system:<br/>socket, widget, timer, observer?"}
  Q6 -->|"Yes"| A6["useEffect with cleanup<br/>useEffectEvent for latest values"]
  Q6 -->|"No"| A7["You probably do not<br/>need an effect"]
```

Chapter: [5](#react-effects).

### Context, Zustand or Redux Toolkit?

```mermaid
flowchart TB
  Q1{"Is it really server data?"}
  Q1 -->|"Yes"| A1["TanStack Query<br/>or RTK Query"]
  Q1 -->|"No"| Q2{"Only used inside one subtree<br/>a few levels deep?"}
  Q2 -->|"Yes"| A2["Lift state, or pass<br/>children to avoid drilling"]
  Q2 -->|"No"| Q3{"Changes rarely: theme,<br/>locale, signed-in user?"}
  Q3 -->|"Yes"| A3["Context<br/>one per concern, stable value"]
  Q3 -->|"No"| Q4{"Need strict action logs, middleware,<br/>time-travel devtools and one<br/>convention for many teams?"}
  Q4 -->|"Yes"| A4["Redux Toolkit 2.x<br/>slices, selectors, RTK Query"]
  Q4 -->|"No"| A5["Zustand v5<br/>a small store with selectors"]
```

Chapter: [7](#react-context-state).

### Which router?

```mermaid
flowchart TB
  Q1{"Is the app built<br/>on Next.js?"}
  Q1 -->|"Yes"| A1["Next.js App Router<br/>file-system routes and layouts"]
  Q1 -->|"No"| Q2{"Want the router to also give you<br/>SSR, loaders, actions and a build?"}
  Q2 -->|"Yes"| A2["React Router v8<br/>Framework mode"]
  Q2 -->|"No"| Q3{"Are fully type-safe params and<br/>search params a top priority?"}
  Q3 -->|"Yes"| A3["TanStack Router v1"]
  Q3 -->|"No"| Q4{"Need loaders and actions<br/>in a plain SPA?"}
  Q4 -->|"Yes"| A4["React Router v8<br/>Data mode"]
  Q4 -->|"No"| A5["React Router v8<br/>Declarative mode"]
```

Chapters: [9](#react-routing), [12](#react-server-components). Router code in this track is **shape only**; check the React Router v8 and TanStack Router docs.

### Which rendering mode?

```mermaid
flowchart TB
  Q1{"Must search engines or link<br/>previews read the page?"}
  Q1 -->|"No"| A1["CSR: a Vite SPA<br/>like PulseBoard"]
  Q1 -->|"Yes"| Q2{"Same for everyone and<br/>changes rarely?"}
  Q2 -->|"Yes"| A2["SSG: prerender at build time"]
  Q2 -->|"No"| Q3{"Can it be a few<br/>minutes stale?"}
  Q3 -->|"Yes"| A3["Cached: use cache with cacheLife<br/>or ISR"]
  Q3 -->|"No"| Q4{"A static shell with<br/>personal or live parts?"}
  Q4 -->|"Yes"| A4["Partial prerendering<br/>static shell, streamed holes"]
  Q4 -->|"No"| A5["Dynamic SSR<br/>streamed with Suspense"]
```

Chapter: [12](#react-server-components).

### Should I memoise?

```mermaid
flowchart TB
  Q1{"Did you measure it in the Profiler<br/>with a production build?"}
  Q1 -->|"No"| A1["Measure first<br/>no fix without a number"]
  Q1 -->|"Yes"| Q2{"Is the work in a long list?"}
  Q2 -->|"Yes"| A2["Virtualise with<br/>TanStack Virtual"]
  Q2 -->|"No"| Q3{"Is urgent input blocked by<br/>a slow non-urgent update?"}
  Q3 -->|"Yes"| A3["useTransition or<br/>useDeferredValue"]
  Q3 -->|"No"| Q4{"Is the React Compiler on?"}
  Q4 -->|"Yes"| A4["Move state down or pass children<br/>check whether the compiler bailed out"]
  Q4 -->|"No"| Q5{"Does a child re-render<br/>with equal props?"}
  Q5 -->|"Yes"| A5["memo the child<br/>stabilise its props"]
  Q5 -->|"No"| A6["useMemo for a slow<br/>calculation only"]
```

Chapter: [11](#react-performance).

### Which Azure hosting?

```mermaid
flowchart TB
  Q1{"What does the build produce?"}
  Q1 -->|"Static files from a Vite SPA"| A1["Static Web Apps<br/>navigationFallback, preview environments"]
  Q1 -->|"A Node server for Next.js SSR or RSC"| Q2{"Already run containers,<br/>or want scale to zero?"}
  Q2 -->|"Yes"| A2["Container Apps<br/>standalone output, revisions"]
  Q2 -->|"No"| A3["App Service on Linux<br/>standalone output, deployment slots"]
  Q1 -.->|"tempting, but still preview"| P["Next.js hybrid on Static Web Apps<br/>check the limits first"]
  A1 --> AFD["Azure Front Door<br/>Standard or Premium, WAF"]
  A2 --> AFD
  A3 --> AFD
```

Chapter: [16](#react-azure-deploy). Front Door (classic) retires on 31 March 2027, so new work goes on Standard or Premium.

## The rules of hooks and the rules of React

### The Rules of Hooks

1. **Call hooks only at the top level** of a component or custom hook. Not inside conditions, loops, nested functions, event handlers, `try`/`catch` blocks, or after an early `return`. React identifies each hook by its **call order**; skip one and every later hook reads the wrong slot.
2. **Call hooks only from React function components or custom hooks.** Not from plain functions, class components or the callbacks you pass to `useMemo` or `useEffect`.
3. **Name custom hooks `use…`.** The linter and the compiler rely on the name.
4. **`use()` is the exception**: it can be called inside `if` and loops (but still not inside `try`/`catch`).

### The Rules of React

These come from react.dev's "Rules of React". The React Compiler assumes them; break them and it either skips your component or, worse, memoises a bug.

| Rule | In plain English | What catches it |
|---|---|---|
| **Components and hooks must be pure** | Same props, state and context in, same JSX out. No side effects during render | Strict Mode's double render; the hooks lint rules |
| **Side effects run outside render** | Fetching, subscribing, logging and DOM writes go in event handlers or effects | Strict Mode's effect re-run |
| **Props and state are immutable** | Never mutate them; create new objects and arrays | Lint rules; stale UI |
| **Hook arguments and return values are immutable** | Don't mutate what you pass into or get from a hook | The compiler's lint rules |
| **Values passed to JSX are immutable** | Don't change an object after you've rendered it | The compiler's lint rules |
| **React calls components and hooks** | Write `<Card />`, never `Card()`; never pass hooks around as values | Lint rules; broken state |

What the React Compiler does with a component, depending on whether it keeps these rules:

```mermaid
flowchart TB
  c["A component or hook"] --> q1{"Does it follow<br/>the Rules of React?"}
  q1 -->|"yes"| m["The compiler memoises it<br/>at build time"]
  q1 -->|"no, and the compiler can tell"| s["The compiler skips it<br/>and the lint rules say why"]
  q1 -->|"no, and it cannot tell"| b["The compiler may memoise a bug<br/>stale or wrong UI"]
  s -.->|"fix the code"| c
  b -.->|"Strict Mode and lint help catch it"| c
```

> **Aha!** Strict Mode is **development only**. It double-invokes render and runs effect setup, cleanup, setup again to surface impure code and missing cleanups. It never affects production. If your analytics event "fires twice" only in development, React is doing you a favour ([Chapter 5](#react-effects)).

## Rules of thumb

1. **Describe the screen for a state; never edit DOM that React owns.** ([Ch 1](#react-how-it-works))
2. **Keys come from your data** (`comment.id`), never from the array index in a list that can reorder, insert or delete. ([Ch 1](#react-how-it-works))
3. **If you can calculate it, don't store it.** ([Ch 3](#react-state))
4. **Use a functional update** when the next state depends on the previous one. ([Ch 3](#react-state))
5. **Never mutate state.** Copy it, or use Immer. ([Ch 3](#react-state))
6. **Model exclusive states as a discriminated union**, not a pile of booleans. ([Ch 3](#react-state))
7. **Reset a component's state by changing its `key`**, not with an effect. ([Ch 3](#react-state))
8. **Prefer composition over configuration.** Pass `children` and slots instead of adding a 24th boolean prop. ([Ch 2](#react-components))
9. **Don't use `React.FC`.** Type the props parameter directly. ([Ch 2](#react-components))
10. **Effects are for synchronising with external systems.** Everything else belongs in render or an event handler. ([Ch 5](#react-effects))
11. **Every effect that subscribes, connects or starts a timer returns a cleanup.** ([Ch 5](#react-effects))
12. **Never lie to the dependency array.** Move objects inside the effect or use `useEffectEvent`. ([Ch 5](#react-effects))
13. **Cancel or ignore stale requests** with `AbortController` or an `ignore` flag. Better: let TanStack Query do it. ([Ch 5](#react-effects), [Ch 8](#react-server-state))
14. **Extract a custom hook on the second copy**, not the eleventh. Return the smallest useful API. ([Ch 6](#react-custom-hooks))
15. **Server data is a cache, not state.** ([Ch 8](#react-server-state))
16. **Build query keys with a factory** so invalidation is a one-liner. ([Ch 8](#react-server-state))
17. **Put filters, tabs, sorting and pagination in the URL.** ([Ch 9](#react-routing))
18. **Context is for values that change rarely.** Split it by concern and keep the value stable. ([Ch 7](#react-context-state))
19. **Validate with one Zod schema** on both the client and the server. ([Ch 10](#react-forms))
20. **Measure with the Profiler on a production build** before optimising. Tejas's rule. ([Ch 11](#react-performance))
21. **Turn on the React Compiler**, write plain code, and keep manual memoisation for measured hot spots and identity-sensitive third-party APIs. ([Ch 11](#react-performance))
22. **Virtualise long lists.** A few hundred complex rows is a good moment to measure. ([Ch 11](#react-performance))
23. **Keep typing urgent;** wrap expensive follow-up updates in `startTransition`. ([Ch 11](#react-performance))
24. **Code-split by route first**, then heavy widgets such as charts and editors. ([Ch 11](#react-performance))
25. **In the App Router, default to Server Components** and push `"use client"` down to the interactive leaves. ([Ch 12](#react-server-components))
26. **Treat every Server Function as a public endpoint:** authenticate, authorise, validate. ([Ch 15](#react-security))
27. **Never render unsanitised HTML.** If you must use `dangerouslySetInnerHTML`, sanitise with DOMPurify and enforce a CSP. ([Ch 15](#react-security))
28. **Anything in the browser bundle is public**, including every `VITE_` and `NEXT_PUBLIC_` variable. ([Ch 15](#react-security), [Ch 16](#react-azure-deploy))
29. **Patch React and Next.js security releases within hours**, and keep an SBOM and dependency alerts. ([Ch 15](#react-security))
30. **Use a real `<button>` before a `div` with `onClick`;** use headless primitives for complex widgets. ([Ch 13](#react-a11y-design-system))
31. **Test what users see** (roles, labels, text), not state or class names. Mock the network with MSW, not your own modules. ([Ch 14](#react-testing))
32. **Plan for chunk-load errors after a deploy:** keep old assets for a while and reload gracefully on failure. ([Ch 16](#react-azure-deploy))

## Folder structure blueprint

Organise by **feature**, not by file type. Each feature exposes a small public API through its `index.ts`, and lint rules stop other features reaching into its internals ([Chapter 17](#react-architecture)).

### A Vite SPA (PulseBoard)

```text
pulseboard/
├─ index.html
├─ vite.config.ts                 React plugin, Tailwind plugin, compiler wiring
├─ tsconfig.json                  "strict": true
├─ eslint.config.js               includes react-hooks recommended
├─ public/
│  ├─ mockServiceWorker.js        generated by MSW
│  ├─ config.json                 runtime config, replaced per environment
│  └─ staticwebapp.config.json    navigationFallback, routes, headers
└─ src/
   ├─ main.tsx                    createRoot, StrictMode, providers
   ├─ app/
   │  ├─ router.tsx               route objects, lazy route modules
   │  ├─ query-client.ts          TanStack Query defaults
   │  └─ providers.tsx
   ├─ routes/                     one folder per route: page, loader, error UI
   ├─ features/
   │  ├─ analytics/
   │  │  ├─ api/                  query-key factory, queryOptions, Zod schemas
   │  │  ├─ components/
   │  │  ├─ hooks/
   │  │  └─ index.ts              the feature's public API
   │  └─ drops/
   ├─ shared/
   │  ├─ ui/                      design-system components
   │  ├─ lib/                     fetch wrapper with correlation IDs
   │  └─ hooks/                   useDebounce, useMediaQuery
   ├─ mocks/                      MSW handlers for dev and tests
   └─ test/                       setup file, render helpers
```

### A Next.js App Router app (PulseStream Web)

```text
pulsestream-web/
├─ next.config.ts                 output: "standalone", reactCompiler, cacheComponents
├─ proxy.ts                       Next.js 16: replaces middleware.ts
├─ instrumentation.ts             server-side telemetry
├─ app/
│  ├─ layout.tsx                  root layout: html, body, fonts
│  ├─ page.tsx                    home feed (Server Component)
│  ├─ error.tsx                   error boundary for the segment
│  ├─ not-found.tsx
│  ├─ creators/[handle]/
│  │  ├─ page.tsx                 profile: metadata, SEO, streamed sections
│  │  └─ loading.tsx              instant skeleton while streaming
│  ├─ drops/[dropId]/
│  │  ├─ page.tsx
│  │  ├─ live-chat.tsx            "use client" leaf
│  │  └─ actions.ts               "use server": follow, add to cart
│  └─ checkout/
├─ components/                    shared Server and Client Components
├─ lib/
│  ├─ server/                     data access; starts with import "server-only"
│  └─ schemas/                    Zod schemas shared with Server Actions
└─ e2e/                           Playwright tests
```

### A monorepo (seven teams)

```text
pulsestream-frontend/
├─ pnpm-workspace.yaml
├─ turbo.json                     or nx.json
├─ apps/
│  ├─ web/                        PulseStream Web (Next.js)
│  ├─ board/                      PulseBoard (Vite SPA)
│  └─ board-admin-legacy/         the old CRA admin, migrating to Vite
├─ packages/
│  ├─ ui/                         design system: tokens and components
│  ├─ api-client/                 typed fetch wrapper and Zod schemas
│  ├─ feature-live/               Live and Chat team
│  ├─ feature-drops/              Drops and Checkout team
│  ├─ feature-analytics/          PulseBoard Insights team
│  ├─ eslint-config/
│  ├─ tsconfig/
│  └─ test-utils/                 render helpers, shared MSW handlers
└─ .github/
   ├─ workflows/                  affected builds, OIDC deploys to Azure
   └─ CODEOWNERS                  every folder has an owning team
```

## Performance checklist

- **Measure first.** Profile a **production** build with the React DevTools Profiler and Chrome's Performance Tracks; check real-user INP and LCP in Application Insights. ([Ch 11](#react-performance), [Ch 16](#react-azure-deploy))
- **Know why it rendered.** State change, parent render, or context change? Fix the cause before reaching for `memo`.
- **Move state down** to the component that uses it, and **lift content up** by passing `children`.
- **Split contexts** so a ticking counter doesn't re-render the whole tree. ([Ch 7](#react-context-state))
- **React Compiler on**, lint rules green, and a list of components where it bailed out. ([Ch 11](#react-performance))
- **Virtualise** long lists and grids with TanStack Virtual.
- **Transitions** for non-urgent updates: filters, tab switches, big re-sorts.
- **Code-split by route**, then lazy-load heavy widgets (ChartKit, editors, the ClipKit player) with `lazy` and `Suspense`.
- **Server Components** for content that doesn't need interactivity; ship less JavaScript. ([Ch 12](#react-server-components))
- **Stream** slow sections behind `Suspense` so the shell shows immediately.
- **No request waterfalls:** fetch in parallel, prefetch on hover or in loaders. ([Ch 8](#react-server-state), [Ch 9](#react-routing))
- **Images:** correct sizes, modern formats, lazy below the fold, explicit dimensions to prevent layout shift.
- **A performance budget in CI** for bundle size per route, enforced by Tejas's Web Platform team.
- **Test on Savita's phone**: a low-end Android device on a throttled network.

## Security checklist

- **Let JSX escape text.** Never build HTML strings from user input. ([Ch 15](#react-security))
- **Sanitise** any HTML you must render with DOMPurify; prefer Markdown rendered to React elements.
- **Validate URLs** before putting them in `href` or `src`: allow `https:` and known hosts only, never `javascript:`.
- **Content Security Policy** with nonces; add **Trusted Types** where supported (React 19.3 supports them).
- **No tokens in localStorage.** Use httpOnly, Secure, SameSite cookies through a BFF.
- **CSRF:** SameSite cookies plus origin checks; know what your framework already checks for Server Actions.
- **Server Functions are public endpoints:** authenticate, authorise and validate every input with Zod.
- **Keep server-only code server-only** with the `server-only` package; never import secrets into Client Components.
- **No secrets in the bundle.** `VITE_` and `NEXT_PUBLIC_` variables are public. Server secrets live in Key Vault.
- **Patch fast.** After React2Shell, the patched React baselines were 19.0.4, 19.1.5 and 19.2.4; today, run the latest 19.3.x and Next.js 16.4.x patch.
- **Supply chain:** a lockfile, `npm ci`, dependency alerts, an SBOM and review of new dependencies.
- **A WAF rule is a stopgap,** not a fix. Patch and redeploy.
- **Security headers** at Front Door or in `staticwebapp.config.json`: CSP, HSTS, `X-Content-Type-Options`, frame protections.

## Accessibility checklist

- **Semantic HTML first:** `button`, `a`, `label`, `nav`, `main`, headings in order. ([Ch 13](#react-a11y-design-system))
- **Every input has a label**; use `useId` to connect labels, hints and errors.
- **Keyboard works everywhere:** Tab order, Enter and Space on controls, Escape closes overlays, arrow keys in menus and listboxes.
- **Visible focus**, never `outline: none` without a replacement.
- **Manage focus** when dialogs open and close, and after route changes.
- **Headless primitives** (React Aria, Radix UI) for dropdowns, comboboxes, dialogs and tabs, following the WAI-ARIA Authoring Practices.
- **Live regions** for changes users must hear: Drop prices, stock, chat mentions. Use `aria-live="polite"` unless it's urgent.
- **Accessible errors:** linked with `aria-describedby`, announced, and focus moves to the first invalid field. ([Ch 10](#react-forms))
- **Colour contrast** that meets WCAG, and never colour alone to carry meaning.
- **Respect `prefers-reduced-motion`**, including for `ViewTransition` animations.
- **Language and direction:** set `lang`, and make layouts RTL-ready with logical CSS properties.
- **Automated checks** with axe-core and `@axe-core/playwright` in CI, plus a manual screen-reader pass for key flows. ([Ch 14](#react-testing))

## Commands you'll actually use

### Create and run

```bash
npm create vite@latest pulseboard -- --template react-ts   # a Vite SPA with React and TypeScript
npm run dev                                                # dev server with hot reload
npm run build && npm run preview                           # production build, served locally

npx create-next-app@latest pulsestream-web                 # a Next.js app (App Router)
npx next dev                                               # dev server (Turbopack by default in 16)
npx next build && npx next start                           # production build and server
```

### Quality and tests

```bash
npx eslint .                                               # includes the react-hooks and compiler rules
npx tsc --noEmit                                           # type-check without emitting files
npx vitest                                                 # unit and component tests in watch mode
npx vitest run --coverage                                  # one CI run with coverage
npm init playwright@latest                                 # add Playwright to a project
npx playwright test                                        # run E2E tests
npx playwright codegen http://localhost:5173               # record a test by clicking around
npx msw init public/ --save                                # generate the MSW service worker
```

### Inspect and upgrade

```bash
npm ls react react-dom                                     # which React versions are really installed
npm outdated                                               # what's behind
npm audit                                                  # known vulnerabilities in dependencies
npx source-map-explorer "dist/assets/*.js"                 # what's inside a bundle (needs source maps)
```

For React 18 to 19 and for Next.js majors, use the **official codemods** named in the React 19 upgrade guide and the Next.js upgrade guide. Command names change between releases, so copy them from the guides, not from a blog. ([Ch 17](#react-architecture))

### Azure (check `--help` for your CLI version)

```bash
npm install -g @azure/static-web-apps-cli                  # the Static Web Apps CLI
swa start dist                                             # emulate Static Web Apps locally, with routes and auth
az staticwebapp list -o table                              # list Static Web Apps in your subscription
az containerapp up --name pulsestream-web --source .       # build and deploy a container app from source
```

## React 19.3 at a glance

| Release | Date | What it brought | Ch |
|---|---|---|---|
| **19.0** | December 2024 | Actions, `useActionState`, `useFormStatus`, `useOptimistic`, `<form action>`; `use()`; ref as a prop and ref cleanups; `<Context>` as provider; document metadata; stylesheet precedence; `preload`, `preinit`, `preconnect`; better hydration diffs; `useDeferredValue` initial value; stable Server Components and Server Functions | [10](#react-forms), [12](#react-server-components) |
| **19.2** | 1 October 2025 | `<Activity>`, `useEffectEvent`, `cacheSignal`, Performance Tracks in Chrome DevTools, Partial Pre-rendering APIs (`prerender`, `resume`), batched Suspense reveals during SSR | [5](#react-effects), [11](#react-performance) |
| **React Compiler 1.0** | 7 October 2025 | Stable automatic memoisation; rules folded into `eslint-plugin-react-hooks` | [11](#react-performance) |
| **19.3.0** | 9 September 2026 | `<ViewTransition>` stable, `addTransitionType`, Fragment refs stable, Trusted Types support, `<Context>` in Server Components | [4](#react-refs), [11](#react-performance), [15](#react-security) |
| **19.3.1** | 14 October 2026 | The latest React. No React 20 has been announced | [17](#react-architecture) |

**Removed in React 19** (fix these before upgrading): `propTypes` and `defaultProps` checks on function components, string refs, legacy context, and `ReactDOM.render` and `hydrate`. `react-test-renderer` is deprecated.

**Security baselines:** React2Shell (CVE-2025-55182, 3 December 2025, CVSS 10.0) and its follow-ups (CVE-2025-55184, CVE-2025-67779 and CVE-2025-55183 on 11 December 2025; CVE-2026-23864 on 26 January 2026) hit the RSC packages `react-server-dom-webpack`, `-parcel` and `-turbopack`. The first patched versions were still exposed to the follow-ups, so the safe baseline moved. The patched baselines were 19.0.4, 19.1.5 and 19.2.4 and later releases. ([Ch 15](#react-security))

The same advisories in order:

```mermaid
timeline
  title React2Shell and its follow-ups
  3 Dec 2025 : React2Shell, CVE-2025-55182, CVSS 10.0 : Hits the RSC packages
  11 Dec 2025 : CVE-2025-55184 : CVE-2025-67779 : CVE-2025-55183
  26 Jan 2026 : CVE-2026-23864
  Patched baselines : 19.0.4, 19.1.5 and 19.2.4 or later
  Today : The latest 19.3.x and Next.js 16.4.x patch
```

**Around React:** Next.js 16.4.x, Vite 8.4, Vitest 5.1, React Router 8.5.x, TanStack Query v5, TanStack Router v1, TanStack Virtual v3, Zod 4.6, React Hook Form v7 (v8 in beta), Zustand v5, Redux Toolkit 2.x, Tailwind CSS v4 and MSW v2. React is governed by the React Foundation (Linux Foundation) since 24 February 2026.

## Sources

- react.dev: [API reference](https://react.dev/reference/react), [react-dom reference](https://react.dev/reference/react-dom), [Rules of React](https://react.dev/reference/rules) and [Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks)
- react.dev: [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect), [Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state) and [React Compiler](https://react.dev/learn/react-compiler)
- The React blog: [React v19](https://react.dev/blog/2024/12/05/react-19), [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide), [React 19.2](https://react.dev/blog/2025/10/01/react-19-2), [Sunsetting Create React App](https://react.dev/blog/2025/02/14/sunsetting-create-react-app), and the React Compiler 1.0, React2Shell and React 19.3 posts at [react.dev/blog](https://react.dev/blog)
- Next.js: [Documentation](https://nextjs.org/docs), including Cache Components, `proxy.ts` and self-hosting with standalone output; [Next.js 16](https://nextjs.org/blog/next-16)
- [TanStack Query](https://tanstack.com/query/latest), [TanStack Router](https://tanstack.com/router/latest), [TanStack Virtual](https://tanstack.com/virtual/latest), [React Router](https://reactrouter.com)
- [Redux Toolkit](https://redux-toolkit.js.org), [Zustand](https://github.com/pmndrs/zustand), [React Hook Form](https://react-hook-form.com), [Zod](https://zod.dev)
- [Vite](https://vite.dev), [Vitest](https://vitest.dev), [Testing Library](https://testing-library.com/docs/react-testing-library/intro/), [MSW](https://mswjs.io), [Playwright](https://playwright.dev)
- MDN: [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP) and [Trusted Types API](https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API)
- OWASP: [Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- W3C: [WAI-ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/); web.dev: [Web Vitals](https://web.dev/articles/vitals)
- Microsoft Learn: [Azure Static Web Apps](https://learn.microsoft.com/azure/static-web-apps/), [App Service](https://learn.microsoft.com/azure/app-service/), [Container Apps](https://learn.microsoft.com/azure/container-apps/), [Azure Front Door](https://learn.microsoft.com/azure/frontdoor/), [Application Insights](https://learn.microsoft.com/azure/azure-monitor/app/app-insights-overview)
