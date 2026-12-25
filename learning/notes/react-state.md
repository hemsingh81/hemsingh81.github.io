---
title: Chapter 3 · State as a snapshot: useState and useReducer
track: React
date: 2026-12-01
summary: Why tapping "+" three times added one hoodie, why push never reached the screen, and how nine booleans became one state machine — snapshots, batching, the update queue, immutability and Immer, where state lives, derived state, resetting with key, and useReducer with discriminated unions.
---

Raju taps "+" three times, fast. Then he waits, with his thumb in the air. The number on the screen is 2. After this chapter, you can explain where the other taps went, and build counters, carts and forms that stay correct.

## Learning objectives

After reading this page, you'll be able to:

- Explain why each render sees a fixed copy of state.
- Use updater functions so that several updates all count.
- Update objects and arrays without changing the old ones.
- Decide where state should live and what you should calculate instead.
- Use `useReducer` to describe a screen with a few clear situations.

## In short

In a React component, you cannot keep changing normal variables over time. Every render gets a fixed **snapshot** (copy at one moment) of state. `setState` asks React for a *new* render with a *new* snapshot.

Once you understand that, three common bugs disappear:

- **lost updates**: use updater functions,
- **changes React cannot see**: create new objects and arrays,
- **impossible UI states**: use `useReducer` with discriminated unions.

You also learn where state lives, what should never be state, and how to reset it on purpose.

## Words you need

| Word | Simple meaning |
|---|---|
| State | Data that a component remembers |
| Snapshot | The fixed values that one render sees |
| Render | React calls your component to work out the screen |
| Setter | The function that asks for a new state value |
| Batching | Doing several updates in one render |
| Updater function | A function that gets the last value and returns the next |
| Mutate | Change an object in place |
| Immutable | Never changed; you make a new copy instead |
| Stale closure | A function that still sees old values |
| Derived value | A value you calculate from other data |
| Reducer | A function that takes state and an action, and returns new state |
| Action | An object that says what happened |
| Discriminated union | A type where one field says which shape it is |
| Idempotency key | An ID that stops a repeated request charging twice |

## The crisis

Three things break in the first seven minutes. They look like three different bugs, on three different screens. Do you see what they share?

**Month 3. A Friday evening. About 10,000 users.**

Tonight is PulseStream's biggest Drop so far: Priya's "Monsoon Hoodie", 500 pieces, at exactly 20:00. **Rohan** is three weeks into his first React job. He built the stepper (the + and − buttons), cart and checkout in one sprint (short work period). It all worked on his laptop.

**20:00:00.** The Drop opens. A record 3,800 viewers arrive on the page in the first minute.

**20:00:41.** Raju, in Pune, wants four hoodies: one for himself and three for his cousins. He taps "+" three times, fast. The counter goes from 1 to... **2**.

**20:02.** "The plus button is broken" support tickets start to arrive. By 20:20 there are **64**.

**20:04.** Viewers tap "Add to cart" and see the green "Added!" message, but the number on the cart icon stays at **0**. So they tap again. Then Raju types a coupon code, and the number suddenly jumps to **3**. These are "ghost" items.

**20:07.** This is the frightening one. One phone shows three things that cannot all be true: a loading spinner, a red error message and a Pay button that is still green.

- On checkout, some viewers see a spinner **and** a red "Payment failed" message together.
- The Pay button stays usable while the spinner turns. **214** viewers tap Pay twice.
- Amit (backend engineer #1) sends an **idempotency key** (an ID that marks one payment) with every PayFlex payment. This is a lesson from [the Drops checkout case study](#sd-case-flash-sale). So nobody is charged twice.
- But **11** orders end up paid at PayFlex while the screen says "Payment failed".

**20:31.** Karan, the senior React developer, joins the call.

> **Karan:** "Rohan, can you share your screen? Let's start with the plus button."
>
> **Rohan:** "It's one line: `setQty(qty + 1)`. How can a line that simple be wrong?"
>
> **Karan:** "It is not wrong. It answers a different question from the one that you asked."

Here are Rohan's three pieces of code:

```tsx
// Bug 1: the stepper checks stock before showing a bigger number
async function handlePlus() {
  await reserveStock(drop.id); // ~300 ms on a busy night
  setQty(qty + 1);
}

// Bug 2: the cart
function addToCart(line: CartLine) {
  cart.lines.push(line); // change the existing array...
  setCart(cart);         // ...and hand React the same object back
}
```

Bug 3, checkout, had nine `useState` booleans (`isLoading`, `isSubmitting`, `isSuccess`, `isError`, `isRetrying`, `hasPaymentError`, `isValidating`, `isPaymentSheetOpen`, `showConfirmation`). That gives **512** combinations for about **four** real states. In the retry path, one `setIsError(false)` was forgotten. So viewers saw one of the other 508 combinations.

**Monday, 10:00. The post-mortem.**

> **Meera (CTO):** "Three bugs in one sprint. Do we need more QA?"
>
> **You:** "We need one way of thinking. All three bugs come from treating state like a normal variable. In React, state is a **snapshot**. You do not change it. You ask React for a new one."
>
> **Rohan:** "So I wrote three bugs that are really one bug."
>
> **Karan:** "They are three of the most common React bugs. I wrote all three in my first year."

> **Aha!** `qty` is not a box that holds the latest count. It is a **constant** for one render. The handler that ran at 20:00:41 was created in a render where `qty` was 1, and it will always see 1.

## How it works in plain English

First you find out what state really is, and what happens when you set it. Then come the harder questions. Which shape? Which place? And when does one function decide everything?

> [!IMPORTANT]
> Setting state does not change the variable in your current code. It asks React for a new render with a new value.

### 1. State is a snapshot: the photograph analogy

**In plain English:** inside one render, state never changes. `qty` is a constant that React gave to that one call of your function. To show something else, you ask React to call the function again.

Think of each render as a **photo**. When React renders your component, it calls your function. Everything inside that call is in the photo: the props, the state values, the JSX and **every event handler** that you create.

A handler created during render #1 sees the state of render #1 for ever, even if it runs 300 ms later. Calling `setQty` does not edit the photo. It asks React to take a **new** photo with a new value.

But a photo is a real copy, and objects inside a snapshot are **shared**. If you change one, you change it in every snapshot that holds it. That causes the ghost cart in section 6.

Here is the smallest form of the bug, a "+3 bundle" button:

```tsx
function BundleButton() {
  const [qty, setQty] = useState(1);

  function addThree() {
    setQty(qty + 1);
    setQty(qty + 1);
    setQty(qty + 1);
    console.log(qty); // 1, not 4
  }

  return <button onClick={addThree}>+3 ({qty})</button>;
}
```

Put the snapshot value into the code, just as React sees it: `setQty(1 + 1)` three times. Three requests for "2" still give "2".

Rohan's stepper has a more hidden form of the same bug. Nothing set state **before** the `await`. So React had no reason to render again between Raju's taps. All three taps ran handlers from the same photo:

```mermaid
sequenceDiagram
  participant K as Raju
  participant H as Handlers from render 1
  participant API as Reserve API
  participant R as React
  K->>H: tap 1 at 0 ms, qty is 1
  H->>API: reserve stock
  K->>H: tap 2 at 120 ms, still render 1, qty is 1
  H->>API: reserve stock
  K->>H: tap 3 at 240 ms, qty is 1
  H->>API: reserve stock
  API-->>H: ok at 310 ms
  H->>R: setQty 2
  API-->>H: ok at 430 ms
  H->>R: setQty 2
  API-->>H: ok at 550 ms
  H->>R: setQty 2
  Note over R: final qty is 2, Raju wanted 4
```

> **Try this yourself:** Paste `BundleButton` into an online code sandbox and click once: you get 2. Change the three calls to `setQty(q => q + 1)`: you get 4. Then add `await new Promise((r) => setTimeout(r, 500))` before a single `setQty(qty + 1)` and tap three times fast.

> **Watch out!** This is a **stale closure**. A closure is a function that remembers the variables around it from the time it was created. Every handler keeps the snapshot of one render. [Chapter 5](#react-effects) shows the same bug inside effects and timers.

> **Limits:** the snapshot covers props, state and values that you calculate from them. Refs (`ref.current`), variables outside the component and the DOM are live and shared between renders. That is why they are useful escape routes, and why changing them never causes a render.

**Special cases:**

- **A callback that lives a long time** (a WebSocket `onmessage` that you set once) keeps the snapshot of its first render for ever. Use an updater, or `useEffectEvent` ([Chapter 5 · useEffectEvent](#react-effects/h-8-useeffectevent-separating-react-to-this-from-read-this)).
- **Strict Mode logs twice** in development, but both logs show the same snapshot. That is React checking purity, not the bug.

### 2. Where React actually keeps the value

**In plain English:** React remembers state, not your function. There is one memory slot for each hook call, for each place where the component appears. React gives the slots back in the same order on every render.

`qty` is a `const` inside a function that runs and then ends. So where is the real value? It is **outside your function**, at the component's place in the tree: the **Fiber** node from [Chapter 1](#react-how-it-works). Each hook call gets a memory slot, matched **by call order**:

```text
Your component function: runs, returns JSX, forgets it all
        |  calls hooks in the same order every render
        v
React's memory for DropPurchasePanel at this tree spot
  slot 1: qty   = 1      pending updates: []
  slot 2: size  = "M"    pending updates: []
```

This means two things:

1. **Hooks must run in the same order on every render**, never inside conditions or loops (the rules of hooks, [Chapter 6](#react-custom-hooks)).
2. **State belongs to a place in the tree**, not to the component's code. Show a component in two places and you get two memories. Remove it and its memory is lost. Section 11 uses this to reset state on purpose.

For example, two steppers stand on one page. The hoodie can be at 3 while the jacket is still at 1. It's the same code, but there are two slots.

**An everyday example:** a theatre coat room that returns items only by ticket number, in order. If you do not hand in your coat one night (a hook inside an `if`), you get your bag where the coat should be.

**A worked example.** In code review the week after the Drop, Karan looks at Rohan's new sold-out screen. It puts `if (drop.stockLeft === 0) return <SoldOut />;` **above** `useState(size)`. Karan asks what happens when stock reaches zero during a Drop. There is one hook fewer than in the last render. So React throws "Rendered fewer hooks than expected", and the panel crashes for every viewer. Rohan moved the early return below the hooks. The `react-hooks` ESLint rule now catches this mistake.

> **Limits:** "place" means the place in the **React** tree, not in the DOM. A portal keeps its state while it appears elsewhere on the page. `{isVip ? <Stepper /> : <Stepper />}` uses one memory for both choices, unless the keys are different.


### 3. What `setState` does: trigger, render, commit

**In plain English:** a set call is a request, not an immediate change. React lets your handler finish. Then it calls your component again, works out what changed, and only then changes the screen.

A set function changes nothing at once. It **adds an update to a queue** (waiting line) and **plans** a render:

```mermaid
flowchart TB
  A["Handler calls setQty"] --> B["Update added to the<br/>queue on the Fiber"]
  B --> C["React schedules a render"]
  C --> D["Render phase<br/>React calls your component<br/>with the new snapshot"]
  D --> E["Reconcile<br/>compare new JSX with old"]
  E --> F["Commit phase<br/>apply only the DOM changes"]
  F --> G["Browser paints"]
  G -.->|"after paint"| H["Effects run"]
```

React's docs call these **trigger, render, commit**. Rendering must be **pure**: no DOM writes, no network calls, no changing existing objects. One fact matters here: **your handler finishes completely before the next render starts**. That is why `console.log(qty)` after a set call shows the old value. For example, `qty` is 2 and you call `setQty(3)`. The next line still prints 2.

**An everyday example:** a restaurant. The waiter takes the order (trigger), the kitchen cooks the food for the table (render), and another worker puts all the plates down at once (commit).

But React may cook a dish, throw it away and cook it again (Strict Mode, an interrupted render). So the kitchen must do nothing that cannot be repeated.

When Raju taps "+" on the fixed stepper, the commit changes exactly two pieces of text, the number and the total. The video and chat are not touched.

> **Limits:** render is not the same as drawing the screen. A render that gives the same output commits nothing. Measure layout in `useLayoutEffect` ([Chapter 4](#react-refs)), never in the render body.

**Special cases:**

- **Setting state after the component is removed** does nothing and shows no message, since React 18. The late response goes nowhere, but the request still ran. Cancel it in an effect cleanup ([Chapter 5](#react-effects)).
- **Setting another component's state during render** fails with "Cannot update a component while rendering a different component". Move the call to a handler or an effect.

### 4. Batching: the waiter takes the whole order

A good waiter does not run to the kitchen after each dish. They wait until the whole table has ordered. React does the same. It waits until your event handler has finished, then handles all waiting updates in **one** render. That is **batching**.

```tsx
function handleAddToCart() {
  setCart(nextCart);      // queued
  setToast("Added!");     // queued
  setLastAdded(line.id);  // queued
} // one render, one commit
```

Since **React 18**, batching happens **automatically everywhere** with `createRoot` (which React 19 requires). This includes promises, code after `await`, `setTimeout` and native event listeners. Before React 18, only updates inside React's own event handlers were batched. So after an `await`, each set call caused its own render.

PulseStream's "Add to cart" handler sets three values:

| Where the three set calls run | React 17 (`ReactDOM.render`) | React 18+ (`createRoot`) |
|---|---|---|
| Directly in `onClick` | 1 render | 1 render |
| After an `await` or in `setTimeout` | 3 renders, two half-updated | 1 render |

Two details:

- React **does not batch across separate events that the user means**. Each click is handled on its own. That is why fast taps on a simple `setQty(qty + 1)` button usually work. Rohan's `await` put three taps inside one snapshot.
- To update the DOM **before** the next line runs, use `flushSync` from `react-dom`. It forces a render at once. It is an escape route and has a cost ([Chapter 4](#react-refs)).

> **Limits:** batching decides **how many renders** you get, not **what values you see**. The handler still reads the old snapshot. If you upgrade a legacy root, the number of renders changes. So tests that expect "rendered three times" fail. Code that read the DOM between two set calls now sees the old DOM.

### 5. The update queue and updater functions

**An everyday example:** you give notes to a bank clerk. Three notes that say "set my balance to ₹500" leave ₹500. Three notes that say "add ₹100" add up. The clerk handles them at the next render, so you cannot read the result inside your handler.

You can pass a set function a **value** or a **function**:

```tsx
setQty(qty + 1);       // "replace with this value"
setQty((q) => q + 1);  // "compute the next value from the previous one"
```

The function form is an **updater function**. React puts both kinds in a queue. During the next render, it goes through the queue in order and passes each result to the next step.

**Trace 1: three replacements, starting at `qty = 1`.**

| Queued update | Input to this step | Result |
|---|---|---|
| replace with `1 + 1` | 1 | 2 |
| replace with `1 + 1` | 2 | 2 |
| replace with `1 + 1` | 2 | 2 |

The final value is **2**. Each "replace" ignores what came before it.

**Trace 2: three updaters, starting at `qty = 1`.**

| Queued update | `q` passed in | Returns |
|---|---|---|
| `q => q + 1` | 1 | 2 |
| `q => q + 1` | 2 | 3 |
| `q => q + 1` | 3 | 4 |

The final value is **4**. Each updater gets the result of the step before, not the snapshot.

You can mix the two. Here is the classic example from react.dev, starting at 0. `setNumber(number + 5)`, then `setNumber(n => n + 1)`, then `setNumber(42)` gives 5, then 6, then **42**.

Rules for updaters:

- **Use an updater when the next value depends on the last one**: fast events, async code, intervals, callbacks passed to children. Using one everywhere does no harm.
- **Keep it pure.** Strict Mode calls updaters **twice** in development to find impure ones (never in production).
- **Name the argument after the state**: `q`, `c` for cart, or `prev`.

For Rohan's stepper, the one-word fix is `setQty((q) => q + 1)`. The *real* fix also removes the API call on every tap, as the production code shows.

> **Limits:** an updater sees the latest waiting value of **its own** state only. `setTotal((t) => t + qty)` still reads `qty` from the snapshot. An updater that changes and returns the same object (`c.lines.push(line); return c;`) is the ghost cart again. Values that change together belong in a reducer (section 13).

> **Mini-challenge:** `qty` is 1. A handler runs `setQty(q => q + 1)` and then `setQty(qty + 1)`. What is on screen after the render?

<details><summary>Answer</summary>

**2.** The updater turns 1 into 2. Then "replace with `qty + 1`" uses the snapshot (`1 + 1`) and replaces 2 with 2. A plain value ignores everything that waits before it.

</details>

> **Mini-challenge:** The Drop countdown uses `setInterval(() => setSeconds(seconds - 1), 1000)` inside an effect that runs once. It shows 59 and stays there. Why, and what is the smallest fix?

<details><summary>Answer</summary>

The interval callback was created in the first render, where `seconds` was 60. So every second it calls `setSeconds(60 - 1)`, for ever. Use an updater: `setSeconds(s => s - 1)`. [Chapter 5](#react-effects) explains timers and effects fully.

</details>

### 6. Same object, no render: the `Object.is` bail-out

**An everyday example:** a library return desk scans the barcode, not the pages. You return a book with three pages torn out. Nobody notices until the next reader opens it. That is the ghost cart: the damage appears later, to someone else.

Now look at Rohan's cart. When you call a set function, React compares the new value with the current one using **`Object.is`** (almost the same as `===`). If they are the same, React can skip rendering the component and its children.

For objects and arrays, "the same" means **the same reference** (the very same object), not "the same contents".

```tsx
cart.lines.push(line); // mutates the array React already holds
setCart(cart);         // Object.is(cart, cart) is true → "nothing changed"
```

React skipped the render, so the number stayed at 0. But the array really *had* changed, because Rohan changed it in place. Later, something else caused the header to render again (Raju typed a coupon code).

It then read the changed array and showed 3. The ghost items are real: they are **changes in place that appear late**.

Here are the ghost items, in time order:

```mermaid
sequenceDiagram
  participant K as Raju
  participant C as addToCart
  participant R as React
  participant B as Cart badge
  K->>C: taps Add to cart
  C->>C: cart.lines.push changes the array React holds
  C->>R: setCart with the same cart object
  R->>R: Object.is says unchanged, so skip the render
  Note over B: still shows 0
  K->>C: taps again, and each tap pushes again
  K->>R: types a coupon code
  R->>B: the header re-renders for another reason
  B-->>K: reads the mutated array and shows 3
```

Changing objects in place breaks more than one render:

- `memo`, `useMemo` and `useCallback` compare references, so a changed object looks the same ([Chapter 11](#react-performance)).
- **React Compiler 1.0** expects that props and state are never changed. This is one of the Rules of React.
- React may render a component, pause and render again. If the first render changed something, the second render sees a different world.

> **Aha!** Treat everything in state as **read-only**. You never change state; you **replace** it. A new reference is how you tell React "this changed".

> **Limits:** skipping the render is a speed improvement, not a promise. React may still call your component once before it skips the children. And a new object with the same contents always renders again.

**Special cases:**

- **`Object.is` is not exactly `===`.** `NaN` equals `NaN`, but `0` and `-0` are different. So a discount that rounds to `-0` renders again for nothing. Clean up numbers first.
- **Dates, Maps and Sets can be changed in place** (`d.setDate`, `m.set`). Copy first: `new Date(d)`, `new Map(m)`.

### 7. Immutable updates for objects and arrays

**An everyday example:** a family tree on paper. To add a cousin, you draw again only the branch from the grandparents down and tape it over the old one. Every other branch is the same paper.

"Immutable" sounds difficult. In practice, it is a few JavaScript patterns.

**Objects: spread and override** (copy all fields, then replace some). Copy every level that you change:

```tsx
setDrop((d) => ({
  ...d,
  pricing: {
    ...d.pricing,
    tiers: d.pricing.tiers.map((t) => (t.id === tierId ? { ...t, pricePaise: newPrice } : t)),
  },
}));
```

Branches that you did not change keep their references (**structural sharing**, reusing the old parts). So memoised children can skip work.

**A worked example.** Raju increases line 2 of a cart with three lines. React gets a new cart, a new `lines` array and a new line 2. Lines 1 and 3 are the same objects. So their memoised rows skip rendering, and only row 2 and the totals are drawn again.

**Arrays: choose methods that return a new array.**

| Goal | Avoid (mutates) | Prefer (new array) |
|---|---|---|
| Add | `push`, `unshift` | `[...arr, item]`, `[item, ...arr]` |
| Remove | `pop`, `shift`, `splice` | `filter`, `slice`, `toSpliced` |
| Replace one item | `arr[i] = x` | `map`, `with(i, x)` |
| Sort or reverse | `sort`, `reverse` | `toSorted`, `toReversed` |

`toSorted`, `toReversed`, `toSpliced` and `with` are ES2023 non-mutating methods, available in modern browsers (check MDN for older targets).

**The shallow-copy trap.** A shallow copy copies only the top level. `const lines = [...cart.lines]; lines[0].qty += 1;` creates a new array but changes the **same** line object. Copy the item that you change too.

> **Watch out!** "Just `structuredClone` the whole state and change the copy" is a poor normal choice. It gives **every** nested object a new reference, so every memoised child renders again. Its cost grows with the size of the whole state. It also throws on functions and DOM nodes. It is fine for a single deep copy, such as an undo snapshot. It is not a way to update state.

**Immer: write changes, get new copies.** For deeply nested updates, [Immer](https://immerjs.github.io/immer/) lets you "change" a **draft** (a JavaScript Proxy that records your changes). It then creates a new object that reuses unchanged parts. The `use-immer` package wraps it in a hook:

```tsx
import { useImmer } from "use-immer";

const [cart, updateCart] = useImmer(emptyCart);

function addHoodie(line: NewCartLine) {
  updateCart((draft) => {
    const existing = draft.lines.find((l) => l.productId === line.productId);
    if (existing) existing.qty += 1;      // looks like mutation...
    else draft.lines.push({ ...line, qty: 1 });
  });                                     // ...produces a brand-new cart
}
```

There is also `produce` for reducers, and `useImmerReducer`. Inside the Immer function, either change the draft **or** return a new value, not both. By default Immer freezes (locks) its output, so a later change fails with an error (check its docs for your version).

> **Limits:** each change copies every array on its path, and the cost grows with the array length (O(n)). That is fine for a cart. It is wasteful for a table with 50,000 rows that updates ten times a second. There, a store with items saved by ID fits better ([Chapter 7](#react-context-state)).

**Special cases:**

- **Spreading a class instance** copies its fields but loses its methods. Keep state as plain data.
- **`Object.freeze` is shallow:** freezing the cart does not freeze its lines. The `readonly` types in the production code catch deep changes at compile time.

### 8. Lazy initial state

**An everyday example:** unpacking after you move house. You do it once. `useState(loadCartFromStorage())` unpacks every box every morning and then throws the things away.

React uses the argument of `useState` only on the **first** render. But JavaScript still **calculates** it on every render:

```tsx
const [cart, setCart] = useState(loadCartFromStorage());  // parses storage on EVERY render
const [cart, setCart] = useState(loadCartFromStorage);    // React calls it once, on mount
const [cart, setCart] = useState(() => loadCart("web"));  // same, with arguments
```

"React ignores the value after the first render," says Rohan. "So where's the harm in line 1?"

"In the work," says Karan. "We read the storage again for every render, and then we throw the answer away."

If you pass a function, it becomes an **initialiser** (a function that makes the first value). Keep it pure; Strict Mode calls it twice in development. One surprise: to **store** a function in state, wrap it (`useState(() => myFormatter)`), because React treats a plain function as an initialiser or updater.

> **Limits:** "once" means once **per mount** (each time the component is created). A new `key` (section 11) creates it again and runs the initialiser again. With server rendering, `sessionStorage` does not exist. So `loadCart` returns an empty cart on the server and a full one in the browser. This is a hydration mismatch (server and browser HTML differ). After the move to Next.js ([Chapter 12](#react-server-components)), the app reads the cart after hydration.

### 9. Where state lives: colocate, lift, one source of truth

**An everyday example:** a shopping list in a shared flat. If every flatmate keeps their own list, someone buys milk three times. One list on the kitchen board fixes it. If you put the list in the building's entrance hall, every neighbour walks past it for no reason. That is state moved too high.

**Colocate** (keep close). Keep state as near as possible to where it is used. For example, the text of the coupon field belongs in the coupon component, not in `App`. Local state is easier to understand and renders less of the tree.

**Lift** (move up) when you must share. When siblings need the same value, move it to their **closest shared parent** and pass the value and a setter down. On the Drop page, the stepper changes `qty` and the price line shows `qty × price`:

```mermaid
flowchart TB
  P["DropPurchasePanel<br/>owns qty and size"]
  S["QuantityStepper<br/>gets value and onValueChange"]
  T["Line total<br/>gets qty and unit price"]
  B["Add to cart button<br/>gets onClick"]
  P -->|"value, onValueChange"| S
  P -->|"qty"| T
  P -->|"onClick"| B
  S -.->|"calls onValueChange"| P
```

**One source of truth.** Each piece of data has exactly **one** owner. Everyone else gets it as props. A stepper that keeps its own copy of `qty` *and* reports changes upward has two sources of truth, and they will become different.

That is the difference between **controlled** components (value from the parent) and **uncontrolled** ones (own state, maybe started from `defaultValue`). [Chapter 10](#react-forms) explains more.

> **Watch out!** When the "closest shared parent" is ten levels up, you are **prop drilling** (passing props through many layers). [Chapter 7](#react-context-state) fixes that with composition, Context and external stores.

> **Limits:** when a parent's state changes, its children render again by default. Move `qty` up to `DropPurchasePanel`, and only the panel is drawn again. Move it up to `App`, and every tap renders the video and chat again, unless they are memoised ([Chapter 11](#react-performance)).

**Special cases:**

- **A `value` with no `onChange`** makes an input read-only, and React warns. Pass both, or use `defaultValue`.
- **If you start with `value={undefined}`** and later pass a string, the input changes from uncontrolled to controlled, with a warning. Start text state with `""`.

### 10. Derived state: compute it, don't store it

**An everyday example:** your bank balance is the sum of your payments in and out. A bank that also wrote the balance on a sticky note would one day show two numbers.

The most common state bug after changing in place is **duplication**: storing something that you could calculate. For example, the cart has three lines, and next to it a second variable remembers the number 3.

```tsx
// ❌ Two sources of truth, synced by an effect
const [cart, setCart] = useState(emptyCart);
const [itemCount, setItemCount] = useState(0);
useEffect(() => {
  setItemCount(cart.lines.reduce((n, l) => n + l.qty, 0));
}, [cart]);

// ✅ Derived during render: always correct
const [cart, setCart] = useState(emptyCart);
const itemCount = cart.lines.reduce((n, l) => n + l.qty, 0);
```

"The effect version is right in the end," says Rohan.

"In the end, yes," says Karan. "But it renders **twice** for each change. First comes the new cart with the **old** count. And some viewer looks at the phone exactly then."

The calculated version cannot be wrong.

React's docs give five rules for how to shape state:

| Principle | PulseStream example |
|---|---|
| Group related state that changes together | A draggable sticker's `{ x, y }`, not two states |
| Avoid contradictions | One `status`, not `isSubmitting` plus `isSuccess` |
| Avoid redundant state | Compute `itemCount`, `subtotal`, `isEmpty` |
| Avoid duplication | Store `selectedLineId`, not a copy of the line |
| Avoid deep nesting | Comments by ID, not nested five levels deep |

Two more traps.

- **Copying props into state**: `useState(props.price)` reads the prop **once**. Later changes never arrive. If that is what you want, name it `initialPrice`. If not, use the prop.
- **Slow calculations** (sorting 50,000 rows) need `useMemo` or React Compiler ([Chapter 11](#react-performance)), not state.

> **Limits:** calculate only what depends on **current** inputs. A value with **history**, such as the highest viewer count in this visit, cannot be calculated from today's props. So it really needs state or a ref.

### 11. Resetting state with `key`

**An everyday example:** a hotel room between guests. The new guest does not get the last guest's half-read newspaper. A new key is a new guest. The same key is the same guest coming back from breakfast.

React keeps a component's state while the **same type** is shown at the **same position** with the **same key**. That causes a real bug.

1. Raju picks size L and quantity 3 on Priya's Drop.
2. He taps a suggested Drop from another creator.
3. The props change, but it is the same `DropPurchasePanel` at the same position.
4. So **size L and quantity 3 stay**, for a product that may not come in L.

The fix is one attribute:

```tsx
<DropPurchasePanel key={drop.id} drop={drop} />
```

A different `key` means "a **different** instance". React throws away the old state, DOM and effects (running their cleanups) and creates a new one. Use it for forms for one item, chat input boxes keyed by conversation, and a checkout keyed by the cart contents.

The cost: a key reset creates the **whole subtree** again. That is right for "a different thing". It is too much for "clear one field" (do that in the event handler).

> **Limits:** a reset loses focus, scroll position and typed text in uncontrolled inputs, and effects run again (often fetching again). It does not cancel work that the old instance started. Its request still completes, and only its `setState` is ignored.

**Special cases:**

- **A key that changes on every render** (`key={Math.random()}`) creates the component again every time. Raju's half-typed reply loses focus in the middle of a word. The key should change only when the "thing" changes.
- **Keys only need to be unique among siblings** ([Chapter 1 · Keys](#react-how-it-works/h-8-keys-identity-not-position)).

### 12. Adjusting state when a prop changes

Sometimes you need to react when a prop **changes**. The Drop page shows "Selling fast!" when the live `stockLeft` prop goes **down**. So you must compare with the last value.

The first idea is to use an effect, but that shows an old trend first and then renders again. The pattern in the docs stores the last value **in state** and adjusts it **during render**:

**`src/features/drop/StockMeter.tsx`**

```tsx
import { useState } from "react";

type Trend = "steady" | "selling-fast";

export function StockMeter({ stockLeft }: { stockLeft: number }) {
  const [prevStock, setPrevStock] = useState(stockLeft);
  const [trend, setTrend] = useState<Trend>("steady");

  if (stockLeft !== prevStock) {
    setPrevStock(stockLeft);
    setTrend(stockLeft < prevStock ? "selling-fast" : "steady");
  }

  if (stockLeft === 0) return <p className="stock">Sold out</p>;
  return (
    <p className="stock">
      {stockLeft.toLocaleString("en-IN")} left
      {trend === "selling-fast" && <strong> · Selling fast!</strong>}
    </p>
  );
}
```

When you set state **during render**, React throws away the JSX that you were about to return. It renders the component again at once, **before** it renders children or changes the DOM. Nobody sees the old screen.

**A worked example**, as live stock updates arrive:

| `stockLeft` arrives | `prevStock` before | Render sets | Shown |
|---|---|---|---|
| 120 (mount) | 120 | nothing | 120 left |
| 117 | 120 | prev 117, selling-fast | 117 left · Selling fast! |
| 117 (unrelated re-render) | 117 | nothing | 117 left · Selling fast! |
| 119 (a cancellation) | 117 | prev 119, steady | 119 left |

Rules:

- **Protect it with a condition**, or React stops the loop with "Too many re-renders".
- **Set only the state of the component that is rendering.** Setting another component's state during render is an error.
- **Use it only as a last choice**, after calculating the value and resetting with `key`.

> **Limits:** compare simple values (numbers, text). `if (drop !== prevDrop)` loops for ever when the parent builds a new `drop` object on each render. And if the change must start a fetch or an analytics call, use an event or an effect, not this adjustment.

### 13. `useReducer`: one function owns every transition

**In plain English:** buttons stop deciding which variables to change. They report what happened, and one pure function decides the next state.

**An everyday example:** air traffic control. Pilots report "ready to land". The control tower sees every plane and decides who lands. But the tower can answer back, and a reducer can't. It only returns a state, so side effects stay in the handler.

The real problem with nine booleans is not the number of variables. It is that **every event handler decides alone** which booleans to change. Forget one change in one path, and you get an impossible state. For example, the retry path forgot `setIsError(false)`. So the spinner turned next to a red "Payment failed".

`useReducer` moves every "what happens next" decision into **one pure function**:

```tsx
const [state, dispatch] = useReducer(checkoutReducer, initialCheckoutState);

// handlers stop setting state; they describe what HAPPENED
dispatch({ type: "submit", idempotencyKey });
dispatch({ type: "paymentFailed", error });
```

- A **reducer** is a pure function `(state, action) => nextState`. The name comes from `Array.prototype.reduce`: running a list of actions through it "reduces" them to one state.
- An **action** is a plain object that says **what happened** ("payment failed"), not what to set ("set isError to true").
- **`dispatch`** adds an action to the queue. Dispatches are batched, and the reducer runs during the next render.

Reducers follow the same rules as updaters:

- They are **pure**: no fetches, no `crypto.randomUUID()`, no `Date.now()`. Values like these arrive inside the action. Strict Mode calls reducers twice in development.
- They return the **same** object for "nothing changed".
- `dispatch` keeps the **same identity** for the whole life of the component. So it is safe to pass down and to leave out of dependency arrays.

Describe actions as a **discriminated union**: object types that share one fixed field (`type`). TypeScript then knows the exact shape in each `case`:

```ts
type CheckoutAction =
  | { type: "submit"; idempotencyKey: string }
  | { type: "paymentSucceeded"; orderId: string }
  | { type: "paymentFailed"; error: CheckoutError }
  | { type: "dismissError" };
```

Inside `case "paymentSucceeded":`, TypeScript knows that `action.orderId` exists. Anywhere else, using it is a compile error.

> **Limits:** a reducer keeps all **state changes** in one place. It does not share state (use Context or a store, [Chapter 7](#react-context-state)), save server data ([Chapter 8](#react-server-state)) or survive when the component is removed.

**Special cases:**

- **`return { ...state }` for "nothing happened"** stops React from skipping the render, so every reader renders again. Return `state` itself.
- **A reducer that throws** breaks the tree up to the nearest error boundary. Ignore actions that you do not expect.

### 14. From nine booleans to a state machine

**In plain English:** list the few situations that the screen can really be in. Give each its own shape, and let the compiler reject the rest.

**An everyday example:** a traffic light has three states and fixed changes. Nobody builds it from three switches `isRed`, `isAmber` and `isGreen`, because one typing mistake would give "red and green together". Rohan's checkout was a traffic light made of nine switches.

The same idea works for **state**. Describe the four situations that checkout can be in. Each holds only the data that makes sense for it:

```ts
type CheckoutState =
  | { status: "idle" }
  | { status: "submitting"; idempotencyKey: string; attempt: number }
  | { status: "succeeded"; orderId: string }
  | { status: "failed"; idempotencyKey: string; attempt: number; error: CheckoutError };
```

Now you **cannot even write** an error without a failure: `error` only exists on `failed`. A spinner plus an error message cannot happen, because `status` holds one value at a time. This is a **finite state machine**: a fixed set of states and a fixed set of allowed **transitions** (moves from one state to another).

```mermaid
flowchart LR
  I["idle"] -->|"submit"| S["submitting"]
  S -->|"paymentSucceeded"| D["succeeded"]
  S -->|"paymentFailed"| F["failed"]
  F -->|"submit, if retryable"| S
  F -->|"dismissError"| I
  S -.->|"submit again is ignored"| S
```

Each arrow is a `case` in the reducer. Anything without an arrow returns the current state unchanged. The dashed arrow fixes the double tap: a second "submit" while submitting **does nothing**.

Let the compiler check that you handled every state. Use an **exhaustive `switch`** (one that covers every case) and `never`, the type with no values. `assertNever(value: never)` is a one-line helper that throws an error (it is in the production code):

```ts
switch (state.status) {
  case "idle":       /* … */
  case "submitting": /* … */
  case "succeeded":  /* … */
  case "failed":     /* … */
  default:
    return assertNever(state); // compile error if a new status isn't handled
}
```

After four cases, TypeScript knows that `state` is `never`, which means nothing is left. Add a fifth status, `"awaitingOtp"`, and forget to handle it. The build then fails before Raju ever sees the bug.

> **Aha!** Booleans describe **flags**. Unions describe **situations**. When you write `isX && !isY && !isZ`, a situation is hidden in your flags.

**A worked example**, where Raju's double tap goes straight into the reducer:

| State before | Action | State after |
|---|---|---|
| `idle` | `submit`, key A | `submitting`, key A, attempt 1 |
| `submitting` | `submit`, key B (second tap) | unchanged: no arrow |
| `submitting` | `paymentFailed`, network | `failed`, key A, retryable |
| `failed` | `submit` (Try again) | `submitting`, **key A**, attempt 2 |

> **Limits:** the state machine keeps the **screen** correct, not the **world**. A payment can still succeed after the UI says "failed", as happened to 11 orders at 20:07. Only the server's idempotency key and a status check close that gap.

**Special cases:**

- **Attempts that overlap:** if two requests can ever run at the same time, put the key in the result actions and ignore results from an older attempt.
- **A page reload during payment:** restoring `submitting` from storage is false, because nothing is running. Change it to a "checking your payment" state that asks the server.

> **Mini-challenge:** Later, Mohan, PulseBoard's product manager, wants a "We're confirming your payment" screen after three failed network attempts. A boolean or a new status? What else changes?

<details><summary>Answer</summary>

A new status, `{ status: "confirming"; idempotencyKey: string }`. You reach it from `submitting` when a failure that can be retried arrives on attempt 3. `renderBody` gets a new case, and `idempotencyKeyForPay` returns `null` for it.

`assertNever` makes the build fail until every `switch` handles it. An `isConfirming` flag would let "confirming" and "failed" show together: the nine-flag bug again.

</details>

### 15. When to graduate from `useState` to `useReducer`

`useState` is not "for beginners". It is really `useReducer` with a built-in reducer that replaces the value or calls your updater. Choose by the shape of your data:

| Signal | Stay with `useState` | Move to `useReducer` |
|---|---|---|
| Related values | One or two, independent | Several that change together |
| How updates read | "Set X to Y" | "This happened", with rules |
| Impossible combinations | None | You've shipped a bug from one |
| Async flows | One loading flag | A lifecycle with retry |

**`useReducer` plus Context.** A part of the tree may need both the state and the ability to dispatch. Then put them in two Contexts, so that components that only dispatch do not render again when state changes. In React 19, a Context object is its own provider:

```tsx
const CheckoutStateContext = createContext<CheckoutState | null>(null);
const CheckoutDispatchContext = createContext<Dispatch<CheckoutAction> | null>(null);

export function CheckoutProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(checkoutReducer, initialCheckoutState);
  return (
    <CheckoutStateContext value={state}>
      <CheckoutDispatchContext value={dispatch}>{children}</CheckoutDispatchContext>
    </CheckoutStateContext>
  );
}
```

Why two contexts and not one:

```mermaid
flowchart TB
  prov["CheckoutProvider<br/>useReducer owns state and dispatch"]
  sc["CheckoutStateContext<br/>a new value on every transition"]
  dc["CheckoutDispatchContext<br/>dispatch keeps one identity"]
  readers["Components that read state<br/>re-render on every transition"]
  writers["Components that only dispatch<br/>never re-rendered by state changes"]
  prov --> sc
  prov --> dc
  sc --> readers
  dc --> writers
  dc -.->|"readers may dispatch too"| readers
```

[Chapter 7](#react-context-state) explains when this is right and when Zustand or Redux Toolkit is better.

**State machine libraries.** Some flows have states inside states, states that run side by side, timeouts and guards (rules for a move). Libraries such as **XState** describe these statecharts (state diagrams) directly. A typed reducer is enough for PulseStream's checkout. If your flows grow too big for one, check the XState docs.

> **Limits:** `useReducer` plus Context is still **component** state. It resets when the component is created again, lives in one browser tab, and renders every reader again on each change. Live counters that change ten times a second belong in a store ([Chapter 7](#react-context-state)). Also, `useReducer(reducer, init())` repeats the trap from section 8. Pass `init` as the third argument.

### Why `this` gets lost when you pass a method around

In a normal JavaScript function, `this` is not fixed by where you wrote it. It is decided by **how the function is called**. In `cart.total()`, the object before the dot becomes `this`.

If you pass `cart.total` without brackets, you pass only the function. The link to `cart` is left behind. A timer, an event listener or a promise later calls it without your object. Then `this.items` is `undefined`, or the call throws.

```js
const cart = {
  items: ['shoes'],
  count() { return this.items.length; },
};

setTimeout(cart.count, 100);              // this is not cart
setTimeout(() => cart.count(), 100);      // works: called with the dot
setTimeout(cart.count.bind(cart), 100);   // works: this is fixed
```

The arrow function works because it keeps access to the variable `cart` from where you wrote it. This is called a closure. It then makes the call with the dot. `bind` creates a new function whose `this` is already set.

There is a catch with `bind` and listeners. Each call to `bind` makes a different function. So to remove a listener, keep the bound function in a variable and pass that same one.

Function components and hooks rarely need `this`. You still meet it in class components, class-based SDK clients and plain libraries. When a method works directly but fails as a callback, check how it is being called.

### 16. How other frameworks think about state

"So in Vue or Angular, my three taps would have counted?" asks Rohan.

"Three simple lines give +3 there, yes," says Karan. "But read the second row too. It tells you who sees the new number, and when."

Here is the same "+3" handler in four frameworks:

| | React `useState` | Angular signals | Vue `ref` | Svelte 5 `$state` |
|---|---|---|---|---|
| Write | `setQty(q => q + 1)` | `qty.update(q => q + 1)` | `qty.value++` | `qty++` |
| Read right after writing | Old value (snapshot) | New value | New value | New value |
| Three naive increments | +1 | +3 | +3 | +3 |
| What re-runs | The component and, by default, its children | Only what read the signal | Only what read the ref | Only what read the state |
| Objects | Replace, never mutate | Replace (default equality is `Object.is`) | Deep proxy tracks mutation | Deep proxy tracks mutation |

Signals and proxies (objects that watch for changes) update at once and run again only what read the value. React's snapshot gives you **consistency**: inside one render and one handler, every value comes from the same moment.

If you have done [the Angular track](#ng-story), `signal.update(fn)` is like an updater, and `computed()` is like calculating during render.

> **Limits:** this compares **ways of thinking**, not speed. A React app with React Compiler can be faster than a signals app with messy effects, or the other way round. Measure first ([Chapter 11](#react-performance)).

## Trade-offs and anti-patterns

You know the ideas now. The harder part is to leave out the ones that you don't need.

### Concept by concept

"Do I need all ten?" asks Rohan.

"No. Start with `useState` and updaters," says Karan. "When something hurts, come back and read the column **When NOT to use** first."

| Concept | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `useState` | Component memory | Separate local values | Values you can calculate; linked changes | Simple, type worked out for you | Flags drift into states that disagree |
| Updater functions | Build on the queue | The next value depends on the last; async; timers | Unrelated fixed values (`setSize("M")`) | Never uses an old snapshot | A little more code |
| Immutable updates | Let React detect changes | Always, for state and props | Local variables made in this render | Cheap, predictable comparisons | Long to write when deep |
| Immer | Deep updates that are easy to read | Deeply nested state, big reducers | Flat state | Write as if changing, reuses unchanged parts | One more package and one more idea |
| Lazy initial state | Setup done once | Reading storage, parsing | Cheap fixed values | Runs once | Easy to forget the arrow |
| Lifting state | Share between siblings | Two or more readers | Data with one reader | One source of truth | Can become prop drilling |
| Derived values | Remove duplicates | Totals, filters, flags | Values with history | Never out of date | Slow ones need memoisation |
| `key` reset | New item, new state | Forms for one item, input boxes | Clearing one field | One attribute | Creates the subtree again |
| Adjust during render | React to a prop change | Trends from the last value | Anything you can calculate or reset | No old screen shown | Easy to create a loop |
| `useReducer` | Keep state changes in one place | Linked values, life cycles | One or two separate values | Easy to test; impossible states cannot be written | More code at the start |

### Common mistakes

"Numbers 1, 2 and 5 are mine," says Rohan. "All in one sprint."

"They were mine too," says Karan. "It took me a whole year."

1. **`setX(x + 1)` in async code, timers or repeated calls.** Use `setX(prev => prev + 1)`.
2. **Changing in place, then setting the same object** (`push`, `sort`, `obj.field = …`). Or copying one level and changing the next (`[...lines][0].qty++`). The change appears later as a ghost.
3. **Expecting the new value right after you set it.** Calculate the next value into a local variable and use that.
4. **Copying state into other state with `useEffect`**, or copying props into state. Calculate during render instead ([Chapter 5](#react-effects) has many more).
5. **Booleans for life cycles** (`isLoading`, `isError`, `isSuccess`). Use a `status` union.
6. **Side effects in reducers or updaters.** Create keys and call APIs in the handler. Pass the results in actions.
7. **`useState(expensive())`** instead of `useState(expensive)`.

> **Legacy vs modern:**
> - Class `this.setState({ a })` **merged** into state. The set functions of hooks **replace** it. `setForm({ email })` deletes every other field without warning. Write `setForm(f => ({ ...f, email }))`.
> - `this.setState(value, callback)` had a callback that ran after the update. Hooks do not. Calculate the value first and use it.
> - Replace `getDerivedStateFromProps` with, in this order of choice: calculate during render, reset with `key`, adjust during render.

### How to choose

Ask these in order and stop at the first "yes":

1. **Can I calculate it from props or other state?** It is not state. Calculate it.
2. **Does only one component use it?** Use `useState` there.
3. **Do siblings need it?** Move it to the closest shared parent.
4. **Do several values change together, with rules?** Use `useReducer` with discriminated unions.
5. **Does a far-away part of the tree need it?** Use Context or an external store ([Chapter 7](#react-context-state)).
6. **Does it come from the server?** That is server state: use TanStack Query ([Chapter 8](#react-server-state)).

> **Mini-challenge:** PulseBoard's "Edit Drop" screen holds five things. They are the title that Priya is typing, whether the preview pane is open, and the sales of the Drop so far. They are also the time range of the chart (shared in links) and an "unsaved changes" flag. Where does each live?

<details><summary>Answer</summary>

- Title: local state or form library state ([Chapter 10](#react-forms)).
- Preview pane: `useState` in the editor.
- Sales: server state in TanStack Query ([Chapter 8](#react-server-state)), never copied into `useState`.
- Time range: the URL ([Chapter 9](#react-routing)).
- Unsaved changes: calculate it by comparing the draft with the saved Drop.

</details>

## The production code

The same shop, one week later. The "+" button counts every tap, and nobody stores a total any more. Checkout is in one of four states, never in two.

> [!TIP]
> Before you add new state, ask if you can calculate the value from data you already have.

At this point, PulseStream Web is a **Vite + React 19.3 SPA** in strict TypeScript. It uses plain function components with typed props and no `React.FC` ([Chapter 2](#react-components) explains why).

**`src/lib/assert-never.ts`**

```ts
export function assertNever(value: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}
```

### The quantity stepper, fixed

The stepper is **controlled**: the parent owns `qty`. It takes the parent's set function, so it can add **updaters** to the queue. It keeps the value inside limits (clamps it) within the updater, so even many fast taps cannot go past the limits.

The stock check moves to "Add to cart".

"So three taps don't send me three requests any more?" asks Amit.

"They send none," says Rohan. "Only Add to cart sends one, with the final number."

**`src/features/drop/QuantityStepper.tsx`**

```tsx
import type { Dispatch, SetStateAction } from "react";

type QuantityStepperProps = {
  value: number;
  max: number;
  min?: number;
  onValueChange: Dispatch<SetStateAction<number>>;
};

export function QuantityStepper({ value, max, min = 1, onValueChange }: QuantityStepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  return (
    <div className="stepper" role="group" aria-label="Quantity">
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={value <= min}
        onClick={() => onValueChange((q) => clamp(q - 1))}
      >
        −
      </button>
      <output aria-live="polite">{value}</output>
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={value >= max}
        onClick={() => onValueChange((q) => clamp(q + 1))}
      >
        +
      </button>
    </div>
  );
}
```

> **Limits:** the limit protects the number on screen, not the stock. Two viewers can both choose the last hoodie. The server's `409 sold_out` answer is the real protection.

### The cart, updated immutably

The cart logic lives in pure functions that take a cart and return a new one. They are very easy to test. You can use them with `useState` updaters, and later move them to a reducer or an external store. The types are `readonly`, so `cart.lines.push(…)` is now a **compile error**.

**`src/features/cart/cart-model.ts`**

```ts
export type CartLine = Readonly<{
  productId: string;
  title: string;
  unitPricePaise: number; // money in minor units, never floating-point rupees
  maxPerOrder: number;
  qty: number;
}>;

export type NewCartLine = Omit<CartLine, "qty">;
export type Cart = Readonly<{ lines: readonly CartLine[] }>;
export const emptyCart: Cart = { lines: [] };

const clamp = (qty: number, max: number) => Math.max(0, Math.min(qty, max));

export function removeLine(cart: Cart, productId: string): Cart {
  const lines = cart.lines.filter((l) => l.productId !== productId);
  return lines.length === cart.lines.length ? cart : { ...cart, lines };
}

export function adjustQty(cart: Cart, productId: string, delta: number): Cart {
  const line = cart.lines.find((l) => l.productId === productId);
  if (!line) return cart;
  const qty = clamp(line.qty + delta, line.maxPerOrder);
  if (qty === line.qty) return cart; // unchanged: same object, React can bail out
  if (qty === 0) return removeLine(cart, productId);
  return { ...cart, lines: cart.lines.map((l) => (l.productId === productId ? { ...l, qty } : l)) };
}

export function addLine(cart: Cart, line: NewCartLine, qty: number): Cart {
  if (cart.lines.some((l) => l.productId === line.productId)) {
    return adjustQty(cart, line.productId, qty);
  }
  const safeQty = clamp(qty, line.maxPerOrder);
  return safeQty === 0 ? cart : { ...cart, lines: [...cart.lines, { ...line, qty: safeQty }] };
}

/** Changes whenever the cart's contents change. */
export function cartFingerprint(cart: Cart): string {
  return cart.lines.map((l) => `${l.productId}x${l.qty}`).join(",");
}
```

The hook connects the pure functions to state. It uses **lazy initial state** to read session storage only once, and **updaters** everywhere. Saving to storage keeps something outside React up to date, so it is a real effect. [Chapter 6](#react-custom-hooks) turns it into a reusable hook.

**`src/features/cart/useCart.ts`**

```ts
import { useEffect, useState } from "react";
import { addLine, adjustQty, emptyCart, removeLine, type Cart, type NewCartLine } from "./cart-model";

const STORAGE_KEY = "pulsestream.cart.v1";

function loadCart(): Cart {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    // Shallow check for now; Chapter 10 replaces it with a Zod schema.
    const ok = typeof parsed === "object" && parsed !== null && "lines" in parsed && Array.isArray(parsed.lines);
    return ok ? (parsed as Cart) : emptyCart;
  } catch {
    return emptyCart; // storage blocked or corrupted: start empty, never crash
  }
}

export function useCart() {
  const [cart, setCart] = useState(loadCart); // initializer: runs once

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // quota or privacy mode: the in-memory cart still works
    }
  }, [cart]);

  return {
    cart,
    add: (line: NewCartLine, qty: number) => setCart((c) => addLine(c, line, qty)),
    adjust: (productId: string, delta: number) => setCart((c) => adjustQty(c, productId, delta)),
    remove: (productId: string) => setCart((c) => removeLine(c, productId)),
  };
}
```

### Derived totals

Totals are **calculated during render** and never stored. The `let` and `+=` inside are fine. They change only **local** variables made in this call. The rule is "do not change what you were given", not "never use `+=`".

**`src/features/cart/cart-totals.ts`**

```ts
import type { Cart } from "./cart-model";

const FREE_DELIVERY_FROM_PAISE = 99_900; // ₹999
const DELIVERY_FEE_PAISE = 4_900; // ₹49
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export const formatPaise = (paise: number) => inr.format(paise / 100);

export function getCartTotals(cart: Cart) {
  let itemCount = 0;
  let subtotalPaise = 0;
  for (const line of cart.lines) {
    itemCount += line.qty;
    subtotalPaise += line.qty * line.unitPricePaise;
  }
  const deliveryPaise =
    subtotalPaise === 0 || subtotalPaise >= FREE_DELIVERY_FROM_PAISE ? 0 : DELIVERY_FEE_PAISE;

  return {
    itemCount,
    subtotalPaise,
    deliveryPaise,
    totalPaise: subtotalPaise + deliveryPaise,
    paiseToFreeDelivery: Math.max(0, FREE_DELIVERY_FROM_PAISE - subtotalPaise),
  } as const;
}
```

**`src/features/cart/CartBadge.tsx`**

```tsx
import type { Cart } from "./cart-model";
import { formatPaise, getCartTotals } from "./cart-totals";

export function CartBadge({ cart }: { cart: Cart }) {
  const { itemCount, paiseToFreeDelivery } = getCartTotals(cart); // can never disagree with the cart
  return (
    <a href="/cart" aria-label={`Cart, ${itemCount} items`} className="cart-badge">
      <span aria-hidden="true">{itemCount}</span>
      {itemCount > 0 && paiseToFreeDelivery > 0 && (
        <small>{formatPaise(paiseToFreeDelivery)} to free delivery</small>
      )}
    </a>
  );
}
```

### The Drop page: lifted state and reset with `key`

**`src/features/drop/DropPurchasePanel.tsx`**

```tsx
import { useState } from "react";
import type { NewCartLine } from "../cart/cart-model";
import { formatPaise } from "../cart/cart-totals";
import { QuantityStepper } from "./QuantityStepper";

export type Drop = Readonly<{
  id: string;
  title: string;
  pricePaise: number;
  stockLeft: number;
  maxPerOrder: number;
  sizes: readonly string[];
}>;

type DropPurchasePanelProps = {
  drop: Drop;
  onAddToCart: (line: NewCartLine, qty: number) => void;
};

export function DropPurchasePanel({ drop, onAddToCart }: DropPurchasePanelProps) {
  const [qty, setQty] = useState(1); // lifted: the stepper and the total both need it
  const [size, setSize] = useState<string | null>(null);

  const maxQty = Math.max(1, Math.min(drop.maxPerOrder, drop.stockLeft)); // derived
  if (qty > maxQty) setQty(maxQty); // stock fell below the chosen qty: adjust during render (section 12)
  const canAdd = size !== null && drop.stockLeft > 0; // derived

  function handleAdd() {
    if (size === null) return;
    onAddToCart(
      {
        productId: `${drop.id}:${size}`,
        title: `${drop.title} (${size})`,
        unitPricePaise: drop.pricePaise,
        maxPerOrder: drop.maxPerOrder,
      },
      qty,
    );
  }

  return (
    <section aria-label="Buy" className="purchase-panel">
      <label>
        Size
        <select value={size ?? ""} onChange={(e) => setSize(e.target.value || null)}>
          <option value="">Choose a size</option>
          {drop.sizes.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <QuantityStepper value={qty} max={maxQty} onValueChange={setQty} />
      <p>Total: {formatPaise(qty * drop.pricePaise)}</p>
      <button type="button" disabled={!canAdd} onClick={handleAdd}>
        Add to cart
      </button>
    </section>
  );
}
```

A **Fragment with a key** resets the stock meter and the purchase panel together when the Drop changes. Size, quantity and trend all start fresh, with no reset code anywhere.

The protected `setQty` in the panel matters during a Drop. Raju picks 4 and then the live stock falls to 2. Without this check, the total would still price four hoodies. With it, the panel corrects itself before anything is drawn.

**`src/features/drop/DropPage.tsx`**

```tsx
import { Fragment } from "react";
import type { NewCartLine } from "../cart/cart-model";
import { DropPurchasePanel, type Drop } from "./DropPurchasePanel";
import { StockMeter } from "./StockMeter";

type DropPageProps = {
  drop: Drop;
  onAddToCart: (line: NewCartLine, qty: number) => void;
};

export function DropPage({ drop, onAddToCart }: DropPageProps) {
  return (
    <main className="drop-page">
      <h1>{drop.title}</h1>
      {/* A different Drop is a different purchase: fresh state for everything inside. */}
      <Fragment key={drop.id}>
        <StockMeter stockLeft={drop.stockLeft} />
        <DropPurchasePanel drop={drop} onAddToCart={onAddToCart} />
      </Fragment>
    </main>
  );
}
```

### The checkout state machine

The reducer is pure and does not depend on React. A small helper answers "which idempotency key should the next Pay press use?", so the handler and the reducer agree:

- a **new** key for a new attempt;
- the **same** key when you retry after a network or server error. So if the first attempt really worked, PayFlex returns that result and does not charge again;
- **no** key (Pay is not allowed) while submitting or after success.

Here is a retry after a lost connection. Using the same key again stops a second charge:

```mermaid
sequenceDiagram
  participant K as Raju
  participant P as CheckoutPanel
  participant API as Orders API
  participant PF as PayFlex
  K->>P: taps Pay
  P->>P: idle, so create key A and move to submitting
  P->>API: POST /api/orders with Idempotency-Key A
  API->>PF: charge with key A
  PF-->>API: charged
  API--xP: the connection drops before the answer arrives
  P->>P: failed, network error, retryable
  K->>P: taps Try again
  P->>P: reuse key A, attempt 2
  P->>API: POST /api/orders with key A again
  API->>PF: charge with key A
  PF-->>API: the earlier result, no second charge
  API-->>P: orderId
  P->>P: succeeded
```

**`src/features/checkout/checkout-machine.ts`**

```ts
import { assertNever } from "../../lib/assert-never";

export type CheckoutErrorCode = "card_declined" | "sold_out" | "network" | "server";
export type CheckoutError = Readonly<{ code: CheckoutErrorCode; message: string; retryable: boolean }>;

export type CheckoutState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "submitting"; idempotencyKey: string; attempt: number }>
  | Readonly<{ status: "succeeded"; orderId: string }>
  | Readonly<{ status: "failed"; idempotencyKey: string; attempt: number; error: CheckoutError }>;

export type CheckoutAction =
  | { type: "submit"; idempotencyKey: string }
  | { type: "paymentSucceeded"; orderId: string }
  | { type: "paymentFailed"; error: CheckoutError }
  | { type: "dismissError" };

export const initialCheckoutState: CheckoutState = { status: "idle" };

export function checkoutReducer(state: CheckoutState, action: CheckoutAction): CheckoutState {
  switch (state.status) {
    case "idle":
      return action.type === "submit"
        ? { status: "submitting", idempotencyKey: action.idempotencyKey, attempt: 1 }
        : state;

    case "submitting":
      switch (action.type) {
        case "paymentSucceeded":
          return { status: "succeeded", orderId: action.orderId };
        case "paymentFailed":
          return { ...state, status: "failed", error: action.error };
        default:
          return state; // a second "submit" while submitting is ignored
      }

    case "failed":
      if (action.type === "submit" && state.error.retryable) {
        return { status: "submitting", idempotencyKey: state.idempotencyKey, attempt: state.attempt + 1 };
      }
      if (action.type === "dismissError") return { status: "idle" }; // next attempt gets a new key
      return state;

    case "succeeded":
      return state; // terminal: nothing moves a paid order backwards

    default:
      return assertNever(state);
  }
}

/** The idempotency key for the next Pay press, or null if Pay isn't allowed now. */
export function idempotencyKeyForPay(state: CheckoutState, createKey: () => string): string | null {
  switch (state.status) {
    case "idle":
      return createKey();
    case "failed":
      return state.error.retryable ? state.idempotencyKey : null;
    case "submitting":
    case "succeeded":
      return null;
    default:
      return assertNever(state);
  }
}
```

The API client returns a **result union** (one of several typed results) instead of throwing errors. So every result has a type.

**`src/api/orders.ts`**

```ts
import type { CheckoutError, CheckoutErrorCode } from "../features/checkout/checkout-machine";

export type PlaceOrderResult = { ok: true; orderId: string } | { ok: false; error: CheckoutError };

const messages: Record<CheckoutErrorCode, string> = {
  card_declined: "Your card was declined. Try another card.",
  sold_out: "Sorry, part of your order just sold out.",
  network: "Connection lost. Check your network and try again.",
  server: "Something went wrong. You won't be charged twice; try again.",
};

const failure = (code: CheckoutErrorCode): PlaceOrderResult => ({
  ok: false,
  error: { code, message: messages[code], retryable: code === "network" || code === "server" },
});

export async function placeOrder(
  lines: readonly { productId: string; qty: number }[],
  idempotencyKey: string,
): Promise<PlaceOrderResult> {
  try {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ lines }),
    });
    if (res.status === 402) return failure("card_declined");
    if (res.status === 409) return failure("sold_out");
    if (!res.ok) return failure("server");
    const body = (await res.json()) as { orderId?: unknown };
    return typeof body.orderId === "string" ? { ok: true, orderId: body.orderId } : failure("server");
  } catch {
    return failure("network");
  }
}
```

The component draws **from the status** with an exhaustive `switch`. The handler:

1. reads the current snapshot to choose a key,
2. dispatches,
3. waits for the result,
4. dispatches the result.

A ref (a box that React does not watch; [Chapter 4](#react-refs)) protects against a double tap that arrives before React renders again. The idempotency key is the real protection.

**`src/features/checkout/CheckoutPanel.tsx`**

```tsx
import { useId, useReducer, useRef } from "react";
import { placeOrder } from "../../api/orders";
import { assertNever } from "../../lib/assert-never";
import type { Cart } from "../cart/cart-model";
import { formatPaise, getCartTotals } from "../cart/cart-totals";
import { checkoutReducer, idempotencyKeyForPay, initialCheckoutState } from "./checkout-machine";

type CheckoutPanelProps = {
  cart: Cart;
  onOrderPlaced: (orderId: string) => void;
};

export function CheckoutPanel({ cart, onOrderPlaced }: CheckoutPanelProps) {
  const [state, dispatch] = useReducer(checkoutReducer, initialCheckoutState);
  const inFlight = useRef(false);
  const headingId = useId();
  const { totalPaise } = getCartTotals(cart);

  async function handlePay() {
    const key = idempotencyKeyForPay(state, () => crypto.randomUUID());
    if (key === null || inFlight.current) return;

    inFlight.current = true;
    dispatch({ type: "submit", idempotencyKey: key });
    try {
      const lines = cart.lines.map((l) => ({ productId: l.productId, qty: l.qty }));
      const result = await placeOrder(lines, key);
      if (result.ok) {
        dispatch({ type: "paymentSucceeded", orderId: result.orderId });
        onOrderPlaced(result.orderId);
      } else {
        dispatch({ type: "paymentFailed", error: result.error });
      }
    } finally {
      inFlight.current = false;
    }
  }

  function renderBody() {
    switch (state.status) {
      case "idle":
        return (
          <button type="button" onClick={() => void handlePay()}>
            Pay {formatPaise(totalPaise)}
          </button>
        );
      case "submitting":
        return (
          <button type="button" disabled aria-busy="true">
            {state.attempt > 1 ? "Retrying payment…" : "Processing payment…"}
          </button>
        );
      case "succeeded":
        return <p role="status">Order {state.orderId} confirmed. Your hoodie is on its way!</p>;
      case "failed":
        return (
          <div role="alert">
            <p>{state.error.message}</p>
            {state.error.retryable ? (
              <button type="button" onClick={() => void handlePay()}>Try again</button>
            ) : (
              <button type="button" onClick={() => dispatch({ type: "dismissError" })}>Use another card</button>
            )}
          </div>
        );
      default:
        return assertNever(state);
    }
  }

  return (
    <section aria-labelledby={headingId} className="checkout">
      <h2 id={headingId}>Checkout</h2>
      {renderBody()}
    </section>
  );
}
```

Last, **a changed cart is a new checkout**. The panel's key is made from the cart contents. So when the order changes, the state machine resets, and so does the idempotency key:

**`src/features/checkout/CheckoutPage.tsx`**

```tsx
import { cartFingerprint, type Cart } from "../cart/cart-model";
import { CheckoutPanel } from "./CheckoutPanel";

type CheckoutPageProps = { cart: Cart; onOrderPlaced: (orderId: string) => void };

export function CheckoutPage({ cart, onOrderPlaced }: CheckoutPageProps) {
  return <CheckoutPanel key={cartFingerprint(cart)} cart={cart} onOrderPlaced={onOrderPlaced} />;
}
```

**Special cases:**

- **A success that empties the cart** changes the key and creates the panel again in `idle`. This removes "Order confirmed". So go to a confirmation page first.
- **A cart that changes during payment** (a live update removes a sold-out line) creates the panel again while the request is still running. The next Pay press gets a new key. Block cart edits while `submitting`, and let the server refuse a second order for the same cart.

### Production guardrails

Look at the box about payment twice. On that Friday, 11 orders were paid while the screen said "Payment failed".

- [ ] Every update that depends on the last value uses an **updater** (`setX(prev => …)`).
- [ ] State types are `Readonly` with `readonly` arrays, so `push`, `sort` and direct assignment do not compile.
- [ ] Update logic lives in **pure functions** that return the **same object** when nothing changed. Test them with Vitest ([Chapter 14](#react-testing)). A pure reducer needs no DOM and no fake objects (mocks).
- [ ] No state that you can **calculate**, and no effect whose only job is to set state from other state or props.
- [ ] Async life cycles are **discriminated unions** with an exhaustive `switch` and `assertNever`.
- [ ] Reducers, updaters and initialisers are **pure**. Keys, times and random values arrive through actions.
- [ ] Payment: the button is off while submitting, the reducer ignores repeat submits, and the server enforces an **idempotency key** that retries use again.
- [ ] Store money in **minor units** (paise) and format it with `Intl.NumberFormat`.
- [ ] **Reset components that belong to one item** (Drop panel, chat input, checkout) with `key`, not with reset effects.
- [ ] Turn Strict Mode on in development, so that impure reducers and updaters show as double-call bugs before production.

## War stories

All three pass a quick test on a laptop. In each one, the screen shows something that was true a moment ago.

> **Production war story: the ghost cart, part two.** In month 4, the team wrapped `CartBadge` in `memo`. A week later, the number froze again on one path. A new "quick add" button in the feed did `line.qty += 1`, then `setCart({ ...cart })`. The **cart** was a new object, so the header rendered again. But `lines` and the line itself were the same references, so the memoised badge skipped rendering. After the team added `adjustQty` and the `readonly` types, the compiler refused to build that change. Lesson: a **shallow** copy at the top does not make a **deep** change visible.

> **Production war story: double submits (a pattern seen across the industry).** This is a classic checkout problem. The Pay button stays usable while a request is running. The retry path creates a **new** payment attempt instead of using the old one. Users on slow networks tap twice, and some pay twice.
>
> The fix has several layers. A state machine ignores repeat submits. The button is turned off. The server enforces an idempotency key ([Retries and rate limits](#sd-resilience)). The UI protection makes the experience better. The server key is the real promise.

> **Production war story: the profile that remembered the wrong person (a common pattern).** An "edit profile" form starts with `useState(props.user.name)`. An admin moves from one user to the next. The props change, but the component stays on screen, so the form shows the name of the **last** user. Someone clicks Save, and user B now has user A's name. The fix is `key={user.id}`.

## Interview corner

These questions are common in interviews. Say your answer aloud first, then compare.

**Q: Why does calling `setCount(count + 1)` three times in one handler add only one?**
`count` is a snapshot and stays the same during that render. So all three calls ask to "replace with the same value". Use an updater, `setCount(c => c + 1)`, so each waiting update gets the result of the one before. More in [Tier 1](#react-interview-tier1).

**Q: You `push` into an array in state and call `setItems(items)`. Nothing re-renders. Why?**
React compares with `Object.is`. It is the same reference, so React skips the render. Changing in place also breaks memoisation and what React Compiler expects. Write `setItems(prev => [...prev, item])`. Follow-up questions on batching and skipped renders are in [Tier 2](#react-interview-tier2).

**Q: When would you choose `useReducer` over `useState`?**
When several values change together under rules. Also when flags have produced impossible mixes, or when you want to test state changes. Describe state and actions as discriminated unions with an exhaustive `never` check.

**Q: Live coding: a `setInterval` countdown freezes at 59. Debug it.**
The callback kept the value from the first render. Use `setSeconds(s => s - 1)` and clear the interval when the component is removed. Even better, calculate the time left from a fixed end time, so that background tabs, which the browser slows down, stay correct. More exercises are in [the practical round](#react-interview-practical).

## Check your understanding

1. `qty` is 1. A handler calls `setQty(5)`, then `console.log(qty)`. What is printed?

<details><summary>Answer</summary>

`1`: the handler reads the snapshot of its own render. The screen shows 5 after the next render.

</details>

2. Starting from 0, a handler runs `setN((n) => n + 2)`, `setN(10)`, `setN((n) => n * 2)`. What is the result?

<details><summary>Answer</summary>

**20**: 0 → 2, then "replace with 10", then 10 × 2.

</details>

3. What happens if you `comments.sort(byTime)` the array in state, then `setComments(comments)`?

<details><summary>Answer</summary>

It is the same reference, so React skips the render. The new order appears later, when something else causes a render. Use `setComments((c) => c.toSorted(byTime))`.

</details>

4. Rohan puts `key={Math.random()}` on the chat input box "to be safe". What does Raju see?

<details><summary>Answer</summary>

The box is created again every time its parent renders, so his half-typed reply disappears with every new comment. Use the conversation ID as the key.

</details>

5. PulseBoard's filter panel has three separate on/off switches. `useState` or `useReducer`?

<details><summary>Answer</summary>

`useState`: no rules connect them, and no mix is impossible. A reducer is worth it when values change together under rules.

</details>

6. An edit form uses `useState(props.price)`, and the parent later passes a new price. What does the form show?

<details><summary>Answer</summary>

The old price, because React reads the argument only when the component is first created. Use the prop directly. Or call it `initialPrice` and reset the form with a `key` that changes when the server's version changes.

</details>

## Key takeaways

1. **State is a snapshot.** Every render, and every handler in it, sees fixed values.
2. **React batches** all updates from one event, including promises and timers since React 18.
3. **Updater functions** build on the queue, not on the snapshot.
4. **Never change state in place.** Replace it: spread, `map`, `filter`, `toSorted` or Immer.
5. **Do not store what you can calculate.**
6. **Keep state close, move it up only as far as needed, and keep one source of truth.**
7. **`key` resets state on purpose.**
8. **Booleans describe flags; unions describe situations.** Build life cycles with `useReducer` and an exhaustive `never` check.
9. **Reducers are pure and easy to test.** Side effects stay in handlers.

## Next steps

- [Chapter 4 · Escaping React: refs and imperative interop](#react-refs)
- [Chapter 7 · Prop drilling, Context and client state](#react-context-state)

## Sources

- react.dev, Learn: [State: A Component's Memory](https://react.dev/learn/state-a-components-memory), [Render and Commit](https://react.dev/learn/render-and-commit), [State as a Snapshot](https://react.dev/learn/state-as-a-snapshot), [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates)
- react.dev, Learn: [Updating Objects in State](https://react.dev/learn/updating-objects-in-state), [Updating Arrays in State](https://react.dev/learn/updating-arrays-in-state), [Choosing the State Structure](https://react.dev/learn/choosing-the-state-structure)
- react.dev, Learn: [Sharing State Between Components](https://react.dev/learn/sharing-state-between-components), [Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state), [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect)
- react.dev, Learn: [Extracting State Logic into a Reducer](https://react.dev/learn/extracting-state-logic-into-a-reducer), [Scaling Up with Reducer and Context](https://react.dev/learn/scaling-up-with-reducer-and-context)
- react.dev, Reference: [useState](https://react.dev/reference/react/useState) (updaters, lazy initial state, storing information from previous renders), [useReducer](https://react.dev/reference/react/useReducer), [flushSync](https://react.dev/reference/react-dom/flushSync), [Rules of React](https://react.dev/reference/rules)
- React blog: [React v18.0](https://react.dev/blog/2022/03/29/react-v18) (automatic batching)
- Immer: [immerjs.github.io/immer](https://immerjs.github.io/immer/) and [use-immer](https://github.com/immerjs/use-immer)
- MDN: [Object.is](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/is), [structuredClone](https://developer.mozilla.org/en-US/docs/Web/API/Window/structuredClone), [Array.prototype.toSorted](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/toSorted)
- TypeScript Handbook: [Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) (discriminated unions and exhaustiveness checking)
- Vitest: [vitest.dev](https://vitest.dev/); XState: [stately.ai/docs](https://stately.ai/docs)
- Angular: [Signals](https://angular.dev/guide/signals); Vue: [Reactivity Fundamentals](https://vuejs.org/guide/essentials/reactivity-fundamentals.html); Svelte: [$state](https://svelte.dev/docs/svelte/$state)
