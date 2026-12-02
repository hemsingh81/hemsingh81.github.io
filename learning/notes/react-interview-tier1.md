---
title: Interview bank · Tier 1, core React, JSX and hooks
track: React
date: 2026-12-01
summary: Eighteen core React questions, from declarative UI and what JSX compiles to, through keys, effects, refs and Context, to Error Boundaries, Strict Mode and React 19 basics, each with a short answer, a PulseStream answer, red flags and realistic follow-ups.
---

## In short

This is part 1 of the React interview bank: **Q1–Q18, core React, JSX and hooks**. These are the questions every React interview opens with, and the ones that quietly decide the rest of the hour. Each question gives you a short answer you can say in 20 seconds, a full answer anchored in PulseStream, what great candidates add, the red flags interviewers listen for, and the follow-ups they'll throw at you next.

> **Aha!** Tier 1 questions are not "easy" questions. They're *foundation* questions. "Why do lists need keys?" sounds like a junior question until the interviewer asks what happens to a half-typed reply when a moderator deletes the comment above it. Then it's a question about reconciliation, component identity and state ownership, all at once.

## How to use this bank

### How answers are scored

Interviewers at this level are rarely checking whether you can recite a definition. They're checking five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Clarity** | You give the one-sentence answer first, then go deeper only when asked. |
| **Mechanism** | You can explain what React does underneath: render, commit, closures, call order, not just the API name. |
| **Code fluency** | You can write the five-line example on a whiteboard, typed, without reaching for legacy patterns. |
| **Edge cases** | You volunteer what breaks (index keys, missing cleanup, `0 &&`) before they ask. |
| **Modern React** | You know what changed in React 18 and 19 and what is now legacy: `forwardRef`, `defaultProps`, Create React App, string refs. |

### The answer framework

Use the same six beats for almost every question. Short questions get a sentence per beat; big ones get a minute per beat.

```mermaid
flowchart TB
  D["1 · Define<br/>One sentence, no jargon"]
  M["2 · Mechanism<br/>What React does underneath"]
  C["3 · Code<br/>A small typed example"]
  T["4 · Trade-offs<br/>When to use it, when not, what it costs"]
  E["5 · Edge cases<br/>What breaks and how you would notice"]
  R["6 · Modern React<br/>What changed in React 18, 19 and the Compiler"]
  D --> M --> C --> T --> E --> R
```

### The four pages of the bank

| Page | Questions | What it covers |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | Core React, JSX and hooks: the floor every React developer stands on |
| [Tier 2](#react-interview-tier2) | Q19–Q40 | Closures, rendering, state and data: snapshots, effects, re-renders, TanStack Query, hydration, testing |
| [Tier 3](#react-interview-tier3) | Principal level | Architecture, migrations, performance budgets, Server Components, security and team-scale decisions |
| [Practical](#react-interview-practical) | Hands-on | Live coding, debugging broken components and frontend system design rounds |

The answers use the PulseStream story from [The PulseStream frontend story](#react-story): **PulseStream Web**, the public viewer app with the feed, live Drop pages, chat and checkout, and **PulseBoard**, the creator analytics dashboard. You'll meet Ira (the CTO who wrote the first 1,800-line `App.tsx`), Tejas (frontend hire #1), Mihir (the junior developer whose bugs teach the best lessons), Avni (design systems and accessibility) and Kunal, the viewer in Pune who always finds the bug first. For quick syntax lookups, keep the [Modern React cheat sheet](#react-cheatsheet) open.

> **Try this yourself:** cover the full answer, read only the question, and say your answer out loud with a timer running. Aim for 20 seconds on the short version and 2–3 minutes on the full one. Then read the follow-ups and answer those too. That's the real interview.

---

## The React mental model

### Q1. What is React, and what does "declarative UI" actually mean?

**Short answer:** React is a JavaScript library for building user interfaces out of components. You describe what the UI should look like for the current data, and React works out which DOM changes are needed to get there. "Declarative" means you write "given this state, the screen looks like this", instead of "find this node, change its text, add that class, remove that row".

**Full answer:**

Go back to PulseStream's launch week. Ira's first prototype updated the live comments panel **imperatively**: every socket event reached into the DOM by hand.

```ts
// live-comments.ts — the launch-week prototype, imperative
socket.on("comment", (c: { id: string; text: string }) => {
  const li = document.createElement("li");
  li.id = `c-${c.id}`;
  li.textContent = c.text;
  list.appendChild(li);
  counter.textContent = String(Number(counter.textContent) + 1);
});

socket.on("comment-deleted", (id: string) => {
  document.getElementById(`c-${id}`)?.remove();
  // nobody decremented the counter: the drift begins
});
```

By the end of the first live Drop, the header said "41 comments" and the list showed 39. Every new event type (edit, pin, like) meant another hand-written DOM path, and each path was a new way to drift out of sync.

The declarative version describes the **result**, not the steps:

```tsx
// LiveComments.tsx
type Comment = { id: string; author: string; text: string };

type LiveCommentsProps = { comments: Comment[] };

export function LiveComments({ comments }: LiveCommentsProps) {
  return (
    <section aria-label="Live comments">
      <h2>{comments.length} comments</h2>
      <ul>
        {comments.map((c) => (
          <li key={c.id}>
            <strong>{c.author}</strong> {c.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
```

The count and the list can't disagree, because they're both computed from the same array on every render. You change the data; React changes the screen.

Underneath, every update runs the same loop:

```mermaid
flowchart LR
  S["State and props"] --> R["Render phase<br/>call components, build element tree"]
  R --> D["Reconcile<br/>compare with the previous tree"]
  D --> C["Commit phase<br/>apply the minimal DOM changes"]
  C --> P["Screen"]
  P -.->|"user event or socket message"| S
```

- **Render** is React calling your component functions. It's pure computation, and it touches no DOM.
- **Reconciliation** compares the new element tree with the previous one to find what changed.
- **Commit** applies those changes to the real DOM and then runs effects.
- **Fiber**, React's internal architecture since React 16, splits rendering into small units of work, so React can pause, prioritise and resume rendering. That's what makes concurrent features like transitions possible. The full tour is in [Chapter 1](#react-how-it-works).

**What great candidates add:**
- "UI is a function of state" is the core idea; the virtual DOM is just one way to implement it.
- React itself is the component model and reconciler; `react-dom` is one renderer. React Native renders the same components to native views.
- Data flows one way: down through props, with changes flowing back up through callbacks.

**Red flags:**
- "React is fast because of the virtual DOM" as the whole answer.
- Believing React re-creates the entire page's DOM on every update.
- No mention of state driving the UI.

**Follow-up:** *Is the virtual DOM faster than updating the DOM by hand?*

**Answer:** Not inherently. A perfectly targeted manual update is as fast or faster, because React adds the cost of rendering and diffing on top. What React buys you is a programming model where you can *write* code as if you re-render everything, and it's fast enough while staying correct. Svelte and Solid prove you can skip a virtual DOM entirely with compile-time or fine-grained reactivity. React's bet is the programming model plus scheduling (Fiber priorities, transitions) plus build-time memoisation from React Compiler 1.0.

**Follow-up:** *What does "one-way data flow" give you in practice?*

**Answer:** Predictability. If the Drop counter shows the wrong number, you look up the tree to whoever owns that state, and the only way it changes is through that owner's setter. There's no two-way binding where a child silently writes back into a parent's model. The Angular track's two-way binding is convenient for forms, but React makes the write path explicit: the child calls `onChange`, and the parent decides.

**Follow-up:** *If React is "just a library", why does react.dev push you towards frameworks?*

**Answer:** Because a production app needs routing, data loading without waterfalls, code splitting, server rendering and a build pipeline, and wiring those together well is hard. Create React App was deprecated on 14 February 2025; react.dev now points new apps at a framework, or at a build tool such as Vite, Parcel or Rsbuild if you want to assemble the pieces yourself. PulseStream uses both routes: PulseBoard is a Vite SPA, and PulseStream Web moved to Next.js in [Chapter 12](#react-server-components).

---

### Q2. What is JSX, and what does it compile to?

**Short answer:** JSX is syntax for creating React elements. The compiler (TypeScript, Babel, SWC or esbuild) turns `<Badge tone="drop">Live</Badge>` into a function call. With the automatic runtime that React 17 introduced, that call is `jsx(Badge, { tone: "drop", children: "Live" })`, imported from `react/jsx-runtime`. It returns a plain object describing the UI. JSX is not HTML, the browser never sees it, and creating an element doesn't render anything.

**Full answer:**

Here's a tiny component from the Drop page:

```tsx
// DropBadge.tsx — what you write
type DropBadgeProps = { left: number };

export function DropBadge({ left }: DropBadgeProps) {
  return (
    <span className="badge" data-left={left}>
      {left > 0 ? `${left} left` : "Sold out"}
    </span>
  );
}
```

And roughly what the compiler emits:

```js
// DropBadge.js — roughly what the compiler emits (automatic runtime)
import { jsx as _jsx } from "react/jsx-runtime";

export function DropBadge({ left }) {
  return _jsx("span", {
    className: "badge",
    "data-left": left,
    children: left > 0 ? `${left} left` : "Sold out",
  });
}
```

Calling `_jsx` produces a **React element**: an immutable object with a `type` (`"span"`, or a component function), `props`, a `key`, and an internal marker that says "this is a React element". Nothing is drawn. React later walks these objects during rendering.

Several JSX rules fall straight out of that compilation step:

| JSX rule | Why it exists |
|---|---|
| One root per return | A function returns one value, so you wrap siblings in a fragment: `<>...</>` |
| `className`, `htmlFor` | Props map to DOM properties, and `class` and `for` are reserved words in JavaScript |
| Only expressions inside `{}` | Children become values in an object, so `if` and `for` don't fit; use ternaries, `&&` and `map` |
| Capitalised component names | Lowercase compiles to a string (`"span"`); capitalised compiles to a variable reference (`Badge`) |
| `style={{ color: "red" }}` | `style` takes an object, not a CSS string |

Before React 17 the classic transform compiled to `React.createElement(...)`, which is why every file once needed `import React from "react"`. The automatic runtime imports what it needs by itself.

**What great candidates add:**
- `key` isn't a normal prop. It's passed separately (`jsx(type, props, key)`) and never reaches your component.
- JSX escapes strings, so `{comment.text}` containing `<script>` renders as harmless text. That's a real XSS defence, with known holes: `dangerouslySetInnerHTML`, user-controlled URLs in `href`, and spreading untrusted objects onto DOM elements. See [Chapter 15](#react-security).
- JSX is used by other libraries too (Preact, Solid) through `jsxImportSource`, with completely different runtimes.

**Red flags:**
- "JSX is HTML inside JavaScript."
- "The browser understands JSX."
- Thinking `<Comments />` calls the component immediately.

**Follow-up:** *What's the difference between `<CommentList />` and calling `CommentList()` directly?*

**Answer:** `<CommentList />` creates an element; React calls the function later, as its own component with its own fiber, its own state and its own identity in the tree. Calling `CommentList()` inline runs its body as part of the parent: its hooks become the parent's hooks (so a conditional call breaks the Rules of Hooks), it can't be memoised separately, it doesn't show up in DevTools, and Error Boundaries and Suspense can't treat it as a unit. The Rules of React say plainly: never call component functions directly.

**Follow-up:** *Is JSX safe from XSS by default?*

**Answer:** For text, yes: React escapes strings before inserting them. It is not safe for HTML you inject with `dangerouslySetInnerHTML` (sanitise with DOMPurify first), for URLs (validate the scheme of a creator's "website" link before putting it in `href`), or for spreading an untrusted object of props onto a DOM element. And on the server, serialising data into a script tag needs proper escaping. PulseStream learned this the hard way with a creator bio in [Chapter 15](#react-security).

---

### Q3. What are components and props? Why are props read-only, and what is `children`?

**Short answer:** A component is a function that takes props and returns React elements. Props are the inputs a parent passes down. They're read-only because rendering must be pure: the same props and state must produce the same output, and the parent owns that data. `children` is just a prop holding whatever you nest between the tags, and it's React's main tool for composition.

**Full answer:**

In month 2, Avni found **14 copies of "Card"** in the PulseStream codebase and a `ProductCard` with 23 boolean props. The fix started with one small, honest component:

```tsx
// Card.tsx
import type { ReactNode } from "react";

type CardProps = {
  title: string;
  tone?: "neutral" | "drop";
  children: ReactNode;
};

export function Card({ title, tone = "neutral", children }: CardProps) {
  return (
    <article className={`card card--${tone}`}>
      <h3>{title}</h3>
      {children}
    </article>
  );
}
```

```tsx
// DropTeaser.tsx — the caller decides what goes inside
import { Card } from "./Card";
import { DropTimer } from "./DropTimer";

export function DropTeaser({ endsAt }: { endsAt: string }) {
  return (
    <Card title="Monsoon Sneakers" tone="drop">
      <DropTimer endsAt={endsAt} />
      <p>Only 500 pairs. Live at 8 PM.</p>
    </Card>
  );
}
```

Notice the conventions: props typed with `type`, defaults as parameter defaults (React 19 removed `defaultProps` for function components), and a named export. We don't use `React.FC`: in older type definitions it silently added a `children` prop to every component (removed in the React 18 types), it's awkward with generics, and typing the props parameter directly is simpler and just as safe.

**Why props are read-only.** React may call your component more than once for the same update, throw a render away, or render in the background (concurrent rendering), and Strict Mode deliberately renders twice in development. If rendering mutates its inputs, those repeated calls corrupt data. Worse, props usually point at the parent's state, so mutating them changes the parent's data without telling React.

Mihir hit exactly this in month 3:

```tsx
// the bug: sorts the parent's array in place
const sorted = props.comments.sort((a, b) => b.likes - a.likes);

// the fix: copy first
const sorted = props.comments.toSorted((a, b) => b.likes - a.likes);
```

The parent's list was reordered behind React's back, and the next render compared an array with itself and saw "no change".

**`children` is a prop like any other.** It can be a string, an element, an array, `null`, or even a function (the render-prop pattern). For named slots, use explicit props instead: `header`, `footer`, `actions`. See [Chapter 2](#react-components).

**What great candidates add:**
- Props are a snapshot for that render, just like state.
- Communication upwards happens through callback props (`onSelect`), never by mutating props.
- react.dev lists `Children` and `cloneElement` under legacy APIs; explicit slot props and compound components are the modern patterns.

**Red flags:**
- Mutating props, or sorting a prop array in place.
- `defaultProps` on a function component in React 19 code.
- Copying props into state "so I can edit them" with no plan for when the prop changes.

**Follow-up:** *A child needs to change a value it receives as a prop. What do you do?*

**Answer:** Make the change go through the owner. The parent passes `value` and `onChange`, and the child calls `onChange(next)`. That's a controlled component. If the child genuinely owns its own copy after mounting, name the prop honestly (`initialQty`), keep local state seeded from it, and reset the child with a `key` when the parent wants a fresh start.

**Follow-up:** *When would you pass a function as a prop instead of `children` elements?*

**Answer:** When the child owns data the parent needs in order to render. With `children`, the parent builds the elements before the child runs. With a render prop like `renderRow={(order) => <OrderRow order={order} />}`, the child (say, a virtualised table) calls it with each row it decides to show. Hooks replaced most render props for sharing logic, but render props remain the right fit for "you render each item, I decide which items exist".

---

### Q4. What's the difference between state and props?

**Short answer:** Props are inputs handed down by the parent: the component reads them but doesn't own them. State is memory the component owns, changed only through its setter, and every change schedules a re-render. The same value can be state in a parent and a prop in its child. And if a value can be computed from props or other state, it's neither: compute it during render.

**Full answer:**

| | Props | State |
|---|---|---|
| Who owns it | The parent | The component itself |
| Who can change it | Only the parent, by re-rendering with new props | Only the component, through its setter |
| Triggers a re-render | When the parent re-renders | When the setter is called with a new value |
| Survives re-renders | Re-supplied by the parent each time | Kept by React between renders |
| PulseStream example | `priceInPaise` passed to a Drop panel | The quantity the viewer selected |

```tsx
// DropPurchase.tsx
import { useState } from "react";
import { QtyStepper } from "./QtyStepper";

type DropPurchaseProps = { priceInPaise: number; maxPerOrder: number };

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function DropPurchase({ priceInPaise, maxPerOrder }: DropPurchaseProps) {
  const [qty, setQty] = useState(1); // state: owned here
  const total = qty * priceInPaise; // derived: computed, never stored

  return (
    <>
      <QtyStepper value={qty} max={maxPerOrder} onChange={setQty} />
      <p>Total: {inr.format(total / 100)}</p>
    </>
  );
}
```

`qty` is state in `DropPurchase` and a prop (`value`) in `QtyStepper`. `total` is **derived**: storing it in a second piece of state would just create a way for the two to disagree.

**Where state actually lives.** The component is just a function, so state can't live inside it. React stores it on the component's **fiber**, the internal record for that component instance, at its position in the tree. Two `QtyStepper` elements at different positions have independent state. If the same component type stays at the same position, its state survives re-renders; if the type changes or the `key` changes, React throws the old state away.

**What great candidates add:**
- The principle of **minimal state**: store the smallest set of values, derive the rest.
- A third and fourth category: **server state** (a cached copy of the backend's data, see [Chapter 8](#react-server-state)) and **URL state** (filters that should survive a refresh, see [Chapter 9](#react-routing)).
- State is treated as immutable too: you replace it, you never mutate it.

**Red flags:**
- "Props are immutable, state is mutable." Both are treated as immutable.
- `useState(props.user)` and expecting it to follow the prop.
- Storing `total`, `isEmpty` or `filteredList` in state.

**Follow-up:** *You wrote `const [name, setName] = useState(props.initialName)`. The parent later passes a new `initialName`. What happens?*

**Answer:** Nothing. The argument to `useState` is only used on the first render. Options, in order of preference: make the component controlled (the parent owns `name`), or reset it with `key={creatorId}` so React mounts a fresh instance when the creator changes. Avoid a `useEffect` that copies the prop into state: it renders once with the stale value and then again with the new one, and it makes the data flow hard to follow.

**Follow-up:** *Should the Drop's "seconds left" countdown be state?*

**Answer:** The thing to store is the server's `endsAt` timestamp (a prop) and a ticking `now` value; "seconds left" is derived from the two. A countdown stored as state and decremented every second drifts: browsers throttle timers in background tabs, so when Kunal switches back after two minutes, a decrementing counter is wrong, while `endsAt - now` is always right.

---

## State, lists, inputs and events

### Q5. How does `useState` work, and what is batching?

**Short answer:** `useState(initial)` returns the current value and a setter. Calling the setter doesn't change the variable you already have: it queues an update and asks React to render again, and on the next render `useState` returns the new value. React **batches** all the updates from one event into a single re-render, and since React 18 (with `createRoot`) it batches everywhere: in timeouts, promises and native event handlers too.

**Full answer:**

Month 3. Mihir built the quantity stepper with a long-press "repeat" feature, and the handler effectively ran `setQty(qty + 1)` three times against the same render. The viewer saw +1, not +3. Each call said "set it to 1 + 1", because `qty` is a constant for that render:

```tsx
function addThree() {
  setQty(qty + 1); // queue: replace with 2
  setQty(qty + 1); // queue: replace with 2
  setQty(qty + 1); // queue: replace with 2
}

function addThreeCorrectly() {
  setQty((q) => q + 1); // queue: 1 -> 2
  setQty((q) => q + 1); // queue: 2 -> 3
  setQty((q) => q + 1); // queue: 3 -> 4
}
```

The updater form is covered in depth in [Tier 2 Q20](#react-interview-tier2) and [Chapter 3](#react-state); the point here is that state is a **snapshot** per render.

**Batching** means React waits until your event handler finishes, then processes every queued update in one render:

```tsx
async function handleBuy() {
  setStatus("submitting");
  setError(null);
  const result = await payFlex.charge(order); // PayFlex, our payment provider
  setStatus(result.ok ? "paid" : "failed"); // after await: still batched in React 18+
  setReceipt(result.receipt ?? null);
}
```

| Version | Inside React event handlers | Inside `setTimeout`, promises, native listeners |
|---|---|---|
| React 17 and earlier | Batched | **Not batched**: each setter caused its own render |
| React 18+ with `createRoot` | Batched | Batched ("automatic batching") |

Here's how the four setters in `handleBuy` turn into renders in React 18 and later:

```mermaid
sequenceDiagram
  participant H as handleBuy
  participant Q as React update queue
  participant R as Render and commit
  participant P as PayFlex
  H->>Q: setStatus submitting
  H->>Q: setError null
  H->>P: await charge
  Q->>R: One render for both updates
  P-->>H: Result
  H->>Q: setStatus paid or failed
  H->>Q: setReceipt
  Q->>R: One more render for both
  Note over Q,R: React 17 rendered once per setter after the await
```

Two more details interviewers like:

- **Lazy initialisers.** `useState(readDraft())` calls `readDraft` on *every* render and ignores the result after the first. `useState(() => readDraft())` calls it once.
- **Bail-outs.** React compares the new value with the old one using `Object.is`. Set the same value and React can skip re-rendering. That's also why mutation fails: Mihir's `cart.items.push(item); setCart(cart)` passed the same object, so React saw no change and the UI didn't update. Create a new object instead: `setCart({ ...cart, items: [...cart.items, item] })`.

**What great candidates add:**
- The setter function has a stable identity, so it's safe to leave out of effect dependencies.
- Updater functions run during the next render, so they must be pure. Strict Mode calls them twice in development to prove it.
- `flushSync` from `react-dom` opts out of batching for the rare case where you need the DOM updated immediately.

**Red flags:**
- "setState is async" as the full explanation (you can't `await` it; it's *scheduled*).
- Expecting `console.log(qty)` right after `setQty(5)` to print 5.
- Mutating arrays or objects held in state.

**Follow-up:** *Can you `await setQty(5)` and then read the new value?*

**Answer:** No. The setter returns `undefined`, and your `qty` constant belongs to the current render forever. If you need the next value, compute it first: `const next = qty + 1; setQty(next); track("qty_changed", next);`. If you need the DOM after the update, use an effect, a ref callback or, rarely, `flushSync`.

**Follow-up:** *When would you actually use `flushSync`?*

**Answer:** When you must read or act on the DOM right after a state change in the same handler, such as appending a chat message and immediately scrolling the new node into view: `flushSync(() => setMessages((m) => [...m, msg])); listRef.current?.lastElementChild?.scrollIntoView();`. It forces a synchronous render, defeats batching and can hurt responsiveness, so treat it as a scalpel.

---

### Q6. Why does React need keys in lists, and why do index keys break?

**Short answer:** Keys tell React which item is which between renders, so it can match old children with new ones and keep each item's state and DOM node attached to the right data. With `key={index}`, deleting or inserting an item shifts every index after it, so React pairs the wrong component instances with the wrong data: state, focus and uncontrolled input values end up on the wrong row.

**Full answer:**

Launch week again. Ira rewrote the comments panel in React and, to silence a console warning, used `key={index}`. During a live Drop, a moderator deleted a spam comment. Kunal, who was halfway through typing a reply to the comment *below* it, watched his draft vanish, and a "liked" heart he never clicked appeared on a different comment.

Here's what React saw. Each row keeps a "liked" flag and a reply draft in local state:

```text
Before the delete                       After the delete, with key = index
key 0  "Nice drop!"                     key 0  "Nice drop!"            (same instance)
key 1  "FREE SHOES ->"   liked: yes     key 1  "When does it ship?"    reuses key 1's state: liked: yes
key 2  "When does it ship?"             key 2  (gone)                  Kunal's draft is destroyed
       draft: "Tomorrow, I think"
```

React matched by key. Keys 0 and 1 still exist, so it **reused** those instances and just gave key 1 new props. Key 2 disappeared, so it **unmounted** that instance, taking Kunal's draft with it. React did exactly what the keys told it to do; the keys described positions, not comments. Reconciliation is covered step by step in [Chapter 1](#react-how-it-works).

The fix is a stable identity from the data:

```tsx
{comments.map((c) => (
  <CommentRow key={c.id} comment={c} />
))}
```

Now deleting `c-102` unmounts exactly that row, and every other row keeps its own state.

**The rules for keys:**
- Unique among **siblings** (not globally).
- **Stable** across renders: the same item always gets the same key.
- Put the key on the **outermost** element returned from `map`.
- If you return several elements per item, use `<Fragment key={item.id}>`; the short `<>` syntax can't take a key.
- Generate IDs when data is **created** (`crypto.randomUUID()` when Kunal posts), never during render.

Index keys are acceptable only for lists that never reorder, filter, insert or delete, and whose items hold no state: a static footer menu, say.

**What great candidates add:**
- Keys are React's identity mechanism, not a performance hint: same type plus same key means "update", anything else means "unmount and mount".
- You can use keys on purpose to reset state: `<ReplyDraft key={commentId} />`.
- Keys aren't passed to the component as a prop; pass the ID separately if the child needs it.

**Red flags:**
- "Keys are just for performance."
- `key={Math.random()}` or `key={crypto.randomUUID()}` in render.
- "I used the index and the warning went away, so it's fine."

**Follow-up:** *The API returns comments without IDs. What now?*

**Answer:** First, ask Sid's team to add them: an identity that the server owns is the right fix, because it survives refetches and lets moderation, likes and replies refer to the same comment. Until then, assign an ID when the data **enters** the client (once, when the message arrives over the socket), and store it with the comment. Never derive it during render with randomness, and be careful with content hashes: two identical "🔥🔥🔥" comments would collide.

**Follow-up:** *Why is `key={Math.random()}` so damaging?*

**Answer:** Every render produces new keys, so React unmounts every row and mounts new ones on every render. All local state and focus are lost, every DOM node is recreated, every effect re-runs its cleanup and setup, and images may flicker as their nodes are replaced. It turns a cheap update into a full rebuild of the list.

**Follow-up:** *How can you use a key on purpose?*

**Answer:** To reset a component's state when its identity changes. When Kunal switches from one Drop's chat to another, `<ChatComposer key={dropId} />` gives him a fresh, empty composer, with no effect needed to clear the draft. Same for an edit form: `<EditDropForm key={drop.id} drop={drop} />` guarantees the form never shows the previous Drop's half-edited values.

---

### Q7. What's the difference between controlled and uncontrolled inputs?

**Short answer:** In a **controlled** input, React state is the source of truth: you pass `value` and update the state in `onChange`, so every keystroke goes through React. In an **uncontrolled** input, the DOM keeps the value: you give a `defaultValue` and read the value when you need it, through a ref or `FormData` on submit. Controlled gives you live validation and formatting; uncontrolled is simpler and cheaper for large forms. React 19 form Actions make uncontrolled forms first-class again.

**Full answer:**

The live chat composer needs a character counter and a Send button that's disabled when the message is empty, so it's controlled:

```tsx
// ChatComposer.tsx — controlled
import { useId, useState } from "react";

type ChatComposerProps = { onSend: (text: string) => void; maxLength?: number };

export function ChatComposer({ onSend, maxLength = 200 }: ChatComposerProps) {
  const id = useId();
  const [text, setText] = useState("");
  const trimmed = text.trim();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!trimmed) return;
        onSend(trimmed);
        setText("");
      }}
    >
      <label htmlFor={id}>Message</label>
      <input id={id} value={text} maxLength={maxLength} onChange={(e) => setText(e.target.value)} />
      <span>{maxLength - text.length} characters left</span>
      <button type="submit" disabled={!trimmed}>Send</button>
    </form>
  );
}
```

The "Report this comment" form only needs the values on submit, so it's uncontrolled, using a React 19 form Action:

```tsx
// ReportForm.tsx — uncontrolled, React 19 form Action
type ReportFormProps = { onReport: (reason: string, details: string) => Promise<void> };

export function ReportForm({ onReport }: ReportFormProps) {
  return (
    <form
      action={async (formData) => {
        await onReport(String(formData.get("reason")), String(formData.get("details") ?? ""));
      }}
    >
      <select name="reason" defaultValue="spam" aria-label="Reason">
        <option value="spam">Spam or scam link</option>
        <option value="abuse">Abuse</option>
      </select>
      <textarea name="details" defaultValue="" aria-label="Details" />
      <button type="submit">Report</button>
    </form>
  );
}
```

| | Controlled | Uncontrolled |
|---|---|---|
| Source of truth | React state | The DOM |
| Props you use | `value` / `checked` plus `onChange` | `defaultValue` / `defaultChecked`, `name`, refs |
| Re-renders per keystroke | Yes | No |
| Live validation, masking, dependent fields | Easy | Harder |
| Best for | Small interactive inputs, search boxes, chat | Big forms, file inputs, progressive enhancement |

Where the value lives on each keystroke, in the chat composer and in the report form:

```mermaid
sequenceDiagram
  participant K as Kunal
  participant D as DOM input
  participant R as React state
  alt Controlled chat composer
    K->>D: Types a letter
    D->>R: onChange calls setText
    R->>D: Re-render, the value prop sets the input
    Note over R: The counter and the Send button update live
  else Uncontrolled report form
    K->>D: Types, and the DOM keeps the value
    K->>D: Submits the form
    D->>R: The Action reads FormData once
  end
```

A few facts worth knowing cold:
- React's `onChange` fires on **every keystroke** (like the native `input` event), not on blur like the native `change` event.
- `value` without `onChange` gives you a read-only input and a console warning.
- File inputs are always uncontrolled; their value can only be set by the user.
- For a 40-field form, controlled-everything means re-rendering the whole form on every keystroke. That's why [Chapter 10](#react-forms) uses React Hook Form, which registers uncontrolled inputs under the hood.

**What great candidates add:**
- The same controlled/uncontrolled idea applies to your own components (`value` plus `onChange` vs `defaultValue`), not just DOM inputs.
- After a `<form action>` finishes successfully, React 19 resets the form's uncontrolled fields automatically (there's also `requestFormReset` in `react-dom`).
- Uncontrolled forms with Server Functions can submit before JavaScript has loaded, which is progressive enhancement for free (Next.js, [Chapter 12](#react-server-components)).

**Red flags:**
- "Uncontrolled inputs are bad practice."
- `defaultValue` and then expecting the field to update when the prop changes (it's initial only; use a `key` to reset it).
- A `useState` per field for a 40-field form, with no awareness of the re-render cost.

**Follow-up:** *Why does React warn "A component is changing an uncontrolled input to be controlled"?*

**Answer:** Because the `value` prop started as `undefined` (which React treats as uncontrolled) and later became a string. The classic cause is `value={creator.bio}` while the bio is still loading. Always pass a defined value: `value={creator.bio ?? ""}`. Decide once, for the input's whole lifetime, which mode it's in.

**Follow-up:** *A teammate converts the search box to a `<form action>`, and after each search the box empties itself. Why?*

**Answer:** React 19 resets uncontrolled fields after a form Action completes without throwing. That's perfect for "Report" or "Post comment" and wrong for a search box, where the query should stay visible. Make that input controlled, or keep the query in the URL (`?q=`) and render it back from there, or handle the submit with `onSubmit` and `preventDefault` instead.

---

### Q8. How do events work in React? What is a synthetic event?

**Short answer:** You attach handlers with camelCase props such as `onClick` and `onChange`. React doesn't add a listener to every element: since React 17 it attaches one listener per event type to the **root container** and dispatches to your handlers as the event travels through the React tree. Handlers receive a `SyntheticEvent`, a cross-browser wrapper with the familiar API (`preventDefault`, `stopPropagation`, `target`), and the real browser event is at `e.nativeEvent`.

**Full answer:**

```mermaid
flowchart TB
  U["Kunal taps Like"] --> B["Native click bubbles up the DOM"]
  B --> R["React's listener on the root container"]
  R --> F["React finds the fiber for the target"]
  F --> CP["Capture phase<br/>onClickCapture handlers, top down"]
  CP --> BP["Bubble phase<br/>onClick handlers, bottom up"]
  BP --> H["Your handler receives a SyntheticEvent"]
```

Each comment row is clickable (it opens the reply thread), and the Like button inside it must not also open the thread:

```tsx
// CommentRow.tsx
import type { MouseEvent } from "react";

type CommentRowProps = {
  id: string;
  text: string;
  liked: boolean;
  onOpenThread: (id: string) => void;
  onToggleLike: (id: string) => void;
};

export function CommentRow({ id, text, liked, onOpenThread, onToggleLike }: CommentRowProps) {
  function handleLike(e: MouseEvent<HTMLButtonElement>) {
    e.stopPropagation(); // don't let the click reach the row's handler
    onToggleLike(id);
  }

  return (
    <li>
      <button type="button" className="comment-text" onClick={() => onOpenThread(id)}>
        {text}
      </button>
      <button type="button" aria-pressed={liked} onClick={handleLike}>
        {liked ? "Liked" : "Like"}
      </button>
    </li>
  );
}
```

(Avni insisted the "open thread" target be a real `button`, not a clickable `li`: a click handler on a list item isn't reachable by keyboard. See [Chapter 13](#react-a11y-design-system).)

**What changed in React 17**, and why interviewers still ask:
- Listeners moved from `document` to the **root container**. Several React apps (or React versions) can now live on one page, which matters for micro-frontends ([Chapter 17](#react-architecture)).
- **Event pooling was removed.** In React 16 and earlier, the event object was reused, so reading `e.target` inside a `setTimeout` failed unless you called `e.persist()`. Now `e.persist()` does nothing.
- `onScroll` no longer bubbles, and `onFocus`/`onBlur` use the native `focusin`/`focusout` events underneath.

**Events follow the React tree, not the DOM tree.** A click inside a portal (a modal rendered into `document.body`) still bubbles to the React parent that rendered the portal. That surprises people; see Q16.

**What great candidates add:**
- Side effects caused by a user action belong in the event handler, not in an effect that watches state ([Chapter 5](#react-effects)).
- For listeners React doesn't manage (window `resize`, `keydown` on `document`), use `addEventListener` inside an effect with a cleanup.
- React registers some listeners, such as `wheel` and touch events, as passive, so `preventDefault()` in `onWheel` may not work; use a native listener with `{ passive: false }` when you truly need it (check react.dev for your version).

**Red flags:**
- "React attaches a listener to every element."
- `onClick={toggleLike()}`, which calls it during render.
- `return false` to prevent default behaviour (that never worked in React).

**Follow-up:** *The emoji picker closes on outside clicks through a native `document.addEventListener("click", ...)`. After the React 17 upgrade, clicking the Like button (whose handler calls `e.stopPropagation()`) no longer closes the open picker. Why did the upgrade change this?*

**Answer:** Because React now listens at the root container, which sits *below* `document`. When the Like handler calls `stopPropagation`, React stops the native event at the root, so it never reaches `document` and the picker never hears the outside click. In React 16, React itself listened on `document`, so other document listeners still fired. Fixes: register the outside-click listener in the capture phase (`addEventListener("click", fn, true)`), which runs before the event reaches the root, and only call `stopPropagation` where it's truly needed.

**Follow-up:** *How do you close the chat drawer on Escape anywhere on the page?*

**Answer:** With a native listener in an effect:

```tsx
useEffect(() => {
  if (!open) return;
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") onClose();
  }
  document.addEventListener("keydown", onKeyDown);
  return () => document.removeEventListener("keydown", onKeyDown);
}, [open, onClose]);
```

If `onClose` is a new function on every render, this resubscribes every render; React 19.2's `useEffectEvent` solves that cleanly ([Tier 2 Q24](#react-interview-tier2)).

---

### Q9. How do you render conditionally and render lists? What are the traps?

**Short answer:** JSX is JavaScript, so you use JavaScript: early `return`s, ternaries, `&&`, `switch` over a status, and `array.map()` for lists, with a key on the outermost element. The traps: `{count && ...}` rendering a literal `0`, nested ternaries nobody can read, keys on the wrong element, and conditional rendering that unmounts (and resets) state you meant to keep.

**Full answer:**

A Drop has four states, so model them as a **discriminated union** and switch on the status. TypeScript then tells you when a new status is unhandled.

```tsx
// DropStatusPanel.tsx
type DropState =
  | { status: "upcoming"; startsAt: string }
  | { status: "live"; left: number }
  | { status: "soldOut" }
  | { status: "ended" };

export function DropStatusPanel({ drop }: { drop: DropState }) {
  switch (drop.status) {
    case "upcoming":
      return <p>Starts soon. Set a reminder.</p>;
    case "live":
      return <p>{drop.left} left. Hurry!</p>;
    case "soldOut":
      return <p>Sold out</p>;
    case "ended":
      return null; // render nothing
  }
}
```

**The `0` trap.** `false`, `null`, `undefined` and `true` render nothing. `0` and `NaN` render as text.

```tsx
{unread && <UnreadBadge count={unread} />}      // shows "0" when unread is 0
{unread > 0 && <UnreadBadge count={unread} />}  // correct
```

**Lists.** Filter, then map, then key:

```tsx
<ul>
  {products
    .filter((p) => p.inStock || showSoldOut)
    .map((p) => (
      <li key={p.id}>
        <ProductTile product={p} />
      </li>
    ))}
</ul>
```

The key goes on the `li` (the outermost element in the callback), not on `ProductTile` inside it. And never `.sort()` a prop array in render; use `toSorted()`.

**Conditional rendering unmounts.** `{chatOpen && <LiveChat />}` destroys `LiveChat`'s state every time the panel closes: Kunal loses his draft and scroll position. Options:
- Lift the draft up so it survives.
- Hide with CSS, which keeps everything mounted and its effects running (the WebSocket stays open).
- Use `<Activity mode="hidden">` (React 19.2). It hides the UI, keeps the state, and cleans up effects while hidden, then restores them when it becomes visible again.

The chat panel's life under `<Activity>`, compared with a plain conditional render:

```mermaid
stateDiagram-v2
  state "Visible, effects running" as Visible
  state "Hidden, state kept, effects cleaned up" as Hidden
  state "Unmounted, draft and scroll gone" as Gone
  [*] --> Visible: Kunal opens the chat panel
  Visible --> Hidden: Activity mode hidden
  Hidden --> Visible: Activity mode visible, effects set up again
  Visible --> Gone: closed with a conditional render
  Gone --> Visible: reopened with a fresh, empty draft
```

**What great candidates add:**
- When ternaries nest, extract a component or switch on a status: readability is the point.
- Since React 18 a component may return `undefined` (it used to throw), but `null` reads more clearly.
- Same type at the same position keeps state, even across "different" branches (first follow-up).

**Red flags:**
- `&&` with a number on the left.
- Mutating sort in render.
- Index keys on a filtered list.

**Follow-up:** *`{isLive ? <ViewerCounter /> : <ViewerCounter />}`: when `isLive` flips, the counter keeps its state. Why, and how do you reset it?*

**Answer:** React sees the same component type at the same position in the tree, so it treats it as the same instance and keeps its state. Which branch of your ternary produced it is invisible to React. To reset, give the branches different keys (`key="live"` and `key="replay"`) or render them at genuinely different positions.

**Follow-up:** *You need to hide the chat panel but keep the draft and scroll position. What are the trade-offs?*

**Answer:** CSS `display: none` keeps everything mounted and running, including the chat socket and any timers, which costs battery on Savita's budget phone. Lifting state keeps the draft but loses the scroll position and remounts the list. `<Activity mode="hidden">` keeps state, hides the DOM and runs effect cleanups, so the socket can disconnect while hidden; when shown again, effects run their setup again. For PulseStream's chat, `Activity` was the best fit.

---

## Hooks fundamentals

### Q10. What are the Rules of Hooks, and why do they exist?

**Short answer:** Call hooks only at the **top level** of a function component or a custom hook: never inside conditions, loops, nested functions or after an early return, and never from regular functions or class components. React identifies each hook by its **call order** within the component, not by a name, so the order must be identical on every render. The one exception is `use`, which can be called conditionally.

**Full answer:**

React stores a component's hooks as an ordered list on its fiber. On every render, the first hook call reads cell 0, the second reads cell 1, and so on. Here's a component that breaks the rule:

```tsx
// DropControls.tsx — the bug
export function DropControls({ isLive }: { isLive: boolean }) {
  const [qty, setQty] = useState(1);
  if (isLive) {
    useEffect(() => subscribeToStock(), []); // conditional hook
  }
  const [muted, setMuted] = useState(false);
  // ...
}
```

```text
Render 1 (isLive = true)        Render 2 (isLive = false)
cell 0  useState   qty          cell 0  useState   qty
cell 1  useEffect  stock        cell 1  useState   muted   <- reads the effect's cell
cell 2  useState   muted        (cell 2 never read)
```

On render 2, `useState(false)` for `muted` reads cell 1, which holds an effect. In development React detects the mismatch and errors (messages like "Rendered fewer hooks than expected" or "Rendered more hooks than during the previous render"). The fix is to move the condition **inside** the hook:

```tsx
useEffect(() => {
  if (!isLive) return;
  return subscribeToStock();
}, [isLive]);
```

**Why design it this way?** Call order needs no names or keys, it's cheap, and it makes custom hooks composable: a custom hook is just more hook calls in the same ordered list, so `useDropTimer()` can call `useState` and `useEffect` without any registration ([Chapter 6](#react-custom-hooks)). The rule is the price of that simplicity.

**Enforcement.** `eslint-plugin-react-hooks` v6 includes the classic rules and the compiler-powered rules in its `recommended` preset (flat config: `reactHooks.configs.flat.recommended`). The Rules of Hooks are part of the broader **Rules of React** (render must be pure, props and state are immutable, never call components directly), which React Compiler 1.0 relies on to optimise your code safely.

**What great candidates add:**
- The early-return version of this bug is the most common in real code: a `return <Skeleton />` above a hook.
- Custom hooks follow the same rules because their calls are inlined into the caller's order.
- `use` can be called inside `if` and loops, but still only in components or hooks, and react.dev says not inside `try`/`catch` (wrap with an Error Boundary instead).

**Red flags:**
- "You can't put hooks in conditions because React says so", with no mechanism.
- `// eslint-disable-next-line react-hooks/rules-of-hooks`.
- Calling hooks inside event handlers.

**Follow-up:** *How do you run a hook "only sometimes", then?*

**Answer:** Three ways. Move the condition inside the hook (as above). Use an option the hook offers, such as TanStack Query's `enabled: Boolean(dropId)`. Or split the conditional part into a child component that you render conditionally; inside that child, the hooks are unconditional, so the rule holds.

**Follow-up:** *Why can `use` be called conditionally when `useContext` can't?*

**Answer:** Because React designed `use` not to depend on a fixed slot in the hook list: it reads a context or a promise at the moment you call it, and the docs explicitly allow it inside conditions and loops. It's still restricted to components and hooks, and a promise passed to it must be stable across renders (Q18).

**Follow-up:** *A helper named `useFormatPrice` calls no hooks. Is it a hook?*

**Answer:** Technically it's just a function, but the name is a promise that it may call hooks, and the linter will enforce the Rules of Hooks on its callers. react.dev's guidance is: if a function doesn't call hooks, don't give it the `use` prefix. Call it `formatPrice`, and you can call it anywhere, including in conditions.

---

### Q11. What does `useEffect` do, why does cleanup matter, and why does it run twice in development?

**Short answer:** `useEffect` synchronises a component with something outside React (a WebSocket, a timer, a subscription, a third-party widget) after React has committed the render. You return a **cleanup** function that undoes the setup; React runs it before re-running the effect with new dependencies and when the component unmounts. In development, **Strict Mode** deliberately runs setup, cleanup, then setup again on mount to prove your cleanup works. Production runs setup once.

**Full answer:**

```tsx
// LiveChat.tsx
import { useEffect, useState } from "react";
import { createChatConnection, type ChatMessage } from "./chat-client";

export function LiveChat({ dropId }: { dropId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  useEffect(() => {
    const conn = createChatConnection(dropId); // setup
    conn.onMessage((m) => setMessages((prev) => [...prev, m]));
    conn.connect();
    return () => conn.disconnect(); // cleanup
  }, [dropId]); // re-synchronise when the Drop changes

  return <MessageList messages={messages} />;
}
```

Think of an effect as **start synchronising / stop synchronising**, not "on mount / on unmount":

```mermaid
sequenceDiagram
  participant R as React
  participant E as Chat effect
  participant S as Chat server
  R->>E: Commit with dropId A
  E->>S: Connect to room A
  R->>E: Commit with dropId B
  E->>S: Cleanup, disconnect room A
  E->>S: Setup, connect to room B
  R->>E: Unmount
  E->>S: Cleanup, disconnect room B
```

Without the cleanup, switching from Drop A to Drop B leaves the old connection open, and Kunal sees messages from both rooms interleaved.

**Dependencies** decide when the effect re-synchronises. React compares each with `Object.is`:
- `[dropId]`: after the first commit, and whenever `dropId` changes.
- `[]`: once after mounting (plus Strict Mode's extra cycle in development).
- No array: after every commit, which is rarely what you want.

You don't *choose* dependencies; the code chooses them. Every reactive value the effect reads (props, state, values derived from them) must be listed. The linter enforces this, and [Tier 2 Q22](#react-interview-tier2) covers why objects in the array cause loops.

**Strict Mode, the double run.** In month 6 an analytics event fired twice in development, and the team briefly panicked. Strict Mode is development-only and never affects production. On mount it:
- double-invokes render-phase code (component bodies, state initialisers, updater functions) to catch impure rendering;
- runs every effect's setup, then its cleanup, then setup again, to catch missing cleanups.

If setup → cleanup → setup leaves the system in the same state as a single setup, your effect is correct. The chat above survives: connect, disconnect, connect. An effect that subscribes without unsubscribing ends up with two subscriptions, and Strict Mode shows you that duplicate before your users find it.

**What great candidates add:**
- Effects are an **escape hatch** for external systems. Derived data, event-driven logic and data fetching usually belong elsewhere (Tier 2 Q25).
- Effects usually run after the browser paints. Use `useLayoutEffect` only to measure layout before paint (the comment panel height in [Chapter 4](#react-refs)).
- For fetching, the cleanup aborts the request with an `AbortController`, which also prevents race conditions.

**Red flags:**
- "`useEffect` with `[]` is `componentDidMount`."
- Disabling the dependency lint rule.
- Turning off Strict Mode, or adding a `hasRun` ref, to stop the double run.

**Follow-up:** *Analytics "drop_viewed" fires twice in development. Do you remove Strict Mode?*

**Answer:** No. Production sends it once. First check whether the double run reveals a real problem, such as a subscription with no cleanup. For pure fire-and-forget analytics, a duplicate in development is harmless; dedupe in your dev analytics view if it bothers you, or send page views from the router's navigation event. Don't add a `useRef` "already ran" guard: it hides genuine bugs and breaks when a component legitimately re-runs its effects, for example when an `<Activity>` boundary becomes visible again.

**Follow-up:** *What exactly does Strict Mode double-invoke?*

**Answer:** Your component function body, the initialiser functions passed to `useState`, `useMemo` and `useReducer`, state updater functions and reducers, and certain class component methods. Plus one extra effect cleanup-and-setup cycle on mount. It doesn't double-invoke your event handlers. All of it is development-only.

**Follow-up:** *When would you use `useLayoutEffect` instead?*

**Answer:** When you must read layout (sizes, positions) and update the UI before the user sees a frame, such as positioning a tooltip next to the Buy button, or measuring the comment panel's height. It runs after DOM mutations but before paint, and it blocks painting, so keep it short. For everything else, `useEffect` is the default.

---

### Q12. `useRef` vs `useState`: when do you use each?

**Short answer:** Both keep a value across renders. Changing **state** triggers a re-render, and you read it as a snapshot of that render. Changing a **ref's** `.current` doesn't re-render, and you always read the latest value. Use state for anything the screen shows. Use refs for DOM nodes and for "instance variables" the UI doesn't depend on: timer IDs, the ClipKit player instance, an `AbortController`, a WebSocket.

**Full answer:**

Month 5: chat must focus its input when the drawer opens. In React 19, `ref` is a regular prop for function components, so no `forwardRef` wrapper is needed:

```tsx
// ChatDrawer.tsx
import { useEffect, useRef, type Ref } from "react";

type ChatInputProps = { ref?: Ref<HTMLInputElement>; placeholder?: string };

export function ChatInput({ ref, placeholder = "Say something nice" }: ChatInputProps) {
  return <input ref={ref} placeholder={placeholder} aria-label="Chat message" />;
}

export function ChatDrawer({ open }: { open: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  return open ? <ChatInput ref={inputRef} /> : null;
}
```

And a ref as an instance variable, for the hold-to-repeat timer on the quantity stepper:

```tsx
const timerRef = useRef<number | null>(null);

function startRepeat() {
  timerRef.current = window.setInterval(() => setQty((q) => q + 1), 150);
}
function stopRepeat() {
  if (timerRef.current !== null) window.clearInterval(timerRef.current);
  timerRef.current = null;
}
```

Storing the timer ID in state would cause a pointless re-render every time it changed, because nothing on screen shows it.

**The rule people miss:** don't read or write `ref.current` during rendering. Refs are invisible to React, so a render that depends on one can show stale output, and React Compiler assumes you follow this rule. Mihir once displayed `renderCount.current` on screen and spent an afternoon wondering why the number lagged one behind.

**What great candidates add:**
- A ref is just a stable `{ current }` object, created once per component instance. A module-level variable, by contrast, is shared by every instance.
- `useRef(new ClipKitPlayer())` constructs a new player on every render (the result is ignored after the first); initialise lazily inside an effect or behind an `if (ref.current === null)` check.
- `useImperativeHandle` exposes a small, deliberate API (`play`, `pause`) instead of the whole DOM node ([Chapter 4](#react-refs)).

**Red flags:**
- Timer IDs or sockets in state.
- Values the user sees stored in refs.
- Writing `forwardRef` in new React 19 code without a reason.

**Follow-up:** *How do you keep the previous value of a prop?*

**Answer:** The classic `usePrevious` hook writes a ref in an effect and reads it during render, which breaks the "no refs during render" rule. The pattern react.dev recommends is to store the previous value in state and compare during render: `const [prevDropId, setPrevDropId] = useState(dropId); if (dropId !== prevDropId) { setPrevDropId(dropId); setSelectedVariant(null); }`. React re-renders immediately, before painting. Often, though, a `key` or a derived value removes the need entirely.

**Follow-up:** *What's a ref callback, and what did React 19 add to it?*

**Answer:** Instead of a ref object, you pass a function that React calls with the DOM node. React 19 lets that function return a **cleanup**, which is perfect for observers:

```tsx
<div
  ref={(node) => {
    if (!node) return;
    const ro = new ResizeObserver(([entry]) => setHeight(entry?.contentRect.height ?? 0));
    ro.observe(node);
    return () => ro.disconnect();
  }}
/>
```

Watch out: an inline callback is a new function every render, so React runs the cleanup and attaches again on each render. Wrap it in `useCallback`, or let React Compiler stabilise it.

**Follow-up:** *Why don't we need `forwardRef` any more?*

**Answer:** In React 19, function components receive `ref` as an ordinary prop, so `function ChatInput({ ref, ...props })` just works. `forwardRef` still works, but react.dev says it will be deprecated in a future release, and codemods exist to remove it. PulseStream deleted dozens of `forwardRef` wrappers during the upgrade in [Chapter 17](#react-architecture).

---

## Sharing state and structuring components

### Q13. What does "lifting state up" mean, and when do you stop?

**Short answer:** When two components need the same changing data, move the state to their **closest common parent** and pass it down as props, together with callbacks to change it. You get one source of truth instead of two copies that drift. You stop lifting when the common parent is so far up that you're drilling props through many layers or re-rendering a huge tree on every change; then you reach for composition, Context or a store.

**Full answer:**

On the Drop page, three components care about quantity: the stepper, the price summary and the Buy button. In month 3 each kept its own copy, and Kunal could see "Qty 3" next to a total for one item. Lifting fixed it:

```mermaid
flowchart TB
  P["DropPurchase<br/>owns qty"]
  S["QtyStepper"]
  T["PriceSummary"]
  B["BuyButton"]
  P -->|"qty and onQtyChange"| S
  P -->|"qty"| T
  P -->|"qty"| B
```

```tsx
// DropPurchase.tsx
import { useState } from "react";

type DropPurchaseProps = { dropId: string; priceInPaise: number; maxPerOrder: number };

export function DropPurchase({ dropId, priceInPaise, maxPerOrder }: DropPurchaseProps) {
  const [qty, setQty] = useState(1);

  function handleQtyChange(next: number) {
    setQty(Math.min(Math.max(next, 1), maxPerOrder)); // the owner enforces the rules
  }

  return (
    <>
      <QtyStepper value={qty} onChange={handleQtyChange} />
      <PriceSummary qty={qty} priceInPaise={priceInPaise} />
      <BuyButton dropId={dropId} qty={qty} />
    </>
  );
}
```

Notice the child gets a **semantic** callback, `onChange(next)`, not the raw setter. The owner can clamp, validate or later swap `useState` for a reducer without touching any child.

**When to stop.** Lifting has two costs:
- **Drilling.** In year 2, PulseBoard passed `creatorId` and `dateRange` through 10 layers of components that didn't use them. That's when [Chapter 7](#react-context-state) brought in Context and a store.
- **Re-render scope.** State at the top re-renders everything below it on every change. Keep state as **low** as possible and lift it only as high as needed. That's called **colocation**.

**What great candidates add:**
- The "controlled component" idea generalises: once a child's important state is lifted, the child is controlled by its parent.
- Composition can remove drilling without Context: pass ready-made elements down as `children` or slot props, so intermediate layers never see the data.
- The inverse move, "push state down", is a performance technique (follow-up 2).

**Red flags:**
- Keeping two copies in sync with `useEffect`.
- Putting everything in a global store "to avoid lifting".
- Lifting all state to the root by default.

**Follow-up:** *Two siblings each keep a copy of `selectedVariant` and sync them with effects. What's wrong with that?*

**Answer:** It renders the stale value first, then fixes it in a second render, so the user can see a frame where the two disagree. Each sync can trigger the other, so it's one bug away from an infinite loop. And it's two sources of truth, so the question "which one is right?" has no answer. Lift it to the common parent and delete both effects.

**Follow-up:** *Lifting the search text to the PulseBoard page makes the 2,000-row table re-render on every keystroke. Fix it.*

**Answer:** Push the fast-changing state down: the search input keeps its own text and only reports a **committed** or debounced query upwards. Or keep the text where it is and render the table from `useDeferredValue(query)` with a memoised table ([Tier 2 Q28](#react-interview-tier2)). Or put the committed query in the URL. A neat trick: a stateful wrapper that receives the heavy table as `children` doesn't re-render it, because the `children` element was created by the wrapper's parent and hasn't changed.

---

### Q14. What is Context, and when should you use it?

**Short answer:** Context lets a parent provide a value to any component below it without passing props through every level. You create it with `createContext`, provide it (React 19 lets you render `<ThemeContext value={theme}>` directly), and read it with `useContext` or `use`. It's ideal for values that are widely needed and change rarely: theme, locale, the signed-in user, a feature-flag client. It's a transport, not a state manager, and every consumer re-renders when the value changes.

**Full answer:**

```tsx
// theme-context.tsx
import { createContext, use, useMemo, useState, type ReactNode } from "react";

type Theme = "light" | "dark";
type ThemeContextValue = { theme: Theme; toggleTheme: () => void };

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const value = useMemo(
    () => ({ theme, toggleTheme: () => setTheme((t) => (t === "light" ? "dark" : "light")) }),
    [theme],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeContextValue {
  const ctx = use(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
```

**How it works.** When a component reads a context, React walks up the tree to the nearest matching provider. When that provider's `value` changes (compared with `Object.is`), React re-renders **every** component that reads it, even through parents wrapped in `memo`. If there's no provider above, the consumer gets the default value passed to `createContext`.

Who re-renders when the theme changes:

```mermaid
flowchart TB
  prov["ThemeProvider<br/>value changes by Object.is"] --> lay["memo Layout<br/>does not read the context, skipped"]
  lay --> head["Header<br/>reads ThemeContext"]
  lay --> card["DropCard<br/>does not read it, skipped"]
  card --> btn["BuyButton<br/>reads ThemeContext"]
  prov -.->|"re-rendered directly,<br/>past the memo boundary"| head
  prov -.->|"re-rendered directly"| btn
```

**Where it went wrong at PulseStream.** In year 2 there was one giant `AppContext` holding the user, the theme, the cart and the **live viewer count**. The viewer count ticked about once a second for every live stream on the page, and every tick re-rendered all 1,400 components that read `AppContext`, even the ones that only wanted the theme. The fix in [Chapter 7](#react-context-state): split contexts by how often they change, memoise provider values, and move high-frequency data into a store with selectors.

**What great candidates add:**
- `<Context value>` as a provider is new in React 19; `Context.Provider` still works.
- `use(Context)` can be called conditionally, unlike `useContext`.
- Wrapping a context in a custom hook that throws outside its provider turns a silent bug into a loud one.
- Since React 19.3, a Server Component can render a `<Context>` provider; reading context still happens in Client Components (check react.dev for the details).

**Red flags:**
- "Context replaces Redux", with no mention of re-render behaviour.
- One context for everything.
- A new object literal as the `value` on every render (unless React Compiler memoises it for you).

**Follow-up:** *You wrapped the consumer's parent in `memo`. Why does the consumer still re-render on every change?*

**Answer:** Because `memo` only stops re-renders caused by a parent re-rendering with equal props. Context updates go straight to the components that read the context, skipping over `memo` boundaries. The only real fixes are to read less (split the context) or to subscribe more precisely (a store with selectors).

**Follow-up:** *Why `createContext<ThemeContextValue | null>(null)` plus a throwing hook, instead of a default object?*

**Answer:** A default like `{ theme: "light", toggleTheme: () => {} }` hides a missing provider: the toggle silently does nothing, and you debug the wrong thing for an hour. `null` plus a throw fails loudly at the exact component that's outside the provider. A real default is fine when it's genuinely usable standalone, such as a locale of `"en-IN"`.

---

### Q15. Composition vs inheritance: why does React prefer composition?

**Short answer:** React components reuse UI by **containing** other components (through `children`, slot props and compound components) and reuse logic through **custom hooks**, not by extending base classes. Composition keeps components flat, explicit and easy to type; inheritance hides behaviour in parent classes and couples everything to one hierarchy. In modern React you essentially never write `class ProductCard extends BaseCard`.

**Full answer:**

Month 2: the `ProductCard` had 23 boolean props: `isCompact`, `showBadge`, `hasTimer`, `isDropCard` and so on. Someone tried `class CompactProductCard extends ProductCard` to override one method, and the next change to the base class broke three subclasses. Avni and Tejas rebuilt it as **compound components**: small parts that share state through Context and that callers arrange as they like.

```tsx
// Drop.tsx
import { createContext, use, type ReactNode } from "react";

type DropData = { id: string; title: string; imageUrl: string; endsAt: string; left: number };

const DropContext = createContext<DropData | null>(null);

function useDrop(): DropData {
  const drop = use(DropContext);
  if (!drop) throw new Error("Drop parts must be rendered inside Drop.Root");
  return drop;
}

function Root({ drop, children }: { drop: DropData; children: ReactNode }) {
  return (
    <DropContext value={drop}>
      <article className="drop">{children}</article>
    </DropContext>
  );
}

function Media() {
  const { imageUrl, title } = useDrop();
  return <img src={imageUrl} alt={title} />;
}

function Timer() {
  const { endsAt } = useDrop();
  return <time dateTime={endsAt}>Ends at {endsAt.slice(11, 16)} UTC</time>;
}

function BuyButton() {
  const { left } = useDrop();
  return (
    <button type="button" disabled={left === 0}>
      {left === 0 ? "Sold out" : "Buy now"}
    </button>
  );
}

export const Drop = { Root, Media, Timer, BuyButton };
```

```tsx
// a compact card is just a different arrangement, not a subclass
<Drop.Root drop={drop}>
  <Drop.Media />
  <Drop.BuyButton />
</Drop.Root>
```

**The composition toolbox** (full tour in [Chapter 2](#react-components)):

| Tool | Use it for | PulseStream example |
|---|---|---|
| `children` | "Put anything inside me" | `Card` wrapping any content |
| Slot props | Several named holes | `PageLayout` with `header` and `sidebar` |
| Compound components | Related parts sharing state | `Drop.Root`, `Drop.Timer` |
| Render props | The child decides what items exist | A virtual list's `renderRow` |
| Custom hooks | Sharing logic, not UI | `useFollow(creatorId)` |
| Variant unions | Mutually exclusive looks | `variant: "compact" or "hero"` instead of booleans |

**Legacy vs modern.** Before hooks, logic reuse meant **higher-order components** (`withAuth(Profile)`) and render props. HOCs caused "wrapper hell" in DevTools, prop-name collisions and painful typing. Hooks replaced most of them. Class components survive mainly for Error Boundaries (Q17).

**What great candidates add:**
- Boolean props that combine into impossible states (`isCompact` and `isHero` at once) are a design smell; use a variant union or composition.
- Inversion of control: the component provides structure, the caller provides content.
- The Angular track solves the same problem with content projection, which is close to React's `children` and slots.

**Red flags:**
- A `BaseComponent` class hierarchy.
- APIs built on `cloneElement` that inject props into children.
- Adding a 24th boolean.

**Follow-up:** *When are boolean props fine, and when are they a smell?*

**Answer:** They're fine for genuinely independent toggles that any combination of which makes sense, like `disabled` or `loading`. They're a smell when they're really one choice spread across several flags (`isCompact`, `isHero`, `isMini`), because the type then allows combinations that make no sense. Replace them with one `variant` prop typed as a union, or with composition.

**Follow-up:** *How would you share "follow creator" behaviour between the profile header and the feed card, which look completely different?*

**Answer:** A custom hook, `useFollow(creatorId)`, which wraps the query and mutation (TanStack Query in [Chapter 8](#react-server-state)) and returns `{ isFollowing, toggle, isPending }`. Each component renders its own UI. Not a base class and not an HOC: the logic is shared, the markup isn't.

---

### Q16. What are fragments and portals, and when do you need them?

**Short answer:** A **fragment** groups children without adding a DOM element: `<>...</>`, or `<Fragment key={id}>` inside a `map`. A **portal** renders children into a different DOM node (often `document.body`) while keeping them at the same place in the **React** tree, so context, state and event bubbling still follow React's tree. Use portals for modals, toasts and popovers that must escape `overflow: hidden` or a stacking context.

**Full answer:**

**Fragments** exist because a component returns one value, but some HTML structures forbid wrapper elements: `tr` must sit directly in `tbody`, and `dt`/`dd` pairs must sit directly in a `dl`.

```tsx
// DropFaq.tsx
import { Fragment } from "react";

type FaqItem = { id: string; question: string; answer: string };

export function DropFaq({ items }: { items: FaqItem[] }) {
  return (
    <dl>
      {items.map((item) => (
        <Fragment key={item.id}>
          <dt>{item.question}</dt>
          <dd>{item.answer}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
```

Since React 19.3, **Fragment refs** are stable: `<Fragment ref={...}>` gives you a `FragmentInstance` that lets you work with the fragment's DOM children (for example, observing them or managing focus) without adding a wrapper element. Shape only — check react.dev for the exact methods.

**Portals.** The checkout modal is rendered from deep inside the Drop card, whose container has `overflow: hidden`. Rendered in place, the modal got clipped. Rendered through a portal, it escapes:

```tsx
// CheckoutModal.tsx
import { createPortal } from "react-dom";
import type { ReactNode } from "react";

type CheckoutModalProps = { open: boolean; onClose: () => void; children: ReactNode };

export function CheckoutModal({ open, onClose, children }: CheckoutModalProps) {
  if (!open) return null;
  return createPortal(
    <div className="backdrop" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Checkout" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
```

```mermaid
flowchart LR
  subgraph RT["React tree"]
    A["DropPage"] --> B["DropCard"] --> C["CheckoutModal"] --> D["PayFlex form"]
  end
  subgraph DT["DOM tree"]
    E["body"] --> F["div root"] --> G["DropCard markup"]
    E --> H["div backdrop"] --> I["PayFlex form markup"]
  end
  D -.->|"rendered into"| I
```

Context from `DropPage` still reaches the PayFlex form, and clicks inside the modal still bubble to `DropCard`'s React handlers, even though in the DOM the modal is a child of `body`.

**What great candidates add:**
- `document` doesn't exist during server rendering, so portals to `document.body` must only render on the client.
- A modal needs focus management: move focus in, trap it, restore it on close, and make the background inert ([Chapter 13](#react-a11y-design-system)).

**Red flags:**
- Wrapping everything in `div`s ("div soup"), which breaks tables, lists and flex or grid layouts.
- z-index wars instead of a portal.
- A modal with no focus handling.

**Follow-up:** *A click inside the portalled checkout modal also triggers the Drop card's `onClick`, which navigates away. Why?*

**Answer:** Because React propagates events along the React tree, and the modal is a React child of the card. The DOM structure doesn't matter to React's dispatch. Stop propagation at the modal's root, or move the card's click handling to a specific element (a "view details" link) instead of the whole card.

**Follow-up:** *Can you put a `key` on the short `<>` syntax?*

**Answer:** No. Use `<Fragment key={item.id}>`. The short syntax can't take any attributes, which is also why Fragment refs need the long form.

**Follow-up:** *Do you still need a portal for a modal today?*

**Answer:** Often not. A native `dialog` with `showModal()` gets the top layer, a backdrop, Escape handling and an inert background. You still sync its open state with React (call `showModal()` and `close()` from an effect or ref), and you still need portals for toasts, for design systems built around them, and for content that must live in a specific container. Check browser support for your audience, as always.

---

## Errors, React 19 and the modern baseline

### Q17. What is an Error Boundary, and what doesn't it catch?

**Short answer:** An Error Boundary is a component that catches errors thrown while rendering its children (and in their lifecycle methods and effects) and shows a fallback instead of letting React unmount the whole app. It must be a **class component** with `static getDerivedStateFromError` (to switch to the fallback) and/or `componentDidCatch` (to log). It doesn't catch errors in event handlers, in asynchronous code such as `setTimeout` or a promise callback, or in the boundary itself.

**Full answer:**

During a year 3 Drop, a malformed chat message with a `null` author crashed `ChatMessageRow`. With no boundary, React did what it has done since React 16 for uncaught render errors: it unmounted the entire tree. Kunal saw a blank white page, and the Buy button vanished with it, mid-Drop.

```tsx
// ErrorBoundary.tsx — the one class component we keep
import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  fallback: ReactNode;
  onError?: (error: unknown, info: ErrorInfo) => void;
  children: ReactNode;
};

type ErrorBoundaryState = { hasError: boolean };

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError?.(error, info); // send to Application Insights, with the component stack
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}
```

```tsx
// DropPage.tsx — boundaries around independent widgets
<ErrorBoundary key={dropId} fallback={<p>Chat is taking a break. The Drop is still live.</p>}>
  <LiveChat dropId={dropId} />
</ErrorBoundary>
```

**Placement is a product decision.** One boundary at the root gives you a nicer crash page and nothing else. PulseStream wraps each independent widget (chat, video player, recommendations) so a failure in one never takes down checkout. The `key={dropId}` resets the boundary when Kunal moves to another Drop.

The year 3 crash with the boundaries in place:

```mermaid
flowchart TB
  page["DropPage"] --> b1["ErrorBoundary around LiveChat<br/>key is dropId"]
  page --> b2["ErrorBoundary around<br/>the video player"]
  page --> b3["ErrorBoundary around<br/>recommendations"]
  page --> buy["Buy button and checkout<br/>keep working"]
  b1 --> chat["LiveChat"]
  chat --> row["ChatMessageRow<br/>throws on a null author"]
  row -.->|"render error goes to<br/>the nearest boundary"| b1
  b1 -.->|"renders"| fb["Fallback<br/>Chat is taking a break"]
```

**What it doesn't catch, and what to do instead:**

| Error source | Caught? | What to do |
|---|---|---|
| Rendering, lifecycle methods, effects of children | Yes | Boundary plus fallback |
| Event handlers (`onClick`) | No | `try`/`catch` in the handler and set error state |
| `setTimeout`, promise callbacks outside render | No | Handle the rejection and set state |
| The boundary's own render | No | The next boundary up catches it |
| A rejected promise read with `use()` | Yes | Boundary around the Suspense boundary |

**What great candidates add:**
- React 19 added root options to `createRoot`, `onCaughtError` and `onUncaughtError` (next to `onRecoverableError`), which are a clean place to report errors centrally (check react.dev for the signatures).
- Next.js turns an `error.tsx` file into a boundary for a route segment ([Chapter 12](#react-server-components)).
- The widely used `react-error-boundary` package saves you writing the class and adds reset helpers (check its docs).

**Red flags:**
- One boundary at the root, or none.
- Believing boundaries catch errors in click handlers.
- A fallback with no way to retry and no logging.

**Follow-up:** *The Buy handler throws when PayFlex is down. Will the boundary catch it?*

**Answer:** No: it's an event handler. Catch it in the handler and show an inline, retryable message next to the button; for checkout that's the better user experience anyway. If you do want a boundary to render it, React 19 sends errors thrown inside a transition (an Action passed to `startTransition`) to the nearest Error Boundary, and libraries offer a `showBoundary` helper. Check react.dev's `useTransition` page for the exact behaviour.

**Follow-up:** *Why is an Error Boundary still a class in React 19?*

**Answer:** Because the API for catching render errors is still the class lifecycle pair, `getDerivedStateFromError` and `componentDidCatch`; there's no built-in hook equivalent in the react.dev reference as of 19.3. In practice you write one small class (or use a library) and everything else stays a function component.

**Follow-up:** *How does the user retry after the fallback appears?*

**Answer:** Reset the boundary. Changing its `key` remounts it with a clean state; or give the fallback a "Try again" button that clears `hasError`. If the failure came from a TanStack Query in Suspense mode, also reset the query's error state (`QueryErrorResetBoundary` exists for exactly this), otherwise the retry immediately rethrows the cached error.

---

### Q18. What does React 19 change that every React developer should know?

**Short answer:** Four changes affect daily code. `ref` is a regular prop for function components, so `forwardRef` is no longer needed. **Actions**: async functions in transitions, with `useActionState`, `useFormStatus`, `useOptimistic` and `<form action={fn}>`, handle pending, error and optimistic states for you. `use()` reads a promise or a context, and can be called conditionally. And `<Context value>` works as a provider. Also: document metadata hoisting, ref cleanup functions, and removals (`propTypes` and `defaultProps` checks on function components, string refs, legacy context, `ReactDOM.render`). The latest release is 19.3.1 (October 2026).

**Full answer:**

| Feature | Before | React 19 |
|---|---|---|
| Refs on your components | `forwardRef((props, ref) => ...)` | `function Input({ ref })` |
| Form submission | `onSubmit`, `preventDefault`, manual `isLoading` state | `<form action={fn}>` plus `useActionState` |
| Pending state inside a form | Prop drilling `isSubmitting` | `useFormStatus()` in any child |
| Optimistic UI | Hand-rolled state and rollback | `useOptimistic` |
| Reading a context | `useContext`, top level only | `use(Context)`, conditionally allowed |
| Providing a context | `<ThemeContext.Provider value>` | `<ThemeContext value>` |
| Page title | An effect setting `document.title` | Render `<title>` anywhere; React hoists it |
| Ref callback teardown | Called again with `null` | Return a cleanup function |

Here's the comment report form as a React 19 Action:

```tsx
// ReportCommentForm.tsx
import { useActionState, useId } from "react";
import { useFormStatus } from "react-dom";
import { reportComment } from "./api";

type ReportState = { status: "idle" } | { status: "sent" } | { status: "error"; message: string };

function SubmitButton() {
  const { pending } = useFormStatus(); // reads the parent form's status
  return (
    <button type="submit" disabled={pending}>
      {pending ? "Sending…" : "Report"}
    </button>
  );
}

export function ReportCommentForm({ commentId }: { commentId: string }) {
  const reasonId = useId();
  const [state, formAction] = useActionState(
    async (_prev: ReportState, formData: FormData): Promise<ReportState> => {
      try {
        await reportComment(commentId, String(formData.get("reason")));
        return { status: "sent" };
      } catch {
        return { status: "error", message: "We couldn't send that. Please try again." };
      }
    },
    { status: "idle" },
  );

  if (state.status === "sent") return <p>Thanks. A moderator will review it.</p>;

  return (
    <form action={formAction}>
      <label htmlFor={reasonId}>Why are you reporting this?</label>
      <select id={reasonId} name="reason" defaultValue="spam">
        <option value="spam">Spam or scam link</option>
        <option value="abuse">Abuse</option>
      </select>
      <SubmitButton />
      {state.status === "error" && <p role="alert">{state.message}</p>}
    </form>
  );
}
```

What happens when Kunal submits that form:

```mermaid
sequenceDiagram
  participant K as Kunal
  participant F as Report form
  participant B as SubmitButton
  participant A as Action
  participant API as API
  K->>F: Submits
  F->>A: Runs in a transition
  F-->>B: pending, button disabled
  A->>API: reportComment
  alt Success
    API-->>A: OK
    A-->>F: status sent
    F-->>K: Thank-you message
  else Failure
    API-->>A: Throws
    A-->>F: status error
    F-->>K: Alert to try again
  end
```

And `use` reading a promise, which suspends until it resolves:

```tsx
// CreatorBio.tsx
import { use } from "react";

export function CreatorBio({ bioPromise }: { bioPromise: Promise<string> }) {
  const bio = use(bioPromise); // suspends; the nearest Suspense boundary shows the fallback
  return <p>{bio}</p>;
}
```

The promise must come from somewhere stable (a Server Component, a cache or a data library), not be created during render, or every render starts a new request.

**Around it:** React 19.2 (October 2025) added `<Activity>`, `useEffectEvent` and Performance Tracks; 19.3 made `<ViewTransition>` and Fragment refs stable; React Compiler 1.0 (October 2025) memoises automatically at build time; and the React Foundation launched under the Linux Foundation on 24 February 2026.

**What great candidates add:**
- Actions run inside transitions, so the UI stays responsive and `isPending` comes for free; errors thrown in them reach Error Boundaries.
- Actions don't need a server. Any async function works; Server Functions (`"use server"`) are a framework feature on top ([Chapter 12](#react-server-components)).
- `react-test-renderer` is deprecated; use React Testing Library ([Chapter 14](#react-testing)).

**Red flags:**
- "React 19 is about Server Components" and nothing else.
- Still writing `forwardRef` everywhere in new code.
- Creating promises inside render and passing them to `use`.

**Follow-up:** *Do Actions require Next.js or a server?*

**Answer:** No. `<form action={fn}>`, `useActionState` and `useTransition` with async functions all work in a plain Vite SPA like PulseBoard, calling your API with `fetch`. Next.js adds **Server Functions**, which let the action run on the server and let forms submit before JavaScript loads. Those are public HTTP endpoints, so they need authentication and input validation like any API, a lesson the React2Shell advisory of December 2025 drove home ([Chapter 15](#react-security)).

**Follow-up:** *What's the catch with `use(promise)`?*

**Answer:** Promise identity. If you write `use(fetch(url).then((r) => r.json()))` in a Client Component, each render creates a new promise, React suspends again, and you loop or refetch endlessly. The promise must be cached: created in a Server Component and passed down, held by a data library, or memoised in a cache keyed by its inputs. Rejections go to the nearest Error Boundary, and react.dev says `use` can't be wrapped in `try`/`catch`.

**Follow-up:** *How would you plan PulseBoard's React 18 to 19 upgrade?*

**Answer:** Step 1, upgrade to React 18.3, which adds warnings for everything 19 removes, and fix them. Step 2, run the official codemods (string refs, `ReactDOM.render` to `createRoot`, `forwardRef` removal) and update the type packages. Step 3, replace `defaultProps` on function components with parameter defaults, and legacy context with `createContext`. Step 4, move tests off `react-test-renderer`. Then adopt Actions and `use` gradually, feature by feature, behind tests. The full playbook is in [Chapter 17](#react-architecture).

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| What does JSX compile to? | `jsx()` calls from `react/jsx-runtime` that return plain element objects |
| Why not `key={index}`? | Inserts and deletes shift indexes, so state sticks to the wrong rows |
| What renders as nothing? | `null`, `undefined`, `true` and `false`; `0` renders as "0" |
| Since when is batching automatic everywhere? | React 18 with `createRoot` |
| Where does React attach event listeners? | The root container (since React 17) |
| Hooks are identified by…? | Call order within the component |
| When does an effect's cleanup run? | Before the next setup with changed dependencies, and on unmount |
| Does Strict Mode affect production? | No, it's development-only |
| Ref change triggers a re-render? | No |
| What re-renders a context consumer? | The provider's `value` changing by `Object.is`, even through `memo` |
| Fragment that takes a key? | `<Fragment key={id}>`, not `<>` |
| Events inside a portal bubble along…? | The React tree, not the DOM tree |
| Error Boundaries catch click-handler errors? | No |
| `forwardRef` in React 19? | Not needed: `ref` is a regular prop |
| `defaultProps` on function components in 19? | Removed: use parameter defaults |

## Sources

- react.dev, Learn: [Rendering Lists](https://react.dev/learn/rendering-lists), [Responding to Events](https://react.dev/learn/responding-to-events), [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates), [Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state), [Sharing State Between Components](https://react.dev/learn/sharing-state-between-components), [Passing Data Deeply with Context](https://react.dev/learn/passing-data-deeply-with-context), [Referencing Values with Refs](https://react.dev/learn/referencing-values-with-refs), [Synchronizing with Effects](https://react.dev/learn/synchronizing-with-effects).
- react.dev, Reference: [Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks), [StrictMode](https://react.dev/reference/react/StrictMode), [Fragment](https://react.dev/reference/react/Fragment), [createPortal](https://react.dev/reference/react-dom/createPortal), [Component (error boundaries)](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary), [input](https://react.dev/reference/react-dom/components/input), [use](https://react.dev/reference/react/use), [useActionState](https://react.dev/reference/react/useActionState).
- The React blog: [React v19](https://react.dev/blog/2024/12/05/react-19), [React 19.2](https://react.dev/blog/2025/10/01/react-19-2), [React v18.0](https://react.dev/blog/2022/03/29/react-v18), and the legacy posts on [React 17's event delegation](https://legacy.reactjs.org/blog/2020/08/10/react-v17-rc.html) and [the new JSX transform](https://legacy.reactjs.org/blog/2020/09/22/introducing-the-new-jsx-transform.html).
- [React Compiler](https://react.dev/learn/react-compiler); MDN, [the dialog element](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog); WAI-ARIA APG, [Dialog (Modal) pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).

**Next:** [Interview bank · Tier 2, closures, rendering, state and data](#react-interview-tier2) (Q19–Q40).
