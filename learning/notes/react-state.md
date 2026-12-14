---
title: Chapter 3 · State as a snapshot: useState and useReducer
track: React
date: 2026-12-01
summary: Why tapping "+" three times added one hoodie, why push never reached the screen, and how nine booleans became one state machine — snapshots, batching, the update queue, immutability and Immer, where state lives, derived state, resetting with key, and useReducer with discriminated unions.
---

## In short

A React component doesn't own variables that change over time. Every render gets a frozen **snapshot** of state, and `setState` asks React for a *new* render with a *new* snapshot. Once that clicks, three classic bugs disappear: **lost updates** (use updater functions), **invisible mutations** (create new objects and arrays) and **impossible UI states** (`useReducer` with discriminated unions). Plus: where state lives, what should never be state, and how to reset it on purpose.

## The crisis

**Month 3. A Friday evening. About 10,000 users.**

Tonight is PulseStream's biggest Drop so far: Anushka Rathore's "Monsoon Hoodie", 500 pieces, at 20:00 sharp. **Mihir Agarwal**, three weeks into his first React job, built the stepper, cart and checkout in one sprint. It all worked on his laptop.

**20:00:00.** The Drop opens. 3,800 viewers land on the page in the first minute, a record.

**20:00:41.** Kunal, in Pune, wants four hoodies: one for himself, three for his cousins. He taps "+" three times, fast. The counter goes from 1 to... **2**.

**20:02.** "The plus button is broken" tickets start arriving. By 20:20 there are **64**.

**20:04.** Viewers tap "Add to cart" and see the green "Added!" toast, but the cart badge stays at **0**. So they tap again. Then Kunal types a coupon code, and the badge suddenly jumps to **3**. Ghost items.

**20:07.** The scary one. One phone shows three things that can't all be true: a spinner, a red banner and a Pay button that still glows green. On checkout, some viewers see a spinner **and** a red "Payment failed" banner at once, and the Pay button stays enabled while the spinner turns. **214** viewers tap Pay twice. Sid (Siddharth Nair, backend engineer #1) sends an **idempotency key** with every PayFlex payment, a lesson from [the Drops checkout case study](#sd-case-flash-sale), so nobody is charged twice. But **11** orders end up paid at PayFlex while the screen says "Payment failed".

**20:31.** Tejas Iyengar, the senior React developer, joins the call.

> **Tejas:** "Mihir, can you share your screen? Let's start with the plus button."
>
> **Mihir:** "It's one line: `setQty(qty + 1)`. How can a line that simple be wrong?"
>
> **Tejas:** "It isn't wrong. It's answering a different question from the one you asked."

Mihir's three pieces of code:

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

Bug 3, checkout, had nine `useState` booleans (`isLoading`, `isSubmitting`, `isSuccess`, `isError`, `isRetrying`, `hasPaymentError`, `isValidating`, `isPaymentSheetOpen`, `showConfirmation`). That's **512** combinations for about **four** real states. One forgotten `setIsError(false)` in the retry path showed viewers one of the other 508.

**Monday, 10:00. The post-mortem.**

> **Ira Deshpande (CTO):** "Three bugs in one sprint. Do we need more QA?"
>
> **You:** "We need one mental model. All three come from treating state like an ordinary variable. In React, state is a **snapshot**. You don't change it; you ask React for a new one."
>
> **Mihir:** "So I wrote three bugs that are really one bug."
>
> **Tejas:** "Three of the most common React bugs there are. I wrote all three in my first year."

> **Aha!** `qty` is not a box holding the latest count. It's a **constant** for one render. The handler that ran at 20:00:41 was created in a render where `qty` was 1, and it sees 1 forever.

## How it works in plain English

### 1. State is a snapshot: the photograph analogy

**In plain English:** inside one render, state never changes. `qty` is a constant React handed to that call of your function; to show something else, you ask React to call it again.

Think of each render as a **photograph**. When React renders your component, it calls your function, and everything inside that call is captured in the photo: the props, the state values, the JSX and **every event handler** you create.

A handler created during render #1 sees render #1's state forever, even if it runs 300 ms later. Calling `setQty` doesn't edit the photo. It asks React to take a **new** photo with a new value.

Where the analogy breaks: a photo is a copy, but objects inside a snapshot are **shared**. Mutate one and you scribble on every photo holding it: the ghost cart in section 6.

The smallest version of the bug, a "+3 bundle" button:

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

Substitute the snapshot value, exactly as React sees it: `setQty(1 + 1)` three times. Three requests for "2" are still "2".

Mihir's stepper is a sneakier version. Nothing set state **before** the `await`, so React had no reason to re-render between Kunal's taps, and all three taps ran handlers from the same photograph:

```mermaid
sequenceDiagram
  participant K as Kunal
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
  Note over R: final qty is 2, Kunal wanted 4
```

> **Try this yourself:** Paste `BundleButton` into a sandbox and click once: you get 2. Change the three calls to `setQty(q => q + 1)`: you get 4. Then add `await new Promise((r) => setTimeout(r, 500))` before a single `setQty(qty + 1)` and tap three times fast.

> **Watch out!** This is a **stale closure**. A closure is a function that remembers the variables around it when it was created, and every handler closes over one render's snapshot. [Chapter 5](#react-effects) meets the same bug inside effects and timers.

> **Boundary check:** the snapshot covers props, state and what you compute from them. Refs (`ref.current`), module variables and the DOM are live and shared across renders, which is why they're useful escape hatches and why changing them never triggers a render.

**Edge cases and exceptions:**

- **A long-lived callback** (a WebSocket `onmessage` set once) keeps its first render's snapshot forever. Use an updater, or `useEffectEvent` ([Chapter 5 · useEffectEvent](#react-effects/h-8-useeffectevent-separating-react-to-this-from-read-this)).
- **Strict Mode logs twice** in development, but both logs show the same snapshot. That's React checking purity, not the bug.

### 2. Where React actually keeps the value

**In plain English:** React, not your function, remembers state: one slot per hook call, for each place the component appears, handed back in the same order every render.

If `qty` is a `const` inside a function that runs and finishes, where does the real value live? **Outside your function**, on the component's place in the tree: the **Fiber** node from [Chapter 1](#react-how-it-works). Each hook call gets a memory slot, matched **by call order**:

```text
Your component function: runs, returns JSX, forgets it all
        |  calls hooks in the same order every render
        v
React's memory for DropPurchasePanel at this tree spot
  slot 1: qty   = 1      pending updates: []
  slot 2: size  = "M"    pending updates: []
```

Two consequences:

1. **Hooks must run in the same order every render**, never inside conditions or loops (the rules of hooks, [Chapter 6](#react-custom-hooks)).
2. **State belongs to a position in the tree**, not to the component's code. Render a component in two places and you get two memories; remove it and its memory is gone. Section 11 uses this to reset state on purpose.

**The everyday analogy:** a theatre cloakroom that returns items strictly by ticket number. Skip the coat one night (a hook inside an `if`) and you're handed your bag where the coat should be.

**A real-life worked example.** In review the week after the Drop, Mihir's new sold-out screen put `if (drop.stockLeft === 0) return <SoldOut />;` **above** `useState(size)`. Tejas asked what happens when stock hits zero mid-Drop: one hook fewer than last render, so React throws "Rendered fewer hooks than expected" and the panel crashes for everyone watching. The early return moved below the hooks, and the `react-hooks` ESLint rule now catches it.

> **Boundary check:** "position" means the **React** tree, not the DOM. A portal keeps its state while rendering elsewhere in the page, and `{isVip ? <Stepper /> : <Stepper />}` shares one memory across both branches unless the keys differ.


### 3. What `setState` does: trigger, render, commit

**In plain English:** a set call is a request, not an assignment. React lets your handler finish, calls your component again, works out what changed and only then touches the screen.

A set function changes nothing immediately. It **queues** an update and **schedules** a render:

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

React's docs call these **trigger, render, commit**. Rendering must be **pure**: no DOM writes, no network calls, no mutating existing objects. One fact matters here: **your handler finishes completely before the next render starts**, which is why `console.log(qty)` after a set call prints the old value.

**The everyday analogy:** a restaurant. The waiter takes the order (trigger), the kitchen cooks the table's food (render), and the runner sets every plate down at once (commit). Where the analogy breaks: React may cook a dish, bin it and cook it again (Strict Mode, an interrupted render), so the kitchen must do nothing that can't be repeated.

When Kunal taps "+" on the fixed stepper, the commit changes exactly two text nodes, the number and the total; the video and chat are untouched.

> **Boundary check:** render is not paint. A render that produces the same output commits nothing, and layout measurement belongs in `useLayoutEffect` ([Chapter 4](#react-refs)), never in the render body.

**Edge cases and exceptions:**

- **Setting state after unmount** is a silent no-op since React 18. The late response goes nowhere, but the request still ran; cancel it in an effect cleanup ([Chapter 5](#react-effects)).
- **Setting another component's state during render** fails with "Cannot update a component while rendering a different component". Move it to a handler or an effect.

### 4. Batching: the waiter takes the whole order

A good waiter doesn't run to the kitchen after each dish. They wait until the whole table has ordered. React does the same: it waits until your event handler has finished, then processes all queued updates in **one** render. That's **batching**.

```tsx
function handleAddToCart() {
  setCart(nextCart);      // queued
  setToast("Added!");     // queued
  setLastAdded(line.id);  // queued
} // one render, one commit
```

Since **React 18**, batching is **automatic everywhere** with `createRoot` (which React 19 requires): inside promises, after `await`, in `setTimeout` and in native event listeners. Before React 18, only updates inside React's own event handlers were batched, so an `await` caused one render per set call.

PulseStream's "Add to cart" handler sets three values:

| Where the three set calls run | React 17 (`ReactDOM.render`) | React 18+ (`createRoot`) |
|---|---|---|
| Directly in `onClick` | 1 render | 1 render |
| After an `await` or in `setTimeout` | 3 renders, two half-updated | 1 render |

Two details:

- React **doesn't batch across separate intentional events**: each click is handled on its own. That's why quick taps on a plain `setQty(qty + 1)` button usually work; Mihir's `await` put three taps inside one snapshot.
- To update the DOM **before** the next line runs, `flushSync` from `react-dom` forces a synchronous render: an escape hatch with a cost ([Chapter 4](#react-refs)).

> **Boundary check:** batching decides **how many renders** you get, not **what values you see**: the handler still reads the old snapshot. Upgrading a legacy root changes render counts, so tests asserting "rendered three times" break, and code that read the DOM between two set calls now sees the old DOM.

### 5. The update queue and updater functions

**The everyday analogy:** slips handed to a bank clerk. Three "set my balance to ₹500" slips leave ₹500; three "add ₹100" slips stack up. The clerk works through them at the next render, so you can't read the result inside your handler.

You can pass a set function a **value** or a **function**:

```tsx
setQty(qty + 1);       // "replace with this value"
setQty((q) => q + 1);  // "compute the next value from the previous one"
```

The function form is an **updater function**. React queues both kinds, and during the next render it walks the queue in order, feeding each step's result into the next.

**Trace 1: three replacements, starting at `qty = 1`.**

| Queued update | Input to this step | Result |
|---|---|---|
| replace with `1 + 1` | 1 | 2 |
| replace with `1 + 1` | 2 | 2 |
| replace with `1 + 1` | 2 | 2 |

Final value: **2**. Each "replace" ignores what came before it.

**Trace 2: three updaters, starting at `qty = 1`.**

| Queued update | `q` passed in | Returns |
|---|---|---|
| `q => q + 1` | 1 | 2 |
| `q => q + 1` | 2 | 3 |
| `q => q + 1` | 3 | 4 |

Final value: **4**. Each updater receives the previous step's result, not the snapshot.

The two mix. react.dev's classic example, starting at 0: `setNumber(number + 5)`, then `setNumber(n => n + 1)`, then `setNumber(42)`, gives 5, then 6, then **42**.

Rules for updaters:

- **Use one whenever the next value depends on the previous one**: rapid events, async code, intervals, callbacks passed to children. Using one everywhere is harmless.
- **Keep it pure.** Strict Mode calls updaters **twice** in development to catch impurities (never in production).
- **Name the argument after the state**: `q`, `c` for cart, or `prev`.

Applied to Mihir's stepper, the one-word fix is `setQty((q) => q + 1)`. The *real* fix also removes the per-tap API call, as the production code shows.

> **Boundary check:** an updater sees the latest queued value of **its own** state only. `setTotal((t) => t + qty)` still reads `qty` from the snapshot, and an updater that mutates and returns the same object (`c.lines.push(line); return c;`) is the ghost cart again. Values that move together belong in a reducer (section 13).

> **Mini-challenge:** `qty` is 1. A handler runs `setQty(q => q + 1)` and then `setQty(qty + 1)`. What's on screen after the render?

<details><summary>Answer</summary>

**2.** The updater turns 1 into 2. Then "replace with `qty + 1`" uses the snapshot (`1 + 1`) and replaces the 2 with 2. A plain value ignores everything queued before it.

</details>

> **Mini-challenge:** The Drop countdown uses `setInterval(() => setSeconds(seconds - 1), 1000)` inside an effect that runs once. It shows 59 and stays there. Why, and what's the smallest fix?

<details><summary>Answer</summary>

The interval callback was created in the first render, where `seconds` was 60, so it calls `setSeconds(60 - 1)` every second forever. Use an updater: `setSeconds(s => s - 1)`. [Chapter 5](#react-effects) covers timers and effects in depth.

</details>

### 6. Same object, no render: the `Object.is` bail-out

**The everyday analogy:** a library returns desk scans the barcode, not the pages. Return the book with three pages torn out and nobody notices until the next reader opens it. That's the ghost cart: the damage surfaces later, for someone else.

Now Mihir's cart. When you call a set function, React compares the new value with the current one using **`Object.is`** (almost the same as `===`). If they're the same, React can skip re-rendering the component and its children. For objects and arrays, "the same" means **the same reference**, not "the same contents".

```tsx
cart.lines.push(line); // mutates the array React already holds
setCart(cart);         // Object.is(cart, cart) is true → "nothing changed"
```

React skipped the render, so the badge stayed at 0. But the array really *had* changed, because Mihir mutated it in place. The next time anything else re-rendered the header (Kunal typing a coupon code), it read the mutated array and showed 3. Ghost items aren't ghosts; they're **mutations surfacing late**.

The ghost items, in time order:

```mermaid
sequenceDiagram
  participant K as Kunal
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

Mutation breaks more than one render:

- `memo`, `useMemo` and `useCallback` compare references, so a mutated object looks unchanged ([Chapter 11](#react-performance)).
- **React Compiler 1.0** assumes props and state are immutable, one of the Rules of React.
- React may render a component, pause and render again; a mutating first render changes the world for the second.

> **Aha!** Treat everything in state as **read-only**. You never change state; you **replace** it. A new reference is how you tell React "this changed".

> **Boundary check:** the bail-out is an optimisation, not a promise; React may still call your component once before skipping its children. And a new object with identical contents always re-renders.

**Edge cases and exceptions:**

- **`Object.is` isn't quite `===`:** `NaN` equals `NaN`, but `0` and `-0` differ, so a discount rounding to `-0` re-renders for nothing. Normalise numbers first.
- **Dates, Maps and Sets mutate in place** (`d.setDate`, `m.set`). Copy first: `new Date(d)`, `new Map(m)`.

### 7. Immutable updates for objects and arrays

**The everyday analogy:** a family tree on paper. To add a cousin, you redraw only the branch from the grandparents down and tape it over the old one; every other branch is the same paper.

"Immutable" sounds heavy. In practice it's a handful of JavaScript patterns.

**Objects: spread and override.** Copy every level you touch:

```tsx
setDrop((d) => ({
  ...d,
  pricing: {
    ...d.pricing,
    tiers: d.pricing.tiers.map((t) => (t.id === tierId ? { ...t, pricePaise: newPrice } : t)),
  },
}));
```

Untouched branches keep their references (**structural sharing**), so memoised children can skip work.

**A real-life worked example.** Kunal bumps line 2 of a three-line cart. React gets a new cart, a new `lines` array and a new line 2; lines 1 and 3 are the same objects, so their memoised rows skip rendering and only row 2 and the totals redraw.

**Arrays: prefer methods that return a new array.**

| Goal | Avoid (mutates) | Prefer (new array) |
|---|---|---|
| Add | `push`, `unshift` | `[...arr, item]`, `[item, ...arr]` |
| Remove | `pop`, `shift`, `splice` | `filter`, `slice`, `toSpliced` |
| Replace one item | `arr[i] = x` | `map`, `with(i, x)` |
| Sort or reverse | `sort`, `reverse` | `toSorted`, `toReversed` |

`toSorted`, `toReversed`, `toSpliced` and `with` are ES2023 non-mutating methods, available in modern browsers (check MDN for older targets).

**The shallow-copy trap.** `const lines = [...cart.lines]; lines[0].qty += 1;` creates a new array but mutates the **same** line object. Copy the item you change too.

> **Watch out!** "Just `structuredClone` the whole state and mutate the copy" is a poor default. It gives **every** nested object a new reference (so every memoised child re-renders), its cost grows with the whole state, and it throws on functions and DOM nodes. Fine for a one-off deep copy such as an undo snapshot; not a way to update state.

**Immer: write mutations, get immutable updates.** For deeply nested updates, [Immer](https://immerjs.github.io/immer/) lets you "mutate" a **draft** (a JavaScript Proxy that records changes) and produces a new, structurally shared object. The `use-immer` package wraps it in a hook:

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

There's also `produce` for reducers and `useImmerReducer`. In a recipe, either mutate the draft **or** return a new value, not both. Immer freezes its output by default, so later mutation fails loudly (check its docs for your version).

> **Boundary check:** each change copies every array on its path, O(n) in its length. Fine for a cart; wasteful for a 50,000-row table updated ten times a second, where normalised IDs in a store fit better ([Chapter 7](#react-context-state)).

**Edge cases and exceptions:**

- **Spreading a class instance** copies its fields but drops its methods. Keep state as plain data.
- **`Object.freeze` is shallow:** freezing the cart doesn't freeze its lines. The `readonly` types in the production code catch deep mutation at compile time.

### 8. Lazy initial state

**The everyday analogy:** unpacking on moving day. You do it once; `useState(loadCartFromStorage())` unpacks every box every morning and throws the contents away.

The argument to `useState` is only used on the **first** render, but JavaScript still **evaluates** it every render:

```tsx
const [cart, setCart] = useState(loadCartFromStorage());  // parses storage on EVERY render
const [cart, setCart] = useState(loadCartFromStorage);    // React calls it once, on mount
const [cart, setCart] = useState(() => loadCart("web"));  // same, with arguments
```

Passing a function makes it an **initializer**. Keep it pure; Strict Mode calls it twice in development. One gotcha: to **store** a function in state, wrap it (`useState(() => myFormatter)`), because React treats a bare function as an initializer or updater.

> **Boundary check:** "once" means once **per mount**. A remount by a new `key` (section 11) runs the initializer again. With server rendering, `sessionStorage` doesn't exist, so `loadCart` returns an empty cart on the server and a full one in the browser: a hydration mismatch. After the move to Next.js ([Chapter 12](#react-server-components)), the cart is read after hydration.

### 9. Where state lives: colocate, lift, one source of truth

**The everyday analogy:** a shared flat's shopping list. If every flatmate keeps their own, the milk gets bought three times. One list on the kitchen whiteboard fixes it; pin it in the building's lobby and every neighbour walks past it for nothing, which is state lifted too high.

**Colocate.** Keep state as close as possible to where it's used. The coupon field's text belongs in the coupon component, not in `App`. Local state is easier to reason about and re-renders less of the tree.

**Lift when you must share.** When siblings need the same value, move it to their **closest common parent** and pass the value and a setter down. On the Drop page, the stepper changes `qty` and the price line shows `qty × price`:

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

**One source of truth.** Each piece of data has exactly **one** owner; everyone else gets it as props. A stepper that keeps its own copy of `qty` *and* reports changes upward has two sources of truth, and they will drift. That's the line between **controlled** components (value from the parent) and **uncontrolled** ones (own state, perhaps seeded by `defaultValue`); [Chapter 10](#react-forms) goes further.

> **Watch out!** When the "closest common parent" is ten levels up, you're **prop drilling**. Composition, Context and external stores fix that in [Chapter 7](#react-context-state).

> **Boundary check:** when a parent's state changes, its children re-render by default. Lift `qty` to `DropPurchasePanel` and only the panel redraws; lift it to `App` and every tap re-renders the video and chat unless they're memoised ([Chapter 11](#react-performance)).

**Edge cases and exceptions:**

- **A `value` with no `onChange`** makes an input read-only, and React warns. Pass both, or use `defaultValue`.
- **Starting with `value={undefined}`** and later passing a string flips an input from uncontrolled to controlled, with a warning. Initialise text state with `""`.

### 10. Derived state: compute it, don't store it

**The everyday analogy:** your bank balance is the sum of your transactions. A bank that also wrote it on a sticky note would one day show two numbers.

The most common state bug after mutation is **duplication**: storing something you could calculate.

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

The effect version renders **twice** per change: first with the new cart and the **old** count (a visible flash of wrong data), then again after the effect. The derived version can't be wrong.

React's docs give five principles for structuring state:

| Principle | PulseStream example |
|---|---|
| Group related state that changes together | A draggable sticker's `{ x, y }`, not two states |
| Avoid contradictions | One `status`, not `isSubmitting` plus `isSuccess` |
| Avoid redundant state | Compute `itemCount`, `subtotal`, `isEmpty` |
| Avoid duplication | Store `selectedLineId`, not a copy of the line |
| Avoid deep nesting | Comments by ID, not nested five levels deep |

Two more traps. **Mirroring props**: `useState(props.price)` reads the prop **once**; later changes never arrive. Name it `initialPrice` if that's what you mean; otherwise use the prop. **Slow derivations** (sorting 50,000 rows) get `useMemo` or React Compiler ([Chapter 11](#react-performance)), not state.

> **Boundary check:** derive only what is a pure function of **current** inputs. A value with **history**, such as the highest viewer count seen this session, can't be recomputed from today's props, so it legitimately needs state or a ref.

### 11. Resetting state with `key`

**The everyday analogy:** a hotel room between guests. The new guest doesn't inherit the last one's half-read newspaper. A new key is a new guest; the same key is the same guest back from breakfast.

React keeps a component's state while the **same type** renders at the **same position** with the **same key**. That causes a real bug: Kunal picks size L and quantity 3 on Anushka's Drop, then taps a recommended Drop from another creator. The props change, but it's the same `DropPurchasePanel` at the same position, so **size L and quantity 3 carry over** to a product that might not come in L.

The fix is one attribute:

```tsx
<DropPurchasePanel key={drop.id} drop={drop} />
```

A different `key` means "a **different** instance". React discards the old state, DOM and effects (running their cleanups) and mounts a fresh one. Use it for per-entity forms, chat composers keyed by conversation, and a checkout keyed by the cart's contents.

The cost: a keyed reset remounts the **whole subtree**: right for "a different thing", too much for "clear one field" (do that in the event handler).

> **Boundary check:** a reset loses focus, scroll position and uncontrolled input text, and effects run again (often refetching). It doesn't cancel work the old instance started: its request still lands, and only its `setState` is dropped.

**Edge cases and exceptions:**

- **A key that changes every render** (`key={Math.random()}`) remounts every time, and Kunal's half-typed reply loses focus mid-word. The key should change exactly when the "thing" does.
- **Keys only need to be unique among siblings** ([Chapter 1 · Keys](#react-how-it-works/h-8-keys-identity-not-position)).

### 12. Adjusting state when a prop changes

Sometimes you need to react to a prop **changing**. The Drop page shows "Selling fast!" when the live `stockLeft` prop goes **down**, which means comparing with the previous value. The tempting version uses an effect, which first paints a stale trend and then re-renders. The documented pattern stores the previous value **in state** and adjusts **during render**:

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

When you set state **during render**, React discards the JSX you were about to return and immediately renders the component again, **before** rendering children or touching the DOM. Nobody sees the stale frame.

**A real-life worked example**, as live stock updates arrive:

| `stockLeft` arrives | `prevStock` before | Render sets | Shown |
|---|---|---|---|
| 120 (mount) | 120 | nothing | 120 left |
| 117 | 120 | prev 117, selling-fast | 117 left · Selling fast! |
| 117 (unrelated re-render) | 117 | nothing | 117 left · Selling fast! |
| 119 (a cancellation) | 117 | prev 119, steady | 119 left |

Rules:

- **Guard it with a condition**, or React stops the loop with "Too many re-renders".
- **Only set the rendering component's own state**; setting another component's state during render is an error.
- **It's a last resort**, after deriving and resetting with `key`.

> **Boundary check:** compare primitives. `if (drop !== prevDrop)` loops forever when the parent builds a new `drop` object each render. And if the change must start a fetch or an analytics call, that's an event or an effect, not an adjustment.

### 13. `useReducer`: one function owns every transition

**In plain English:** buttons stop deciding which variables to flip; they announce what happened, and one pure function decides the next state.

**The everyday analogy:** air traffic control. Pilots report "on final approach"; the tower, which sees every plane, decides who lands. Where the analogy breaks: a reducer can't radio back. It only returns a state, so side effects stay in the handler.

The real problem with nine booleans isn't the number of variables. It's that **every event handler decides by itself** which booleans to flip. Forget one flip in one branch and you get an impossible state.

`useReducer` moves every "what happens next" decision into **one pure function**:

```tsx
const [state, dispatch] = useReducer(checkoutReducer, initialCheckoutState);

// handlers stop setting state; they describe what HAPPENED
dispatch({ type: "submit", idempotencyKey });
dispatch({ type: "paymentFailed", error });
```

- A **reducer** is a pure function `(state, action) => nextState`. The name comes from `Array.prototype.reduce`: replaying a list of actions through it "reduces" them to one state.
- An **action** is a plain object describing **what happened** ("payment failed"), not what to set ("set isError to true").
- **`dispatch`** queues an action. Dispatches are batched, and the reducer runs during the next render.

Reducers follow the updater rules. They're **pure** (no fetches, no `crypto.randomUUID()`, no `Date.now()`; impure values arrive in the action, and Strict Mode double-calls reducers in development). They return the **same** object for "nothing changed". And `dispatch` keeps the **same identity** for the component's life, so it's safe to pass down and leave out of dependency arrays.

Model actions as a **discriminated union**: object types that share one literal field (`type`). TypeScript then narrows each `case`:

```ts
type CheckoutAction =
  | { type: "submit"; idempotencyKey: string }
  | { type: "paymentSucceeded"; orderId: string }
  | { type: "paymentFailed"; error: CheckoutError }
  | { type: "dismissError" };
```

Inside `case "paymentSucceeded":`, TypeScript knows `action.orderId` exists; anywhere else, using it is a compile error.

> **Boundary check:** a reducer centralises **transitions**. It doesn't share state (Context or a store, [Chapter 7](#react-context-state)), cache server data ([Chapter 8](#react-server-state)) or survive an unmount.

**Edge cases and exceptions:**

- **`return { ...state }` for "nothing happened"** defeats the bail-out and re-renders every reader. Return `state` itself.
- **A reducer that throws** takes the tree down to the nearest error boundary. Treat unexpected actions as no-ops.

### 14. From nine booleans to a state machine

**In plain English:** list the few situations the screen can really be in, give each its own shape, and let the compiler refuse the rest.

**The everyday analogy:** a traffic light has three states and fixed transitions. Nobody builds it from `isRed`, `isAmber` and `isGreen` switches, because "red and green at once" would be one typo away. Mihir's checkout was a traffic light made of nine switches.

The same trick works for **state**. Describe the four situations checkout can be in, each carrying only the data that makes sense for it:

```ts
type CheckoutState =
  | { status: "idle" }
  | { status: "submitting"; idempotencyKey: string; attempt: number }
  | { status: "succeeded"; orderId: string }
  | { status: "failed"; idempotencyKey: string; attempt: number; error: CheckoutError };
```

An error without a failure is now **unrepresentable**: `error` only exists on `failed`. A spinner plus an error banner can't happen, because `status` holds one value at a time. This is a **finite state machine**: a fixed set of states and a fixed set of allowed **transitions**.

```mermaid
flowchart LR
  I["idle"] -->|"submit"| S["submitting"]
  S -->|"paymentSucceeded"| D["succeeded"]
  S -->|"paymentFailed"| F["failed"]
  F -->|"submit, if retryable"| S
  F -->|"dismissError"| I
  S -.->|"submit again is ignored"| S
```

Each arrow is a `case` in the reducer; anything without an arrow returns the current state unchanged. The dashed arrow is the double-tap fix: a second "submit" while submitting **does nothing**.

Make the compiler prove you handled every state with an **exhaustive `switch`** and `never`, the type with no values. `assertNever(value: never)` is a one-line helper that throws (it's in the production code):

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

After four cases, TypeScript has narrowed `state` to `never`. Add a fifth status, `"awaitingOtp"`, forget to handle it, and the build fails before Kunal ever sees the bug.

> **Aha!** Booleans describe **flags**; unions describe **situations**. When you write `isX && !isY && !isZ`, a situation is hiding in your flags.

**A real-life worked example**, Kunal's double tap fed straight into the reducer:

| State before | Action | State after |
|---|---|---|
| `idle` | `submit`, key A | `submitting`, key A, attempt 1 |
| `submitting` | `submit`, key B (second tap) | unchanged: no arrow |
| `submitting` | `paymentFailed`, network | `failed`, key A, retryable |
| `failed` | `submit` (Try again) | `submitting`, **key A**, attempt 2 |

> **Boundary check:** the machine keeps the **screen** consistent, not the **world**. A payment can still succeed after the UI says "failed", as 11 did at 20:07; only the server's idempotency key and a status check close that gap.

**Edge cases and exceptions:**

- **Overlapping attempts:** if two requests can ever be in flight, carry the key in the result actions and ignore results for an older attempt.
- **A reload mid-payment:** restoring `submitting` from storage is a lie, because nothing is in flight. Map it to a "checking your payment" state that asks the server.

> **Mini-challenge:** Aarav, PulseBoard's product manager, later wants a "We're confirming your payment" screen after three failed network attempts. Boolean or new status? What else changes?

<details><summary>Answer</summary>

A new status, `{ status: "confirming"; idempotencyKey: string }`, reached from `submitting` when a retryable failure arrives on attempt 3. `renderBody` gets a case, `idempotencyKeyForPay` returns `null` for it, and `assertNever` fails the build until every `switch` handles it. An `isConfirming` flag would let "confirming" and "failed" show at once: the nine-flag bug again.

</details>

### 15. When to graduate from `useState` to `useReducer`

`useState` isn't "for beginners"; conceptually it's `useReducer` with a built-in reducer that replaces the value or calls your updater. Choose by shape:

| Signal | Stay with `useState` | Move to `useReducer` |
|---|---|---|
| Related values | One or two, independent | Several that change together |
| How updates read | "Set X to Y" | "This happened", with rules |
| Impossible combinations | None | You've shipped a bug from one |
| Async flows | One loading flag | A lifecycle with retry |

**`useReducer` plus Context.** When a subtree needs the state and the ability to dispatch, put them in two Contexts, so components that only dispatch don't re-render on state changes. In React 19 a Context object is its own provider:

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

[Chapter 7](#react-context-state) covers when this is right and when Zustand or Redux Toolkit is better.

**State machine libraries.** For nested or parallel states, timeouts and guards, libraries such as **XState** model statecharts explicitly. A typed reducer is enough for PulseStream's checkout; check the XState docs if your flows outgrow one.

> **Boundary check:** `useReducer` plus Context is still **component** state: it resets on remount, lives in one tab and re-renders every reader on each transition. Live counters ticking ten times a second belong in a store ([Chapter 7](#react-context-state)). And `useReducer(reducer, init())` repeats section 8's trap; pass `init` as the third argument.

### 16. How other frameworks think about state

The same "+3" handler elsewhere:

| | React `useState` | Angular signals | Vue `ref` | Svelte 5 `$state` |
|---|---|---|---|---|
| Write | `setQty(q => q + 1)` | `qty.update(q => q + 1)` | `qty.value++` | `qty++` |
| Read right after writing | Old value (snapshot) | New value | New value | New value |
| Three naive increments | +1 | +3 | +3 | +3 |
| What re-runs | The component and, by default, its children | Only what read the signal | Only what read the ref | Only what read the state |
| Objects | Replace, never mutate | Replace (default equality is `Object.is`) | Deep proxy tracks mutation | Deep proxy tracks mutation |

Signals and proxies update immediately and re-run only what read the value. React's snapshot buys **consistency**: within one render and one handler, every value comes from the same moment. If you've done [the Angular track](#ng-story), `signal.update(fn)` is the cousin of an updater, and `computed()` of deriving during render.

> **Boundary check:** this compares **mental models**, not speed. A React app with React Compiler and a signals app with a tangled effect graph can each beat the other; measure first ([Chapter 11](#react-performance)).

## Trade-offs and anti-patterns

### Concept by concept

| Concept | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `useState` | Component memory | Independent local values | Derivable values; linked transitions | Simple, typed by inference | Flags drift into contradictions |
| Updater functions | Build on the queue | Next depends on previous; async; timers | Unrelated absolute values (`setSize("M")`) | Immune to stale snapshots | Slightly more syntax |
| Immutable updates | Make change detectable | Always, for state and props | Locals created in this render | Cheap, predictable comparisons | Verbose when deep |
| Immer | Readable deep updates | Deeply nested state, big reducers | Flat state | Mutation-style syntax, structural sharing | A dependency and a new concept |
| Lazy initial state | One-time setup | Storage reads, parsing | Cheap literals | Runs once | Easy to forget the arrow |
| Lifting state | Share between siblings | Two or more consumers | Single-consumer data | One source of truth | Can become prop drilling |
| Derived values | Remove duplication | Totals, filters, flags | Values with history | Never out of sync | Slow ones need memoisation |
| `key` reset | Fresh entity, fresh state | Per-entity forms, composers | Clearing one field | One attribute | Remounts the subtree |
| Adjust during render | React to a prop change | Previous-value trends | Anything derivable or resettable | No stale frame | Easy to loop |
| `useReducer` | Centralise transitions | Linked values, lifecycles | One or two independent values | Testable; impossible states unrepresentable | More code up front |

### Common mistakes

1. **`setX(x + 1)` in async code, timers or repeated calls.** Use `setX(prev => prev + 1)`.
2. **Mutating, then setting the same object** (`push`, `sort`, `obj.field = …`), or copying one level and mutating the next (`[...lines][0].qty++`). The change surfaces later as a ghost.
3. **Expecting the new value right after setting it.** Compute the next value into a local and use that.
4. **Syncing state to state with `useEffect`**, or mirroring props in state. Derive during render instead ([Chapter 5](#react-effects) has many more).
5. **Booleans for lifecycles** (`isLoading`, `isError`, `isSuccess`). Use a `status` union.
6. **Side effects in reducers or updaters.** Generate keys and call APIs in the handler; pass results in actions.
7. **`useState(expensive())`** instead of `useState(expensive)`.

> **Legacy vs modern:**
> - Class `this.setState({ a })` **merged** into state; hooks' set functions **replace** it. `setForm({ email })` silently deletes every other field; write `setForm(f => ({ ...f, email }))`.
> - `this.setState(value, callback)` had a post-update callback. Hooks don't: compute the value first and use it.
> - `getDerivedStateFromProps` becomes, in order of preference: derive during render, reset with `key`, adjust during render.

### How to choose

Ask in order and stop at the first "yes":

1. **Can I calculate it from props or other state?** It's not state. Derive it.
2. **Does only one component use it?** `useState` there.
3. **Do siblings need it?** Lift it to the closest common parent.
4. **Do several values change together, with rules?** `useReducer` with discriminated unions.
5. **Does a far-away subtree need it?** Context or an external store ([Chapter 7](#react-context-state)).
6. **Does it come from the server?** That's server state: TanStack Query ([Chapter 8](#react-server-state)).

> **Mini-challenge:** PulseBoard's "Edit Drop" screen holds the title Anushka is typing, whether the preview pane is open, the Drop's sales so far, the chart's time range (shared as links) and an "unsaved changes" flag. Where does each live?

<details><summary>Answer</summary>

Title: local or form-library state ([Chapter 10](#react-forms)). Preview pane: `useState` in the editor. Sales: server state in TanStack Query ([Chapter 8](#react-server-state)), never copied into `useState`. Time range: the URL ([Chapter 9](#react-routing)). Unsaved changes: derived by comparing the draft with the saved Drop.

</details>

## The production code

PulseStream Web is a **Vite + React 19.3 SPA** at this point, in strict TypeScript: plain function components with typed props, no `React.FC` ([Chapter 2](#react-components) explains why).

**`src/lib/assert-never.ts`**

```ts
export function assertNever(value: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}
```

### The quantity stepper, fixed

The stepper is **controlled**: the parent owns `qty`. It takes the parent's set function so it can queue **updaters**, and it clamps inside the updater, so even a burst of taps can't escape the limits. The stock check moves to "Add to cart": one request with the final quantity instead of one per tap.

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

> **Boundary check:** the clamp protects the number on screen, not the stock. Two viewers can both choose the last hoodie; the server's `409 sold_out` is the real guard.

### The cart, updated immutably

Cart logic lives in pure functions that take a cart and return a new one: trivial to test, usable with `useState` updaters, and portable to a reducer or an external store later. The types are `readonly`, so `cart.lines.push(…)` is now a **compile error**.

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

The hook wires the pure functions to state, with **lazy initial state** to read session storage once and **updaters** everywhere. Saving to storage synchronises with something outside React, so it's a genuine effect. [Chapter 6](#react-custom-hooks) turns it into a reusable hook.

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

Totals are **calculated during render**, never stored. The `let` and `+=` inside are fine: that's **local mutation** of variables created in this call. The rule is "don't mutate what you were given", not "never use `+=`".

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

A **keyed Fragment** resets the stock meter and the purchase panel together when the Drop changes: size, quantity and trend all start fresh, with no reset code anywhere.

The guarded `setQty` in the panel matters mid-Drop: Kunal picks 4, live stock falls to 2, and without it the total would still price four hoodies. With it, the panel corrects itself before anything is painted.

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

The reducer is pure and framework-free. A small helper answers "which idempotency key should the next Pay press use?", so the handler and the reducer agree:

- a **new** key for a fresh attempt;
- the **same** key when retrying after a network or server error, so if the first attempt actually went through, PayFlex returns that result instead of charging again;
- **no** key (Pay not allowed) while submitting or after success.

Here's a retry after a dropped connection, where reusing the key prevents a second charge:

```mermaid
sequenceDiagram
  participant K as Kunal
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

The API client returns a **result union** instead of throwing, so every outcome is typed.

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

The component renders **from the status** with an exhaustive `switch`. The handler reads the current snapshot to choose a key, dispatches, awaits and dispatches the outcome. A ref (a box React doesn't watch; [Chapter 4](#react-refs)) guards against a double tap that lands before React re-renders. The idempotency key is the real guarantee.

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

Finally, **a changed cart is a new checkout**. Keying the panel by the cart's contents resets the machine, and therefore the idempotency key, whenever the order changes:

**`src/features/checkout/CheckoutPage.tsx`**

```tsx
import { cartFingerprint, type Cart } from "../cart/cart-model";
import { CheckoutPanel } from "./CheckoutPanel";

type CheckoutPageProps = { cart: Cart; onOrderPlaced: (orderId: string) => void };

export function CheckoutPage({ cart, onOrderPlaced }: CheckoutPageProps) {
  return <CheckoutPanel key={cartFingerprint(cart)} cart={cart} onOrderPlaced={onOrderPlaced} />;
}
```

**Edge cases and exceptions:**

- **Success that empties the cart** changes the fingerprint and remounts the panel in `idle`, wiping "Order confirmed". Navigate to a confirmation route first.
- **A cart that changes mid-payment** (a live update removes a sold-out line) remounts the panel while the request is in flight, and the next Pay press gets a new key. Freeze cart edits while `submitting`, and let the server refuse a second order for the same cart.

### Production guardrails

- [ ] Every update that depends on the previous value uses an **updater** (`setX(prev => …)`).
- [ ] State types are `Readonly` with `readonly` arrays, so `push`, `sort` and direct assignment fail to compile.
- [ ] Update logic lives in **pure functions** that return the **same object** when nothing changed, unit-tested with Vitest ([Chapter 14](#react-testing)); a pure reducer needs no DOM and no mocks.
- [ ] No state that can be **derived**, and no effect whose only job is to set state from other state or props.
- [ ] Async lifecycles are **discriminated unions** with an exhaustive `switch` and `assertNever`.
- [ ] Reducers, updaters and initializers are **pure**: keys, timestamps and random values arrive through actions.
- [ ] Payment: the button is disabled while submitting, the reducer ignores repeat submits, and the server enforces an **idempotency key** that retries reuse.
- [ ] Money is stored in **minor units** (paise) and formatted with `Intl.NumberFormat`.
- [ ] Per-entity components (Drop panel, chat composer, checkout) are **reset with `key`**, not with reset effects.
- [ ] Strict Mode is on in development, so impure reducers and updaters show up as double-call bugs before production.

## War stories

> **Production war story: the ghost cart, part two.** Month 4. The team wrapped `CartBadge` in `memo`. A week later the badge froze again on one path: a new "quick add" button in the feed did `line.qty += 1`, then `setCart({ ...cart })`. The **cart** was a new object, so the header re-rendered, but `lines` and the line itself were the same references, so the memoised badge skipped rendering. After `adjustQty` and the `readonly` types, the compiler refused to build the mutation. Lesson: a **shallow** copy at the top doesn't make a **deep** change visible.

> **Production war story: double submits (an industry-wide pattern).** A classic checkout incident: the Pay button stays clickable while a request is in flight, and the retry path creates a **new** payment attempt instead of reusing the old one. Users on slow networks tap twice; some are charged twice. The fix is layered: a state machine that ignores repeat submits, a disabled control, and a server-enforced idempotency key ([Retries and rate limits](#sd-resilience)). The UI guard improves the experience; the server key is the guarantee.

> **Production war story: the profile that remembered the wrong person (a common pattern).** An "edit profile" form initialises `useState(props.user.name)`. An admin moves from one user to the next; the props change but the component stays mounted, so the form shows the **previous** user's name. Someone clicks Save, and user B now has user A's name. The fix is `key={user.id}`.

## Interview corner

**Q: Why does calling `setCount(count + 1)` three times in one handler add only one?**
`count` is a snapshot, constant for that render, so all three calls queue "replace with the same value". Use an updater, `setCount(c => c + 1)`, so each queued update gets the previous result. More in [Tier 1](#react-interview-tier1).

**Q: You `push` into an array in state and call `setItems(items)`. Nothing re-renders. Why?**
React compares with `Object.is`; it's the same reference, so React bails out. Mutation also defeats memoisation and React Compiler's assumptions. Write `setItems(prev => [...prev, item])`. Follow-ups on batching and bail-outs are in [Tier 2](#react-interview-tier2).

**Q: When would you choose `useReducer` over `useState`?**
When several values change together under rules, when flags have produced impossible combinations, or when you want transition tests. Model state and actions as discriminated unions with an exhaustive `never` check.

**Q: Live coding: a `setInterval` countdown freezes at 59. Debug it.**
The callback closed over the first render's value. Use `setSeconds(s => s - 1)` and clear the interval on unmount, or better, derive the remaining time from a fixed end timestamp so throttled background tabs stay accurate. More drills in [the practical round](#react-interview-practical).

## Check your understanding

1. `qty` is 1. A handler calls `setQty(5)`, then `console.log(qty)`. What's printed?

<details><summary>Answer</summary>

`1`: the handler reads its own render's snapshot. The screen shows 5 after the next render.

</details>

2. From 0, a handler runs `setN((n) => n + 2)`, `setN(10)`, `setN((n) => n * 2)`. Result?

<details><summary>Answer</summary>

**20**: 0 → 2, then "replace with 10", then 10 × 2.

</details>

3. What happens if you `comments.sort(byTime)` the array in state, then `setComments(comments)`?

<details><summary>Answer</summary>

Same reference, so React bails out; the new order appears later, when something else re-renders. Use `setComments((c) => c.toSorted(byTime))`.

</details>

4. Mihir puts `key={Math.random()}` on the chat composer "to be safe". What does Kunal see?

<details><summary>Answer</summary>

The composer remounts whenever its parent renders, so his half-typed reply vanishes with every new comment. Key it by conversation ID.

</details>

5. PulseBoard's filter panel has three independent toggles. `useState` or `useReducer`?

<details><summary>Answer</summary>

`useState`: no rules link them and no combination is impossible. Reducers earn their keep when values change together under rules.

</details>

6. An edit form uses `useState(props.price)`, and the parent later passes a new price. What does the form show?

<details><summary>Answer</summary>

The old price; the argument is read only on mount. Use the prop directly, or treat it as `initialPrice` and reset the form with a `key` that changes when the server's version does.

</details>

## Key takeaways

1. **State is a snapshot.** Every render, and every handler in it, sees constant values.
2. **React batches** all updates from one event, including promises and timers since React 18.
3. **Updater functions** build on the queue, not the snapshot.
4. **Never mutate state.** Replace it: spread, `map`, `filter`, `toSorted`, or Immer.
5. **Don't store what you can derive.**
6. **Colocate, lift only as far as needed, keep one source of truth.**
7. **`key` resets state on purpose.**
8. **Booleans describe flags; unions describe situations.** Model lifecycles with `useReducer` and an exhaustive `never` check.
9. **Reducers are pure and testable.** Side effects stay in handlers.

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
