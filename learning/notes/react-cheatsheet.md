---
title: Modern React cheat sheet
track: React
date: 2026-12-01
summary: Legacy to modern React in one table, every core React 19.3 API in one line, seven decision trees, the rules of React, folder blueprints, checklists and the commands you'll actually use.
---

A pull request is open. Below it, somebody asks: "Is this still how we do it?" You've read the answer once, but you can't remember where. Here you find it in a few seconds, and next to it a link to the chapter that says why.

## Learning objectives

After reading this page, you'll be able to:

- Swap an old React pattern for the current one.
- Find the right hook or API for a job.
- Use the decision trees to choose state, routing, rendering and hosting.
- Check your work against the performance, security and accessibility lists.

## In short

Keep this page open in a second tab. It puts the whole React track into tables, one-line notes, decision trees and checklists. Each item links to the chapter that explains it fully.

Everything targets **React 19.3**, **Next.js 16.4.x**, **Vite 8** and the libraries that PulseStream uses in December 2026. When a line says **shape only**, the structure is right. But check exact names in the docs for your version.

New here? Read [the PulseStream frontend story](#react-story) first. Short of time before an interview? Start with [Legacy to modern](#h-legacy-to-modern-in-one-table) and the [Rules of thumb](#h-rules-of-thumb).

## Legacy to modern in one table

Most React code that you take over is older than the code you will write. Legacy means old-style. Karan remembers this table when he reviews a pull request (a proposed code change).

"It works," writes Rohan under one comment. "Why should I change it?"

"Find it on the left, and read the third column," answers Karan. "If that reason helps your file today, change it. If not, leave it."

| Legacy | Modern (December 2026) | Why it's better | Ch |
|---|---|---|---|
| Class components | Function components + hooks | Less code. You reuse logic with custom hooks | [2](#react-components), [17](#react-architecture) |
| `this.state` and `this.setState` | `useState`, or `useReducer` for state machines (fixed states and allowed moves) | Each render has one fixed copy of state. It is easier to follow | [3](#react-state) |
| `componentDidMount` + `componentWillUnmount` | `useEffect` with a cleanup, **only** for systems outside React | Think "stay matched with X", not "run on first appearance" | [5](#react-effects) |
| `componentDidUpdate` copying props into state | Calculate the value during render | One source of truth. No old copies | [3](#react-state) |
| `getDerivedStateFromProps` | Derive during render, or reset with a `key` | Fewer "why didn't it update?" bugs | [3](#react-state) |
| `shouldComponentUpdate`, `PureComponent` | `memo`, and then the React Compiler | Automatic, and harder to get wrong | [11](#react-performance) |
| `useMemo` and `useCallback` everywhere | React Compiler 1.0, plus manual memo only where you measured a need | Saves results for you at build time. Cleaner code | [11](#react-performance) |
| `eslint-plugin-react-compiler` | `eslint-plugin-react-hooks` v6+ `recommended` preset | Compiler rules now live in the hooks plugin | [11](#react-performance) |
| `forwardRef` | `ref` as a normal prop | No wrapper component, simpler types | [4](#react-refs) |
| String refs (`ref="input"`) | `useRef` or a ref callback | String refs were removed in 19 | [4](#react-refs) |
| `findDOMNode` | A ref on the element, or a Fragment ref | Removed in 19 (see the upgrade guide) | [4](#react-refs) |
| `defaultProps` on function components | Parameter defaults | Ignored for function components in 19 | [2](#react-components) |
| `propTypes` | TypeScript prop types | Ignored in 19; checked at build time instead | [2](#react-components) |
| `ReactDOM.render` | `createRoot(el).render(...)` | Removed in 19; unlocks concurrent features | [1](#react-how-it-works), [17](#react-architecture) |
| `ReactDOM.hydrate` | `hydrateRoot` | Removed in 19. Clearer error messages when server and browser HTML differ | [12](#react-server-components) |
| HOCs (higher-order components: wrappers) such as `withRouter` and `connect` | Hooks such as `useNavigate` and `useSelector` | No wrappers inside wrappers. Good types | [6](#react-custom-hooks) |
| Render props for sharing logic | Custom hooks (render props are still fine for places where UI plugs in) | Simpler component trees, easier testing | [2](#react-components), [6](#react-custom-hooks) |
| Legacy context (`contextTypes`) | `createContext` | Removed in 19 | [7](#react-context-state) |
| `<Context.Provider value>` | `<Context value>` | Less extra text. Works in Server Components in 19.3 | [7](#react-context-state) |
| One giant `AppContext` | Split contexts, or a store with selectors (pick only what you need) | A fast-changing counter no longer re-renders everything | [7](#react-context-state) |
| Old Redux with much repeated setup code | Redux Toolkit 2.x or Zustand v5 | Much less code | [7](#react-context-state) |
| `useEffect` + `useState` fetching | TanStack Query v5, a route loader, a Server Component, or `use()` with a cached promise | Caching, deduplication, no races | [8](#react-server-state), [12](#react-server-components) |
| Your own `useFetch` | TanStack Query | Cancel, retry and invalidation (marking data as old) are built in | [6](#react-custom-hooks), [8](#react-server-state) |
| Subscribing to a store in an effect | `useSyncExternalStore` | No tearing (one screen showing two different values) during concurrent rendering | [5](#react-effects) |
| Leaving a value out of the dependency array | `useEffectEvent` (19.2) | You get the latest value and do not mislead the lint tool | [5](#react-effects) |
| Filters in `useState` | URL search params | The Back button, refresh and shared links work | [9](#react-routing) |
| React Router v5 `Switch` and `withRouter` | React Router v8, imported from `"react-router"` | Hooks, nested layouts, loaders (shape only) | [9](#react-routing) |
| One `useState` per field + `onSubmit` | React Hook Form v7 + Zod 4, or `<form action>` + `useActionState` | Fewer re-renders; one schema for client and server | [10](#react-forms) |
| Hand-made `isSubmitting` flags | `useFormStatus`, `isPending` from `useActionState` | Built in, always correct | [10](#react-forms) |
| Your own optimistic state (show first) and rollback (undo) | `useOptimistic` | Goes back automatically when the action ends | [12](#react-server-components) |
| Debouncing (delaying) only to keep typing smooth | `useTransition` or `useDeferredValue` | React can pause the slow render. No fixed delay | [11](#react-performance) |
| Removing hidden tabs and losing their state | `<Activity mode="hidden">` | Keeps state and gives the work low priority (19.2) | [11](#react-performance) |
| react-helmet for `<title>` | Render `<title>` and `<meta>` in components, or use the framework's metadata API | React 19 moves them into the page head for you | [12](#react-server-components) |
| Create React App | Vite 8 or a framework | CRA was deprecated on 14 February 2025 | [17](#react-architecture) |
| Next.js Pages Router (`getServerSideProps`) | App Router + Server Components | Streaming, layouts, less client JS | [12](#react-server-components), [17](#react-architecture) |
| Next.js `middleware.ts` | `proxy.ts`, exporting `proxy`, on Node.js | Next.js 16; `middleware.ts` is deprecated, kept for Edge | [12](#react-server-components), [15](#react-security) |
| `revalidateTag(tag)` | `revalidateTag(tag, profile)` or `updateTag(tag)` | The one-argument form is deprecated in Next.js 16 | [12](#react-server-components) |
| Enzyme and `react-test-renderer` | React Testing Library + user-event v14 | Tests behaviour; `react-test-renderer` is deprecated | [14](#react-testing) |
| Jest + jsdom | Vitest 5 | Fast and shares your Vite config | [14](#react-testing) |
| Tokens (login keys) in localStorage | httpOnly cookies through a BFF (backend for frontend: your own server layer) | Injected scripts cannot read them | [15](#react-security) |
| Raw `dangerouslySetInnerHTML` | DOMPurify, CSP with nonces, Trusted Types | Several layers of defence (19.3 supports Trusted Types) | [15](#react-security) |
| Global CSS and BEM name clashes | CSS Modules or Tailwind CSS v4 | Styles stay local. Design values live in `@theme` | [2](#react-components), [13](#react-a11y-design-system) |
| A dropdown you build yourself from `div` elements | React Aria or Radix UI primitives (basic parts) | Keyboard and screen reader support done right | [13](#react-a11y-design-system) |
| Environment variables fixed inside the SPA bundle | A `config.json` read while the app runs; secrets only on the server in Key Vault | One build for every environment | [16](#react-azure-deploy) |
| Micro-frontends by default | A modular monorepo first | Most teams need clear boundaries, not parts joined while the app runs | [17](#react-architecture) |

> **Legacy vs modern:** "Legacy" does not mean "broken". Class components still run in React 19.3, and `useEffect` still fetches data. Change code when you are already **editing** it or when it **hurts**, not just because it is old. [Chapter 17](#react-architecture) has the step-by-step plan.

## Core APIs in one line each

Almost everybody imports from the wrong package once and then searches for ten minutes. So first, where to import from:

- Hooks and components from `"react"`.
- `createRoot` and `hydrateRoot` from `"react-dom/client"`.
- `createPortal`, `flushSync`, `useFormStatus` and the resource hints from `"react-dom"`.

Here is the same import map as a picture. It includes the server rendering packages from the end of this section:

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

> **Watch out!** `"use server"` does not mean "private". It means "**anyone can call it over HTTP**". Every Server Function needs authentication (who are you), authorisation (what may you do) and input validation, just like an API endpoint. That is the main lesson of React2Shell and of [Chapter 15](#react-security).

## Decision trees

Each diagram asks a few questions and ends with a choice. Start at the top and follow your answers. For example, Mohan wants to send somebody a link to his filtered sales table. That one wish already decides where the filter lives: in the URL.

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

Chapters: [9](#react-routing), [12](#react-server-components). Router code in this track is **shape only**. Check the React Router v8 and TanStack Router docs.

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

Chapter: [16](#react-azure-deploy). Front Door (classic) stops on 31 March 2027. So put new work on Standard or Premium.

## The rules of hooks and the rules of React

React can only work correctly if your code follows these rules. Read them once, and let the lint tool help you keep them.

> [!IMPORTANT]
> Call hooks only at the top level of a component or custom hook. Do not call them inside conditions or loops.

### The Rules of Hooks

"It's only one hook inside one `if`," says Rohan.

"React doesn't know your hooks by name. It counts them," says Karan. "Skip the first one, and the second one gets the wrong value."
1. **Call hooks only at the top level** of a component or custom hook. Not inside conditions, loops, nested functions, event handlers or `try`/`catch` blocks, and not after an early `return`. React knows each hook by its **call order**. If you skip one, every later hook reads the wrong slot.
2. **Call hooks only from React function components or custom hooks.** Not from plain functions, class components or the callbacks that you pass to `useMemo` or `useEffect`.
3. **Start custom hook names with `use…`.** The lint tool and the compiler depend on the name.
4. **`use()` is the exception.** You can call it inside `if` and loops (but still not inside `try`/`catch`).

### The Rules of React

These come from the "Rules of React" page on react.dev. The React Compiler expects you to follow them. If you break them, it skips your component or, worse, saves a wrong result.

| Rule | In plain English | What catches it |
|---|---|---|
| **Components and hooks must be pure** | The same props, state and context give the same JSX. No side effects (changes outside) during render | Strict Mode renders twice; the hooks lint rules |
| **Side effects run outside render** | Put fetching, subscribing, logging and DOM writes in event handlers or effects | Strict Mode runs effects again |
| **Props and state are immutable (never changed)** | Never change them in place. Create new objects and arrays | Lint rules; an old screen |
| **Hook arguments and return values are immutable** | Do not change what you pass into a hook or get from it | The compiler's lint rules |
| **Values passed to JSX are immutable** | Do not change an object after you render it | The compiler's lint rules |
| **React calls components and hooks** | Write `<Card />`, never `Card()`. Never pass hooks around as values | Lint rules; broken state |

What the React Compiler does with a component depends on whether it keeps these rules:

```mermaid
flowchart TB
  c["A component or hook"] --> q1{"Does it follow<br/>the Rules of React?"}
  q1 -->|"yes"| m["The compiler memoises it<br/>at build time"]
  q1 -->|"no, and the compiler can tell"| s["The compiler skips it<br/>and the lint rules say why"]
  q1 -->|"no, and it cannot tell"| b["The compiler may memoise a bug<br/>stale or wrong UI"]
  s -.->|"fix the code"| c
  b -.->|"Strict Mode and lint help catch it"| c
```

> **Aha!** Strict Mode is **for development only**. It calls render twice. It runs effect setup, cleanup, then setup again. This shows impure code and missing cleanups. It never affects production. If your analytics event "fires twice" only in development, React is helping you ([Chapter 5](#react-effects)).

## Rules of thumb

"32 rules!" says Rohan. "Which one do I learn first?"

"Number 3," says Karan. "I write it in reviews more often than any other."

For example, the number of comments is the length of the list. If you store it a second time, one day the two numbers disagree.
1. **Describe the screen for a state. Never edit DOM that React owns.** ([Ch 1](#react-how-it-works))
2. **Take keys from your data** (`comment.id`). Never use the array index in a list where you can reorder, insert or delete. ([Ch 1](#react-how-it-works))
3. **If you can calculate it, do not store it.** ([Ch 3](#react-state))
4. **Use a functional update** (pass a function to the setter) when the next state depends on the last one. ([Ch 3](#react-state))
5. **Never change state in place.** Copy it, or use Immer. ([Ch 3](#react-state))
6. **Use a discriminated union for states that cannot happen together**, not many true/false values. ([Ch 3](#react-state))
7. **To reset a component's state, change its `key`.** Do not use an effect. ([Ch 3](#react-state))
8. **Build from parts instead of adding settings.** Pass `children` and slots instead of adding a 24th true/false prop. ([Ch 2](#react-components))
9. **Do not use `React.FC`.** Type the props parameter directly. ([Ch 2](#react-components))
10. **Use effects to stay matched with outside systems.** Everything else goes in render or an event handler. ([Ch 5](#react-effects))
11. **Every effect that subscribes, connects or starts a timer must return a cleanup.** ([Ch 5](#react-effects))
12. **Never leave things out of the dependency array.** Move objects inside the effect or use `useEffectEvent`. ([Ch 5](#react-effects))
13. **Cancel or ignore old requests** with `AbortController` or an `ignore` flag. It is better to let TanStack Query do it. ([Ch 5](#react-effects), [Ch 8](#react-server-state))
14. **Make a custom hook on the second copy**, not the eleventh. Return the smallest useful API. ([Ch 6](#react-custom-hooks))
15. **Server data is a cache (a saved copy), not state.** ([Ch 8](#react-server-state))
16. **Build query keys with a factory** (one place that makes them). Then invalidation is one line. ([Ch 8](#react-server-state))
17. **Put filters, tabs, sorting and pagination in the URL.** ([Ch 9](#react-routing))
18. **Use Context for values that rarely change.** Split it by topic and keep the value stable. ([Ch 7](#react-context-state))
19. **Validate with one Zod schema** on both the client and the server. ([Ch 10](#react-forms))
20. **Before you make code faster, measure with the Profiler on a production build.** This is Karan's rule. ([Ch 11](#react-performance))
21. **Turn on the React Compiler** and write plain code. Use manual memoisation only for measured slow spots and for third-party APIs that need the same object each time. ([Ch 11](#react-performance))
22. **Virtualise long lists** (draw only the visible rows). A few hundred complex rows is a good time to measure. ([Ch 11](#react-performance))
23. **Keep typing urgent.** Wrap slow follow-up updates in `startTransition`. ([Ch 11](#react-performance))
24. **Split the code by route first**, then split heavy widgets such as charts and editors. ([Ch 11](#react-performance))
25. **In the App Router, use Server Components by default.** Put `"use client"` only on the small interactive components at the bottom of the tree. ([Ch 12](#react-server-components))
26. **Treat every Server Function as a public endpoint:** authenticate, authorise, validate. ([Ch 15](#react-security))
27. **Never render HTML that you have not cleaned.** If you must use `dangerouslySetInnerHTML`, clean it with DOMPurify and enforce a CSP. ([Ch 15](#react-security))
28. **Everything in the browser bundle is public**, including every `VITE_` and `NEXT_PUBLIC_` variable. ([Ch 15](#react-security), [Ch 16](#react-azure-deploy))
29. **Install React and Next.js security fixes within hours.** Keep an SBOM (list of all parts in your software) and dependency alerts. ([Ch 15](#react-security))
30. **Use a real `<button>` before a `div` with `onClick`.** Use headless (unstyled) primitives for complex widgets. ([Ch 13](#react-a11y-design-system))
31. **Test what users see** (roles, labels, text), not state or class names. Fake the network with MSW, not your own modules. ([Ch 14](#react-testing))
32. **Plan for chunk-load errors after a deploy** (the browser asks for an old code file). Keep old files for a while and reload politely when loading fails. ([Ch 16](#react-azure-deploy))

## Folder structure blueprint

You have a new file, and you don't know where it goes. Below are three answers: for a small app, for a Next.js app and for many teams.

Organise folders by **feature**, not by file type. Each feature shows a small public API through its `index.ts`. Lint rules stop other features from using its inside files ([Chapter 17](#react-architecture)).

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
│  └─ admin/                      the old CRA admin, migrating to Vite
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

"I've put `memo` around everything," says Rohan. "The list is still slow."

"And what did the Profiler show?" asks Karan.

That question is the first point for a reason. Work down this list when a screen feels slow, and stop when it's fast enough.

- **Measure first.** Profile a **production** build with the React DevTools Profiler and Chrome's Performance Tracks. Check INP and LCP from real users in Application Insights. ([Ch 11](#react-performance), [Ch 16](#react-azure-deploy))
- **Know why it rendered.** Did state change, did the parent render, or did context change? Fix the cause before you use `memo`.
- **Move state down** to the component that uses it. **Move content up** by passing `children`.
- **Split contexts** so a fast-changing counter does not re-render the whole tree. ([Ch 7](#react-context-state))
- **Turn the React Compiler on**, keep lint rules passing, and keep a list of components that it skipped. ([Ch 11](#react-performance))
- **Virtualise** long lists and grids with TanStack Virtual.
- **Transitions** for non-urgent updates: filters, tab switches, big re-sorts.
- **Code-split by route**, then lazy-load heavy widgets (ChartKit, editors, the ClipKit player) with `lazy` and `Suspense`.
- **Use Server Components** for content that the user does not interact with. They send less JavaScript. ([Ch 12](#react-server-components))
- **Stream** slow sections behind `Suspense` so the page frame shows at once.
- **No request chains** where one waits for another. Fetch in parallel, and fetch early on hover or in loaders. ([Ch 8](#react-server-state), [Ch 9](#react-routing))
- **Images:** correct sizes and modern formats. Load images lower on the page only when needed. Set width and height so the layout does not jump.
- **Set a size limit in CI** (the automatic build) for the bundle of each route. Karan's Web Platform team enforces it.
- **Test on Geeta's phone**: a cheap Android device on a slowed network.

## Security checklist

Check this list before you release code that handles user data. Harmless things count, too. For example, a creator's shop link is only one line of text, and it still needs the third point.

- **Let JSX escape text** (show it as text, not code). Never build HTML strings from user input. ([Ch 15](#react-security))
- **Clean** any HTML that you must render with DOMPurify. It is better to render Markdown to React elements.
- **Check URLs** before you put them in `href` or `src`. Allow only `https:` and known hosts, never `javascript:`.
- **Use a Content Security Policy** with nonces (one-time values). Add **Trusted Types** where supported (React 19.3 supports them).
- **No tokens in localStorage.** Use httpOnly, Secure, SameSite cookies through a BFF.
- **CSRF** (a fake request sent from another site): use SameSite cookies plus origin checks. Know what your framework already checks for Server Actions.
- **Server Functions are public endpoints:** authenticate, authorise and validate every input with Zod.
- **Keep server-only code server-only** with the `server-only` package; never import secrets into Client Components.
- **No secrets in the bundle.** `VITE_` and `NEXT_PUBLIC_` variables are public. Server secrets live in Key Vault.
- **Patch fast.** After React2Shell, the patched React baselines were 19.0.4, 19.1.5 and 19.2.4; today, run the latest 19.3.x patch and the newest Next.js line (16.5.x in December 2026).
- **Supply chain:** a lockfile, `npm ci`, dependency alerts, an SBOM and review of new dependencies.
- **A WAF (web application firewall) rule is only a short-term block,** not a fix. Patch and redeploy.
- **Set security headers** at Front Door or in `staticwebapp.config.json`: CSP, HSTS, `X-Content-Type-Options`, frame protections.

## Accessibility checklist

Simran starts every check in the same way: she unplugs the mouse. "If I can't buy the hoodie now, somebody else can't buy it either." Then she works down this list.

- **Use semantic (meaningful) HTML first:** `button`, `a`, `label`, `nav`, `main`, headings in order. ([Ch 13](#react-a11y-design-system))
- **Every input has a label**; use `useId` to connect labels, hints and errors.
- **Keyboard works everywhere:** Tab order, Enter and Space on controls, Escape closes overlays, arrow keys in menus and listboxes.
- **Show which element has focus.** Never use `outline: none` without a replacement.
- **Move focus correctly** when dialogs open and close, and after route changes.
- **Headless primitives** (React Aria, Radix UI) for dropdowns, comboboxes, dialogs and tabs, following the WAI-ARIA Authoring Practices.
- **Use live regions** for changes that users must hear: Drop prices, stock, chat mentions. Use `aria-live="polite"` unless it is urgent.
- **Make errors accessible:** link them with `aria-describedby`, announce them, and move focus to the first wrong field. ([Ch 10](#react-forms))
- **Use enough colour contrast** to meet WCAG (the web accessibility standard). Never use colour alone to show meaning.
- **Respect `prefers-reduced-motion`**, including for `ViewTransition` animations.
- **Language and direction:** set `lang`, and make layouts RTL-ready with logical CSS properties.
- **Run automatic checks** with axe-core and `@axe-core/playwright` in CI. Also test key flows by hand with a screen reader. ([Ch 14](#react-testing))

## Commands you'll actually use

These are the everyday terminal commands, grouped by task.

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

To move from React 18 to 19, or between major Next.js versions, use the **official codemods** (scripts that change code for you). The React 19 upgrade guide and the Next.js upgrade guide name them. Command names change between releases, so copy them from the guides, not from a blog. ([Ch 17](#react-architecture))

### Azure (check `--help` for your CLI version)

```bash
npm install -g @azure/static-web-apps-cli                  # the Static Web Apps CLI
swa start dist                                             # emulate Static Web Apps locally, with routes and auth
az staticwebapp list -o table                              # list Static Web Apps in your subscription
az containerapp up --name pulsestream-web --source .       # build and deploy a container app from source
```

## React 19.3 at a glance

"Did that come with 19.0 or with 19.2?" The question stops a review for five minutes, because everybody is almost sure. For example, `useOptimistic` came with 19.0, and `<Activity>` came with 19.2.
| Release | Date | What it brought | Ch |
|---|---|---|---|
| **19.0** | December 2024 | Actions, `useActionState`, `useFormStatus`, `useOptimistic`, `<form action>`; `use()`; ref as a prop and ref cleanups; `<Context>` as provider; document metadata; stylesheet precedence; `preload`, `preinit`, `preconnect`; better hydration diffs; `useDeferredValue` initial value; stable Server Components and Server Functions | [10](#react-forms), [12](#react-server-components) |
| **19.2** | 1 October 2025 | `<Activity>`, `useEffectEvent`, `cacheSignal`, Performance Tracks in Chrome DevTools, Partial Pre-rendering APIs (`prerender`, `resume`), batched Suspense reveals during SSR | [5](#react-effects), [11](#react-performance) |
| **React Compiler 1.0** | 7 October 2025 | Stable automatic memoisation; rules folded into `eslint-plugin-react-hooks` | [11](#react-performance) |
| **19.3.0** | 9 September 2026 | `<ViewTransition>` stable, `addTransitionType`, Fragment refs stable, Trusted Types support, `<Context>` in Server Components | [4](#react-refs), [11](#react-performance), [15](#react-security) |
| **19.3.1** | 14 October 2026 | The latest React. No React 20 has been announced | [17](#react-architecture) |

**Removed in React 19** (fix these before you upgrade):

- `propTypes` and `defaultProps` checks on function components
- string refs
- legacy context
- `ReactDOM.render` and `hydrate`

`react-test-renderer` is deprecated (it will be removed later).

**Security baselines** (the lowest safe versions):

- React2Shell is CVE-2025-55182 (3 December 2025, CVSS 10.0).
- Follow-up problems were CVE-2025-55184, CVE-2025-67779 and CVE-2025-55183 on 11 December 2025, and CVE-2026-23864 on 26 January 2026.
- They hit the RSC packages `react-server-dom-webpack`, `-parcel` and `-turbopack`.
- The first fixed versions were still open to the follow-up problems, so the safe baseline moved.
- The patched baselines were 19.0.4, 19.1.5 and 19.2.4 and later releases. ([Ch 15](#react-security))

Here are the same security notices in time order:

```mermaid
timeline
  title React2Shell and its follow-ups
  3 Dec 2025 : React2Shell, CVE-2025-55182, CVSS 10.0 : Hits the RSC packages
  11 Dec 2025 : CVE-2025-55184 : CVE-2025-67779 : CVE-2025-55183
  26 Jan 2026 : CVE-2026-23864
  Patched baselines : 19.0.4, 19.1.5 and 19.2.4 or later
  Today : The latest 19.3.x and Next.js 16.5.x patch
```

**Around React:** Next.js 16.4.x, Vite 8.4, Vitest 5.1, React Router 8.5.x, TanStack Query v5, TanStack Router v1 and TanStack Virtual v3. Also Zod 4.6, React Hook Form v7 (v8 in beta), Zustand v5, Redux Toolkit 2.x, Tailwind CSS v4 and MSW v2. The React Foundation (part of the Linux Foundation) has managed React since 24 February 2026.

## Next steps

- [The PulseStream frontend story](#react-story)
- [Chapter 1 · Thinking in React and how React really works](#react-how-it-works)
- [Interview bank · Tier 1, core React, JSX and hooks](#react-interview-tier1)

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
