---
title: Interview bank · Tier 1, core React, JSX and hooks
track: React
date: 2026-12-01
summary: Eighteen core React questions, from declarative UI and what JSX compiles to, through keys, effects, refs and Context, to Error Boundaries, Strict Mode and React 19 basics. Each has a short answer, a PulseStream answer, red flags and likely follow-up questions.
---

"Why do lists need keys?" asks the interviewer. The candidate smiles, because this one is easy. The answer is right, and it takes eight seconds. "Fine," says the interviewer. "And now somebody deletes the second comment."

The 18 questions here are short, and the second question behind each one is not. Practise both, and you can start with one clear sentence and still have more to say.

## Learning objectives

After reading this page, you'll be able to:

- Explain declarative UI, JSX, components, props and state in plain words.
- Say why keys matter and what goes wrong with index keys.
- Describe how effects, refs and Context work and when to use each.
- Name the important changes in React 19.
- Answer with a short sentence first, then go deeper.

## In short

This is part 1 of the React interview bank: **Q1–Q18, core React, JSX and hooks**. Every React interview starts with these questions. They often decide how the rest of the hour goes.

Each question gives you:

- a short answer that you can say in 20 seconds;
- a full answer based on PulseStream;
- what great candidates add;
- red flags (bad signs) that interviewers listen for;
- the follow-up questions they will ask next.

> **Aha!** Tier 1 questions are not "easy" questions. They are *basic foundation* questions. "Why do lists need keys?" sounds like a junior question. Then the interviewer asks what happens to a half-typed reply when a moderator deletes the comment above it. Now it is about reconciliation (how React compares old and new), component identity and who owns the state, all at once.

## How to use this bank

### How answers are scored

Interviewers at this level rarely check if you can repeat a definition. They check five things:

| What they score | How a good answer sounds |
|---|---|
| **Clarity** | You give the one-sentence answer first, then go deeper only when asked. |
| **Mechanism** | You can explain what React does inside: render, commit, closures, call order, not only the API name. |
| **Code fluency** | You can write the five-line example on a whiteboard, with types, without using old patterns. |
| **Edge cases** | You say what breaks (index keys, missing cleanup, `0 &&`) before they ask. |
| **Modern React** | You know what changed in React 18 and 19 and what is now legacy: `forwardRef`, `defaultProps`, Create React App, string refs. |

"Keys are for the comparison, and for speed, and React warns you, and Meera once used the index," says one candidate, almost without a breath.

"A key tells React which item is which," says another, and stops.

The second answer gets more points for clarity, and the interviewer can choose where to go deeper.

### The answer framework

Use the same six steps for almost every question. A short question gets a sentence for each step. A big one gets a minute for each step.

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
| **Tier 1 (this page)** | Q1–Q18 | Core React, JSX and hooks: what every React developer must know |
| [Tier 2](#react-interview-tier2) | Q19–Q40 | Closures, rendering, state and data: snapshots, effects, re-renders, TanStack Query, hydration, testing |
| [Tier 3](#react-interview-tier3) | Principal level | Architecture, migrations, performance budgets, Server Components, security and team-scale decisions |
| [Practical](#react-interview-practical) | Hands-on | Live coding, debugging broken components and frontend system design rounds |

The answers use the PulseStream story from [The PulseStream frontend story](#react-story). There are two apps:

- **PulseStream Web**, the public viewer app with the feed, live Drop pages, chat and checkout;
- **PulseBoard**, the analytics dashboard for creators.

You will meet:

- Meera (the CTO who wrote the first `App.tsx`, 1,800 lines long);
- Karan (the first frontend hire);
- Rohan (the junior developer whose bugs teach the best lessons);
- Simran (design systems and accessibility);
- Raju, the viewer in Pune who always finds the bug first.

For quick syntax checks, keep the [Modern React cheat sheet](#react-cheatsheet) open.

"I know this one," you think, and you scroll on. Say it aloud, and it often ends after half a sentence: "A key is something that React needs for..."

> **Try this yourself:** Hide the full answer. Read only the question, and say your answer out loud with a timer. Aim for 20 seconds for the short version and 2–3 minutes for the full one. Then read the follow-ups and answer those too. This is what the real interview is like.

---

## The React mental model

### Q1. What is React, and what does "declarative UI" actually mean?

> **The idea:** Think of the screen as a result of your data. You say what it should show, and React makes the page match.

**Short answer:** React is a JavaScript library for building user interfaces from components. You describe how the screen should look for the current data. React works out which DOM changes are needed.

"Declarative" means you write "with this state, the screen looks like this". You do not write "find this element, change its text, add that class, remove that row".

**Full answer:**

Go back to PulseStream's launch week. Meera's first prototype updated the live comments panel **imperatively** (step by step, by hand). Every socket event changed the DOM directly.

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

By the end of the first live Drop, the header said "41 comments" and the list showed 39. Every new event type (edit, pin, like) needed more hand-written DOM code. Each new piece was one more way for the screen to stop matching the data.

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

The count and the list cannot disagree, because both come from the same array on every render. You change the data, and React changes the screen.

Inside, every update runs the same loop:

```mermaid
flowchart LR
  S["State and props"] --> R["Render phase<br/>call components, build element tree"]
  R --> D["Reconcile<br/>compare with the previous tree"]
  D --> C["Commit phase<br/>apply the minimal DOM changes"]
  C --> P["Screen"]
  P -.->|"user event or socket message"| S
```

- **Render** means React calls your component functions. It only calculates. It does not touch the DOM.
- **Reconciliation** compares the new tree of elements with the previous one to find what changed.
- **Commit** puts those changes into the real DOM and then runs effects.
- **Fiber** is React's internal design since React 16. It splits rendering into small pieces of work, so React can pause, reorder and continue. This makes concurrent features such as transitions possible. The full explanation is in [Chapter 1](#react-how-it-works).

**What great candidates add:**
- "UI is a function of state" is the main idea. The virtual DOM is only one way to build it.
- React itself is the component model and the reconciler. `react-dom` is one renderer. React Native draws the same kind of components as native views.
- Data flows one way: down through props. Changes go back up through callbacks.

**Red flags:**
- "React is fast because of the virtual DOM" as the whole answer.
- Believing that React builds the whole page's DOM again on every update.
- Not saying that state drives the screen.

**Follow-up:** *Is the virtual DOM faster than updating the DOM by hand?*

**Answer:** Not by itself. A perfectly aimed manual update is as fast or faster, because React adds the cost of rendering and comparing. React gives you a simple way to write code: you *write* as if everything renders again, and it is fast enough and stays correct.

Svelte and Solid show that you can work without a virtual DOM, using compile-time or fine-grained reactivity. React chooses this programming style, plus scheduling (Fiber priorities, transitions), plus build-time memoisation from React Compiler 1.0.

**Follow-up:** *What does "one-way data flow" give you in practice?*

**Answer:** You can predict what happens. If the Drop counter shows the wrong number, you look up the tree for the component that owns that state. The only way to change it is through the owner's setter.

There is no two-way binding where a child silently writes into the parent's data. Angular's two-way binding is handy for forms. React makes the write path clear: the child calls `onChange`, and the parent decides.

**Follow-up:** *If React is "just a library", why does react.dev push you towards frameworks?*

**Answer:** Because a real production app needs routing, data loading without waterfalls (requests one after another), code splitting, server rendering and a build pipeline. Connecting all these well is hard. Create React App was deprecated on 14 February 2025. react.dev now points new apps to a framework, or to a build tool such as Vite, Parcel or Rsbuild if you want to put the pieces together yourself.

PulseStream uses both ways: PulseBoard is a Vite SPA, and PulseStream Web moved to Next.js in [Chapter 12](#react-server-components).

---

### Q2. What is JSX, and what does it compile to?

> **The idea:** JSX is a short way to write function calls. Each call only describes a piece of the screen, so nothing is drawn yet.

**Short answer:** JSX is a syntax for creating React elements. A compiler (TypeScript, Babel, SWC or esbuild) turns `<Badge tone="drop">Live</Badge>` into a function call. With the automatic runtime from React 17, that call is `jsx(Badge, { tone: "drop", children: "Live" })`, imported from `react/jsx-runtime`. It returns a simple object that describes the UI. JSX is not HTML, the browser never sees it, and creating an element does not draw anything.

**Full answer:**

Here is a tiny component from the Drop page:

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

And about what the compiler produces:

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

Calling `_jsx` creates a **React element**. It is an object that cannot be changed. It has a `type` (`"span"`, or a component function), `props`, a `key`, and an internal mark that says "this is a React element". Nothing is drawn yet. React reads these objects later, during rendering.

Several JSX rules come directly from this compile step:

| JSX rule | Why it exists |
|---|---|
| One root per return | A function returns one value, so you wrap siblings (items side by side) in a fragment: `<>...</>` |
| `className`, `htmlFor` | Props map to DOM properties, and `class` and `for` are reserved words in JavaScript |
| Only expressions inside `{}` | Children become values in an object, so `if` and `for` do not fit. Use ternaries, `&&` and `map` |
| Component names start with a capital letter | A lowercase name compiles to a string (`"span"`). A capital name compiles to a variable (`Badge`) |
| `style={{ color: "red" }}` | `style` takes an object, not a CSS string |

Before React 17, the old transform compiled to `React.createElement(...)`. That is why every file once needed `import React from "react"`. The automatic runtime imports what it needs itself.

**What great candidates add:**
- `key` is not a normal prop. It is passed separately (`jsx(type, props, key)`) and your component never receives it.
- JSX escapes strings, so `{comment.text}` with `<script>` inside appears as harmless text. This is a real XSS (injected script) defence, but it has known holes: `dangerouslySetInnerHTML`, URLs in `href` that users control, and spreading untrusted objects onto DOM elements. See [Chapter 15](#react-security).
- Other libraries also use JSX (Preact, Solid) through `jsxImportSource`, with completely different runtimes.

**Red flags:**
- "JSX is HTML inside JavaScript."
- "The browser understands JSX."
- Thinking `<Comments />` calls the component immediately.

**Follow-up:** *What's the difference between `<CommentList />` and calling `CommentList()` directly?*

**Answer:** `<CommentList />` creates an element. React calls the function later, as its own component. It has its own fiber, its own state and its own identity in the tree. If you call `CommentList()` directly, its code runs as part of the parent:

- its hooks become the parent's hooks, so a conditional call breaks the Rules of Hooks;
- it cannot be memoised on its own;
- it does not appear in DevTools;
- Error Boundaries and Suspense cannot treat it as one unit.

The Rules of React say clearly: never call component functions directly.

**Follow-up:** *Is JSX safe from XSS by default?*

**Answer:** For text, yes: React escapes strings before it inserts them. It is not safe for:

- HTML that you insert with `dangerouslySetInnerHTML` (clean it with DOMPurify first);
- URLs (check the scheme of a creator's "website" link before you put it in `href`);
- spreading an untrusted object of props onto a DOM element.

On the server, putting data into a script tag also needs correct escaping. PulseStream learned this the hard way with a creator bio in [Chapter 15](#react-security).

---

### Q3. What are components and props? Why are props read-only, and what is `children`?

> **The idea:** A component is a function, and props are what you pass into it. The parent owns that data, so the child may read it but not change it.

**Short answer:** A component is a function that takes props and returns React elements. Props are the inputs that a parent passes down. They are read-only because rendering must be pure: the same props and state must give the same output, and the parent owns that data.

`children` is just a prop that holds what you put between the tags. It is React's main tool for composition (building big parts from small ones).

**Full answer:**

In month 2, Simran found **14 copies of "Card"** in the PulseStream code, and a `ProductCard` with 23 true/false props. The fix started with one small, honest component:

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

Note the habits here:

- props typed with `type`;
- default values written as parameter defaults (React 19 removed `defaultProps` for function components);
- a named export.

We do not use `React.FC`. In older type definitions it silently added a `children` prop to every component (removed in the React 18 types). It is awkward with generics. Typing the props parameter directly is simpler and just as safe.

**Why props are read-only.** React may call your component more than once for the same update, throw a render away, or render in the background (concurrent rendering). Strict Mode also renders twice on purpose in development.

If rendering changes its inputs, those repeated calls damage the data. For example, a component that adds a line to the list from its parent adds two lines when it runs twice. Worse, props often point to the parent's state. So changing them changes the parent's data without telling React.

Rohan had exactly this bug in month 3:

```tsx
// the bug: sorts the parent's array in place
const sorted = props.comments.sort((a, b) => b.likes - a.likes);

// the fix: copy first
const sorted = props.comments.toSorted((a, b) => b.likes - a.likes);
```

The parent's list was reordered without React knowing. The next render compared an array with itself and saw "no change".

**`children` is a prop like any other.** It can be a string, an element, an array, `null`, or even a function (the render-prop pattern). For several named places, use clear props instead: `header`, `footer`, `actions`. See [Chapter 2](#react-components).

**What great candidates add:**
- Props are a snapshot for that render, just like state.
- To send something up, use callback props (`onSelect`). Never change props.
- react.dev lists `Children` and `cloneElement` as legacy (old) APIs. Modern code uses clear slot props and compound components (components designed to work together).

**Red flags:**
- Mutating props, or sorting a prop array in place.
- `defaultProps` on a function component in React 19 code.
- Copying props into state "so I can edit them", with no plan for when the prop changes.

**Follow-up:** *A child needs to change a value it receives as a prop. What do you do?*

**Answer:** Make the change go through the owner. The parent passes `value` and `onChange`, and the child calls `onChange(next)`. This is a controlled component.

Sometimes the child really owns its own copy after it mounts. Then give the prop an honest name (`initialQty`), start local state from it, and reset the child with a `key` when the parent wants a fresh start.

**Follow-up:** *When would you pass a function as a prop instead of `children` elements?*

**Answer:** Use it when the child has data that the parent needs to render. With `children`, the parent creates the elements before the child runs. With a render prop such as `renderRow={(order) => <OrderRow order={order} />}`, the child (for example, a virtualised table) calls it for each row that it shows. Hooks replaced most render props for sharing logic. Render props are still right for "you draw each item, I decide which items exist".

---

### Q4. What's the difference between state and props?

> **The idea:** The key question is who owns a value. Props come from the parent. State belongs to the component itself.

**Short answer:** Props are inputs from the parent: the component reads them but does not own them. State is the component's own memory. You change it only through its setter, and every change asks for a new render.

The same value can be state in a parent and a prop in its child. If you can calculate a value from props or other state, it is neither: calculate it during render.

**Full answer:**

| | Props | State |
|---|---|---|
| Who owns it | The parent | The component itself |
| Who can change it | Only the parent, by rendering again with new props | Only the component, through its setter |
| Triggers a re-render | When the parent re-renders | When the setter is called with a new value |
| Survives re-renders | The parent gives it again each time | React keeps it between renders |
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

`qty` is state in `DropPurchase` and a prop (`value`) in `QtyStepper`. `total` is **derived** (calculated from other values). Storing it in a second piece of state would only let the two disagree.

**Where state really lives.** The component is just a function, so state cannot live inside it. React stores it on the component's **fiber** (React's internal record for one component on screen), at its position in the tree.

Two `QtyStepper` elements in different places have separate state. For example, Raju can choose two caps and one bag, and neither number changes the other. If the same component type stays in the same place, its state survives re-renders. If the type or the `key` changes, React throws the old state away.

**What great candidates add:**
- The rule of **minimal state**: store the fewest values you can, and calculate the rest.
- A third and fourth kind are **server state** and **URL state**. Server state is a cached copy of backend data (see [Chapter 8](#react-server-state)). URL state is filters that should survive a refresh (see [Chapter 9](#react-routing)).
- State is also treated as immutable (never changed in place): you replace it, you do not edit it.

**Red flags:**
- "Props are immutable, state is mutable." Both are treated as immutable.
- `useState(props.user)` and expecting it to follow the prop.
- Storing `total`, `isEmpty` or `filteredList` in state.

**Follow-up:** *You wrote `const [name, setName] = useState(props.initialName)`. The parent later passes a new `initialName`. What happens?*

**Answer:** Nothing. React uses the argument of `useState` only on the first render. Your options, best first:

- Make the component controlled (the parent owns `name`).
- Reset it with `key={creatorId}`, so React creates a fresh copy when the creator changes.

Avoid a `useEffect` that copies the prop into state. It renders once with the old value and again with the new one, and the data flow becomes hard to follow.

**Follow-up:** *Should the Drop's "seconds left" countdown be state?*

**Answer:** Store the server's end time `endsAt` (a prop) and a `now` value that ticks. Calculate "seconds left" from the two. A countdown that you store and reduce every second drifts (slowly becomes wrong).

Browsers slow timers in background tabs. So when Raju comes back after two minutes, a counting-down number is wrong, but `endsAt - now` is always right.

---

## State, lists, inputs and events

### Q5. How does `useState` work, and what is batching?

> **The idea:** Setting state is a request for a new render, not an instant change. React collects the requests from one event and handles them together.

**Short answer:** `useState(initial)` returns the current value and a setter. Calling the setter does not change the variable you already have. It puts an update in a queue and asks React to render again.

On the next render, `useState` returns the new value. React **batches** (groups) all updates from one event into one re-render. Since React 18 (with `createRoot`) it batches everywhere: also in timeouts, promises and native event handlers.

**Full answer:**

Month 3. Rohan built the quantity control with a long-press "repeat" feature. The handler ran `setQty(qty + 1)` three times during the same render. The viewer saw +1, not +3. Each call said "set it to 1 + 1", because `qty` stays the same for that render:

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

[Tier 2 Q20](#react-interview-tier2) and [Chapter 3](#react-state) explain the updater form in detail. The point here is that state is a **snapshot** (a fixed copy) in each render.

**Batching** means that React waits until your event handler finishes. Then it processes all queued updates in one render. For example, one tap on Buy sets four values here, and the screen is drawn twice, not four times:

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

The same tap in React 18 and later, step by step:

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

Two more details that interviewers like:

- **Lazy initialisers.** `useState(readDraft())` calls `readDraft` on *every* render and ignores the result after the first. `useState(() => readDraft())` calls it once.
- **Bail-outs** (skipping work). React compares the new value with the old one using `Object.is`. If you set the same value, React can skip the re-render. That is also why changing an object directly fails. Rohan's `cart.items.push(item); setCart(cart)` passed the same object. React saw no change and the screen did not update. Create a new object instead: `setCart({ ...cart, items: [...cart.items, item] })`.

**What great candidates add:**
- The setter function never changes between renders, so it is safe to leave it out of effect dependencies.
- Updater functions run during the next render, so they must be pure. Strict Mode calls them twice in development to prove it.
- `flushSync` from `react-dom` turns off batching for the rare case where you need the DOM updated at once.

**Red flags:**
- "setState is async" as the whole explanation (you cannot `await` it; React only *schedules* it).
- Expecting `console.log(qty)` right after `setQty(5)` to print 5.
- Mutating arrays or objects held in state.

"setState is asynchronous," says the candidate.

"So you can wait for it?" asks the interviewer.

It was half of the answer, and now the other half is missing.

**Follow-up:** *Can you `await setQty(5)` and then read the new value?*

**Answer:** No. The setter returns `undefined`, and your `qty` constant belongs to the current render forever. If you need the next value, calculate it first: `const next = qty + 1; setQty(next); track("qty_changed", next);`. If you need the DOM after the update, use an effect, a ref callback or, rarely, `flushSync`.

**Follow-up:** *When would you actually use `flushSync`?*

**Answer:** When you must read or use the DOM right after a state change, in the same handler. An example is adding a chat message and then scrolling to the new element: `flushSync(() => setMessages((m) => [...m, msg])); listRef.current?.lastElementChild?.scrollIntoView();`.

It forces a render at once, stops batching and can make the app feel slower. So use it very carefully.

---

### Q6. Why does React need keys in lists, and why do index keys break?

> **The idea:** A key is a name for a list item. If the name is only its position, the name moves to another item when the list changes.

**Short answer:** Keys tell React which item is which between renders. React can then match old children with new ones, and keep each item's state and DOM element with the right data. With `key={index}`, deleting or inserting an item moves every index after it.

So React pairs the wrong component with the wrong data. State, focus and typed input end up on the wrong row.

**Full answer:**

Launch week again. Meera rewrote the comments panel in React. To remove a console warning, she used `key={index}`.

During a live Drop, a moderator deleted a spam comment. Raju was halfway through typing a reply to the comment *below* it. His draft disappeared, and a "liked" heart that he never clicked appeared on a different comment.

Here is what React saw. Each row keeps a "liked" flag and a reply draft in local state:

```text
Before the delete                       After the delete, with key = index
key 0  "Nice drop!"                     key 0  "Nice drop!"            (same instance)
key 1  "FREE SHOES ->"   liked: yes     key 1  "When does it ship?"    reuses key 1's state: liked: yes
key 2  "When does it ship?"             key 2  (gone)                  Raju's draft is destroyed
       draft: "Tomorrow, I think"
```

React matched by key:

- Keys 0 and 1 still exist, so it **reused** those rows and only gave key 1 new props.
- Key 2 disappeared, so it **unmounted** (removed) that row, together with Raju's draft.

React did exactly what the keys said. But the keys described positions, not comments. [Chapter 1](#react-how-it-works) explains reconciliation step by step.

The fix is a fixed identity from the data:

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
- Generate IDs when data is **created** (`crypto.randomUUID()` when Raju posts), never during render.

Index keys are acceptable only for lists that never reorder, filter, insert or delete, and whose items hold no state. A fixed footer menu is one example.

**What great candidates add:**
- Keys are how React identifies items, not a speed hint. Same type and same key means "update". Anything else means "remove and create".
- You can use keys on purpose to reset state: `<ReplyDraft key={commentId} />`.
- Keys aren't passed to the component as a prop; pass the ID separately if the child needs it.

**Red flags:**
- "Keys are just for performance."
- `key={Math.random()}` or `key={crypto.randomUUID()}` in render.
- "I used the index and the warning went away, so it's fine."

**Follow-up:** *The API returns comments without IDs. What now?*

**Answer:** First, ask Amit's team to add them. An ID that the server owns is the right fix. It survives reloading the data, and moderation, likes and replies can point to the same comment.

Until then, give each comment an ID when it **enters** the client (once, when the message arrives on the socket) and store it with the comment. Never create it with random values during render. Be careful with content hashes: two identical "🔥🔥🔥" comments would get the same one.

**Follow-up:** *Why is `key={Math.random()}` so damaging?*

**Answer:** Every render makes new keys. So React removes every row and creates new ones on every render. All local state and focus are lost, every DOM element is created again, every effect runs its cleanup and setup again, and images may flicker. A cheap update becomes a full rebuild of the list.

**Follow-up:** *How can you use a key on purpose?*

**Answer:** Use it to reset a component's state when its identity changes. When Raju moves from one Drop's chat to another, `<ChatComposer key={dropId} />` gives him a new, empty message box. No effect is needed to clear the draft. The same works for an edit form: `<EditDropForm key={drop.id} drop={drop} />` makes sure the form never shows half-edited values from the previous Drop.

---

### Q7. What's the difference between controlled and uncontrolled inputs?

> **The idea:** Someone must hold the current text of an input. In a controlled input React holds it, and in an uncontrolled input the page holds it.

**Short answer:** In a **controlled** input, React state holds the true value. You pass `value` and update the state in `onChange`, so every key press goes through React. In an **uncontrolled** input, the DOM holds the value.

You give a `defaultValue` and read the value when you need it, with a ref or `FormData` on submit. Controlled gives live checks and formatting. Uncontrolled is simpler and cheaper for large forms.

React 19 form Actions make uncontrolled forms a good choice again.

**Full answer:**

The live chat message box needs a character counter, and the Send button must be disabled when the message is empty. So it is controlled:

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

The "Report this comment" form needs the values only on submit. So it is uncontrolled and uses a React 19 form Action:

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

"So uncontrolled inputs are the lazy way," says the candidate.

"Do you need the text while I'm still typing?" asks the interviewer.

"For the character counter, yes. For the report form, only at the end." The other differences:

| | Controlled | Uncontrolled |
|---|---|---|
| Source of truth | React state | The DOM |
| Props you use | `value` / `checked` plus `onChange` | `defaultValue` / `defaultChecked`, `name`, refs |
| Re-renders per keystroke | Yes | No |
| Live validation, masking, dependent fields | Easy | Harder |
| Best for | Small interactive inputs, search boxes, chat | Big forms, file inputs, progressive enhancement (works before JavaScript loads) |

Where the value lives on each key press, in the chat message box and in the report form:

```mermaid
sequenceDiagram
  participant K as Raju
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

A few facts to know by heart:
- React's `onChange` runs on **every key press** (like the native `input` event), not when the field loses focus like the native `change` event.
- `value` without `onChange` gives a read-only input and a warning in the console.
- File inputs are always uncontrolled. Only the user can set their value.
- In a 40-field form where everything is controlled, the whole form renders again on every key press. That is why [Chapter 10](#react-forms) uses React Hook Form, which uses uncontrolled inputs inside.

**What great candidates add:**
- The same controlled and uncontrolled idea applies to your own components (`value` plus `onChange`, or `defaultValue`), not only DOM inputs.
- After a `<form action>` finishes successfully, React 19 resets the form's uncontrolled fields automatically (there's also `requestFormReset` in `react-dom`).
- Uncontrolled forms with Server Functions can submit before JavaScript has loaded. You get progressive enhancement for free (Next.js, [Chapter 12](#react-server-components)).

**Red flags:**
- "Uncontrolled inputs are bad practice."
- Using `defaultValue` and then expecting the field to change when the prop changes (it is only the first value; use a `key` to reset it).
- One `useState` for each field in a 40-field form, without knowing the re-render cost.

**Follow-up:** *Why does React warn "A component is changing an uncontrolled input to be controlled"?*

**Answer:** Because the `value` prop started as `undefined` (React treats this as uncontrolled) and later became a string. The usual cause is `value={creator.bio}` while the bio is still loading. Always pass a value: `value={creator.bio ?? ""}`. Choose one mode for the whole life of the input.

**Follow-up:** *A teammate converts the search box to a `<form action>`, and after each search the box empties itself. Why?*

**Answer:** React 19 resets uncontrolled fields after a form Action finishes without an error. That is perfect for "Report" or "Post comment", but wrong for a search box, where the query should stay. Options:

- make the input controlled;
- keep the query in the URL (`?q=`) and show it from there;
- handle the submit with `onSubmit` and `preventDefault`.

---

### Q8. How do events work in React? What is a synthetic event?

> **The idea:** You write handlers on elements, but React listens in one central place. Your handler gets a wrapper that behaves the same in every browser.

**Short answer:** You attach handlers with camelCase props such as `onClick` and `onChange`. React does not add a listener to every element. Since React 17 it adds one listener for each event type on the **root container**, and calls your handlers as the event moves through the React tree.

Handlers receive a `SyntheticEvent`: a wrapper that works the same in all browsers, with the usual API (`preventDefault`, `stopPropagation`, `target`). The real browser event is in `e.nativeEvent`.

**Full answer:**

```mermaid
flowchart TB
  U["Raju taps Like"] --> B["Native click bubbles up the DOM"]
  B --> R["React's listener on the root container"]
  R --> F["React finds the fiber for the target"]
  F --> CP["Capture phase<br/>onClickCapture handlers, top down"]
  CP --> BP["Bubble phase<br/>onClick handlers, bottom up"]
  BP --> H["Your handler receives a SyntheticEvent"]
```

Each comment row can be clicked (it opens the reply thread). The Like button inside it must not also open the thread:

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

(Simran insisted that "open thread" is a real `button`, not a clickable `li`. You cannot reach a click handler on a list item with the keyboard. See [Chapter 13](#react-a11y-design-system).)

**What changed in React 17**, and why interviewers still ask:
- Listeners moved from `document` to the **root container**. So several React apps (or React versions) can now live on one page. This matters for micro-frontends ([Chapter 17](#react-architecture)).
- **Event pooling was removed.** In React 16 and earlier, the event object was reused. So reading `e.target` inside a `setTimeout` failed unless you called `e.persist()`. Now `e.persist()` does nothing.
- `onScroll` no longer bubbles (moves up to parents), and `onFocus`/`onBlur` use the native `focusin`/`focusout` events inside.

**Events follow the React tree, not the DOM tree.** Take a portal, for example a pop-up window drawn into `document.body`. A click inside it still moves up to the React parent that rendered the portal. This surprises people. See Q16.

**What great candidates add:**
- Work caused by a user action belongs in the event handler, not in an effect that watches state ([Chapter 5](#react-effects)).
- For listeners that React does not manage (window `resize`, `keydown` on `document`), use `addEventListener` inside an effect with a cleanup.
- React registers some listeners, such as `wheel` and touch events, as passive (they cannot block scrolling). So `preventDefault()` in `onWheel` may not work. When you really need it, use a native listener with `{ passive: false }` (check react.dev for your version).

**Red flags:**
- "React attaches a listener to every element."
- `onClick={toggleLike()}`, which calls it during render.
- `return false` to stop the default behaviour (this never worked in React).

**Follow-up:** *The emoji picker closes on outside clicks through a native `document.addEventListener("click", ...)`. After the React 17 upgrade, clicking the Like button (whose handler calls `e.stopPropagation()`) no longer closes the open picker. Why did the upgrade change this?*

**Answer:** Because React now listens at the root container, which is *below* `document`. When the Like handler calls `stopPropagation`, React stops the native event at the root. So the event never reaches `document`, and the picker never hears the outside click.

In React 16, React itself listened on `document`, so other document listeners still ran. Fixes:

- Add the outside-click listener in the capture phase (`addEventListener("click", fn, true)`). It runs before the event reaches the root.
- Call `stopPropagation` only where you really need it.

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

If `onClose` is a new function on every render, this adds the listener again every render. `useEffectEvent` in React 19.2 solves this cleanly ([Tier 2 Q24](#react-interview-tier2)).

---

### Q9. How do you render conditionally and render lists? What are the traps?

> **The idea:** JSX has no special if or loop of its own. You use normal JavaScript, so you must watch for values that show by accident.

**Short answer:** JSX is JavaScript, so you use JavaScript: early `return`s, ternaries, `&&`, `switch` on a status, and `array.map()` for lists, with a key on the outermost element. The traps:

- `{count && ...}` showing the number `0`;
- ternaries inside ternaries that nobody can read;
- keys on the wrong element;
- conditional rendering that removes (and resets) state that you wanted to keep.

**Full answer:**

A Drop has four states. So describe them as a **discriminated union** (a type with a fixed list of shapes) and switch on the status. TypeScript then tells you when a new status is not handled.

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

**The `0` trap.** `false`, `null`, `undefined` and `true` show nothing. `0` and `NaN` appear as text.

```tsx
{unread && <UnreadBadge count={unread} />}      // shows "0" when unread is 0
{unread > 0 && <UnreadBadge count={unread} />}  // correct
```

"Who wrote a zero next to the bell?" asks Simran.

"Nobody," says Rohan. "There's nothing unread, so the count is 0. And React shows it."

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

The key goes on the `li` (the outermost element in the callback), not on `ProductTile` inside it. Never `.sort()` a prop array during render. Use `toSorted()`.

**Conditional rendering unmounts.** `{chatOpen && <LiveChat />}` destroys the state of `LiveChat` every time the panel closes. Raju loses his draft and scroll position. Options:
- Move the draft up to a parent so it survives.
- Hide it with CSS. Everything stays mounted and its effects keep running (the WebSocket stays open).
- Use `<Activity mode="hidden">` (React 19.2). It hides the UI, keeps the state and runs effect cleanups while hidden. When it is visible again, the effects start again.

The life of the chat panel with `<Activity>`, compared with a plain conditional render:

```mermaid
stateDiagram-v2
  state "Visible, effects running" as Visible
  state "Hidden, state kept, effects cleaned up" as Hidden
  state "Unmounted, draft and scroll gone" as Gone
  [*] --> Visible: Raju opens the chat panel
  Visible --> Hidden: Activity mode hidden
  Hidden --> Visible: Activity mode visible, effects set up again
  Visible --> Gone: closed with a conditional render
  Gone --> Visible: reopened with a fresh, empty draft
```

**What great candidates add:**
- When ternaries are nested, create a new component or switch on a status. The goal is code that is easy to read.
- Since React 18 a component may return `undefined` (it used to throw), but `null` reads more clearly.
- The same type in the same position keeps its state, even across "different" branches (first follow-up).

**Red flags:**
- `&&` with a number on the left.
- Sorting in place during render.
- Index keys on a filtered list.

**Follow-up:** *`{isLive ? <ViewerCounter /> : <ViewerCounter />}`: when `isLive` flips, the counter keeps its state. Why, and how do you reset it?*

**Answer:** React sees the same component type in the same position in the tree. So it treats it as the same copy and keeps its state. React cannot see which branch of your ternary created it. To reset, give the branches different keys (`key="live"` and `key="replay"`), or render them in really different positions.

**Follow-up:** *You need to hide the chat panel but keep the draft and scroll position. What are the trade-offs?*

**Answer:**

- CSS `display: none` keeps everything mounted and running, including the chat socket and timers. This uses battery on Geeta's cheap phone.
- Moving state up keeps the draft but loses the scroll position, and the list is created again.
- `<Activity mode="hidden">` keeps state, hides the DOM and runs effect cleanups. So the socket can disconnect while hidden. When shown again, the effects set up again.

For PulseStream's chat, `Activity` was the best choice.

---

## Hooks fundamentals

### Q10. What are the Rules of Hooks, and why do they exist?

> **The idea:** React has no names for your hooks. It only counts them, so they must be called in the same order every time.

**Short answer:** Call hooks only at the **top level** of a function component or a custom hook. Never call them inside conditions, loops, nested functions or after an early return. Never call them from normal functions or class components.

React identifies each hook by its **call order** in the component, not by a name. So the order must be the same on every render. The one exception is `use`, which you may call inside a condition.

**Full answer:**

React keeps a component's hooks as an ordered list on its fiber. On every render, the first hook call reads slot 0, the second reads slot 1, and so on. Here is a component that breaks the rule:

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

On render 2, `useState(false)` for `muted` reads slot 1, which holds an effect. In development, React finds this mismatch and shows an error (messages like "Rendered fewer hooks than expected" or "Rendered more hooks than during the previous render"). The fix is to move the condition **inside** the hook:

```tsx
useEffect(() => {
  if (!isLive) return;
  return subscribeToStock();
}, [isLive]);
```

**Why is it designed like this?** Call order needs no names or keys, it is cheap, and it lets custom hooks combine easily. A custom hook is just more hook calls in the same ordered list.

So `useDropTimer()` can call `useState` and `useEffect` without any registration ([Chapter 6](#react-custom-hooks)). The rule is the price of this simplicity.

**Enforcement.** `eslint-plugin-react-hooks` v6 has the classic rules and the compiler-based rules in its `recommended` preset (flat config: `reactHooks.configs.flat.recommended`). The Rules of Hooks are part of the wider **Rules of React**. Render must be pure. Never change props and state in place. Never call components directly.

React Compiler 1.0 depends on these rules to make your code faster safely.

**What great candidates add:**
- The most common real bug is the early-return form: a `return <Skeleton />` above a hook.
- Custom hooks follow the same rules, because their hook calls join the caller's order.
- You can call `use` inside `if` and loops, but still only in components or hooks. react.dev says not inside `try`/`catch` (use an Error Boundary instead).

**Red flags:**
- "You cannot put hooks in conditions because React says so", with no explanation of how it works.
- `// eslint-disable-next-line react-hooks/rules-of-hooks`.
- Calling hooks inside event handlers.

**Follow-up:** *How do you run a hook "only sometimes", then?*

**Answer:** There are three ways:

- Move the condition inside the hook (as above).
- Use an option that the hook gives you, such as `enabled: Boolean(dropId)` in TanStack Query.
- Move the conditional part into a child component that you render only when needed. Inside that child, the hooks have no condition, so the rule is kept.

**Follow-up:** *Why can `use` be called conditionally when `useContext` can't?*

**Answer:** Because React designed `use` so that it does not need a fixed slot in the hook list. It reads a context or a promise at the moment you call it, and the docs clearly allow it inside conditions and loops.

You can still use it only in components and hooks. A promise that you give it must be the same across renders (Q18).

**Follow-up:** *A helper named `useFormatPrice` calls no hooks. Is it a hook?*

**Answer:** Technically it is just a function. But the name promises that it may call hooks, and the linter applies the Rules of Hooks to its callers. react.dev says: if a function does not call hooks, do not start its name with `use`. Call it `formatPrice`, and you can call it anywhere, also inside conditions.

---

### Q11. What does `useEffect` do, why does cleanup matter, and why does it run twice in development?

> **The idea:** An effect starts something outside React, and its cleanup stops it. Development runs it twice to check that stopping really works.

**Short answer:** `useEffect` keeps a component in step with something outside React (a WebSocket, a timer, a subscription, a third-party widget). It runs after React has committed the render. You return a **cleanup** function that undoes the setup.

React runs it before the effect runs again with new dependencies, and when the component unmounts. In development, **Strict Mode** runs setup, cleanup and setup again on mount, to prove that your cleanup works. Production runs setup once.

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

Think of an effect as **start keeping in step / stop keeping in step**, not "on mount / on unmount":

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

Without the cleanup, moving from Drop A to Drop B leaves the old connection open. Raju sees messages from both rooms mixed together.

**Dependencies** decide when the effect runs again. React compares each one with `Object.is`:
- `[dropId]`: after the first commit, and whenever `dropId` changes.
- `[]`: once after mounting (plus Strict Mode's extra cycle in development).
- No array: after every commit, which is rarely what you want.

You do not *choose* the dependencies. The code chooses them. You must list every value from the component that the effect reads (props, state and values calculated from them). The linter checks this. [Tier 2 Q22](#react-interview-tier2) explains why objects in the array cause loops.

**Strict Mode, the double run.** In month 6, an analytics event fired twice in development, and the team briefly panicked. Strict Mode works only in development and never changes production. On mount, it:
- runs render code twice (component bodies, state initialisers, updater functions) to find impure rendering;
- runs every effect's setup, then its cleanup, then setup again, to catch missing cleanups.

If setup → cleanup → setup leaves the system in the same state as one setup, your effect is correct. The chat above passes: connect, disconnect, connect. An effect that subscribes but never unsubscribes ends with two subscriptions. Strict Mode shows you the duplicate before your users find it.

**What great candidates add:**
- Effects are an **escape hatch** (a way out of React) for external systems. Calculated data, logic caused by events and data loading usually belong elsewhere (Tier 2 Q25).
- Effects usually run after the browser paints. Use `useLayoutEffect` only to measure layout before paint (the comment panel height in [Chapter 4](#react-refs)).
- When an effect loads data, the cleanup cancels the request with an `AbortController`. This also prevents race conditions (an older answer arriving last).

**Red flags:**
- "`useEffect` with `[]` is `componentDidMount`."
- Disabling the dependency lint rule.
- Turning off Strict Mode, or adding a `hasRun` ref, to stop the double run.

**Follow-up:** *Analytics "drop_viewed" fires twice in development. Do you remove Strict Mode?*

**Answer:** No. Production sends it once.

- First check if the double run shows a real problem, such as a subscription with no cleanup.
- For simple send-and-forget analytics, a duplicate in development does no harm. If it bothers you, remove duplicates in your dev analytics view, or send page views from the router's navigation event.
- Do not add a `useRef` "already ran" check. It hides real bugs. It also breaks when a component has a good reason to run its effects again, for example when an `<Activity>` boundary becomes visible again.

**Follow-up:** *What exactly does Strict Mode double-invoke?*

**Answer:** These run twice:

- your component function body;
- the initialiser functions you give to `useState`, `useMemo` and `useReducer`;
- state updater functions and reducers;
- some class component methods.

There is also one extra cleanup-and-setup cycle for effects on mount. Your event handlers do not run twice. All of this happens only in development.

**Follow-up:** *When would you use `useLayoutEffect` instead?*

**Answer:** Use it when you must read the layout (sizes, positions) and update the screen before the user sees it. Examples are placing a tooltip next to the Buy button, or measuring the height of the comment panel.

It runs after the DOM changes but before the browser draws, and it blocks drawing, so keep it short. For everything else, `useEffect` is the default.

---

### Q12. `useRef` vs `useState`: when do you use each?

> **The idea:** Both remember a value between renders. The difference is whether a change should update the screen.

**Short answer:** Both keep a value between renders. Changing **state** causes a re-render, and you read it as a fixed copy for that render. Changing `.current` on a **ref** does not re-render, and you always read the newest value.

Use state for anything the screen shows. Use refs for DOM elements and for values that the screen does not depend on: timer IDs, the ClipKit video player object, an `AbortController`, a WebSocket.

**Full answer:**

Month 5: the chat must focus its input when the side panel opens. In React 19, `ref` is a normal prop for function components, so you do not need a `forwardRef` wrapper:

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

And a ref used as a stored variable, for the hold-to-repeat timer in the quantity control:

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

If you stored the timer ID in state, every change would cause a useless re-render, because nothing on screen shows it. The quantity is different. For example, Raju reads it before he pays, so it belongs in state.

**The rule that people miss:** do not read or write `ref.current` during rendering. React cannot see refs, so a render that depends on one can show old output. React Compiler also expects you to follow this rule. Rohan once showed `renderCount.current` on screen and spent an afternoon asking why the number was one behind.

**What great candidates add:**
- A ref is just a `{ current }` object that stays the same, created once for each component on screen. A variable at module level is shared by all of them.
- `useRef(new ClipKitPlayer())` creates a new player on every render (React ignores it after the first). Create it only when needed, inside an effect or behind an `if (ref.current === null)` check.
- `useImperativeHandle` gives a small, chosen API (`play`, `pause`) instead of the whole DOM element ([Chapter 4](#react-refs)).

**Red flags:**
- Timer IDs or sockets in state.
- Values the user sees stored in refs.
- Using `forwardRef` in new React 19 code for no reason.

**Follow-up:** *How do you keep the previous value of a prop?*

**Answer:** The old `usePrevious` hook writes a ref in an effect and reads it during render. This breaks the "no refs during render" rule. react.dev recommends storing the previous value in state and comparing during render: `const [prevDropId, setPrevDropId] = useState(dropId); if (dropId !== prevDropId) { setPrevDropId(dropId); setSelectedVariant(null); }`.

React renders again at once, before drawing. Often a `key` or a calculated value means you do not need this at all.

**Follow-up:** *What's a ref callback, and what did React 19 add to it?*

**Answer:** You pass a function instead of a ref object, and React calls it with the DOM element. React 19 lets that function return a **cleanup**. This is ideal for observers:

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

Watch out: an inline callback is a new function on every render. So React runs the cleanup and attaches it again on each render. Wrap it in `useCallback`, or let React Compiler keep it stable.

**Follow-up:** *Why don't we need `forwardRef` any more?*

**Answer:** In React 19, function components receive `ref` as a normal prop, so `function ChatInput({ ref, ...props })` just works. `forwardRef` still works, but react.dev says a future release will deprecate it, and codemods can remove it. PulseStream deleted many `forwardRef` wrappers during the upgrade in [Chapter 17](#react-architecture).

---

## Sharing state and structuring components

### Q13. What does "lifting state up" mean, and when do you stop?

> **The idea:** Two parts that show the same data should not keep two copies. Keep one copy in the parent they share.

**Short answer:** When two components need the same changing data, move the state to their **closest common parent**. Pass it down as props, with callbacks to change it. Then there is one true value, not two copies that can differ.

Stop moving it up when the common parent is so high that you pass props through many layers, or a huge tree re-renders on every change. Then use composition, Context or a store.

**Full answer:**

On the Drop page, three components need the quantity: the quantity control, the price summary and the Buy button. In month 3 each kept its own copy. Raju could see "Qty 3" next to the total for one item. Moving the state up fixed it:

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

Notice that the child gets a callback with **meaning**, `onChange(next)`, not the raw setter. The owner can limit or check the value, or later change `useState` to a reducer, without touching any child.

**When to stop.** Moving state up has two costs:
- **Prop drilling** (passing props through layers that do not use them). In year 2, PulseBoard passed `creatorId` and `dateRange` through 10 layers. That is when [Chapter 7](#react-context-state) added Context and a store.
- **How much re-renders.** State at the top re-renders everything below on every change. Keep state as **low** as you can, and move it up only as far as needed. This is called **colocation**.

"Then I put everything at the top, and nobody has to search," says the candidate.

"And when Raju types one letter in the chat?" asks the interviewer.

"Then the whole page renders again," says the candidate. "Not at the top, then."

**What great candidates add:**
- The "controlled component" idea also applies here: once you move a child's important state up, the parent controls the child.
- Composition can remove prop drilling without Context. Pass ready-made elements down as `children` or slot props, so middle layers never see the data.
- The opposite move, "push state down", makes the app faster (follow-up 2).

**Red flags:**
- Keeping two copies the same with `useEffect`.
- Putting everything in a global store "to avoid lifting".
- Moving all state to the root by habit.

**Follow-up:** *Two siblings each keep a copy of `selectedVariant` and sync them with effects. What's wrong with that?*

**Answer:** It shows the old value first and fixes it in a second render. So the user can see one moment where the two differ. Each copy can trigger the other, so one small bug gives an endless loop.

There are also two "true" values, so nobody can say which is right. Move the state to the common parent and delete both effects.

**Follow-up:** *Lifting the search text to the PulseBoard page makes the 2,000-row table re-render on every keystroke. Fix it.*

**Answer:** Push the fast-changing state down. The search input keeps its own text and only reports a **final** or debounced (delayed until typing pauses) query upwards. Or keep the text where it is, and draw the table from `useDeferredValue(query)` with a memoised table ([Tier 2 Q28](#react-interview-tier2)).

Or put the final query in the URL. A useful trick: a wrapper with state that receives the heavy table as `children` does not re-render it. The wrapper's parent created the `children` element, and it has not changed.

---

### Q14. What is Context, and when should you use it?

> **The idea:** Context is a way to deliver a value to deep components without passing it by hand. It delivers the value, but it does not manage it.

**Short answer:** Context lets a parent give a value to any component below it, without passing props through every level. You create it with `createContext` and provide it (React 19 lets you write `<ThemeContext value={theme}>` directly). You read it with `useContext` or `use`. It is ideal for values that many components need and that rarely change: theme, language, the signed-in user, a feature-flag client. It only carries values; it does not manage state. Every component that reads it re-renders when the value changes.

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

**How it works.** When a component reads a context, React looks up the tree for the nearest matching provider. When that provider's `value` changes (compared with `Object.is`), React re-renders **every** component that reads it, even through parents wrapped in `memo`.

If there is no provider above, the component gets the default value that you gave to `createContext`. For example, a button in a test without any provider gets it.

Which components re-render when the theme changes:

```mermaid
flowchart TB
  prov["ThemeProvider<br/>value changes by Object.is"] --> lay["memo Layout<br/>does not read the context, skipped"]
  lay --> head["Header<br/>reads ThemeContext"]
  lay --> card["DropCard<br/>does not read it, skipped"]
  card --> btn["BuyButton<br/>reads ThemeContext"]
  prov -.->|"re-rendered directly,<br/>past the memo boundary"| head
  prov -.->|"re-rendered directly"| btn
```

**What went wrong at PulseStream.** In year 2 there was one huge `AppContext` with the user, the theme, the cart and the **live viewer count**. The viewer count changed about once a second for every live stream on the page.

Every change re-rendered all 1,400 components that read `AppContext`, even those that only wanted the theme. The fix in [Chapter 7](#react-context-state):

- split contexts by how often they change;
- memoise the provider values;
- move fast-changing data into a store with selectors.

"So Context is slow," says the candidate.

"What was slow here?" asks the interviewer. "The theme?"

"No, the viewer count. But it sat in the same box as the theme."

**What great candidates add:**
- `<Context value>` as a provider is new in React 19; `Context.Provider` still works.
- `use(Context)` can be called conditionally, unlike `useContext`.
- Wrap a context in a custom hook that throws an error outside its provider. A silent bug then becomes an obvious one.
- Since React 19.3, a Server Component can render a `<Context>` provider; reading context still happens in Client Components (check react.dev for the details).

**Red flags:**
- "Context replaces Redux", with no mention of re-render behaviour.
- One context for everything.
- A new object literal as the `value` on every render (unless React Compiler memoises it for you).

**Follow-up:** *You wrapped the consumer's parent in `memo`. Why does the consumer still re-render on every change?*

**Answer:** `memo` only stops re-renders that happen because a parent renders again with the same props. Context updates go directly to the components that read the context, and pass through `memo`. The only real fixes are to read less (split the context) or to subscribe more exactly (a store with selectors).

**Follow-up:** *Why `createContext<ThemeContextValue | null>(null)` plus a throwing hook, instead of a default object?*

**Answer:** A default such as `{ theme: "light", toggleTheme: () => {} }` hides a missing provider. The toggle silently does nothing, and you search in the wrong place for an hour. `null` plus a thrown error fails clearly, at the exact component that is outside the provider.

A real default is fine when it works well on its own, such as a locale of `"en-IN"`.

---

### Q15. Composition vs inheritance: why does React prefer composition?

> **The idea:** In React you build big things by putting small things inside each other. You don't build them by extending a parent class.

**Short answer:** React components reuse UI by **containing** other components (through `children`, slot props and compound components). They reuse logic through **custom hooks**, not by extending base classes. Composition keeps components flat, clear and easy to type.

Inheritance hides behaviour in parent classes and ties everything to one class tree. In modern React you almost never write `class ProductCard extends BaseCard`.

**Full answer:**

Month 2: the `ProductCard` had 23 true/false props: `isCompact`, `showBadge`, `hasTimer`, `isDropCard` and so on. Someone tried `class CompactProductCard extends ProductCard` to change one method. The next change to the base class broke three subclasses.

Simran and Karan rebuilt it as **compound components**: small parts that share state through Context, and that callers arrange as they like.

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

**The composition tools** (all explained in [Chapter 2](#react-components)):

| Tool | Use it for | PulseStream example |
|---|---|---|
| `children` | "Put anything inside me" | `Card` around any content |
| Slot props | Several named empty places | `PageLayout` with `header` and `sidebar` |
| Compound components | Related parts sharing state | `Drop.Root`, `Drop.Timer` |
| Render props | The child decides what items exist | A virtual list's `renderRow` |
| Custom hooks | Sharing logic, not UI | `useFollow(creatorId)` |
| Variant unions | Looks that cannot be combined | `variant: "compact" or "hero"` instead of true/false flags |

**Legacy vs modern.** Before hooks, people reused logic with **higher-order components** (functions that wrap a component, such as `withAuth(Profile)`) and render props. HOCs caused many nested wrappers in DevTools, clashes between prop names and difficult typing. Hooks replaced most of them. Class components are still used mainly for Error Boundaries (Q17).

**What great candidates add:**
- True/false props that can combine into impossible states (`isCompact` and `isHero` together) are a warning sign. Use a variant union or composition.
- Inversion of control: the component gives the structure, and the caller gives the content.
- The Angular track solves the same problem with content projection, which is close to React's `children` and slots.

**Red flags:**
- A `BaseComponent` class hierarchy.
- APIs that use `cloneElement` to add props to children.
- Adding a 24th true/false prop.

**Follow-up:** *When are boolean props fine, and when are they a smell?*

**Answer:** They are fine for really separate switches where every combination makes sense, such as `disabled` or `loading`. They are a warning sign when they are really one choice split into several flags (`isCompact`, `isHero`, `isMini`), because the type then allows combinations with no meaning.

Replace them with one `variant` prop typed as a union, or with composition.

**Follow-up:** *How would you share "follow creator" behaviour between the profile header and the feed card, which look completely different?*

**Answer:** A custom hook, `useFollow(creatorId)`. It wraps the query and the mutation (TanStack Query in [Chapter 8](#react-server-state)) and returns `{ isFollowing, toggle, isPending }`. Each component draws its own UI. Do not use a base class or an HOC: you share the logic, not the HTML.

---

### Q16. What are fragments and portals, and when do you need them?

> **The idea:** A fragment groups elements without an extra wrapper. A portal shows elements in another place on the page, while React still treats them as children.

**Short answer:** A **fragment** groups children without adding a DOM element: `<>...</>`, or `<Fragment key={id}>` inside a `map`. A **portal** draws children into a different DOM element (often `document.body`) but keeps them in the same place in the **React** tree. So context, state and event bubbling still follow the React tree. Use portals for pop-up windows, toasts (small messages) and popovers that must get out of `overflow: hidden` or a stacking context.

**Full answer:**

**Fragments** exist because a component returns one value, but some HTML structures do not allow wrapper elements. `tr` must be directly inside `tbody`, and `dt`/`dd` pairs must be directly inside a `dl`.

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

Since React 19.3, **Fragment refs** are stable. `<Fragment ref={...}>` gives you a `FragmentInstance`. With it you can work with the fragment's DOM children (for example, watch them or manage focus) without adding a wrapper element. Shape only: check react.dev for the exact methods.

**Portals.** The checkout pop-up is rendered from deep inside the Drop card, whose container has `overflow: hidden`. Drawn in place, the pop-up was cut off. Drawn through a portal, it gets out:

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

Context from `DropPage` still reaches the PayFlex form. Clicks inside the pop-up still move up to `DropCard`'s React handlers, even though in the DOM the pop-up is a child of `body`.

**What great candidates add:**
- `document` does not exist during server rendering, so portals to `document.body` must render only in the browser.
- A pop-up window needs focus management: move focus in, keep it inside, put it back when closed, and make the background inactive ([Chapter 13](#react-a11y-design-system)).

**Red flags:**
- Wrapping everything in `div`s ("div soup"), which breaks tables, lists and flex or grid layouts.
- Fighting with z-index values instead of using a portal.
- A pop-up window with no focus handling.

**Follow-up:** *A click inside the portalled checkout modal also triggers the Drop card's `onClick`, which navigates away. Why?*

**Answer:** React moves events up along the React tree, and the pop-up is a React child of the card. React does not care about the DOM structure here. Stop the event at the root of the pop-up, or move the card's click handling to one specific element (a "view details" link) instead of the whole card.

**Follow-up:** *Can you put a `key` on the short `<>` syntax?*

**Answer:** No. Use `<Fragment key={item.id}>`. The short syntax cannot take any attributes. This is also why Fragment refs need the long form.

**Follow-up:** *Do you still need a portal for a modal today?*

**Answer:** Often not. A native `dialog` with `showModal()` gives you the top layer, a dimmed background, Escape handling and an inactive page behind it. You must still keep its open state in step with React (call `showModal()` and `close()` from an effect or ref).

You still need portals for toasts, for design systems built around them, and for content that must live in a specific container. As always, check which browsers your users have.

---

## Errors, React 19 and the modern baseline

### Q17. What is an Error Boundary, and what doesn't it catch?

> **The idea:** An Error Boundary is a safety net around part of the screen. It catches errors from rendering, but not from every kind of code.

**Short answer:** An Error Boundary is a component that catches errors thrown while its children render (and in their lifecycle methods and effects). It shows a fallback, so React does not remove the whole app.

It must be a **class component** with `static getDerivedStateFromError` (to show the fallback) and/or `componentDidCatch` (to log). It does not catch errors in event handlers, in asynchronous code such as `setTimeout` or a promise callback, or in the boundary itself.

**Full answer:**

During a Drop in year 3, a broken chat message with a `null` author crashed `ChatMessageRow`. There was no boundary. So React did what it has done since React 16 for uncaught render errors: it removed the whole tree.

Raju saw an empty white page, and the Buy button disappeared too, in the middle of the Drop.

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

"So one boundary around the whole app is enough," says the candidate.

"The chat breaks. What does Raju see?" asks the interviewer.

"A friendly error page," says the candidate, and stops. "And no Buy button."

**Where you put boundaries is a product decision.** One boundary at the root gives you a nicer crash page and nothing else. PulseStream puts one around each independent part (chat, video player, recommendations). Then a failure in one never breaks checkout. The `key={dropId}` resets the boundary when Raju moves to another Drop.

The year 3 crash, with the boundaries in place:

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

**What it does not catch, and what to do instead:**

| Error source | Caught? | What to do |
|---|---|---|
| Rendering, lifecycle methods, effects of children | Yes | Boundary plus fallback |
| Event handlers (`onClick`) | No | `try`/`catch` in the handler and set error state |
| `setTimeout`, promise callbacks outside render | No | Handle the rejection and set state |
| The boundary's own render | No | The next boundary up catches it |
| A rejected promise read with `use()` | Yes | Boundary around the Suspense boundary |

**What great candidates add:**
- React 19 added options to `createRoot`: `onCaughtError` and `onUncaughtError` (next to `onRecoverableError`). They are a clean place to report all errors (check react.dev for the exact form).
- Next.js turns an `error.tsx` file into a boundary for one part of the route ([Chapter 12](#react-server-components)).
- The popular `react-error-boundary` package saves you from writing the class and adds helpers to reset it (check its docs).

**Red flags:**
- One boundary at the root, or none.
- Believing boundaries catch errors in click handlers.
- A fallback with no way to retry and no logging.

**Follow-up:** *The Buy handler throws when PayFlex is down. Will the boundary catch it?*

**Answer:** No, because it is an event handler. Catch the error in the handler and show a message next to the button, with a way to try again. For checkout, this is better for the user anyway.

If you want a boundary to show it: React 19 sends errors thrown inside a transition (an Action passed to `startTransition`) to the nearest Error Boundary. Libraries also offer a `showBoundary` helper. Check react.dev's `useTransition` page for the exact behaviour.

**Follow-up:** *Why is an Error Boundary still a class in React 19?*

**Answer:** Because the API for catching render errors is still the pair of class methods, `getDerivedStateFromError` and `componentDidCatch`. As of 19.3, the react.dev reference has no built-in hook for this. In practice you write one small class (or use a library), and everything else stays a function component.

**Follow-up:** *How does the user retry after the fallback appears?*

**Answer:** Reset the boundary. If you change its `key`, it is created again with clean state. Or give the fallback a "Try again" button that clears `hasError`.

If the failure came from a TanStack Query in Suspense mode, also reset the query's error state (`QueryErrorResetBoundary` exists for this). If not, the retry throws the cached error again at once.

---

### Q18. What does React 19 change that every React developer should know?

> **The idea:** React 19 removes much hand-written code, mainly around forms, refs and context. Know what became simpler and what was removed.

**Short answer:** Four changes affect daily code:

- `ref` is a normal prop for function components, so you no longer need `forwardRef`.
- **Actions** are async functions in transitions. With `useActionState`, `useFormStatus`, `useOptimistic` and `<form action={fn}>`, React handles waiting, error and optimistic (shown before the server confirms) states for you.
- `use()` reads a promise or a context, and you may call it inside a condition.
- `<Context value>` works as a provider.

Also, page title and meta tags are moved to the page head. Ref callbacks can return a cleanup. Some things are removed. These are `propTypes` and `defaultProps` checks on function components, string refs, legacy context and `ReactDOM.render`. The latest release is 19.3.1 (October 2026).

**Full answer:**

| Feature | Before | React 19 |
|---|---|---|
| Refs on your components | `forwardRef((props, ref) => ...)` | `function Input({ ref })` |
| Form submission | `onSubmit`, `preventDefault`, your own `isLoading` state | `<form action={fn}>` plus `useActionState` |
| Waiting state inside a form | Passing `isSubmitting` down through props | `useFormStatus()` in any child |
| Optimistic UI | Your own state and undo code | `useOptimistic` |
| Reading a context | `useContext`, top level only | `use(Context)`, conditionally allowed |
| Providing a context | `<ThemeContext.Provider value>` | `<ThemeContext value>` |
| Page title | An effect that sets `document.title` | Render `<title>` anywhere; React moves it to the head |
| Ref callback cleanup | Called again with `null` | Return a cleanup function |

Here is the comment report form as a React 19 Action:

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

What happens when Raju submits that form:

```mermaid
sequenceDiagram
  participant K as Raju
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

And `use` reading a promise. The component waits (suspends) until the promise finishes:

```tsx
// CreatorBio.tsx
import { use } from "react";

export function CreatorBio({ bioPromise }: { bioPromise: Promise<string> }) {
  const bio = use(bioPromise); // suspends; the nearest Suspense boundary shows the fallback
  return <p>{bio}</p>;
}
```

The promise must come from a stable place (a Server Component, a cache or a data library). Do not create it during render, or every render starts a new request.

**Also new:** React 19.2 (October 2025) added `<Activity>`, `useEffectEvent` and Performance Tracks. 19.3 made `<ViewTransition>` and Fragment refs stable. React Compiler 1.0 (October 2025) memoises automatically at build time. The React Foundation started under the Linux Foundation on 24 February 2026.

**What great candidates add:**
- Actions run inside transitions, so the screen stays responsive and you get `isPending` for free. Errors thrown in them reach Error Boundaries.
- Actions do not need a server. Any async function works. Server Functions (`"use server"`) are an extra feature of frameworks ([Chapter 12](#react-server-components)).
- `react-test-renderer` is deprecated; use React Testing Library ([Chapter 14](#react-testing)).

**Red flags:**
- "React 19 is about Server Components" and nothing else.
- Still writing `forwardRef` everywhere in new code.
- Creating promises inside render and passing them to `use`.

**Follow-up:** *Do Actions require Next.js or a server?*

**Answer:** No. `<form action={fn}>`, `useActionState` and `useTransition` with async functions all work in a simple Vite SPA such as PulseBoard, calling your API with `fetch`. Next.js adds **Server Functions**. They run the action on the server and let forms submit before JavaScript loads. They are public HTTP endpoints, so they need sign-in checks and input validation like any API. The React2Shell security warning of December 2025 showed this clearly ([Chapter 15](#react-security)).

**Follow-up:** *What's the catch with `use(promise)`?*

**Answer:** The promise must be the same one each time. Say you write `use(fetch(url).then((r) => r.json()))` in a Client Component. Each render creates a new promise, React waits again, and you loop or load data forever.

The promise must be cached: created in a Server Component and passed down, held by a data library, or stored in a cache by its inputs. A rejected promise goes to the nearest Error Boundary. react.dev says you cannot wrap `use` in `try`/`catch`.

**Follow-up:** *How would you plan PulseBoard's React 18 to 19 upgrade?*

**Answer:**

1. Upgrade to React 18.3, which adds warnings for everything that 19 removes, and fix them.
2. Run the official codemods (string refs, `ReactDOM.render` to `createRoot`, removing `forwardRef`) and update the type packages.
3. Replace `defaultProps` on function components with parameter defaults, and legacy context with `createContext`.
4. Move tests off `react-test-renderer`.

Then start using Actions and `use` slowly, feature by feature, with tests. The full plan is in [Chapter 17](#react-architecture).

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| What does JSX compile to? | `jsx()` calls from `react/jsx-runtime` that return plain element objects |
| Why not `key={index}`? | Inserting and deleting moves indexes, so state stays on the wrong rows |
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

## Summary

- Describe the screen for your data, and let React change the page.
- Props come from the parent and are read-only. State is the component's own memory.
- Give list items stable keys from your data, not their position.
- Use effects for systems outside React, and always clean up.
- Keep one copy of shared data, and use Context only to deliver values.
- Give the one-sentence answer first, then the detail.

## Next steps

- [Interview bank · Tier 2, closures, rendering, state and data](#react-interview-tier2)
- [Modern React cheat sheet](#react-cheatsheet)

## Sources

- react.dev, Learn: [Rendering Lists](https://react.dev/learn/rendering-lists), [Responding to Events](https://react.dev/learn/responding-to-events), [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates), [Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state), [Sharing State Between Components](https://react.dev/learn/sharing-state-between-components), [Passing Data Deeply with Context](https://react.dev/learn/passing-data-deeply-with-context), [Referencing Values with Refs](https://react.dev/learn/referencing-values-with-refs), [Synchronizing with Effects](https://react.dev/learn/synchronizing-with-effects).
- react.dev, Reference: [Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks), [StrictMode](https://react.dev/reference/react/StrictMode), [Fragment](https://react.dev/reference/react/Fragment), [createPortal](https://react.dev/reference/react-dom/createPortal), [Component (error boundaries)](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary), [input](https://react.dev/reference/react-dom/components/input), [use](https://react.dev/reference/react/use), [useActionState](https://react.dev/reference/react/useActionState).
- The React blog: [React v19](https://react.dev/blog/2024/12/05/react-19), [React 19.2](https://react.dev/blog/2025/10/01/react-19-2), [React v18.0](https://react.dev/blog/2022/03/29/react-v18), and the legacy posts on [React 17's event delegation](https://legacy.reactjs.org/blog/2020/08/10/react-v17-rc.html) and [the new JSX transform](https://legacy.reactjs.org/blog/2020/09/22/introducing-the-new-jsx-transform.html).
- [React Compiler](https://react.dev/learn/react-compiler); MDN, [the dialog element](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog); WAI-ARIA APG, [Dialog (Modal) pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).

**Next:** [Interview bank · Tier 2, closures, rendering, state and data](#react-interview-tier2) (Q19–Q40).
