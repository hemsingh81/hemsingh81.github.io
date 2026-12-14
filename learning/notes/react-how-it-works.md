---
title: Chapter 1 · Thinking in React and how React really works
track: React
date: 2026-12-01
summary: Why PulseStream's launch-week comments panel drifted, teleported Kunal's reply and froze for 300 ms, and what React really does underneath — declarative UI, JSX compilation, the virtual DOM myth, render vs commit, Fiber, reconciliation, keys, Strict Mode and concurrent rendering.
---

## In short

React's whole idea fits in one line: **your UI is a function of your state**. You describe the screen for the current data; React works out the DOM changes.

This chapter opens the box between `setState` and the pixels: JSX becomes plain objects, the **render phase** builds a new tree one unit of work (a **fiber**) at a time, **reconciliation** matches old and new by **type and key**, and one synchronous **commit** changes the DOM. Get these models right and most "weird React bugs" stop being weird.

## The crisis

**Launch week. Thursday, 23:46.**

Ira has a laptop on each knee. One shows the server's CPU graph; the other shows the Drop page exactly as viewers see it. "Just for fun," she said when she invited you. Nobody has told the comments panel.

PulseStream's first live Drop. Anushka Rathore paints a pair of sneakers on camera while about **2,000 viewers** comment. Ira Deshpande (co-founder and CTO) built the whole web app herself: one Vite + React single-page app, one `App.tsx`, **1,800 lines**. You and Tejas Iyengar, frontend hire #1, are watching as guests; you both start on Monday.

The live comments panel is the one part of `App.tsx` that isn't really React. Every second, an effect polls the API, appends new comments to the list with `innerHTML +=` and adds their number to a counter.

By midnight, no two screens in the room agree. The header says **212 comments**, but there are more. Slow polls overlap, so some comments appear twice. Ira deletes a spam link; it vanishes on her laptop and stays on everyone else's. And Kunal, a regular viewer in Pune, keeps losing his half-typed reply, because every `innerHTML +=` rebuilds the whole list and wipes his text box once a second. (The [story page](#react-story) tells that night minute by minute.)

> **Ira, at 1 a.m.:** "React felt like ceremony for a list that only grows. What could go wrong?"

**Monday.** On his first day, Tejas rewrites the panel the React way: comments in state, `comments.map(...)`, the count as `comments.length`. One source of truth. To ship by evening, he gives each row `key={index}`. It looks perfect.

**Wednesday, 20:12:00.** Second Drop. Kunal is halfway through a reply to a viewer from Madrid who asked whether the sneakers run small: *"Mine fit true to s"*. A minute ago he tapped the heart on the comment just above it.

**20:12:07.** Ira, moderating from her laptop, deletes a spam comment two rows higher. Kunal's half-typed reply **jumps down one row**, under a comment that just says "first!!". The red heart **slides down one row** too. Kunal doesn't notice, taps Send, and his sizing advice is posted as a reply to "first!!".

**20:19.** The support inbox has 31 emails saying some version of "PulseStream moved my reply".

**Friday, 19:45.** Third Drop, the biggest yet. The panel holds **3,000 comments**, and typing in the reply box feels like typing through mud. Tejas records a Chrome DevTools Performance profile: every new batch of comments triggers a **312 ms long task** while the whole panel re-renders, and keystrokes queue behind it. Interaction to Next Paint (INP, the time from a key press to the next frame) sits around **300 to 400 ms**.

**Saturday, 11:00. The post-mortem.**

> **Ira:** "So the imperative version drifted, the React version teleported Kunal's reply, and then it got slow. Is React the problem?"
>
> **You:** "No. We used React without its mental model. Three bugs, three lessons. One: the DOM must be an *output*, not a second database. Two: a key is an *identity*, and an array index isn't one. Three: a big render is one long task unless we tell React which updates can wait."
>
> **Ishaan Kapoor (CEO):** "Can we fix it before next week? Anushka's doing jackets."
>
> **Tejas:** "The keys are a one-line fix. For the freeze, we need to understand what React actually does when it renders."

> **Aha!** All three bugs come from the same gap: not knowing what happens between "state changed" and "pixels changed". That gap is this whole chapter.

## How it works in plain English

### 1. Imperative vs declarative: the DOM as an output

**In plain English:** you can either tell the screen *how* to change, step by step, or describe *what* it should look like for the data you have and let React work out the steps. React is built for the second.

**Imperative** code lists the steps that change the screen: create this node, append it, remove that one, bump the counter. **Declarative** code describes what the screen should be for the current data, and lets something else work out the steps.

**The everyday analogy:** think of a taxi in Pune. Imperative is turn-by-turn directions: "left at the temple, right after the chai stall". If a road is closed, or you start somewhere else, the directions are wrong. Declarative is the address: "Koregaon Park, please". The driver routes from wherever the car is *right now*. Where the analogy breaks: a driver can be clever about detours, while React's "routing" is a mechanical comparison by type and key (sections 7 and 8), so you still owe it good identities.

Ira's panel gave directions, and each step assumed a starting point: "append these" assumed no earlier poll had already appended them (wrong when polls overlapped), the counter assumed every poll brought only new comments, and nothing ever removed a deleted one, because the code could only add. Every ordering of events is a chance to drift.

The declarative version has **one** function that turns data into UI. Events only change the data:

```text
Imperative:   event -> mutate the DOM directly
              (and hope it matches)
Declarative:  event -> update state -> UI = f(state)
              -> React patches the DOM
```

```mermaid
flowchart LR
  E["Event<br/>new comments, click, key press"] --> S["New state<br/>comments, draft, liked"]
  S --> R["Your components run<br/>UI = f of state"]
  R --> D["React compares and<br/>patches the DOM"]
  D --> U["Screen"]
  U -.->|"user acts"| E
```

That's `UI = f(state)`: the same state always describes the same UI, so overlapping polls and remounts can't make the screen drift.

**A real-life worked example: the counter at 23:58.** Poll A returns 5 new comments; slow poll B overlaps and returns the same 5; then Ira deletes one spam comment.

| | Ira's counter (imperative) | `comments.length` (declarative) |
|---|---|---|
| After poll A | 0 + 5 = 5 | 5 |
| After overlapping poll B | 5 + 5 = 10, and 5 duplicate rows | 5: the reducer ignores known ids |
| After the deletion | still 10, spam row still there | 4 |

> **Boundary check:** declarative rendering covers the DOM that React renders. Focus, scroll position, text selection, video playback and canvas drawing are still imperative, and you drive them through refs ([Chapter 4](#react-refs)). Declarative also says nothing about the *data* being right: render a duplicated array and React will faithfully show duplicates.

**Edge cases and exceptions:**

- **Someone else edits your DOM.** Browser translation and extensions can rewrite nodes React still holds, which leads to "removeChild" crashes (war story 1). Wrap bare text in elements and add an error boundary.

> **Mini-challenge:** Ira suggests a quick fix: after each poll, set the counter to `document.querySelectorAll('#comments li').length`. Does the count stop drifting?

<details><summary>Answer</summary>

It stops disagreeing with the *list*, but the list itself is wrong: overlapping polls still append duplicates and deleted spam still never leaves. The count would faithfully report a wrong DOM. The fix is to derive both list and count from one source of truth, the comments data.

</details>

> **Aha!** In React, the DOM is a **cache** of your state. You never edit a cache by hand; you change the source of truth and let the cache be recomputed. Ira's counter was a hand-edited cache, and like every hand-edited cache (see [Caching](#sd-caching)), it went stale.

### 2. Thinking in React: from a mock-up to components and state

react.dev's "Thinking in React" page gives five steps. Here they are, applied to the comments panel.

**In plain English:** before writing code, split the screen into boxes, find the smallest set of facts that can change, and put each fact in the lowest box that every reader shares.

**The everyday analogy:** a restaurant kitchen. Each station (component) keeps its own prepared ingredients (state) within reach, and the shared stock pot sits where every station that needs it can reach it. Where the analogy breaks: a cook can walk to another station; in React data only flows down, and changes go back up through callbacks.

**Step 1: break the UI into a component hierarchy.** Draw a box around every part of the mock-up with one job.

```text
DropPage
+-- DropHeader
+-- VideoPlayer
+-- LiveComments            (the panel)
    +-- CommentsHeader      (title + count)
    +-- CommentList
    |   +-- CommentRow x N
    |       +-- LikeButton
    |       +-- ReplyComposer
    +-- NewCommentComposer
```

**Step 2: build a static version** from hard-coded props, with no state.

**Step 3: find the minimal but complete state.** Ask three questions; any "yes" means it's **not** state:

1. Does it stay the same over time?
2. Is it passed in from a parent through props?
3. Can you compute it from existing state or props?

| Data | State? | Why |
|---|---|---|
| The list of comments | Yes | Changes over time; can't be computed |
| The comment count | **No** | It's `comments.length`. Ira stored it, and it drifted |
| Kunal's reply draft, the collapsed flag, a filter | Yes | The user changes them |
| The filtered list | **No** | Computed from the comments and the filter |

**Step 4: decide where each piece of state lives**: the closest common parent of every component that reads it, or lower. Comments go in `LiveComments`; the reply draft in *that one row's* `ReplyComposer`; "collapsed" in `DropPage`, because the video grows when the panel collapses.

**Step 5: add inverse data flow.** Data flows down through props; changes flow up through callbacks such as `onRemove(commentId)`.

Steps 4 and 5 on the comments panel: each piece of state sits where it's needed, data flows down and changes flow up.

```mermaid
flowchart TB
  dp["DropPage<br/>state · collapsed"]
  vp["VideoPlayer<br/>grows when the panel collapses"]
  lc["LiveComments<br/>state · comments"]
  hdr["CommentsHeader<br/>count derived from comments"]
  list["CommentList"]
  row["CommentRow"]
  rc["ReplyComposer<br/>state · that row's draft"]
  dp -->|"collapsed"| vp
  dp -->|"shows or hides"| lc
  lc -->|"comments.length"| hdr
  lc -->|"comments"| list
  list -->|"one comment"| row
  row -->|"renders"| rc
  row -.->|"onRemove commentId"| lc
```

> **Watch out!** The most common state bug is **too much** state. Every extra copy of the truth (a stored count, a prop copied into state) is a place where two values can disagree ([Chapter 3](#react-state)).

> **Boundary check:** the five steps give you a good first design, not a final one. As PulseStream grows, state that many distant components read moves up, and then into Context or a store ([Chapter 7](#react-context-state)).

**Edge cases and exceptions:**

- **"Can you compute it?" includes expensive computations.** A filtered list of 3,000 comments is still derived, not state; if it's slow, memoise it ([Chapter 11](#react-performance)).
- **A prop used only as a starting value** (`initialDraft`) may seed state legitimately. Name it `initial…` so nobody expects later changes to flow through.

### 3. JSX is just JavaScript: what it compiles to

JSX looks like HTML, but browsers can't run it. Your toolchain's compiler (TypeScript, SWC, Babel, esbuild or Oxc) turns every tag into a **function call**. Since React 17, compilers use the **automatic JSX runtime**: they import helpers from `react/jsx-runtime` for you, which is why modern files don't need `import React from 'react'`.

**In plain English:** JSX is shorthand. A compiler turns each tag into an ordinary function call that returns a small object describing the UI.

**The everyday analogy:** a waiter's pad that says "2 × dosa, no chutney". The kitchen expands the shorthand into full instructions. Where the analogy breaks: JSX shorthand is never ambiguous, but small details change its meaning, such as a capital letter turning a tag into a component.

You write:

```tsx
export function CommentRow({ comment }: { comment: Comment }) {
  return (
    <li className="comment">
      <strong>{comment.author}</strong>
      <p>{comment.text}</p>
    </li>
  );
}
```

The compiler produces roughly this (development builds use `jsxDEV` from `react/jsx-dev-runtime`):

```js
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';

export function CommentRow({ comment }) {
  return _jsxs('li', {
    className: 'comment',
    children: [
      _jsx('strong', { children: comment.author }),
      _jsx('p', { children: comment.text }),
    ],
  });
}
```

Four things to notice (the production code shows a keyed list):

1. **`jsx` vs `jsxs`.** `jsxs` marks a fixed, hand-written array of children, so React won't ask for keys; a `.map()` result goes through `jsx`, and React warns if it lacks keys.
2. **The key is a separate, third argument**, not a prop; inside the child, `props.key` is `undefined`.
3. **Lowercase is a DOM element, capitalised is a component.** `<commentRow />` would compile to the string `'commentRow'`, an unknown HTML tag.
4. **You never call your components.** The compiled code passes `CommentRow` to `jsx`; React decides when to call it.

What does `jsx(...)` return? A **React element**: a small, plain, immutable object that *describes* what you want. Simplified, in React 19 (internal details for learning only; don't rely on them):

```js
{
  $$typeof: Symbol.for('react.transitional.element'), // React 19's marker; older versions used 'react.element'
  type: CommentRow,           // or a string such as 'li' for DOM elements
  key: 'c_8f2a',
  props: { comment: { id: 'c_8f2a', author: 'Kunal', text: 'Mine fits true to size' } },
}
```

An element isn't a DOM node or a component instance. It's a description, like an order slip: cheap to create, thrown away after every render.

> **Aha!** Why is `$$typeof` a `Symbol`? JSON can't contain Symbols, so a hacked API returning a JSON object shaped like an element can't be rendered as one. Dan Abramov explains it in "Why Do React Elements Have a $$typeof Property?".

> **Watch out!** Don't call a component like a function: `{CommentRow({ comment })}`. Its hooks would belong to the *parent*, it would have no identity, keys would stop meaning anything, and DevTools couldn't see it. Render it as `<CommentRow comment={comment} />`.

> **Boundary check:** JSX is only syntax. It doesn't make anything reactive or fast, and you can write React without it. What it guarantees is that text in `{}` is escaped, which closes the `innerHTML` hole from launch week.

**Edge cases and exceptions:**

- **`{comments.length && <CommentList />}` renders a "0"** when the list is empty, because `0` is a renderable value. Write `comments.length > 0 && ...`.
- **Spreading a props object that contains `key`** (`<CommentRow {...props} />`) makes React warn: a key must be passed directly. Pull it out first.

> **Legacy vs modern:** Before React 17, `<li />` compiled to `React.createElement('li')`, so every file needed `import React from 'react'`. `createElement` still exists, but tooling now uses the automatic runtime: `"jsx": "react-jsx"` in `tsconfig.json`.

> **Try this yourself:** in the TypeScript Playground, set JSX to `react-jsx` and paste a component with a `.map()` inside. Watch where the `key` goes. Add a second hard-coded child and watch `jsx` become `jsxs`.

### 4. The virtual DOM, and why "the VDOM is fast" is a myth

Every render, your components return a fresh tree of elements, often called the **virtual DOM** (VDOM): a lightweight copy of the UI in plain objects. The strategy: re-create a description of the subtree that might have changed, compare it with last time, and apply only the differences to the real DOM.

**In plain English:** the virtual DOM is React's quick sketch of the screen. React compares the new sketch with its memory of the old one and changes only what's different in the real page.

**The everyday analogy:** "track changes" in a document. Comparing two versions takes effort, and a careful editor who knows exactly which word changed is quicker. But comparing is far safer than guessing which pages to reprint. Where the analogy breaks: React doesn't diff two whole documents; it compares new elements against its fiber memory.

The myth: **"React is fast because the virtual DOM is fast."** The comparison is *extra work* on top of the DOM update you'd write by hand. A perfect, hand-written `textContent = '1,205'` always beats "rebuild, compare, then set `textContent`". Rich Harris, Svelte's creator, made this point in his 2018 post "Virtual DOM is pure overhead".

| What the myth says | What's actually true |
|---|---|
| "The DOM is slow, the VDOM is fast" | Single DOM writes are fast. What's slow is doing *more* writes than needed and forcing extra layout. The VDOM is a way to avoid that without thinking about it |
| "React only re-renders what changed" | By default, when a component's state changes, React re-runs that component **and all its children**. Comparing is what keeps the *DOM* writes minimal |
| "The VDOM makes React faster than plain JS" | It makes React *fast enough by default*, and much safer than hand-written DOM juggling. Hand-tuned code can always be faster |
| "So React is slow" | React's real speed tools are elsewhere: skipping work (bailouts, `memo`, the React Compiler), scheduling work (concurrent rendering) and not rendering what's off-screen (virtualisation, [Chapter 11](#react-performance)) |

So why bother? The VDOM buys the **declarative model**: correctness by default, with performance that's good enough until you measure otherwise.

> **Boundary check:** React stays "fast enough" until the *JavaScript* work of re-rendering dominates: thousands of rows per update, many updates a second. That was Friday's problem. Fewer DOM writes can't help when the cost is in calling 3,000 functions.

**Edge cases and exceptions:**

- **Reordering a big list** (sorting comments by likes on every like) turns into many DOM moves even with good keys. Sort less often, or virtualise.

> **Aha!** React doesn't really compare "two virtual DOMs". It compares the **new elements** against the **fiber tree**, its memory of the last render (section 6).

### 5. Trigger, render, commit: the three steps of every update

**In plain English:** every update goes the same way: something asks for a change, React works out the new screen on paper, then applies it to the page in one go.

react.dev describes every update in three steps.

**1. Trigger.** The initial `root.render(...)`, or a state setter such as `setComments(...)`.

**2. Render.** React **calls your components** (the one whose state changed and, by default, everything below it) and works out what's different. "Render" means calling your functions, not painting pixels. It must be **pure**: no DOM changes, no network calls, no mutating outside variables, because React may call a component twice, pause halfway or throw the result away.

**3. Commit.** React applies the DOM inserts, updates and deletes, attaches refs and runs layout effects (`useLayoutEffect`). The browser paints, then React runs passive effects (`useEffect`).

```mermaid
sequenceDiagram
  participant T as Feed or user
  participant R as React
  participant C as Your components
  participant D as DOM
  participant B as Browser
  T->>R: setState - the trigger
  R->>C: call LiveComments, CommentRow and children
  C-->>R: new element trees
  Note over R,C: Render phase - pure, may pause, may be thrown away
  R->>D: insert, update and remove nodes
  Note over R,D: Commit phase - synchronous, all at once
  R->>R: run layout effects
  D->>B: browser paints the frame
  R->>R: run passive effects - useEffect
```

**The everyday analogy:** picture a kitchen. **Trigger** is the order slip. **Render** is the chef preparing plates, any of which can be remade unseen. **Commit** is the whole tray going out at once; diners never see half a meal. Where the analogy breaks: a kitchen rarely cooks a plate it then bins, but React may render work that never commits, which is why render must be pure.

**A real-life worked example: Kunal taps the heart.** Trigger: `setLiked(true)` in his `CommentRow`. Render: React calls that one `CommentRow` (and its open `ReplyComposer`); the other 2,999 rows aren't touched, because the state lives in this row. Commit: one `aria-pressed` attribute and one text node, "Like" becomes "Liked". Then the browser paints. Two DOM writes for one tap.

> **Aha!** "Re-rendered" doesn't mean "touched the DOM". If a component returns the same output, React commits **nothing** for it. Re-renders cost JavaScript time, which only hurts at scale, like 3,000 rows at once.

> **Boundary check:** renders and commits aren't one-to-one. Several state updates in one event are **batched** into a single render (automatically, even after `await`, since React 18), and a render may be thrown away without committing. Count commits, not renders, when you reason about what the user saw.

**Edge cases and exceptions:**

- **Setting state to the same value** (by `Object.is`) usually skips the render. react.dev notes React may still call the component once before bailing out, so don't treat "no re-render" as a guarantee.

> **Mini-challenge:** Ira asks: "When the like count on one comment changes, does React rebuild all 3,000 `<li>` DOM nodes?"

<details><summary>Answer</summary>

No. If the state lives in the list's parent, React **re-runs** all 3,000 `CommentRow` functions (JavaScript time), but the commit changes only the one text node that differs. That's why the fix for slowness is usually "render less" (colocate, memoise, virtualise), not "touch the DOM less".

</details>

### 6. Fiber: React's unit of work

Before React 16 (2017), React walked the tree with plain recursion (the **stack reconciler**). Once it started, it couldn't stop until the bottom, so a 3,000-row update was one unbreakable long task. **Fiber**, React 16's rewrite of the core, turned rendering into **small units of work** that React does one at a time and can pause between.

**In plain English:** Fiber is how React breaks one big render into many small steps, so it can stop between steps to deal with something more urgent.

#### What is a fiber?

A **fiber** is a plain JavaScript object. React keeps one for every component instance and every DOM element in your tree: React's **memory** of that piece of UI between renders. Simplified (real field names change between versions):

| Field | What it holds |
|---|---|
| `type`, `key` | Which component or tag, and its key |
| `pendingProps`, `memoizedProps` | This render's props, and last render's |
| `memoizedState` | Its state; for function components, a **linked list of hooks** in call order |
| `stateNode` | The real DOM node, for elements such as `li` |
| `child`, `sibling`, `return` | First child, next sibling, parent |
| `flags`, `lanes` | What the commit must do here; the priority of pending work |
| `alternate` | Its twin in the other tree (double buffering, below) |

The tree is a linked structure, not arrays of children: each fiber points to its **first child**, its **next sibling** and its **return** (the parent to go back to).

```mermaid
flowchart TB
  LC["LiveComments"] -->|"child"| H["CommentsHeader"]
  H -->|"sibling"| L["CommentList"]
  L -->|"child"| R1["CommentRow c1"]
  R1 -->|"sibling"| R2["CommentRow c2"]
  R2 -->|"sibling"| R3["CommentRow c3"]
  R1 -.->|"return"| L
  R2 -.->|"return"| L
  R3 -.->|"return"| L
  L -.->|"return"| LC
```

> **Aha!** The hooks list explains the **Rules of Hooks**. `useState` doesn't know its own name; React reads "the first hook on this fiber, then the second". Call a hook inside an `if` and the order shifts, so state lands in the wrong place ([Chapter 6](#react-custom-hooks)).

#### The work loop

React walks the tree **one fiber at a time** with a loop it controls. Very simplified (not the real source):

```js
// The shape of React's render loop, heavily simplified
function workLoopConcurrent() {
  while (workInProgress !== null && !shouldYield()) {
    workInProgress = performUnitOfWork(workInProgress);
  }
}

function performUnitOfWork(fiber) {
  const next = beginWork(fiber);      // call the component, reconcile its children
  if (next !== null) return next;     // go down to the first child
  return completeUnitOfWork(fiber);   // no children: complete this fiber, then move to a sibling or back up
}
```

- **`beginWork`** on the way down: call the component, compare its new children with the old ones, mark what changed.
- **`completeWork`** on the way up: prepare DOM nodes off-screen and gather the flags for the commit.
- **`shouldYield()`** between units: "has my time slice (around 5 ms today, an internal detail) run out?"

**A real-life worked example: slicing Friday's 312 ms.** Spread over 3,000 rows, that's about 0.1 ms per row. With a slice of around 5 ms, a transition render covers roughly 48 rows per slice, about 63 slices in all (illustrative; real slices vary). Between any two slices, Kunal's key press can get in. As a Default update, the same 312 ms runs as one block and the key press waits.

> **Boundary check:** React yields only *between* fibers. A single component that takes 120 ms in its own body is one unit of work and can't be split, transition or not. Fiber makes rendering interruptible, never faster.

Because the loop's position is just a variable (`workInProgress`), React can **stop** after any fiber, let the browser handle a key press or paint, and come back later.

#### Double buffering: the current tree and the work-in-progress tree

React keeps **two** fiber trees: the **current** tree (what's on screen) and the **work-in-progress** tree (the draft for the next screen). Each fiber's `alternate` points to its twin. React builds the new version entirely in the draft; the commit applies its changes to the DOM and **flips one pointer**, so the draft becomes current and the old tree is recycled as scratch space. Video games call this double buffering: draw the next frame off-screen, then swap it in whole.

```mermaid
flowchart LR
  subgraph OnScreen["On screen"]
    CUR["Current tree<br/>what Kunal sees"]
  end
  subgraph Backstage["Being built"]
    WIP["Work-in-progress tree<br/>built fiber by fiber"]
  end
  CUR -.->|"alternate"| WIP
  WIP -->|"commit, then swap the root pointer"| CUR
```

An analogy for all of Fiber: a **theatre stage crew** builds the next scene's set **backstage** (the work-in-progress tree) while the audience watches the current scene. Each flat and prop is one task card (a fiber). If an actor urgently needs a glass of water (a key press), the crew stops, handles it, then goes back to the set, sometimes starting again because the script changed meanwhile. When the set is ready, the curtain drops and it **swaps in one quick move** (the commit). The audience never sees a half-built set.

#### Priorities and lanes

Kunal's key press must show within a frame or two; a new comment can wait 100 ms and nobody notices. React tags each update with a priority called a **lane** (internally, bits in a number). You don't use lanes directly; you choose priorities through APIs. Roughly, with internal names that change between versions:

| Update | Example | Lane family | Rendered how |
|---|---|---|---|
| Discrete input | Click, key press | Sync | Right away, without yielding |
| Continuous input | Scroll, pointer move | Continuous | Soon, without yielding |
| Default | Fetch result, new comments from the feed | Default | In one go, without yielding |
| Transition | `startTransition`, `useDeferredValue` | Transition | **In slices; can be interrupted and restarted** |
| Idle or offscreen | Pre-rendering hidden content | Idle | Lowest |

> **Watch out!** Read the "Default" row twice. An ordinary update (new comments arriving and calling `dispatch`) renders **without yielding**, even with `createRoot`. Only **transitions** and deferred values are time-sliced. That's why Friday's freeze happened on modern React: concurrency is opt-in, per update.

#### Why the commit is synchronous

Render can pause; commit can't. A half-applied commit would show the new count with the old list: exactly the drift we escaped. Layout effects also need a *complete* DOM to measure. So React builds interruptibly backstage, then commits in one short, synchronous burst.

The price: **render work can be thrown away and redone**. Side effects in a component body (a network call, a mutation, an analytics event) may run twice, or for a render that never reaches the screen. That's why render must be pure, and why Strict Mode exists (section 9).

**Edge cases and exceptions:**

- **Restarted work repeats your render code.** An interrupted transition may call the same components again from scratch, so a counter incremented in render counts twice (the Strict Mode example in section 9).
- **A hook inside a condition** shifts the hook list on the fiber and puts state in the wrong slot. The Rules of Hooks lint rule catches it.

> **Mini-challenge:** Tejas wraps the feed update in `startTransition`. But a new `CommentMood` component computes a sentiment score over all 3,000 comments in its body, taking 120 ms. Does typing stay smooth?

<details><summary>Answer</summary>

No. `CommentMood` is one fiber, and React can't pause inside it, so a key press can still wait up to 120 ms behind it. Memoise the computation, move it to a web worker or compute it on the server; then the transition can yield around it.

</details>

> **Watch out!** Fiber's internals (field names, lane names, the \~5 ms slice) are implementation details that have changed before. Learn the model (units of work, two trees, interruptible render, synchronous commit, priorities), not the field names, and check react.dev for current behaviour.

### 7. Reconciliation: matching the old tree to the new one

**In plain English:** after each render, React lines up the new description against what's on screen and decides, item by item, whether to keep, update, create or destroy.

**The everyday analogy:** a teacher taking the register by desk and name. Same desk, same pupil: carry on. If the chemistry bench becomes an art table (a new type), everything on it is cleared. Where the analogy breaks: React never looks for the same pupil at another desk, so moving a component under a different parent remounts it.

**Reconciliation** is how React matches new elements to existing fibers to decide what to keep, update, create or destroy. A general minimum tree diff costs about n³ operations (27 billion for 3,000 rows), so React uses two cheap **heuristics** that make it roughly linear:

1. **Different types produce different trees.** If the type changes (`div` → `section`, or `CommentRow` → `PinnedCommentRow`), React destroys the old subtree, **state included**.
2. **Keys tell React which child is which** in a list.

At each position:

```mermaid
flowchart TB
  A["New element at this position"] --> B["Same type as the old fiber?"]
  B -->|"no"| C["Unmount the old subtree<br/>state is destroyed"]
  C --> D["Mount a fresh subtree"]
  B -->|"yes"| E["Same key, or both without keys?"]
  E -->|"no"| C
  E -->|"yes"| F["Keep the fiber and its state<br/>update the props"]
  F --> G["Recurse into the children"]
```

As react.dev puts it: **same component at the same position keeps its state.** Consequences that bite:

- **Changing a wrapper's type** (`<div>` to `<section>`) resets all state below it.
- **A component defined inside another component** is a *new function* every render, so it remounts every render: state resets, inputs lose focus. Define components at module level.
- `{isPinned ? <PinnedCommentRow /> : <CommentRow />}` remounts when `isPinned` flips; `<CommentRow pinned={isPinned} />` keeps state.

**A real-life worked example: the pinned comment.** Kunal is halfway through a reply when Ira pins the comment. With the ternary above, the row's type changes from `CommentRow` to `PinnedCommentRow`, so React destroys the old row: the reply box closes and the draft is gone. With `<CommentRow pinned={isPinned} />`, the type is unchanged, the fiber survives, and only a prop changes.

> **Boundary check:** the heuristics trade perfection for speed. Moving a subtree to a new parent is "destroy and recreate", which a perfect diff would avoid. In exchange, reconciliation is roughly linear, which is what makes re-rendering 3,000 rows thinkable at all.

**Edge cases and exceptions:**

- **`{showBanner && <Banner />}` keeps positions stable.** A `false` child still occupies its slot, so siblings after it don't shift and keep their state.
- **Keys are compared only among siblings.** The same key under two different parents means two different components.

### 8. Keys: identity, not position

**In plain English:** a key is a name tag that tells React which item is which. Without a stable one, React matches by position, and state follows the position, not the item.

**The everyday analogy:** a theatre cloakroom. Coats are matched by ticket number, not by which hook they hang on. Give everyone a ticket that says "hook 3" and the moment the hooks are re-arranged, people go home in someone else's coat.

Now Wednesday's bug makes sense. Here are five comments with `key={index}`. Kunal liked comment B and is replying to C:

```text
BEFORE Ira deletes A:

key comment shown     state inside the fiber
0   A (spam)          liked=false draft=""
1   B "love the blue" liked=TRUE  draft=""
2   C "run small?"    liked=false draft="Mine fit true to s"
3   D "first!!"       liked=false draft=""
4   E "price?"        liked=false draft=""

AFTER A is deleted, the new array is [B, C, D, E]:

key comment shown     state (kept by KEY, not by comment)
0   B                 liked=false draft=""
1   C                 liked=TRUE  draft=""
                      <- heart slid down
2   D "first!!"       liked=false draft="Mine fit true to s"
                      <- draft slid down
3   E                 liked=false draft=""
(key 4 is gone: the fiber that was showing E
 is unmounted)
```

React did exactly what it was told. Key 1 still exists, so its fiber (with `liked=true`) is kept and given new props: comment C. Key 2 keeps its draft and is given comment D. **The state stayed at its position; the comments moved under it.** When Kunal tapped Send, the row called `onReply(comment.id, draft)` with D's id.

With `key={comment.id}`, React matches by identity: key "A" disappears, that one fiber is unmounted, and every other fiber keeps its own comment and state.

**Good keys** are **stable** (same item, same key, every render), **unique among siblings** and **from the data** (a database id, a slug, a SKU).

**Bad keys** are `index` on a list that can be inserted into, deleted from, filtered or reordered, and `Math.random()` or `crypto.randomUUID()` called **during render**, which remounts every row every render. If items have no id, create one **when the item is created**, not when it's rendered. An index key is acceptable only for a static list with no row state, like a footer menu.

> **Boundary check:** keys need to be unique among siblings, not across the app, and they only matter where React compares lists of children. A key doesn't make a list faster by itself; it makes it *correct*, and lets React move DOM nodes instead of rewriting them.

**Edge cases and exceptions:**

- **Duplicate keys** make React warn, and rows can be duplicated or dropped. If comments and system notices share one list, prefix the key: `` `comment-${id}` `` and `` `notice-${id}` ``.
- **Grouped rows need the key on the outer element.** For a `Fragment` that wraps a comment and its replies, write `<Fragment key={comment.id}>`; the `<>` shorthand can't take a key.

#### Using a key on purpose to reset state

A **different key means a different identity**, so React throws away the old instance and mounts a fresh one. That's the cleanest way to say "this is a new thing; start over":

```tsx
// Switching from Anushka's sneaker Drop to her jacket Drop
// should NOT keep the old comments, scroll position or draft.
<LiveComments key={dropId} dropId={dropId} />
```

That replaces an effect that watches `dropId`, clears five pieces of state by hand and forgets the sixth ([Chapter 5](#react-effects)).

> **Mini-challenge:** The moderator view shows comments **newest first**, prepending each new comment at index 0. With `key={index}`, what happens to a moderator's half-typed warning message on a row when a new comment arrives?

<details><summary>Answer</summary>

Every new comment shifts every index by one. So *every* incoming comment moves every piece of row state down one row: drafts, open menus, hearts. At several comments a second, the moderator's draft would jump rows constantly. Appending at the end (Wednesday's case) hid the bug until a deletion; prepending exposes it immediately. Stable ids fix both.

</details>

### 9. Strict Mode: a development-only bug detector

Because render can be paused and redone, components must be **pure**. `<StrictMode>` finds code that isn't. **In development only**, it calls your component functions (and state initialisers and reducers) twice, runs every effect's **setup → cleanup → setup** once on mount, and warns about deprecated APIs. **It never does any of this in production.**

**In plain English:** in development, Strict Mode deliberately does some things twice. A pure component gives the same result both times; an impure one shows its bug straight away.

**The everyday analogy:** a driving examiner asking for the same manoeuvre twice. A safe driver ends up in the same spot both times; a lucky one doesn't.

An impure row that Strict Mode exposes immediately:

```tsx
let rowsRendered = 0; // module-level variable

export function CommentRow({ comment }: { comment: Comment }) {
  rowsRendered++; // BAD: mutating outside state during render
  return <li>{comment.text} (row {rowsRendered})</li>;
}
```

In development the numbers jump by two. Strict Mode isn't broken; it's proving this render isn't safe to repeat, which concurrent React may do in production too. The same double-run makes an analytics event "fire twice" in development, a panic you'll meet in [Chapter 5](#react-effects).

> **Boundary check:** Strict Mode finds impurity that changes results when repeated. It can't find a render that reads a mutable value which happens to be the same both times, and it adds nothing in production.

**Edge cases and exceptions:**

- **React 19 reuses `useMemo` and `useCallback` results** from the first call during the second Strict Mode render, so a memoised impure computation may only run once. Purity is still your job.

> **Legacy vs modern:** Class components' `componentWillMount`, `componentWillReceiveProps` and `componentWillUpdate` ran during render and invited side effects, which broke once rendering became interruptible. React renamed them `UNSAFE_*` in 16.3; effects replaced them.

### 10. Concurrent rendering and the 300 ms freeze

**In plain English:** concurrent rendering lets React treat some updates as "can wait", work on them in small slices, and drop everything for a key press.

**The everyday analogy:** a chef plating 3,000 canapés for a wedding stops the moment a guest asks for a glass of water, then carries on. Where the analogy breaks: React may have to *redo* the canapés it was halfway through, because the order may have changed while it was away.

Back to Friday, 19:45. New comments arrive and the feed handler calls `dispatch(event)`, a **default-priority** update. React renders all **3,000** `CommentRow`s **without yielding**: 312 ms in one long task. Kunal's key press can't even be delivered until it ends, and with comments arriving every second the main thread is almost never free. web.dev counts INP of **200 ms or less** as "good"; this was up to twice that.

Two changes fix most of it. **First, colocate state**: a draft in the parent re-renders 3,000 rows per key press; in `ReplyComposer` it re-renders one small component. **Second, mark the feed updates as non-urgent:**

```tsx
subscribeToComments(dropId, (event) => {
  startTransition(() => dispatch(event)); // a transition: interruptible
});
```

Now the list render runs in time slices. When Kunal presses a key, React pauses it, renders and commits the key press, lets the browser paint, then goes back to the list, usually restarting it since state may have changed.

```mermaid
sequenceDiagram
  participant S as Comment feed
  participant R as React
  participant K as Keyboard
  participant P as Browser
  S->>R: new comment, as a transition
  R->>R: render rows 1 to 400, yielding every few ms
  K->>R: key press, urgent
  R->>R: pause the transition
  R->>P: render and commit the reply box
  P-->>K: the letter appears in the next frame
  R->>R: restart the comment list render
  R->>P: commit the updated list in one go
```

> **Aha!** Concurrency doesn't make work smaller; it makes it **interruptible**. The render still costs 312 ms of CPU, it just stops blocking Kunal. To shrink it, render only the \~30 visible rows (virtualisation) and skip unchanged rows (`memo` or the React Compiler): [Chapter 11](#react-performance), at the Mega Drop.

> **Boundary check:** if urgent updates never stop (a fast typist during a comment flood), the transition keeps restarting and the list shows older data for longer. React has starvation protection, so it does finish, but "interruptible" means the list can lag. That's the trade you chose.

**Edge cases and exceptions:**

- **State updates after an `await` inside `startTransition` aren't marked as transitions.** react.dev says to wrap them in another `startTransition` call.

> **Mini-challenge:** Mihir later wraps `setDraft` for the reply box in `startTransition`, "to make typing cheaper". What happens?

<details><summary>Answer</summary>

Typing gets worse, not better. The input's value is now an interruptible update, so the letter on screen can lag behind the key presses. react.dev says not to use a transition for a controlled input. Keep the draft urgent and colocated; defer the expensive *consumer* with `useDeferredValue` instead.

</details>

### 11. React vs Angular, Vue, Svelte and Solid

Every modern framework is declarative. They differ in **how they find out what changed** and **how much work they redo**.

**In plain English:** every framework turns data into a screen; they differ in how they find out what changed and how much they redo.

**The everyday analogy:** two newsrooms. One reprints the whole section and proofreads it against yesterday's (React). The other has a sticky note on every line saying who to tell when a fact changes (signals). The first is simpler to run; the second wastes less paper but needs the notes kept accurate.

| Framework | What re-runs when data changes | Uses a VDOM? | How it tracks change |
|---|---|---|---|
| **React** | The component whose state changed, and its children by default | Yes (elements against fibers) | You call a setter; the React Compiler can memoise automatically |
| **Angular** | Template bindings checked by change detection | No: compiled template instructions | Historically zone.js; now **signals** and zoneless change detection (check angular.dev) |
| **Vue 3** | Render functions of components whose reactive data changed | Yes, with compiler hints | Reactive proxies; a no-VDOM "Vapor" mode is in development (check the Vue docs) |
| **Svelte 5** | Only the DOM updates the compiler generated for that value | No | A compiler plus **runes** (`$state`, `$derived`), which are signals underneath |
| **Solid** | Only the effect or DOM binding that read the signal; components run **once** | No | Fine-grained **signals** |

What each one does when a single value changes:

```mermaid
flowchart LR
  ch["A value changes"]
  subgraph rerun["Re-run and compare"]
    r1["React<br/>the component and its children re-run"]
    v1["Vue 3<br/>render functions that read it re-run"]
    diff["Compare the new output<br/>with the last render"]
  end
  subgraph bindings["Check bindings"]
    a1["Angular<br/>change detection checks template bindings"]
  end
  subgraph fine["Update only what read it"]
    s1["Svelte 5<br/>a compiler-generated DOM update"]
    so1["Solid<br/>the effect or binding that read the signal"]
  end
  dom["DOM updated"]
  ch --> r1
  ch --> v1
  ch --> a1
  ch --> s1
  ch --> so1
  r1 --> diff
  v1 --> diff
  diff --> dom
  a1 --> dom
  s1 --> dom
  so1 --> dom
```

React's model is the simplest to reason about ("my function runs again") and does the most redundant work by default, which is why memoisation and the React Compiler exist. Fine-grained frameworks do less work, but you must think about what's reactive. The [Angular track](#ng-story) tells Angular's side.

## Trade-offs and anti-patterns

### Declarative rendering

- **Why / when:** always, for UI React owns; it removes whole classes of drift bugs.
- **When NOT to use:** focusing an input, playing a video, measuring a box, driving a canvas or third-party widget. Use refs and effects as escape hatches ([Chapter 4](#react-refs)).
- **Pros:** predictable, testable, one copy of the truth. **Cons:** re-running functions costs CPU.

### JSX, the virtual DOM and reconciliation

- **Why:** markup and logic live together with the full power of JavaScript, and the diff gives correct, minimal DOM writes without hand-written diffing.
- **When to use:** any interactive UI.
- **When NOT to use:** mostly static documents (plain HTML or a static site generator is simpler), or a canvas or WebGL scene (drive it imperatively through a ref).
- **Pros:** type-checked markup; cheap plain-object elements; a simple mental model that's fast enough for most screens.
- **Cons:** a compile step; JSX isn't HTML (`className`, `htmlFor`, camelCase events); redundant work by default, which you opt out of with `memo`, the Compiler and virtualisation.

### Keys

| Key choice | Use when | What breaks if misused |
|---|---|---|
| Database id, or an id created with the item | Almost always | Nothing; this is the default |
| Array index | Static lists with no row state | State, focus and input values slide rows |
| `Math.random()` at render | Never | Every row remounts every render |
| A changing key on purpose | Resetting a component (`key={dropId}`) | Nothing; it's a feature |

### Strict Mode

- **Why / when:** always, around the whole app; it surfaces impure renders and missing cleanups before users do.
- **When NOT to use:** never remove it to "fix" double logs; fix the impurity.
- **Pros:** free in production. **Cons:** confusing the first time.

### Concurrent features (transitions)

- **Why / when:** expensive updates that can wait a few frames (filtering a big list, switching tabs, incoming live data), so typing and clicks stay responsive.
- **When NOT to use:** controlled input values, which must update urgently.
- **Pros:** responsiveness without a rewrite. **Cons:** no less total work; renders may be thrown away and restarted.

### Common mistakes

| Mistake | Symptom | Fix |
|---|---|---|
| Mutating the DOM React owns | Drift; "removeChild" errors | Render from state; refs only for DOM React doesn't manage |
| Storing derived values in state | Counts disagree with the data | Compute during render |
| `key={index}` or render-time random keys | State slides rows; inputs lose focus | Stable ids from the data |
| A component defined inside a component | State resets on every key press | Define components at module level |
| Side effects in the render body | Double events, ghost requests | Effects or event handlers ([Chapter 5](#react-effects)) |
| Assuming every update is time-sliced | 300 ms freezes on big renders | `startTransition` or `useDeferredValue` |

### Legacy vs modern

| Legacy React | Modern React | Why it changed |
|---|---|---|
| Class components and lifecycle methods | Function components with hooks | Logic grouped by concern, not lifecycle moment |
| `ReactDOM.render(...)` | `createRoot(container).render(...)` | Removed in React 19; `createRoot` enables concurrent features |
| `React.createElement` everywhere | The automatic JSX runtime | No `import React` needed |
| Stack reconciler (before 16) | Fiber (16 and later) | Rendering can be split, paused and prioritised |
| `shouldComponentUpdate`, `PureComponent` | `memo`, or the React Compiler | Less manual work ([Chapter 11](#react-performance)) |

> **Legacy vs modern:** A codebase that still calls `ReactDOM.render` isn't on React 19. Moving to `createRoot` is step one of any upgrade ([Chapter 17](#react-architecture)).

### How to choose

**State is the source of truth; the DOM is an output. Give every list item a stable identity. Put state as low as it can go. When a render is big and can wait, say so with a transition. And measure before you optimise.**

## The production code

PulseStream Web: a Vite + React 19.3 SPA in strict TypeScript (`"jsx": "react-jsx"`). The comments panel done badly, then right.

**`src/main.tsx`**

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('PulseStream Web: missing #root element in index.html');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

**`src/features/live-comments/LiveCommentsImperative.tsx`** (BAD: Ira's launch-week panel, typed up for the post-mortem)

```tsx
import { useEffect } from 'react';
import type { Comment } from './comments-feed';

type LiveCommentsImperativeProps = { dropId: string };

// BAD: React renders an empty list; the effect then edits the DOM by hand.
export function LiveCommentsImperative({ dropId }: LiveCommentsImperativeProps) {
  useEffect(() => {
    let lastId = '';
    // BAD: a slow request overlaps the next tick, and both append the same comments
    const timer = window.setInterval(async () => {
      const res = await fetch(`/api/drops/${dropId}/comments?after=${lastId}`);
      const fresh = (await res.json()) as Comment[];
      const list = document.getElementById('comments')!;
      for (const c of fresh) {
        // BAD: re-parses the whole list (wiping Kunal's reply box) and is an XSS hole (Chapter 15)
        list.innerHTML += `<li>${c.author}: ${c.text}</li>`;
      }
      lastId = fresh.at(-1)?.id ?? lastId;
      const count = document.getElementById('comment-count')!;
      count.textContent = String(Number(count.textContent) + fresh.length); // BAD: adds instead of counting
    }, 1000);
    return () => window.clearInterval(timer);
  }, [dropId]); // BAD: and nothing ever removes a deleted comment

  return (
    <section>
      <h2>
        Live comments <span id="comment-count">0</span>
      </h2>
      <ul id="comments" />
    </section>
  );
}
```

**`src/features/live-comments/comments-feed.ts`** (GOOD: one request at a time, events instead of HTML)

```ts
export type Comment = {
  id: string;
  author: string;
  text: string;
  createdAt: string; // ISO 8601 from the API
};

export type CommentEvent =
  | { type: 'snapshot'; comments: Comment[] }
  | { type: 'added'; comment: Comment }
  | { type: 'removed'; commentId: string };

type EventPage = { events: CommentEvent[]; cursor: string };

// Polls the Drop's comment event log; the first page starts with a snapshot.
// The next poll starts only after the last one finished, so polls can't overlap.
// A push transport can replace this later without touching the UI.
// Returns an unsubscribe function. Real code validates responses (Chapter 10 uses Zod).
export function subscribeToComments(
  dropId: string,
  onEvent: (event: CommentEvent) => void,
  intervalMs = 1000,
): () => void {
  const controller = new AbortController();
  let cursor = '';
  let timer: number | undefined;

  async function poll(): Promise<void> {
    try {
      const url = `/api/drops/${encodeURIComponent(dropId)}/comment-events?after=${encodeURIComponent(cursor)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (res.ok) {
        const page = (await res.json()) as EventPage;
        cursor = page.cursor;
        page.events.forEach(onEvent);
      }
    } catch {
      // Aborted, or a network blip: the next tick retries.
    }
    if (!controller.signal.aborted) timer = window.setTimeout(poll, intervalMs);
  }

  void poll();
  return () => {
    controller.abort();
    window.clearTimeout(timer);
  };
}
```

**`src/features/live-comments/comments-reducer.ts`** (GOOD: one source of truth, safe for any event order)

```ts
import type { Comment, CommentEvent } from './comments-feed';

export type CommentsState = {
  comments: readonly Comment[];
  // Remember removals so a late "added" can't resurrect a deleted comment.
  // Bounded by the length of one Drop session.
  removedIds: ReadonlySet<string>;
};

export const initialCommentsState: CommentsState = {
  comments: [],
  removedIds: new Set<string>(),
};

export function commentsReducer(state: CommentsState, event: CommentEvent): CommentsState {
  switch (event.type) {
    case 'snapshot':
      // Replace, never append: a fresh snapshot after a remount can't duplicate.
      return {
        ...state,
        comments: event.comments.filter((c) => !state.removedIds.has(c.id)),
      };

    case 'added': {
      const { comment } = event;
      const alreadyKnown =
        state.removedIds.has(comment.id) || state.comments.some((c) => c.id === comment.id);
      if (alreadyKnown) return state; // idempotent: duplicates and late arrivals are ignored
      return { ...state, comments: [...state.comments, comment] };
    }

    case 'removed':
      return {
        comments: state.comments.filter((c) => c.id !== event.commentId),
        removedIds: new Set(state.removedIds).add(event.commentId),
      };
  }
}
```

The reducer is pure, so it's trivial to unit-test every ordering that broke launch week: overlapping pages, a snapshot after a remount, a duplicate "added", a removal before its "added". [Chapter 3](#react-state) covers reducers properly.

**`src/features/live-comments/comments-api.ts`**

```ts
async function send(url: string, init: RequestInit): Promise<void> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`${init.method} ${url} failed with status ${response.status}`);
}

export const removeComment = (dropId: string, commentId: string) =>
  send(`/api/drops/${encodeURIComponent(dropId)}/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });

export const postReply = (dropId: string, parentId: string, text: string) =>
  send(`/api/drops/${encodeURIComponent(dropId)}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parentId, text }),
  });
```

**`src/features/live-comments/ReplyComposer.tsx`** (the draft lives here, colocated)

```tsx
import { useState, type FormEvent } from 'react';

type ReplyComposerProps = {
  replyingTo: string; // author name, for the label
  onSubmit: (text: string) => Promise<void>;
};

export function ReplyComposer({ replyingTo, onSubmit }: ReplyComposerProps) {
  // Typing re-renders only this component, never the 3,000-row list.
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'error'>('idle');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setStatus('sending');
    try {
      await onSubmit(text);
      setDraft('');
      setStatus('idle');
    } catch {
      setStatus('error');
    }
  }

  return (
    <form onSubmit={handleSubmit} className="reply-composer">
      <label>
        <span className="visually-hidden">Reply to {replyingTo}</span>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Reply to ${replyingTo}`}
          maxLength={500}
        />
      </label>
      <button type="submit" disabled={status === 'sending'}>
        Send
      </button>
      {status === 'error' && <p role="alert">Couldn't send. Try again.</p>}
    </form>
  );
}
```

**`src/features/live-comments/CommentRow.tsx`**

```tsx
import { useState } from 'react';
import type { Comment } from './comments-feed';
import { ReplyComposer } from './ReplyComposer';

type CommentRowProps = {
  comment: Comment;
  canModerate: boolean;
  onRemove: (commentId: string) => void;
  onReply: (commentId: string, text: string) => Promise<void>;
};

export function CommentRow({ comment, canModerate, onRemove, onReply }: CommentRowProps) {
  // Row-local UI state. With key={comment.id} it belongs to THIS comment forever.
  // (Real likes are server data with optimistic updates: Chapter 8.)
  const [liked, setLiked] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);

  return (
    <li className="comment">
      <p>
        <strong>{comment.author}</strong> {comment.text}
      </p>
      <div className="comment-actions">
        <button type="button" aria-pressed={liked} onClick={() => setLiked((l) => !l)}>
          {liked ? 'Liked' : 'Like'}
        </button>
        <button type="button" onClick={() => setReplyOpen((open) => !open)}>
          Reply
        </button>
        {canModerate && (
          <button type="button" onClick={() => onRemove(comment.id)}>
            Remove
          </button>
        )}
      </div>
      {replyOpen && (
        <ReplyComposer
          replyingTo={comment.author}
          onSubmit={(text) => onReply(comment.id, text)}
        />
      )}
    </li>
  );
}
```

JSX renders `{comment.text}` as escaped **text**, so the imperative version's XSS hole is gone too ([Chapter 15](#react-security)).

**`src/features/live-comments/LiveComments.tsx`** (GOOD: declarative, keyed by id, transitions for incoming data)

```tsx
import { startTransition, useEffect, useReducer } from 'react';
import { subscribeToComments } from './comments-feed';
import { commentsReducer, initialCommentsState } from './comments-reducer';
import { postReply, removeComment } from './comments-api';
import { CommentRow } from './CommentRow';

export type Viewer = { id: string; role: 'viewer' | 'moderator' };

type LiveCommentsProps = {
  dropId: string;
  viewer: Viewer;
};

export function LiveComments({ dropId, viewer }: LiveCommentsProps) {
  const [state, dispatch] = useReducer(commentsReducer, initialCommentsState);

  useEffect(() => {
    // Subscribe on mount, unsubscribe on unmount (Chapter 5).
    return subscribeToComments(dropId, (event) => {
      // Incoming comments can wait a few frames; typing can't.
      startTransition(() => dispatch(event));
    });
  }, [dropId]);

  const canModerate = viewer.role === 'moderator';

  return (
    <section aria-labelledby="live-comments-title" className="live-comments">
      <h2 id="live-comments-title">
        Live comments <span className="count">{state.comments.length}</span>
      </h2>
      <ol className="comment-list">
        {state.comments.map((comment) => (
          <CommentRow
            key={comment.id} // identity, not position
            comment={comment}
            canModerate={canModerate}
            onRemove={(commentId) => {
              void removeComment(dropId, commentId); // the feed then reports "removed"
            }}
            onReply={(commentId, text) => postReply(dropId, commentId, text)}
          />
        ))}
      </ol>
    </section>
  );
}
```

The count can never disagree with the list. A remount re-subscribes and the snapshot *replaces* the list. The reducer absorbs out-of-order events. And a moderator's removal unmounts exactly one fiber; every other row keeps its own heart and draft.

One round trip through the finished panel:

```mermaid
sequenceDiagram
  participant F as subscribeToComments
  participant API as Comment events API
  participant LC as LiveComments
  participant RD as commentsReducer
  F->>API: GET comment-events after the cursor
  API-->>F: a page of events and a new cursor
  F->>LC: onEvent for each event
  LC->>RD: dispatch inside startTransition
  RD-->>LC: new state, duplicates and late arrivals ignored
  LC->>LC: render the rows, keyed by comment.id
  Note over F,API: only now does setTimeout schedule the next poll, so polls never overlap
  F->>API: GET comment-events after the new cursor
```

**`src/features/drop-page/DropPage.tsx`** (a key used on purpose to reset state)

```tsx
import { useState } from 'react';
import { LiveComments, type Viewer } from '../live-comments/LiveComments';

type DropPageProps = {
  dropId: string;
  viewer: Viewer;
};

export function DropPage({ dropId, viewer }: DropPageProps) {
  const [commentsOpen, setCommentsOpen] = useState(true);

  return (
    <main className={commentsOpen ? 'drop-page' : 'drop-page drop-page--wide'}>
      {/* DropHeader and VideoPlayer omitted: they're covered in Chapters 2 and 4 */}
      <button type="button" aria-expanded={commentsOpen} onClick={() => setCommentsOpen((o) => !o)}>
        {commentsOpen ? 'Hide comments' : 'Show comments'}
      </button>

      {commentsOpen && (
        // A different Drop is a different conversation: a new key unmounts the old
        // panel (subscription, reducer state, drafts) and mounts a fresh one.
        <LiveComments key={dropId} dropId={dropId} viewer={viewer} />
      )}
    </main>
  );
}
```

**What does this JSX compile to?** The keyed list inside `LiveComments` (with the inline callbacks named `handleRemove` and `handleReply` for brevity) becomes:

```js
// Automatic runtime, production build, simplified
import { jsx as _jsx } from 'react/jsx-runtime';

_jsx('ol', {
  className: 'comment-list',
  children: state.comments.map((comment) =>
    _jsx(
      CommentRow,
      { comment, canModerate, onRemove: handleRemove, onReply: handleReply },
      comment.id, // the key: a separate argument, not a prop
    ),
  ),
});

// Each _jsx(...) call returns a plain, immutable description (shape only):
// { $$typeof: Symbol.for('react.transitional.element'),
//   type: CommentRow, key: 'c_8f2a', props: { comment, canModerate, onRemove, onReply } }
```

Read it as: "an `ol` whose children are descriptions of `CommentRow`s, each tagged with its comment's id". React matches them to last render's fibers by type and key, and commits only what changed.

### Production guardrails

- [ ] `<StrictMode>` wraps the app root; double logs are bugs to fix, not noise to silence.
- [ ] No component edits DOM that React renders; hand-managed DOM lives only in a ref'd container React leaves empty ([Chapter 4](#react-refs)).
- [ ] Every `.map()` keys by a **stable id from the data**; review rejects index keys on dynamic lists and render-time keys.
- [ ] Derived values are computed during render, never stored in state; state is colocated.
- [ ] "Which thing we're looking at" (Drop, user, conversation) resets with `key`, not an effect.
- [ ] Big renders from live-data updates go in `startTransition`; controlled input values never do.
- [ ] Event reducers are pure, idempotent and tested against out-of-order and duplicate events.
- [ ] Components are defined at module level.
- [ ] INP is monitored on real devices, and long tasks during Drops are profiled ([Chapter 11](#react-performance)).

## War stories

> **Production war story: the translated page that crashed.** A well-known public pattern: browser translation and some extensions rewrite text nodes React still holds references to. On the next update React tries to remove a node that has moved, and the app crashes with "Failed to execute 'removeChild' on 'Node'". It's launch week's imperative-vs-declarative clash, caused by someone else's code. Teams wrap bare text next to elements in a `span`, add error boundaries, and tag these errors separately in monitoring.

> **Production war story: the form builder that shuffled answers.** Another common pattern: a survey builder keys questions by index with uncontrolled inputs. Deleting question 2 of 10 leaves the typed text of questions 3 to 10 in inputs React kept by position, so every answer sits under the wrong question. The fix is Kunal's: an id created **with** each question.

> **Production war story: the search box that lost focus.** On PulseStream's first creator search page, a refactor moved a small `SearchInput` component *inside* the body of `SearchPage` "to keep it close". Every key press created a new `SearchInput` function, which React saw as a brand-new type, so it remounted the input and focus was lost after each character. Tejas moved it to module level. Reconciliation compares types by **reference**.

## Interview corner

**Q: What happens, step by step, when you call a state setter?**
React schedules an update with a priority (a lane). Render: it calls the affected components, builds a work-in-progress fiber tree and reconciles elements against fibers by type and key. Commit: it applies DOM changes synchronously, swaps the current tree, runs layout effects, lets the browser paint, then runs passive effects. More in [Tier 1](#react-interview-tier1).

**Q: Why is `key={index}` dangerous?**
State is kept per key. When items are removed or reordered, index keys stay attached to *positions*, so drafts, hearts and focus stay put while different data moves in. Follow-ups in [Tier 2](#react-interview-tier2).

**Q: Is the virtual DOM faster than the real DOM?**
No. Diffing is extra work on top of the DOM writes. Its value is the declarative model with minimal DOM writes by default.

**Q: What did Fiber solve, and why isn't the commit interruptible?**
The recursive reconciler couldn't stop mid-render. Fiber splits rendering into units of work in a draft tree that can pause, restart and be prioritised. The commit stays synchronous so users never see a half-applied UI. More in [Tier 3](#react-interview-tier3).

**Q: Live coding: a list loses input focus on every key press. Where do you look?**
Render-time keys, a component defined inside another, or a parent changing the element type or key. All three remount. See [practical](#react-interview-practical).

## Check your understanding

1. The header showed 212 comments while more were visible. Why can't `comments.length` drift the same way?

<details><summary>Answer</summary>

It isn't stored; it's derived from the one list on every render. Ira's counter was a second copy of the truth, edited by hand.

</details>

2. Ira deletes comment A from a list keyed by index. Whose heart and draft move?

<details><summary>Answer</summary>

Every row below A: state stays with keys 1, 2, 3 while the comments shift up under them. With `key={comment.id}`, only A's fiber is unmounted.

</details>

3. Does wrapping the feed update in `startTransition` make the 312 ms render shorter?

<details><summary>Answer</summary>

No. The same CPU work happens, sliced and interruptible, so key presses get in between slices. To shrink it, virtualise and skip unchanged rows.

</details>

4. A child component is declared inside its parent's body. What do users notice?

<details><summary>Answer</summary>

Inputs inside it lose focus and state on every parent render, because each render creates a new function, which React treats as a new type and remounts.

</details>

5. Which would you choose to start fresh when Kunal switches from the sneaker Drop to the jacket Drop: an effect that clears state when `dropId` changes, or `key={dropId}`?

<details><summary>Answer</summary>

`key={dropId}`. A new key is a new identity, so every piece of state, the subscription and the drafts start fresh, and nothing can be forgotten.

</details>

## Key takeaways

1. **`UI = f(state)`.** The DOM is an output, like a cache of your state; never keep a second copy of the truth by hand.
2. **Find the minimal state, put it as low as possible**, and derive the rest during render.
3. **JSX compiles to `jsx()` calls returning plain, immutable elements.** React calls your components, never you.
4. **The virtual DOM isn't "fast"; it's correct by default.**
5. **Render is pure and interruptible; commit is synchronous.**
6. **A fiber is React's memory of one component instance**, hooks included. Two trees let React build backstage and swap in one go.
7. **Same type and key at the same position keeps state; anything else remounts.**
8. **Keys are identity.** Stable ids from the data; a changing key on purpose resets state.
9. **Strict Mode's double calls are a development-only bug detector.**
10. **Concurrency is opt-in per update**, and makes work interruptible, not smaller.

## Sources

- react.dev: "Thinking in React" — https://react.dev/learn/thinking-in-react
- react.dev: "Writing Markup with JSX" and "JavaScript in JSX with Curly Braces" — https://react.dev/learn/writing-markup-with-jsx
- react.dev: "Render and Commit" — https://react.dev/learn/render-and-commit
- react.dev: "Keeping Components Pure" — https://react.dev/learn/keeping-components-pure
- react.dev: "Rendering Lists" (keys) — https://react.dev/learn/rendering-lists
- react.dev: "Preserving and Resetting State" — https://react.dev/learn/preserving-and-resetting-state
- react.dev: `StrictMode` — https://react.dev/reference/react/StrictMode
- react.dev: `useTransition`, `startTransition` and `useDeferredValue` — https://react.dev/reference/react/useTransition
- React blog: "Introducing the New JSX Transform" (September 2020) — https://legacy.reactjs.org/blog/2020/09/22/introducing-the-new-jsx-transform.html
- React blog: "React v19" (December 2024) — https://react.dev/blog/2024/12/05/react-19
- Legacy React docs: "Reconciliation" (the two heuristics) — https://legacy.reactjs.org/docs/reconciliation.html
- Andrew Clark: "React Fiber Architecture" — https://github.com/acdlite/react-fiber-architecture
- Dan Abramov: "Why Do React Elements Have a $$typeof Property?" — https://overreacted.io/why-do-react-elements-have-a-typeof-property/
- Rich Harris: "Virtual DOM is pure overhead" (2018) — https://svelte.dev/blog/virtual-dom-is-pure-overhead
- web.dev: "Interaction to Next Paint (INP)" — https://web.dev/articles/inp
- Vue docs: "Rendering Mechanism" — https://vuejs.org/guide/extras/rendering-mechanism.html
- Angular docs: Signals — https://angular.dev/guide/signals
- Svelte docs — https://svelte.dev/docs
- Solid docs — https://docs.solidjs.com/
