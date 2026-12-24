---
title: Chapter 7 · Prop drilling, Context and client state
track: React
date: 2026-12-01
summary: Why one giant AppContext re-rendered 1,400 components every second and PulseBoard drilled props through ten layers, and how to fix both with composition, split and memoised contexts, use(Context), Zustand v5 selectors and Redux Toolkit 2.x, plus a decision tree for where every kind of state belongs.
---

"It's one dropdown," says Mohan. "Why is it an eleven-file PR?" The developers had only done what the code asked of them, and Mohan is still right. After this chapter, you can say where a piece of data should live, and which parts of the screen have to hear about it.

## Learning objectives

After reading this page, you'll be able to:

- Sort state into kinds and give each kind a home.
- Use composition to avoid passing props through many layers.
- Explain why a Context change renders every reader again.
- Split and memoise contexts to cut extra renders.
- Choose between Context, Zustand and Redux Toolkit.

## In short

State (data that can change) comes in kinds, and each kind has a natural place. Most "global state" disasters are the right data in the wrong place.

PulseStream has one giant `AppContext`. PulseBoard passes props down through ten layers. To repair both, we use:

- **composition** (passing components in) first;
- then **Context done right**: split, memoised (saved) and read with `use`;
- then **external stores**: Zustand v5 for shared state that changes fast, and Redux Toolkit 2.x when a big team needs structure and a history of events.

## Words you need

| Word | Simple meaning |
|---|---|
| State | Data that can change while the app runs |
| Props | Values a parent passes to a child component |
| Prop drilling | Passing a prop through layers that do not use it |
| Context | A way to share a value with everything below a component |
| Provider | The component that supplies a context value |
| Consumer | A component that reads a context value |
| Store | An object outside React that holds state |
| Selector | A function that picks one part of a store |
| Subscribe | "Tell me when this changes" |
| Memoise | Save a result and reuse it |
| Reducer | A function that takes the old state and an action, and returns the new state |
| Action | A plain object that says what happened |
| Server cache | A browser copy of data that the server owns |

## The crisis

**Year 2, spring. 6 million users.**

PulseStream Web no longer is Meera's 1,800-line `App.tsx` from [Chapter 1](#react-how-it-works). But one early shortcut is still there: `AppContext.tsx`.

- In month 4, the header and the comment box both needed the signed-in user, so Meera made one context.
- Then the theme went in, then the cart.
- In month 11, Rohan added live viewer and like counts for live Drops.

"Everything global goes in AppContext, right?" The code had taught him that pattern.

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

**Saturday, 19:58.** Priya starts her spring Drop live. 180,000 viewers join in four minutes. Azure Web PubSub pushes a viewer count update for every live stream on the page, about once a second each.

**20:02.** Raju, on the train home in Pune, types a comment. Each letter appears late. Support requests follow: "Chat is slow." "Buy ignores my first tap."

**20:11.** Karan opens the React DevTools Profiler (a tool that measures rendering) with "Highlight updates when components render" on. The whole screen flashes. Every second.

Green and yellow boxes flash over the header, the footer and all 300 post cards. Raju's comment box flashes with them.

| One viewer-count tick | Value |
|---|---|
| Components rendered | 1,412 |
| Commit time, Karan's laptop | 41 ms |
| Commit time, mid-range Android test phone (4× CPU throttle) | 160 ms |
| Components that actually show a viewer count | 4 |

> **Karan:** "The count went from 180,412 to 180,519. That's one `<span>`. Why did the footer re-render?"
>
> **Rohan:** "Everything calls `useContext(AppContext)`. The footer reads `theme`. I even wrapped it in `memo`. It still re-renders!"
>
> **Karan:** "So it doesn't care about viewer counts, but it's subscribed to the box that holds them."

Rohan's `memo` did not help, and it was not his fault: **context changes skip past `memo`**. You will see why soon.

PulseBoard, the creator analytics dashboard, had the opposite problem. Mohan, its product manager, asked for a currency switch (INR, USD, EUR) on every chart. The currency was stored in `DashboardPage`. The `ValueLabel` that prints "₹4.2L" is ten layers below:

```text
DashboardPage -> DashboardLayout -> MainColumn
  -> SectionGrid -> MetricSection -> MetricCard
  -> CardBody -> ChartFrame -> ChartTooltip
  -> ValueLabel
```

The pull request (code change) touched 11 files, eight of them only to pass `currency` along. A reviewer missed one step. For a day, the revenue tooltip showed rupee amounts labelled as dollars.

> **Mohan:** "It's one dropdown. Why is it an eleven-file PR?"

**Monday, 10:00. The review after the incident.**

> **Meera (CTO):** "So is Context bad? Do we need Redux?"
>
> **You:** "Neither. Context is a way to **deliver** a value, not a place to store it. In Web we used it for data that changes every second, so every reader woke up every second. In PulseBoard we carried the data down ten floors by hand."
>
> **Karan:** "Then our targets are under 10 renders per update and under 2 ms per commit on the test phone. And the next 'one dropdown' changes two files."

> **Aha!** The bug is not Context and not props. The bug is putting **fast-changing** state where it tells **everyone**, and putting **widely needed** state where it reaches **no one** without help.

## How it works in plain English

First find out what kind of data you have. Then take the smallest tool that fits it.

> [!IMPORTANT]
> Context passes a value down the tree. It does not let a component watch only one part of that value.

### 1. The five kinds of state, and where each one lives

**In plain English:** "state" is not one thing. Some belongs to one component, some to the whole app, and some really belongs to the server or the address bar. Each kind has a natural place. Most bugs are the right data in the wrong place.

**The everyday analogy:** think of a house.

- Local state is in your pocket.
- Shared browser state is the kitchen noticeboard.
- Server state is food: the shop owns it, and your fridge holds a copy that gets old.
- URL state is the house address.
- Form state is the half-filled form on your desk.
But in a house you can see where everything is. In an app, a value can stay in the wrong place for months, because it works until many users arrive.

| Kind | PulseStream example | Who owns the truth? | Natural home | Chapter |
|---|---|---|---|---|
| Local UI | Is the emoji picker open? Text in the chat box | This component | `useState`, `useReducer` | [3](#react-state) |
| Shared client | Theme, session, cart draft, live viewer counts | The browser | Context if it changes rarely; a store if it changes often | This one |
| Server cache | Creator stats, Drop details, the feed | The server | TanStack Query | [8](#react-server-state) |
| URL | PulseBoard date range, selected tab, page number | The address bar | Search params | [9](#react-routing) |
| Form | The Drop-creation form while being edited | The form, until submit | React Hook Form or form Actions | [10](#react-forms) |

**Derived values** (calculated ones), like a cart total, are not state at all. Calculate them during render ([Chapter 3](#react-state)). For example, two hoodies and one cap are three things. Nobody has to store the 3.

A check of `AppContext` found four kinds in one box:

- `user` is server data, but "who is signed in" is shared browser state.
- `theme` changes about once a month.
- `cart` changes a few times per visit.
- `live` arrives from the server by **push** (the server sends it without being asked), every second.

**A real-life worked example: four values, four speeds.** On Priya's spring Drop, the box held:

- `theme` (changes about once a month);
- `user` (once per sign-in);
- `cart` (a few times per visit);
- `live` (about once a second **for each stream**).

With 50 streams on screen, `live` made about 50 updates a second. So it set the speed for everything else in the box.

> **Boundary check:** some values are two kinds at once. The cart is shared browser state while you edit it, and server state after it is saved. A selected tab is local until someone wants to share the link; then it is URL state. Sort values by **who owns the true value right now**. Expect the answer to change as features grow.

**Edge cases and exceptions:**

- **Optimistic state** (showing success before the server confirms). A "liked" heart is a short-lived browser copy of server data. Let the server-state library own it ([Chapter 8](#react-server-state)), not a browser store.
- **Do not save secrets.** Keep tokens and personal data out of every browser store that writes to storage ([Chapter 15](#react-security)).

> **Aha!** In most apps, most "global state" is really **server cache**. Move it to TanStack Query ([Chapter 8](#react-server-state)). Then the truly global browser state is often only a few values.

### 2. Prop drilling, and composition as the first fix

**In plain English:** **prop drilling** means passing a prop through components that do not use it, so a deeper one can. Two or three levels is fine: it is clear, and "Go to definition" can follow it. At ten levels, every change costs a lot.

The first fix is not Context. It is **composition: pass components, not data**. The page that owns `currency` creates the bottom component itself and passes it down as `children` or a named slot prop:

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

`DashboardLayout`, `MetricSection` and `MetricCard` become **frames** that show `children`, like the slots in [Chapter 2](#react-components).

**The everyday analogy:** you do not pass a parcel along a line of ten people. You walk it to the last person yourself. The other nine are just shelves.

But these shelves still get rebuilt. When `DashboardPage` renders again, it creates the `children` elements again. So the frames render again too, unless they are memoised. Composition removes the **wiring**, not every render.

The two designs side by side:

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

Composition does not work when the bottom component is created by **code you do not control**. ChartKit draws its own tooltip, and `ValueLabel` lives there. It also does not work well when **dozens of components** need the value. For example, every number label on a big dashboard may need the currency. Then you use Context.

**A real-life worked example: Mohan's change, done again.**

- With prop drilling: `currency` passed through 10 layers, so 11 files changed, and one missed step showed rupee amounts as dollars.
- With composition: `DashboardPage` creates `RevenueChart` itself, so 2 files change and no middle layer mentions `currency`.

Composition cannot reach the tooltip inside ChartKit. There, Context (or a store) is worth using.

> **Boundary check:** composition only works when the owner can **create** the component that needs the value. It cannot reach inside a library. It gets awkward when 40 components across a page need the value. Plain props over two or three levels are still the easiest option to follow.

### 3. Context mechanics: what really happens

**In plain English:** Context lets a parent offer a value to everything below it, without passing it through each layer. When the value changes, React renders again every component below that reads it. It is a broadcast to all readers, not a private chat.

Context has three parts:

- `createContext(defaultValue)` creates the context.
- A **provider**, `<ThemeContext value={theme}>` in React 19, puts a value into a part of the tree.
- **Consumers** read it with `use(ThemeContext)` or `useContext(ThemeContext)`.

While a component renders, React records which contexts it read, on its Fiber ([Chapter 1](#react-how-it-works)). When a provider renders again, React compares the new `value` with the old one using `Object.is` (same object check):

- **Same value:** consumers are not touched.
- **Different value:** React finds every component below that read this context and renders it again. This happens **even if a parent in between is wrapped in `memo` and skipped**. `memo` only skips renders caused by the parent. This render is caused by the context.

A consumer renders again as a whole, with its children. This is where the 1,412 renders came from:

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

`Feed` reads nothing, so it is **skipped**. This is the `children` pattern working. `AppProvider` receives `children` from its parent. When only the provider's own state changes, `children` is the same object as before, so React skips it. Only consumers wake up.

**A real-life worked example: adding up 1,412.** For each update, these rendered again:

- `Header`: 1, plus 9 children;
- `LivePlayer`: 1;
- `ChatPanel`: 1, plus 200 rows;
- 300 `PostCard`s, plus 900 children.

That is 10 + 1 + 201 + 1,200 = **1,412**. Only 4 components really show a viewer count. All the others rendered for nothing.

> **Watch out!** Suppose the component that owns the state writes the whole app directly inside the provider, instead of taking `children`. Then you lose that skip, and **everything** renders again. Put each provider in its own component.

**Object identity** (whether it is the same object). `value={{ user, theme }}` creates a **new object on every render**. So `Object.is` says "changed".

> **Rohan:** "But nothing has changed! The same user, the same theme."
>
> **Karan:** "React doesn't look inside. It only asks: is this the same object as last time? And you've just made a new one."

Every consumer renders again whenever the provider renders again, for any reason.

**The everyday analogy:** a noticeboard that rings a bell for every new sheet of paper, even with the same words. But React does not read the sheet at all. It only checks whether it is the **same sheet**. So even an exact copy rings the bell.

**The default value** is what consumers get when there is **no provider above them**. It is not a backup for a provider whose `value` is `undefined`. For example, a test without any provider gets the default theme. Under a provider with `undefined`, it gets `undefined`. Use a real default when one makes sense (a light theme in tests).

For values that **must** be given, like the session, use `null` plus a hook that throws a helpful error.

> **Boundary check:** Context promises that every reader sees the newest value in the end. It does not promise **cheap** updates. It cannot skip a reader whose part did not change. It works only inside the React tree, so code outside React (a socket handler, a test helper) cannot read it.

**Edge cases and exceptions:**

- **Two copies of the file, two contexts.** A build mistake may load `session-context.tsx` twice (or two versions of a library). Then the provider and consumers hold different context objects, and `useSession` throws although a provider is there. Check for duplicate packages before you debug React.
- **Portals still get context.** A pop-up window portalled to `document.body` reads the same providers as its place in the React tree.

> **Mini-challenge:** `App` owns the theme state and renders `<ThemeContext value={{ theme, setTheme }}>` around the router. `ThemeToggle` is wrapped in `memo` and reads `ThemeContext`. Moving to another page renders `App` again. Does `ThemeToggle` render again?

<details><summary>Answer</summary>

Yes. When `App` renders again, it creates a new `{ theme, setTheme }` object. It is not the same object as before (`Object.is`), so every consumer renders again, `memo` or not. Memoise the value with `useMemo` (or let the React Compiler do it). Or move the theme state into its own `ThemeProvider` that takes `children`.

</details>

### 4. Splitting contexts by what changes together

**In plain English:** do not put values that change at different speeds in the same box. Give each group its own context. Then a change in one wakes only the components that read it.

**The everyday analogy:** phone group chats. Put family news and live cricket scores in one group, and Grandma's phone buzzes 600 times per match. Split them, and she only hears about birthdays. But a component that reads three contexts is in three groups. It wakes when **any** of them posts.

The rule: **group values by how often they change and who reads them.**

**Split state from dispatch.** `dispatch` from `useReducer`, and setters from `useState`, are the **same function** forever. Give them their own context. Then a component that only writes (an "Add to cart" button) never renders again when the cart changes.

**Split by how often it changes.** The session changes on sign-in. The theme changes on a click. The cart changes a few times per visit. Live counters change **every second**, so they do not belong in Context at all. Even a separate `LiveContext` wakes every live consumer whenever **any** stream updates.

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

**A real-life worked example: 300 Add to cart buttons.** Raju adds a hoodie.

- With one cart context, all 300 feed buttons render again, because they read the context that holds `cart`.
- With a separate `CartDispatchContext`, they read only `dispatch`, which never changes. **0** buttons render. Only the cart badge and side panel update.

> **Boundary check:** splitting stops wasted renders between groups, never inside one group. Every consumer of `CartStateContext` still renders again when any line changes. Split only by real differences in speed. A dozen tiny providers is "provider hell", harder to read than the problem it solves.

**Edge cases and exceptions:**

- **Reading both halves gains nothing.** A component that calls `useCart()` and `useCartDispatch()` renders again on every cart change anyway. Splitting only helps components that only write.
- **Provider order matters.** If the cart needs the session, `CartProvider` must be **inside** `SessionProvider`, as in `providers.tsx`.

### 5. Memoising the value, and what the React Compiler changes

**In plain English:** memoising the value means using last render's object again when nothing inside it changed. Then React sees "same" and leaves consumers alone.

```tsx
const value = useMemo(() => ({ theme, toggle }), [theme, toggle])
```

Now the object stays the same until `theme` changes. With **React Compiler 1.0** on ([Chapter 11](#react-performance)), this happens automatically when the code is built. Still learn the manual way: not every project runs the compiler, and no compiler can fix a value that **really** changes every second. Memoisation stops **wasted** renders, not **needed** ones.

**The everyday analogy:** a teacher who prints the timetable again every morning and hands out new copies. Memoising is keeping yesterday's copy when nothing changed. But if the timetable really changes every hour, keeping copies does not help.

**A real-life worked example:** this is Step 1 of the measurements below.

> **Meera:** "So we memoise the big box, and we're done?"
>
> **Karan:** "I tried it. 1,412 renders before, 1,412 after. The object isn't new for no reason. The viewer count in it really changes every second."

Memoising helps only when the provider renders again and the value did not change. During the Drop, every render was a real change.

> **Boundary check:** `useMemo` is only as stable as its dependencies. If `toggle` is a new arrow function on each render, the memo calculates again every time. Wrap it in `useCallback` or create it inside the memo. Also, the React Compiler skips any component that breaks the Rules of React, with no warning on screen. Check in the Profiler.

### 6. React 19: `<Context value>` as the provider, and `use(Context)`

**In plain English:** React 19 makes this shorter. The context object is now the provider itself. `use` reads a context with fewer limits than `useContext`.

**The context is the provider.** Write `<ThemeContext value={theme}>` instead of `<ThemeContext.Provider value={theme}>`. The old form still works, but the React 19 announcement says `Context.Provider` will be marked as outdated (deprecated) in a future version. React 19.3 also lets a `<Context>` provider be rendered from a Server Component. Check react.dev for the exact rules, and see [Chapter 12](#react-server-components).

**You can call `use(Context)` inside conditions.** It does the job of `useContext`, but you may call it inside `if` blocks, loops and after an early return. It must still be called in a component or a hook.

**A real-life worked example:** in the `Avatar` below, a plain avatar in the chat list never reads the theme. Only avatars with a ring, on live streams, read it. With `useContext`, the call would have to be above the early return. Then every avatar in a 200-row chat would watch theme changes for nothing.

```tsx
export function Avatar({ user, showRing }: AvatarProps) {
  if (!showRing) return <img src={user.avatarUrl} alt="" />
  const { theme } = use(ThemeContext) // fine after an early return; useContext is not
  return <img src={user.avatarUrl} alt="" className={`ring ring--${theme}`} />
}
```

**Custom hooks with helpful errors.** Wrap every required context in a hook that fails clearly and names the fix, like `useSession` in the production code. This is better than a confusing "cannot read properties of null".

> **Boundary check:** "inside conditions" means conditions **during render**. You may not call `use(ThemeContext)` inside an `onClick` handler or a `setTimeout` function. Read the value during render and let the handler use it.

> **Legacy vs modern:** before hooks, you read context with a `<Context.Consumer>` render prop, or `static contextType` in a class (one context per class). Before that there was the **legacy context API** (`contextTypes`, `getChildContext`), which React 19 removed. Move away from it before you upgrade ([Chapter 17](#react-architecture)).

### 7. Why Context has no selectors

**In plain English:** Context cannot wake a component for only part of a value. It is all or nothing. Store libraries get round this: they pass an unchanging store through Context, and each component watches only the part it needs.

A consumer cannot say "wake me only when `value.theme` changes". Each context is **all or nothing**. For example, the footer reads only the theme, and it still wakes up for every new viewer count. The React team has discussed context selectors for years, but no selector API has been released.

Every serious store library uses the same method: **put a store object that never changes into Context, and watch parts of it with selectors.** The store is always the same object. So the context never tells anyone anything.

Each component subscribes through `useSyncExternalStore` ([Chapter 5](#react-effects)) with a **selector** (a function that picks its part). On every change, each subscriber runs its selector again. It renders again only if the result is different from last time (`Object.is`).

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

> **Aha!** Use **Context to hand out tools** (which store, which theme, which API client). This is called dependency injection. Use a **store to watch changes** (which number changed). `react-redux` works exactly like this: its `Provider` passes a store that never changes, and `useSelector` subscribes.

**A real-life worked example: one group of updates.** A 100 ms group carries updates for 12 of the 50 streams.

- The store sends one notice.
- About 50 `ViewerCount` selectors run (microseconds each).
- 12 return a new number and each redraws one `span`.
- 38 return the same number and do nothing.

The work depends on what changed, not on how many components exist.

> **Boundary check:** selectors run on **every** store change, even when nothing renders. So a slow selector (sorting 5,000 messages) costs you on every update. Keep selectors cheap, or save calculated data with `createSelector`.

**Edge cases and exceptions:**

- **Tearing is handled for you.** Tearing means two different values on one screen: a store could change in the middle of a concurrent render. `useSyncExternalStore` notices this and renders again at once, so the screen stays correct ([Chapter 5](#react-effects/h-11-subscribing-to-external-stores-usesyncexternalstore)).
- **Selecting a function.** Selecting `s.applyTicks` is fine: functions created once in the store never change.

### 8. `useReducer` plus Context for one feature

**In plain English:** a reducer plus Context gives one feature its own small state machine. Every part of the feature can read it and change it. It disappears when the feature closes.

**The everyday analogy:** a whiteboard in a meeting room. Everyone in the meeting can read and write on it. When the meeting ends, it is wiped. And here, wiping is useful. Pressing Cancel in the editor just unmounts the provider, and the draft is gone, with no reset code.

Context is not "global". It only reaches the part of the tree under its provider. So `useReducer` plus Context is ideal for state that belongs to one **feature**.

PulseBoard's widget layout editor is an example. Creators drag, rename and hide widgets, then press Save. The state matters only while the editor is open.

Put the provider at the top of the editor. Give state and `dispatch` separate contexts. Type the actions as a discriminated union (a set of action types, each with its own name).

The cart in the production code is built exactly like this, following react.dev's "Scaling Up with Reducer and Context".

> **Boundary check:** the state dies with the provider. If a creator expects a half-arranged layout to stay after a page change or refresh, the state belongs in a saved store or in the URL. It does not belong in a feature provider.

### 9. External stores: the idea

**In plain English:** an **external store** is a plain object **outside** React that holds state and lets anything subscribe. React reads it through `useSyncExternalStore`. With selectors, **each component** watches only its own part.

**The everyday analogy:** Context is a fire alarm for the whole building. A store is a letterbox for each flat. And a letterbox does not empty itself when someone moves out. A store does not either.

> **Amit:** "My server sends a new count every second. Which component gets it?"
>
> **You:** "None. The socket handler writes it into the store, and it needs no component for that. Only the parts that show this number read it there."

Tests can use a store without a component, too. DevTools and saving to storage can be added as middleware (add-on layers).

> **Boundary check:** a store at module level lives as long as the JavaScript file is loaded, not as long as any component. That is why it survives page changes. It can also remain after the person using it has gone.

**Edge cases and exceptions:**

- **Sign-out on a shared device.** If Raju signs out on a family tablet, the store still holds his muted streams and cart draft for the next person. Reset every user store on sign-out.
- **Tests affect each other.** A store written by one test is still full in the next. Reset it in `beforeEach`, or create a new store for each test as `makeStore` does.

### 10. Zustand v5

**In plain English:** Zustand is a tiny store that you use through a hook. Version 5 removed default exports, needs React 18 or later, and uses React's own `useSyncExternalStore`.

```ts
import { create } from 'zustand'

type CounterState = { count: number; inc: () => void }

export const useCounter = create<CounterState>()((set) => ({
  count: 0,
  inc: () => set((s) => ({ count: s.count + 1 })),
}))
```

The double call, `create<CounterState>()(...)`, is a special form that lets TypeScript work out types after middleware is added.

**Selectors are the whole point.** `useCounter((s) => s.count)` renders again only when `count` changes. `useCounter()` with no selector watches **everything**: the AppContext mistake again.

> **Watch out!** Some selectors create a **new object or array** on every call, like `useStore((s) => ({ a: s.a, b: s.b }))`. Such a selector never returns an equal value. In v5 that can cause an endless render loop ("Maximum update depth exceeded"). Wrap it in `useShallow` from `zustand/react/shallow`, which compares the top-level values instead.

**Middleware** (add-ons), from `zustand/middleware`:
- `devtools` connects to the Redux DevTools browser extension. Put it **outermost** so it sees every change.
- `persist` saves to `localStorage` or any storage. Use `partialize` to choose fields, and `version` plus `migrate` to upgrade old saved shapes.
- `subscribeWithSelector` lets code outside React watch one part.
- `immer` lets you write updates that look like changes in place (needs the `immer` package).

**A real-life worked example: why one group is one `set()`.** Suppose `applyTicks` called `set()` once per update. Then a group of 12 updates would notify every subscriber 12 times and run about 600 selectors. One `set()` per group notifies once and runs about 50. Same data, one twelfth of the work.

> **Boundary check:** Zustand gives you a fast, tiny store, not rules. Nothing stops ten teams adding parts with clashing names to one giant "god store". It is also not a cache for server data: it does not remove duplicate requests, track old data or retry.

**Edge cases and exceptions:**

- **Saved stores and server rendering.** With `persist`, the server shows default values while the browser loads saved ones. That can cause a hydration mismatch (server and browser output differ). The Zustand docs describe waiting until after mount to load them; check the current guide.
- **Calling actions outside React.** `useLiveStore.getState().applyTicks(...)` works anywhere, so the socket uses it. Never call the hook itself outside a component.

> **Mini-challenge:** `LiveBadge` uses `const { viewers } = useLiveStore((s) => s.counters[streamId] ?? { viewers: 0, likes: 0, updatedAt: 0 })`. Stream B hasn't ticked yet. What happens?

<details><summary>Answer</summary>

Each call returns a **new** backup object for the missing stream. So the selected value is never the same as last time (`Object.is`). In Zustand v5 that can loop until React throws "Maximum update depth exceeded".

Three fixes: select a simple value (`s.counters[streamId]?.viewers ?? 0`), move the backup object to a constant at module level, or wrap the selector in `useShallow`.

</details>

**Slices.** You can split a big store into slice functions typed with `StateCreator` and combine them in `create`. Once middleware wraps the combined store, slice types need the middleware "mutators" listed. Check the Zustand TypeScript guide for the exact generics.

#### Server rendering: one store per request

In a Vite SPA, a module-level store is fine: each tab has its own copy of the file. On a **Node.js server** (Next.js, [Chapter 12](#react-server-components)), a file is loaded once per process and shared by **every request**.

So a module-level store can hold one viewer's data while the server builds another viewer's page. The fix uses everything above: **create a new store for each request and pass it down with Context.**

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

**In plain English:** Redux keeps shared browser state in **one store**. Every change is a plain **action** object, like `{ type: 'filters/currencyChanged', payload: 'USD' }`. Pure **reducers** calculate the next state. **Redux Toolkit** (RTK) is the official way to write Redux today:

**The everyday analogy:** a bank record book. You never write over the balance. You add an entry ("deposited 500"), and the balance is calculated from the entries. DevTools time travel is reading the book again. But a bank keeps its book forever, and DevTools keeps actions only in memory, in development. A production audit record needs its own logging.

- **`configureStore`** sets up the store, adds thunks (functions for async work) and connects Redux DevTools. In development it also checks for accidental direct changes and for values that cannot be saved as JSON.
- **`createSlice`** creates action functions from reducer functions. You write code that looks like it changes data, and Immer turns it into an unchanging update ([Chapter 3](#react-state)). In 2.x a slice can also declare `selectors`.
- **Typed hooks:** `useDispatch.withTypes<AppDispatch>()` and `useSelector.withTypes<RootState>()`, created once.
- **`createAsyncThunk`** runs async work with pending, fulfilled and rejected actions. For **server data**, prefer **RTK Query** (built in) or TanStack Query. Loading flags in thunks are how teams build a bad cache by accident.
- **`createEntityAdapter`** stores lists in a flat form, `{ ids, entities }`, with ready-made reducers (`addOne`, `upsertMany`, `removeOne`) and saved selectors. PulseBoard's saved views use one: `createEntityAdapter<SavedView>({ sortComparer: (a, b) => a.name.localeCompare(b.name) })`.
- **Redux DevTools** shows every action and what it changed in the state, and can "time travel" (go back to earlier states).
- **Listener middleware** (`createListenerMiddleware`) runs extra work when actions happen: analytics, delayed saves, keeping slices in step. It is a lighter choice than sagas (another library for this).

How one action travels through a Redux Toolkit store:

```mermaid
flowchart LR
  ui["CurrencyToggle<br/>dispatch currencyChanged"] -->|"action"| red["filtersSlice reducer<br/>Immer turns mutations into a new state"]
  red --> st["Store<br/>new state object"]
  st -->|"selector result changed"| a["ValueLabel and other<br/>currency readers re-render"]
  st -.->|"selector result equal"| b["Other subscribers<br/>skip the render"]
  st -.->|"after the reducer"| lis["Listener middleware<br/>analytics, debounced saves"]
  st -.->|"action and diff"| dt["Redux DevTools<br/>log and time travel"]
```

**When is the structure worth it?**

- **Big teams** that need shared rules.
- You need an **event history**. The action log answers "why did the filters change?", and undo comes easily from it.
- **Work that crosses many features.**
- An **existing Redux project** (move it forward; do not rewrite it).

PulseBoard had all four. Three teams build its widgets. Mohan wanted "undo my last filter change". Support wanted a cleaned action log (private data removed) on bug reports. So PulseBoard's browser state went to RTK, and PulseStream Web's live counters went to Zustand. **One library per app, each chosen on purpose.**

**A real-life worked example: Mohan's undo.** With the slice in the production code:

| Action | `applied.currency` | Undo stack |
|---|---|---|
| Start | INR | empty |
| `currencyChanged('USD')` | USD | INR snapshot |
| `currencyChanged('EUR')` | EUR | INR, USD |
| `undone()` | USD | INR |

> **Boundary check:** undo only covers what the slice records. Draft edits never save a copy. The history is limited to 20 (`MAX_UNDO`), so the 21st change silently drops the oldest. Redux also adds files and ideas to learn. For a few true/false values it is too much. For example, a menu that is open or closed needs no history.

**Edge cases and exceptions:**

- **Listeners see later state.** After `api.delay(500)`, `getState()` returns the state **at that time**, not when the action fired. That is what the analytics listener wants. A listener that needs the original values must read them from the action.
- **Values that cannot be saved as JSON.** A `Date` in state fails the development check and breaks DevTools replay. Store ISO date text, as `DateRange` does.

> **Legacy vs modern:** classic Redux meant action-type constants, giant `switch` reducers and copying state by hand. It also used the `connect(mapStateToProps)` higher-order component (HOC), which hides where props come from. RTK replaces all of it. The original `createStore` is now marked deprecated (outdated).

### 12. Jotai and signals, briefly

**Jotai** builds state **from the bottom up** from **atoms** (small pieces of state): `const compactAtom = atom(true)`, with calculated atoms like `atom((get) => get(priceAtom) * get(qtyAtom))`. A component renders again only when an atom it reads changes.

This suits **many small, separate** pieces, like settings for each widget. Recoil, an earlier atom library from Meta, is no longer maintained.

**Signals** (Solid, Preact Signals, Angular) are very small reactive values: only the exact places that read one update, often without running a component again. React runs components again and compares results, on purpose. Signal add-ons for React work around that, so check their notes on concurrent rendering and the React Compiler.

> **Boundary check:** atoms make each piece cheap. But a feature built from 40 atoms in 15 files has no single place that shows its state. Use atoms for many separate values, not for one business object.

### 13. How Angular does it

In the [Angular track](#ng-story), shared state usually lives in a **service** given out by dependency injection. It often holds **signals**: `count = signal(0)` and `double = computed(() => this.count() * 2)`. A template that reads `count()` updates only where it reads it. Vue, Svelte 5 and Solid are fine-grained like this by default.

React's Context is the **"hand out the right object" half** of that, without the "react to changes" half. Context answers "**which** object?". A store with selectors answers "**what changed**, and who cares?". For example, Context tells a label which store to read. The store tells it that 180,412 has become 180,519. Together they work much like Angular services with signals.

> 🔗 **Deep dive:** for how Angular decides which view to refresh when a signal changes, see [Angular · Signals in templates](#ng-signals/h-signals-in-templates-how-angular-knows-which-view-to-refresh).

## Trade-offs and anti-patterns

Each tool has a price.

### Each tool on one page

> **Meera:** "Eight rows. Which one do I learn first?"
>
> **Karan:** "The first two. They need no new library, and the second one removes most prop drilling. Go down the table only when they don't reach."

| Tool | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| Props (shallow) | Clear data flow | Two or three levels | Ten levels, or 50 readers | Easy to follow, type-checked | More edits as chains grow |
| Composition | Removes middle layers | The owner can create the bottom component | The bottom component is inside a library | No new ideas, no cost | You must redraw component boundaries |
| Context | Hand out shared things | Theme, session, language, compound components | Values that change many times a second | Built in, limited to a subtree, testable | All-or-nothing renders |
| Split, memoised Context | Fewer wasted renders | Several values that change rarely | Data that really changes very often | Cheap, no library | More providers; easy to forget a memo |
| `useReducer` plus Context | A feature's state machine | Editor-style features | Fast state for the whole app | Actions like events, testable | Too much code for tiny features |
| Zustand v5 | Watching parts with selectors | Shared state that changes often | When many teams need strict rules | Very little code, works outside React | Can grow into a "god store" |
| Redux Toolkit 2.x | Structure, events, tools | Big teams, undo, audit, workflows | Small apps, a few true/false values | DevTools, listeners, RTK Query | More ideas and files |
| Jotai | Small atoms combined upwards | Many separate or calculated pieces | One joined business object | Very fine control, little code | Atoms spread across files |

### Context vs Zustand vs Redux Toolkit vs Jotai

Start with the first row. It's the difference that Raju felt in the train, while he typed.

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

> **Rohan:** "Numbers one, three and four. All mine, in one file."
>
> **Meera:** "Number one is mine. I made the box. You only believed it."

1. **One context for everything.** Every reader pays for every change.
2. **A new object written directly as the provider value** (with no compiler).
3. **Fast data in Context:** live counters, cursor or scroll positions, timers.
4. **Expecting `memo` to stop context renders.**
5. **Calling a Zustand store without a selector**, or with a selector that returns new objects and no `useShallow`.
6. **Copying server data into a browser store** and keeping it fresh by hand. That is the problem in [Chapter 8](#react-server-state).
7. **State that should be shareable kept in a store instead of the URL** ([Chapter 9](#react-routing)).
8. **Module-level stores on a server**, which leak data between requests.
9. **Providers at the top of the app for state one feature needs.** Put them low.
10. **Values in Redux that cannot be saved as JSON** (class instances, sockets, `Date` objects). Store IDs and ISO text.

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

> **The rule:**
>
> - Server owns it → Query.
> - Shareable by link → URL.
> - Being typed → form.
> - Local → `useState`.
> - Rare and used across the app → Context.
> - Changes often and shared → a store with selectors.
>
> Choose RTK over Zustand only when you can name what the structure gives you: shared rules, history or listeners.

> **Mini-challenge:** sort four new PulseBoard needs. (a) The creator's chosen chart colours, saved across devices. (b) Whether the "Export" menu is open. (c) The date range, which must stay in a shared link. (d) A live "orders in the last minute" counter, pushed every second to many widgets.

<details><summary>Answer</summary>

(a) Server state: it is saved per account across devices, so use TanStack Query plus a mutation (a change request). (b) Local `useState` in the menu. (c) URL search params ([Chapter 9](#react-routing)). (d) A store with a selector per widget, fed by the socket. None of them belongs in a new Context.

</details>

## The production code

Four fixes, and each one solves a different kind of sharing.

> [!CAUTION]
> On a server, do not keep user data in a store at module level. Different requests can then share it.

TypeScript + TSX for React 19.3 in Vite (both apps are Vite SPAs in year 2). Components are plain functions with typed props, never `React.FC`. It adds nothing that a typed parameter does not. In the past it added a hidden `children` prop, and it makes generic components awkward.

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

The signed-in user comes from the sign-in layer ([Chapter 15](#react-security)). This context only **hands it out**.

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

`ThemeContext` is exported so a component can call `use(ThemeContext)` inside a condition, as `Avatar` does. `useTheme` is a hook, so lint will not let you call it after an early return.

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

**The measurements** (Priya's live page, 50 streams on screen, Profiler with "Record why each component rendered" on):

| Step | Renders per tick | Commit, laptop | Commit, Android (4× throttle) |
|---|---|---|---|
| Before: one `AppContext` | 1,412 | 41 ms | 160 ms |
| 1: memoised value only | 1,412 | 41 ms | 160 ms |
| 2: split contexts, live data in its own context | 338 | 9 ms | 38 ms |
| 3: live counters in Zustand, per-stream selectors | 4 | 0.3 ms | 1.4 ms |

Step 1 changed nothing for updates, because the live data **really** changed. Step 2 still woke every live consumer whenever **any** stream updated. Only Step 3 made the work match what changed. For real users on live pages, the delay after a tap or key (75th percentile) fell from 310 ms to 60 ms.

> **Try this yourself:** In the Profiler settings, turn on "Record why each component rendered while profiling". Record five seconds and click any bar. "Context changed" or "Parent component rendered" tells you which fix you need ([Chapter 11](#react-performance)).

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

The life of the socket, including the waiting times:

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

`selectViewers(streamId)` creates a new selector function on each render. That is fine: Zustand compares the **selected value**, not the function.

### 3. Redux Toolkit for PulseBoard's filters

PulseBoard's filter panel has **applied** filters (what the charts show), a **draft** (being edited before Apply), and undo. In [Chapter 9](#react-routing) the applied filters move into the URL, so the Back button and shared links work. The draft and undo history stay here.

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
    // Mohan's toggle applies instantly: no Apply button for currency.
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

Actions are named as **events** ("currencyChanged"), not orders ("setCurrency"), as the Redux style guide advises. Then the DevTools log reads like a story.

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

Mohan's next "one dropdown", a time zone switch, changed two files.

> **Watch out!** `useSelector` runs your selector after **every** action and compares with `===`. A selector that returns a new array, like `(s) => s.filters.applied.channels.filter(...)`, renders again on every action. react-redux warns about this in development. Use `createSelector` (saved results) for calculated arrays, or select simple values.

### 4. A compound component with its own context

Compound components ([Chapter 2](#react-components)) share **hidden** state through a private context. These are PulseBoard's section tabs. The keyboard behaviour follows the WAI-ARIA tabs pattern, which [Chapter 13](#react-a11y-design-system) explains fully.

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

Using it reads like HTML: `Tabs.Root` wraps a `Tabs.List` of `Tabs.Tab` items, followed by one `Tabs.Panel` for each value.

> **Mini-challenge:** A teammate renders `<Tabs.Tab value="x">` in a Storybook story (a component preview) without `Tabs.Root`. What happens, and why is that better than a default context value?

<details><summary>Answer</summary>

It throws "`<Tabs.Tab>` must be rendered inside `<Tabs.Root>`." during render, and names the fix. A default value would show a tab that does nothing when clicked, which is much harder to debug. Use real defaults only when they are really useful (a light theme). Use `null` plus a hook that throws when the provider is required.

</details>

### Production guardrails

- [ ] Every piece of state is sorted: local, shared browser, server, URL or form. Server data lives in TanStack Query.
- [ ] No context holds a value that changes more than about once a second.
- [ ] Contexts are split by how often they change; `dispatch` and setters have their own context.
- [ ] Provider values are memoised, or the React Compiler is on and verified in the Profiler.
- [ ] Providers are their own components that take `children`, placed as low as the feature allows.
- [ ] Every required context has a `null` default and a hook that throws a helpful error.
- [ ] Zustand: every call passes a selector; multi-value selectors use `useShallow`; `devtools` is outermost and off in production.
- [ ] Saved stores use `partialize`, `version` and a `migrate` that checks data; no module-level stores in code rendered on a server.
- [ ] Redux: typed hooks only, actions named as events, `createSelector` for calculated arrays, state that can be saved as JSON.
- [ ] Reviewing any new provider includes "Why did this render?" in the Profiler.

## War stories

In each of these three, the data was right. It only lived in the wrong place, or in an old shape.

> **Production war story: the store that served the wrong user.** This is a well-known pattern. A team moves a single-page app to a server rendering framework and keeps its module-level store. On the server, all requests share that store. So one request's signed-in user is still in the store while another request builds a different visitor's HTML. The page briefly shows someone else's name or basket. The fix: a store per request passed with Context, and no user data at module level on a server.

> **Production war story: the white screen after a "harmless" rename.** In month 14, PulseStream renamed a saved Zustand field from `muted` to `mutedStreamIds` without raising `version`. Returning viewers loaded the old shape. `mutedStreamIds.includes` threw on `undefined`. There was no Error Boundary above the player, so they got a blank page. CI (the automatic tests) never saw it. The fix: `version: 2` with a `migrate` that checks data, Error Boundaries around each area, and a Playwright test that fills `localStorage` with every old shape.

> **Production war story: 9,000 actions a minute.** PulseBoard's search box once sent a Redux action on every key press. A listener saved each one to the server. Text being typed is **local** state. Use `useState`, a debounce (wait until typing stops), and one `searchApplied` action. The applied search later moved to the URL ([Chapter 9](#react-routing)).

## Interview corner

Explain your reason, not only the tool name. For example, "a store, because the count changes every second" says more than "Zustand".

**Q: A component is wrapped in `memo` but still re-renders when a context changes. Why?**
`memo` only skips renders caused by a parent passing equal props. A context change goes straight to every component that read it. Split the context, memoise its value, or move fast data to a store with selectors. More in [Tier 2](#react-interview-tier2).

**Q: A provider re-renders 1,400 components every second. What do you do?**
Measure with the Profiler's "why did this render". Then split contexts by how often they change, separate dispatch and memoise values. Most of all, move the fast data into a store with a selector per component. Design follow-up questions are in [Tier 3](#react-interview-tier3).

**Q: Zustand or Redux Toolkit for a new dashboard?**
First remove server state (TanStack Query) and URL state. If what is left is small and changes often, use Zustand. Choose RTK when you can name the structure you need: shared rules across teams, an action history or undo, listeners, or an existing Redux project. Practise it in the [live coding and system design bank](#react-interview-practical).

## Check your understanding

1. Why did Rohan's `memo` on the footer not stop it rendering every second?

<details><summary>Answer</summary>

`memo` skips renders caused by a parent passing equal props. The footer read `AppContext`. A context change renders every reader directly, past `memo`.

</details>

2. You memoise a context value with `useMemo`, but the data inside changes every second. What improves?

<details><summary>Answer</summary>

Nothing for those updates. Memoising removes wasted renders caused by the provider rendering for other reasons. A value that really changes still wakes every consumer. Fast data needs a store with selectors.

</details>

3. What does a context's default value do when a provider passes `value={undefined}`?

<details><summary>Answer</summary>

Nothing: consumers get `undefined`. The default applies only when there is no provider above the consumer at all.

</details>

4. A Next.js page uses a module-level Zustand store for the viewer's selected size. What can go wrong, and what's the fix?

<details><summary>Answer</summary>

On the server, the module is shared by every request, so one viewer's data can appear in another viewer's HTML. Create a new store per request (per mounted tree) in `useState` and pass it down with Context.

</details>

5. Zustand or Redux Toolkit for a two-person team's small settings panel?

<details><summary>Answer</summary>

Probably neither at first: local state or one small context. If it must be shared and changes often, Zustand. Redux Toolkit is worth its extra structure when you need team rules, an action history, undo or listeners.

</details>

## Key takeaways

1. **Sort state before you choose a tool.** Local, shared browser, server, URL and form state each have a place.
2. **Try composition before Context.** Passing components instead of data removes most prop drilling.
3. **Context hands things out; it is not a store.** A value change renders every consumer again, past `memo`.
4. **Object identity is the hidden cause.** Memoise values and put providers in their own components.
5. **Split contexts by how often they change**, and give `dispatch` its own context.
6. **Shared state that changes very often needs a store with selectors.** Zustand v5 makes this tiny. Never keep one at module level on a server.
7. **Redux Toolkit is structure you choose on purpose:** shared rules, history, listeners, DevTools.

## Next steps

- [Chapter 8 · Server state with TanStack Query](#react-server-state)
- [Chapter 9 · Routing and the URL as state](#react-routing)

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
