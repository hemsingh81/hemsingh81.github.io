---
title: Chapter 1 · Thinking in React and how React really works
track: React
date: 2026-12-01
summary: Why PulseStream's launch-week comments panel drifted, teleported Raju's reply and froze for 300 ms, and what React really does underneath — declarative UI, JSX compilation, the virtual DOM myth, render vs commit, Fiber, reconciliation, keys, Strict Mode and concurrent rendering.
---

"Where is my reply?" asks Raju. He's on his phone in Pune, and it's the third time tonight. He types half a sentence, and it's gone again. He didn't delete it, and nobody else did either. After this chapter, you can say what React does between new data and a new picture. So you can find the cause of such a bug instead of guessing.

## Learning objectives

After reading this page, you'll be able to:

- Explain how React turns state into changes on the screen.
- Describe the difference between the render step and the commit step.
- Choose good keys so that state stays with the right list item.
- Find why a big update makes typing slow.
- Use transitions to let urgent updates go first.

## In short

React's whole idea fits in one line: **your UI (the screen) is a function of your state (your data)**. You describe the screen for the current data. React works out the changes to the DOM (the browser's tree of page elements).

This chapter looks at what happens between `setState` and the pixels on screen:

- JSX becomes plain objects.
- The **render phase** builds a new tree, one small unit of work (a **fiber**) at a time.
- **Reconciliation** (matching) pairs old and new items by **type and key**.
- One **commit** changes the DOM all at once.

If you understand these four ideas, most "strange React bugs" make sense.

## Words you need

| Word | Simple meaning |
|---|---|
| State | Data that a component remembers |
| DOM | The browser's live tree of page elements |
| JSX | HTML-like code that becomes function calls |
| Element | A small object that describes what should be on screen |
| Render | React calls your components to work out the screen |
| Commit | React applies the changes to the DOM |
| Virtual DOM | A light copy of the screen made of plain objects |
| Fiber | One small unit of React's work, and its memory of one item |
| Reconciliation | Matching new items with old ones |
| Key | A fixed name tag for a list item |
| Pure | Same input gives same output, and nothing outside changes |
| Transition | An update that can wait |
| INP | Time from a key press to the next screen update |
| Long task | Work that blocks the browser for too long |

## The crisis

Three evenings, three bugs. After each one, stop for a moment and guess the cause. At the end of the chapter, you can compare.

**Launch week. Thursday, 23:46.**

Meera has a laptop on each knee. One shows the server's CPU graph. The other shows the Drop page just as viewers see it. "Just for fun," she said when she invited you. Nobody told the comments panel that it was only for fun.

This is PulseStream's first live Drop. Priya paints a pair of sneakers on camera while about **2,000 viewers** comment. Meera (co-founder and CTO) built the whole web app herself.

It is one Vite + React single-page app, one `App.tsx`, **1,800 lines**. You and Karan, frontend hire #1, are watching as guests. You both start on Monday.

The live comments panel is the one part of `App.tsx` that is not really React. Every second, an effect (code that runs after render) asks the API for new comments. It adds them to the list with `innerHTML +=` and adds their number to a counter.

By midnight, no two screens in the room agree.

- The header says **212 comments**, but there are more.
- Slow requests overlap, so some comments appear twice.
- Meera deletes a spam link. It disappears on her laptop and stays on all other screens.
- Raju, a regular viewer in Pune, keeps losing his half-typed reply. Every `innerHTML +=` rebuilds the whole list and deletes his text once a second.

(The [story page](#react-story) tells that night minute by minute.)

> **Meera, at 1 a.m.:** "React felt like too much ritual for a list that only grows. What could go wrong?"

**Monday.** On his first day, Karan rewrites the panel the React way. Comments go in state. The list is `comments.map(...)`. The count is `comments.length`. So there is one source of truth. To finish by evening, he gives each row `key={index}`. It looks perfect.

**Wednesday, 20:12:00.** This is the second Drop. A viewer from Madrid asked if the sneakers run small. Raju is halfway through his reply: *"Mine fit true to s"*. A minute ago, he tapped the heart on the comment just above it.

**20:12:07.** Meera is moderating (removing bad comments) from her laptop. She deletes a spam comment two rows higher.

- Raju's half-typed reply **jumps down one row**. It is now under a comment that only says "first!!".
- The red heart **moves down one row** too.
- Raju does not notice. He taps Send, and his size advice is posted as a reply to "first!!".

**20:19.** The support inbox has 31 emails that all say something like "PulseStream moved my reply".

**Friday, 19:45.** This is the third Drop, the biggest so far. The panel holds **3,000 comments**, and typing in the reply box is very slow.

- Karan records a Performance profile in Chrome DevTools.
- Each new group of comments causes a **312 ms long task** while the whole panel renders again.
- Key presses must wait behind it.
- Interaction to Next Paint (INP, the time from a key press to the next screen update) is about **300 to 400 ms**.

**Saturday, 11:00. The post-mortem (the review after a problem).**

> **Meera:** "So the step-by-step version showed wrong data. The React version moved Raju's reply. Then it became slow. Is React the problem?"
>
> **You:** "No. We used React without understanding how it thinks. Three bugs, three lessons. One: the DOM must be an *output*, not a second database. Two: a key is an *identity*, and an array index is not one. Three: a big render is one long task, unless we tell React which updates can wait."
>
> **Rajesh (CEO):** "Can we fix it before next week? Priya's doing jackets."
>
> **Karan:** "The keys are a one-line fix. For the freeze, we need to understand what React really does when it renders."

> **Aha!** All three bugs have the same cause. We did not know what happens between "state changed" and "pixels changed". This whole chapter fills that gap.

## How it works in plain English

"I change the data," says Meera. "And who changes the page?"

"React does," you say. "Let's follow one change on its way, from your code to Raju's screen."

**Think of it like this:** you order food at a counter. You say what you want, not how to cook it. In React you say what the screen should show, and React does the steps.

> [!IMPORTANT]
> Rendering and changing the page are two different steps. A component can render again and still change nothing on screen.

### 1. Imperative vs declarative: the DOM as an output

**In plain English:** you can tell the screen *how* to change, step by step. Or you can describe *what* it should look like for your data, and let React work out the steps. React is built for the second way.

**Imperative** code lists the steps that change the screen: create this node, add it, remove that one, increase the counter. **Declarative** code describes what the screen should be for the current data. Something else works out the steps.

**An everyday example:** think of a taxi in Pune.

- Imperative is giving directions for every turn: "left at the temple, right after the tea stall". If a road is closed, or you start somewhere else, the directions are wrong.
- Declarative is giving the address: "Koregaon Park, please". The driver finds a route from where the car is *now*.

But a driver can think of clever new routes, and React can't. It only compares by type and key (sections 7 and 8). So you must still give it good identities.

Meera's panel gave directions, and each step expected a certain starting point.

- "Add these" expected that no earlier request had added them already. This was wrong when requests overlapped.
- The counter expected that every request brought only new comments.
- Nothing ever removed a deleted comment, because the code could only add.

Every different order of events is a chance for the screen to become wrong.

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

This is `UI = f(state)`. The same state always describes the same screen. So overlapping requests and restarting the panel cannot make the screen wrong.

**A worked example: the counter at 23:58.** Request A returns 5 new comments. Slow request B overlaps and returns the same 5. Then Meera deletes one spam comment.

| | Meera's counter (imperative) | `comments.length` (declarative) |
|---|---|---|
| After poll A | 0 + 5 = 5 | 5 |
| After overlapping poll B | 5 + 5 = 10, and 5 duplicate rows | 5: the reducer (the function that updates state) ignores ids it already knows |
| After the deletion | still 10, spam row still there | 4 |

> **Limits:** declarative rendering covers only the DOM that React renders. Focus, scroll position, selected text, video playback and canvas drawing still need direct commands. You send them through refs ([Chapter 4](#react-refs)). Declarative also does not mean the *data* is right. If you render a list with duplicates, React shows the duplicates.

**Special cases:**

- **Something else changes your DOM.** Browser translation and extensions can rewrite page items that React still holds. This causes "removeChild" crashes (war story 1). Put bare text inside elements and add an error boundary (a component that catches errors).

> **Mini-challenge:** Meera suggests a quick fix. After each request, set the counter to `document.querySelectorAll('#comments li').length`. Does this stop the count going wrong?

<details><summary>Answer</summary>

The count will now match the *list*. But the list itself is wrong. Overlapping requests still add duplicates, and deleted spam still never leaves. So the count would correctly report a wrong DOM. The real fix is to build both the list and the count from one source of truth: the comments data.

</details>

> **Aha!** In React, the DOM is a **cache** (saved copy) of your state. You never edit a cache by hand. You change the source and let the cache be built again. Meera's counter was a cache that someone edited by hand. Like every such cache (see [Caching](#sd-caching)), it became out of date.

### 2. Thinking in React: from a mock-up to components and state

The "Thinking in React" page on react.dev gives five steps. Here they are for the comments panel.

**In plain English:** before you write code, split the screen into boxes. Find the smallest set of facts that can change. Put each fact in the lowest box that all its readers share.

**An everyday example:** a restaurant kitchen. Each station (component) keeps its own prepared food (state) close by. The shared soup pot sits where every station that needs it can reach it.

But a cook can walk to another station. In React, data only flows down, and changes go back up through callbacks (functions passed down).

**Step 1: split the UI into a tree of components.** Draw a box around each part of the design that has one job.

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

**Step 2: build a version that does not move.** Use fixed props and no state.

**Step 3: find the smallest complete state.** Ask three questions. If any answer is "yes", it is **not** state:

1. Does it stay the same over time?
2. Is it passed in from a parent through props?
3. Can you compute it from existing state or props?

| Data | State? | Why |
|---|---|---|
| The list of comments | Yes | Changes over time; can't be computed |
| The comment count | **No** | It is `comments.length`. Meera stored it, and it became wrong |
| Raju's reply draft, the collapsed flag, a filter | Yes | The user changes them |
| The filtered list | **No** | Computed from the comments and the filter |

"The count isn't state?" asks Meera. "But it changes all the time!"

"Can you get it by counting the list?" asks Karan.

"Yes."

"Then don't store it. On Thursday you had to keep two things equal by hand, and one of them was too much."

**Step 4: decide where each piece of state lives.** Put it in the closest shared parent of all components that read it, or lower.

- Comments go in `LiveComments`.
- The reply draft goes in the `ReplyComposer` of *that one row*.
- "Collapsed" goes in `DropPage`, because the video grows when the panel closes.

**Step 5: send changes back up.** Data flows down through props. Changes go up through callbacks such as `onRemove(commentId)`.

Here are steps 4 and 5 on the comments panel. Each piece of state sits where it is needed, data flows down and changes go up.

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

> **Limits:** the five steps give you a good first design, not a final one. As PulseStream grows, state that many far-away components read moves up. Later it moves into Context or a store ([Chapter 7](#react-context-state)).

**Special cases:**

- **"Can you calculate it?" also includes slow calculations.** A filtered list of 3,000 comments is still calculated, not state. If it is slow, memoise it (save the result) ([Chapter 11](#react-performance)).
- **A prop that is only a starting value** (`initialDraft`) may fill state. This is fine. Name it `initial…` so nobody expects later changes to come through.

### 3. JSX is just JavaScript: what it compiles to

JSX looks like HTML, but browsers cannot run it. A compiler in your tools (TypeScript, SWC, Babel, esbuild or Oxc) turns every tag into a **function call**. Since React 17, compilers use the **automatic JSX runtime**. They import helper functions from `react/jsx-runtime` for you. So modern files do not need `import React from 'react'`.

**In plain English:** JSX is a short way of writing. A compiler turns each tag into a normal function call. The call returns a small object that describes the UI.

**An everyday example:** a waiter writes "2 × dosa, no chutney" on a pad. The kitchen turns the short note into full instructions. But a cook can guess what a bad note means, and a compiler never guesses. For example, one capital letter turns a tag into a component.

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

Notice four things (the production code shows a list with keys):

1. **`jsx` vs `jsxs`.** `jsxs` means a fixed list of children that you wrote by hand, so React does not ask for keys. A `.map()` result goes through `jsx`, and React warns if keys are missing.
2. **The key is a separate, third argument.** It is not a prop. Inside the child, `props.key` is `undefined`.
3. **Small first letter means a DOM element. Capital first letter means a component.** `<commentRow />` would become the string `'commentRow'`, which is not a real HTML tag.
4. **You never call your components.** The compiled code passes `CommentRow` to `jsx`, and React decides when to call it.

What does `jsx(...)` return? A **React element**. This is a small, plain object that cannot be changed and that *describes* what you want. Here is a simple version for React 19. These details are for learning only, so do not depend on them:

```js
{
  $$typeof: Symbol.for('react.transitional.element'), // React 19's marker; older versions used 'react.element'
  type: CommentRow,           // or a string such as 'li' for DOM elements
  key: 'c_8f2a',
  props: { comment: { id: 'c_8f2a', author: 'Raju', text: 'Mine fits true to size' } },
}
```

An element is not a DOM node and not a component instance. It is only a description, like an order note. It is cheap to create and is thrown away after every render.

> **Aha!** Why is `$$typeof` a `Symbol`? JSON cannot hold Symbols. So if a hacked API returns a JSON object shaped like an element, React will not render it. Dan Abramov explains this in "Why Do React Elements Have a $$typeof Property?".

> **Watch out!** Do not call a component like a function: `{CommentRow({ comment })}`. Its hooks would belong to the *parent*. It would have no identity, keys would have no meaning, and DevTools could not see it. Render it as `<CommentRow comment={comment} />`.

> **Limits:** JSX is only a way of writing. It does not make anything update by itself or run faster, and you can write React without it. What it does promise is that text in `{}` is escaped (shown as text, not run as code). That closes the `innerHTML` security hole from launch week.

**Special cases:**

- **`{comments.length && <CommentList />}` shows a "0"** when the list is empty, because React can display `0`. Write `comments.length > 0 && ...`.
- **Spreading a props object that contains `key`** (`<CommentRow {...props} />`) makes React warn. You must pass a key directly, so take it out first.

> **Legacy vs modern:** Before React 17, `<li />` became `React.createElement('li')`, so every file needed `import React from 'react'`. `createElement` still exists. But tools now use the automatic runtime: `"jsx": "react-jsx"` in `tsconfig.json`.

> **Try this yourself:** open the TypeScript Playground, set JSX to `react-jsx` and paste a component with a `.map()` inside. Watch where the `key` goes. Add a second fixed child and watch `jsx` change to `jsxs`.

### 4. The virtual DOM, and why "the VDOM is fast" is a myth

On every render, your components return a new tree of elements. People often call it the **virtual DOM** (VDOM): a light copy of the UI made of plain objects. React's plan is simple.

Make a new description of the part that may have changed. Compare it with the last one. Apply only the differences to the real DOM.

**In plain English:** the virtual DOM is React's quick drawing of the screen. React compares the new drawing with its memory of the old one. It changes only what is different on the real page.

**An everyday example:** "track changes" in a document. Comparing two versions takes effort. An editor who knows exactly which word changed is faster. But comparing is much safer than guessing which pages to print again. And React does not even compare two whole documents. It compares the new elements with its own memory, the fibers.

Many people believe this: **"React is fast because the virtual DOM is fast."** This is wrong. The comparison is *extra work* on top of the DOM update that you would write by hand. A perfect, hand-written `textContent = '1,205'` is always faster than "rebuild, compare, then set `textContent`". For example, one new like arrives. Your own line of code touches one number. React runs the component first, compares, and then touches the same number.

Rich Harris, who created Svelte, said this in his 2018 post "Virtual DOM is pure overhead".

| What the myth says | What's actually true |
|---|---|
| "The DOM is slow, the VDOM is fast" | A single DOM write is fast. The slow part is doing *more* writes than needed and making the browser calculate the layout again. The VDOM avoids this without you thinking about it |
| "React only re-renders what changed" | By default, when a component's state changes, React runs that component **and all its children** again. Comparing is what keeps the *DOM* writes small |
| "The VDOM makes React faster than plain JS" | It makes React *fast enough by default*, and much safer than changing the DOM by hand. Carefully tuned code can always be faster |
| "So React is slow" | React's real speed tools are different. Skipping work (bailouts, `memo`, the React Compiler). Ordering work (concurrent rendering). Not rendering what is off screen (virtualisation, [Chapter 11](#react-performance)) |

So why use it? The VDOM gives you the **declarative model**. Your screen is correct by default, and speed is good enough until a measurement says it is not.

> **Limits:** React stays "fast enough" until the *JavaScript* work of rendering again becomes the main cost. That means thousands of rows per update, many times a second. That was Friday's problem. Fewer DOM writes cannot help when the cost is calling 3,000 functions.

**Special cases:**

- **Changing the order of a big list** (sorting comments by likes after every like) causes many DOM moves, even with good keys. Sort less often, or virtualise (draw only the visible rows).

> **Aha!** React does not really compare "two virtual DOMs". It compares the **new elements** with the **fiber tree**, which is its memory of the last render (section 6).

### 5. Trigger, render, commit: the three steps of every update

**In plain English:** every update works the same way. Something asks for a change. React works out the new screen in memory. Then it applies it to the page all at once.

react.dev describes every update as three steps.

**1. Trigger.** The first `root.render(...)`, or a state setter such as `setComments(...)`.

**2. Render.** React **calls your components** and works out what is different. By default, it calls the changed component and everything below it.

"Render" means calling your functions, not drawing pixels. Rendering must be **pure**: no DOM changes, no network calls, no changing outside variables. This is because React may call a component twice, pause halfway or throw the result away. For example, a component that sends an email while it renders may send two.

**3. Commit.** React adds, updates and removes DOM items, sets refs and runs layout effects (`useLayoutEffect`). The browser draws the screen. Then React runs passive effects (`useEffect`).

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

**An everyday example:** a kitchen.

- **Trigger** is the order note.
- **Render** is the chef preparing plates. Any plate can be made again before anyone sees it.
- **Commit** is the whole tray going out at once. Guests never see half a meal.

But a kitchen rarely cooks a plate and then throws it away. React may do render work that never commits. That is why render must be pure.

**A worked example: Raju taps the heart.**

1. Trigger: `setLiked(true)` in his `CommentRow`.
2. Render: React calls only that one `CommentRow` (and its open `ReplyComposer`). The other 2,999 rows are not touched, because the state lives in this row.
3. Commit: one `aria-pressed` attribute and one piece of text change. "Like" becomes "Liked".

Then the browser draws the screen. One tap causes two DOM writes.

> **Aha!** "Rendered again" does not mean "changed the DOM". If a component returns the same result, React commits **nothing** for it. Extra renders cost JavaScript time. This only hurts at large scale, such as 3,000 rows at once.

> **Limits:** one render does not always mean one commit. React **batches** (groups) several state updates from one event into a single render. Since React 18 this happens automatically, even after `await`. A render may also be thrown away without a commit. When you think about what the user saw, count commits, not renders.

**Special cases:**

- **Setting state to the same value** (checked with `Object.is`) usually skips the render. react.dev says React may still call the component once before it stops. So do not treat "no re-render" as a promise.

> **Mini-challenge:** Meera asks: "When the like count on one comment changes, does React rebuild all 3,000 `<li>` DOM items?"

<details><summary>Answer</summary>

No. If the state lives in the parent of the list, React **runs** all 3,000 `CommentRow` functions again (JavaScript time). But the commit changes only the one piece of text that is different. So the usual fix for slowness is "render less" (keep state close, memoise, virtualise), not "change the DOM less".

</details>

### 6. Fiber: React's unit of work

Before React 16 (2017), React walked the tree with plain recursion (a function that calls itself). This was called the **stack reconciler**. Once it started, it could not stop until the end.

So a 3,000-row update was one long task that nothing could interrupt. **Fiber** was React 16's rewrite of the core. It splits rendering into **small units of work**.

React does them one at a time and can pause between them. For example, it can stop after row 400, show Raju's next letter, and come back to the rows.

**In plain English:** Fiber is how React breaks one big render into many small steps. Between steps, it can stop and handle something more urgent.

#### What is a fiber?

A **fiber** is a plain JavaScript object. React keeps one for every component instance and every DOM element in your tree. It is React's **memory** of that part of the UI between renders. Here is a simple view (real field names change between versions):

| Field | What it holds |
|---|---|
| `type`, `key` | Which component or tag, and its key |
| `pendingProps`, `memoizedProps` | This render's props, and last render's |
| `memoizedState` | Its state; for function components, a **linked list of hooks** in call order |
| `stateNode` | The real DOM node, for elements such as `li` |
| `child`, `sibling`, `return` | First child, next sibling, parent |
| `flags`, `lanes` | What the commit must do here; the priority of waiting work |
| `alternate` | Its twin in the other tree (double buffering, below) |

The tree is made of linked objects, not lists of children. Each fiber points to its **first child**, its **next sibling** (the next item at the same level) and its **return** (the parent to go back to).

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

> **Aha!** The list of hooks explains the **Rules of Hooks**. `useState` does not know its own name. React reads "the first hook on this fiber, then the second". If you call a hook inside an `if`, the order can change, and state goes to the wrong place ([Chapter 6](#react-custom-hooks)).

#### The work loop

React walks the tree **one fiber at a time** with a loop that it controls. Here is a very simple version (not the real source):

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

- **`beginWork`**, on the way down: call the component, compare its new children with the old ones, and mark what changed.
- **`completeWork`**, on the way up: prepare DOM items off screen and collect the flags for the commit.
- **`shouldYield()`**, between units: "is my time slice used up?" It is around 5 ms today, which is an internal detail.

**A worked example: cutting Friday's 312 ms into pieces.** (These numbers are illustrative; real slices vary.)

- 312 ms over 3,000 rows is about 0.1 ms per row.
- With a slice of around 5 ms, a transition render handles about 48 rows per slice.
- That is about 63 slices in total.

Raju's key press can get in between any two slices. As a Default update, the same 312 ms runs as one block, and the key press must wait.

> **Limits:** React can pause only *between* fibers. If one component takes 120 ms inside its own function, that is one unit of work. React cannot split it, with or without a transition. Fiber lets React interrupt rendering. It never makes rendering faster.

The position of the loop is just a variable (`workInProgress`). So React can **stop** after any fiber, let the browser handle a key press or draw the screen, and continue later.

#### Double buffering: the current tree and the work-in-progress tree

React keeps **two** fiber trees:

- The **current** tree is what is on screen.
- The **work-in-progress** tree is the draft for the next screen.

Each fiber's `alternate` points to its twin in the other tree. React builds the new version fully in the draft. The commit applies its changes to the DOM and **switches one pointer**.

The draft becomes current, and the old tree is reused for the next draft. Video games call this double buffering: draw the next picture off screen, then show it all at once.

```mermaid
flowchart LR
  subgraph OnScreen["On screen"]
    CUR["Current tree<br/>what Raju sees"]
  end
  subgraph Backstage["Being built"]
    WIP["Work-in-progress tree<br/>built fiber by fiber"]
  end
  CUR -.->|"alternate"| WIP
  WIP -->|"commit, then swap the root pointer"| CUR
```

An example for all of Fiber: a **theatre stage team** builds the next scene **behind the curtain** while the audience watches the current scene.

- The hidden scene is the work-in-progress tree.
- Each piece of the set is one task card (a fiber).
- If an actor urgently needs water (a key press), the team stops and helps. Then they return to the set. Sometimes they start again because the script changed.
- When the set is ready, the team **shows it in one quick move** (the commit).

The audience never sees a half-built set.

#### Priorities and lanes

Raju's key press must appear within one or two screen updates. A new comment can wait 100 ms and nobody notices. React gives each update a priority called a **lane** (inside React, bits in a number). You do not use lanes yourself. You choose priorities through APIs. Roughly, with internal names that change between versions:

| Update | Example | Lane family | Rendered how |
|---|---|---|---|
| Discrete input | Click, key press | Sync | At once, without pausing |
| Continuous input | Scroll, pointer move | Continuous | Soon, without pausing |
| Default | Fetch result, new comments from the feed | Default | In one go, without pausing |
| Transition | `startTransition`, `useDeferredValue` | Transition | **In slices; can be interrupted and restarted** |
| Idle or offscreen | Pre-rendering hidden content | Idle | Lowest |

> **Watch out!** Read the "Default" row twice. A normal update (new comments arrive and call `dispatch`) renders **without pausing**, even with `createRoot`. Only **transitions** and deferred values are cut into slices. That is why Friday's freeze happened on modern React. You must ask for concurrency, one update at a time.

#### Why the commit is synchronous

Render can pause, but commit cannot. A half-finished commit would show the new count with the old list. That is the same wrong screen that we just fixed. Layout effects also need a *complete* DOM to take measurements. So React builds in small pieces behind the curtain, then commits in one short, unbroken step.

The price: **React can throw render work away and do it again**. Side effects in a component's body (a network call, a data change, an analytics event) may run twice, or run for a screen that never appears. That is why render must be pure, and why Strict Mode exists (section 9).

**Special cases:**

- **Restarted work runs your render code again.** An interrupted transition may call the same components again from the start. So a counter that you increase during render counts twice (see the Strict Mode example in section 9).
- **A hook inside a condition** changes the hook list on the fiber and puts state in the wrong slot. The Rules of Hooks lint rule catches this.

> **Mini-challenge:** Karan wraps the feed update in `startTransition`. But a new `CommentMood` component calculates a mood score over all 3,000 comments in its body. This takes 120 ms. Does typing stay smooth?

<details><summary>Answer</summary>

No. `CommentMood` is one fiber, and React cannot pause inside it. So a key press can still wait up to 120 ms. Save the result (memoise), move the work to a web worker (a background thread) or calculate it on the server. Then the transition can pause around it.

</details>

> **Watch out!** Fiber's inside details (field names, lane names, the \~5 ms slice) have changed before and can change again. Learn the ideas: units of work, two trees, render that can pause, commit that cannot, and priorities. Do not memorise field names. Check react.dev for current behaviour.

### 7. Reconciliation: matching the old tree to the new one

**In plain English:** after each render, React compares the new description with what is on screen. For each item, it decides whether to keep, update, create or destroy it.

**An everyday example:** a teacher checks attendance by desk and name. Same desk, same student: continue. If the chemistry bench becomes an art table (a new type), everything on it is removed.

But a teacher sees when a student has only changed desks. React never looks for them at another desk. So if you move a component under a different parent, React creates it again.

**Reconciliation** is the name for this matching. Finding the smallest possible change between two trees costs about n³ operations.

For 3,000 rows that is 27 billion. So React uses two cheap **heuristics** (simple rules of thumb), which make the cost grow roughly in line with the number of items:

1. **Different types give different trees.** If the type changes (`div` → `section`, or `CommentRow` → `PinnedCommentRow`), React destroys the old part of the tree, **including its state**.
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

react.dev says it like this: **the same component at the same position keeps its state.** This has some surprising results:

- **Changing the type of a wrapper** (`<div>` to `<section>`) resets all state below it.
- **A component defined inside another component** is a *new function* on every render. So React creates it again every time: state resets and inputs lose focus. Define components at the top level of the file.
- `{isPinned ? <PinnedCommentRow /> : <CommentRow />}` creates a new row when `isPinned` changes. `<CommentRow pinned={isPinned} />` keeps its state.

**A worked example: the pinned comment.** Raju is halfway through a reply when Meera pins the comment.

- With the `? :` version above, the row's type changes from `CommentRow` to `PinnedCommentRow`. React destroys the old row. The reply box closes and the text is lost.
- With `<CommentRow pinned={isPinned} />`, the type does not change. The fiber stays, and only a prop changes.

> **Limits:** these rules give up perfect results to gain speed. Moving a part of the tree to a new parent means "destroy and create again", although a perfect comparison could avoid that. In return, matching is fast enough that rendering 3,000 rows again is possible at all.

**Special cases:**

- **`{showBanner && <Banner />}` keeps positions the same.** A `false` child still holds its place. So the items after it do not move, and they keep their state.
- **Keys are compared only between siblings** (items with the same parent). The same key under two different parents means two different components.

### 8. Keys: identity, not position

**In plain English:** a key is a name tag that tells React which item is which. Without a fixed one, React matches by position. Then state stays with the position, not the item.

**An everyday example:** a theatre coat room. Staff find coats by ticket number, not by the hook they hang on. Now give a person a ticket that says "hook 3". When someone moves the coats, people go home in the wrong coat.

Now Wednesday's bug makes sense. Here are five comments with `key={index}`. Raju liked comment B and is replying to C:

```text
BEFORE Meera deletes A:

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

React did exactly what you told it to do.

- Key 1 still exists. So React keeps its fiber (with `liked=true`) and gives it new props: comment C.
- Key 2 keeps its draft and gets comment D.

**The state stayed at its position, and the comments moved under it.** When Raju tapped Send, the row called `onReply(comment.id, draft)` with D's id.

With `key={comment.id}`, React matches by identity. Key "A" disappears, so React removes that one fiber. Every other fiber keeps its own comment and state.

**Good keys** are **fixed** (same item, same key, every render), **unique among siblings** and **taken from the data** (a database id, a slug, a SKU).

**Bad keys** are:

- `index`, on a list where you can insert, delete, filter or reorder items.
- `Math.random()` or `crypto.randomUUID()` called **during render**. These create every row again on every render.

If items have no id, create one **when you create the item**, not when you render it. An index key is acceptable only for a list that never changes and has no row state, such as a footer menu.

> **Limits:** keys must be unique among siblings, not across the whole app. For example, two Drops may both have a comment 17, because they stand in two different lists. Keys only matter where React compares lists of children. A key does not make a list faster by itself. It makes it *correct*, and it lets React move DOM items instead of rewriting them.

**Special cases:**

- **Two items with the same key** make React warn, and rows can appear twice or disappear. If comments and system notices share one list, add a prefix to the key: `` `comment-${id}` `` and `` `notice-${id}` ``.
- **Grouped rows need the key on the outer element.** For a `Fragment` that wraps a comment and its replies, write `<Fragment key={comment.id}>`. The short form `<>` cannot take a key.

#### Using a key on purpose to reset state

A **different key means a different identity**. So React throws away the old instance and creates a new one. This is the cleanest way to say "this is a new thing, start again":

```tsx
// Switching from Priya's sneaker Drop to her jacket Drop
// should NOT keep the old comments, scroll position or draft.
<LiveComments key={dropId} dropId={dropId} />
```

This replaces an effect that watches `dropId`, clears five pieces of state by hand and forgets the sixth ([Chapter 5](#react-effects)).

> **Mini-challenge:** The moderator view shows comments **newest first**. It adds each new comment at index 0. With `key={index}`, a moderator is typing a warning message on one row. What happens when a new comment arrives?

<details><summary>Answer</summary>

Every new comment moves every index by one. So *every* new comment moves all row state down one row: drafts, open menus, hearts. With several comments a second, the moderator's draft would jump between rows all the time.

Adding at the end (Wednesday's case) hid the bug until someone deleted a row. Adding at the start shows it at once. Fixed ids solve both.

</details>

### 9. Strict Mode: a development-only bug detector

React can pause a render and do it again, so components must be **pure**. `<StrictMode>` finds code that is not. **In development only**, it does three things:

- calls your component functions (and state initialisers and reducers) twice,
- runs every effect's **setup → cleanup → setup** once when it first appears,
- warns about deprecated (soon to be removed) APIs.

**It never does any of this in production.**

**In plain English:** in development, Strict Mode does some things twice on purpose. A pure component gives the same result both times. An impure one shows its bug at once.

**An everyday example:** a driving examiner asks you to do the same move twice. A safe driver ends in the same place both times. A driver who was only lucky does not.

Here is an impure row. Strict Mode shows the problem at once:

```tsx
let rowsRendered = 0; // module-level variable

export function CommentRow({ comment }: { comment: Comment }) {
  rowsRendered++; // BAD: mutating outside state during render
  return <li>{comment.text} (row {rowsRendered})</li>;
}
```

In development, the numbers go up by two.

"Row 2, row 4, row 6," reads Meera. "Strict Mode can't count."

"It counts very well," says Karan. "It asks the same question twice, and this row gives two different answers. In production, concurrent React may ask twice too."

The same double run makes an analytics event "fire twice" in development. You will meet that worry in [Chapter 5](#react-effects).

> **Limits:** Strict Mode finds impurity that changes the result when code runs twice. It cannot find a render that reads a changeable value that happens to be the same both times. It adds nothing in production.

**Special cases:**

- **React 19 reuses `useMemo` and `useCallback` results** from the first call in the second Strict Mode render. So an impure calculation inside them may run only once. Purity is still your job.

> **Legacy vs modern:** The class methods `componentWillMount`, `componentWillReceiveProps` and `componentWillUpdate` ran during render and invited side effects. These broke once rendering could be interrupted. React renamed them `UNSAFE_*` in 16.3, and effects replaced them.

### 10. Concurrent rendering and the 300 ms freeze

**In plain English:** concurrent rendering lets React treat some updates as "can wait". It works on them in small slices and stops at once for a key press.

**An everyday example:** a chef is preparing 3,000 small snacks for a wedding. A guest asks for water, so the chef stops, serves the water, then continues. But the chef goes on where they stopped. React may have to *start again* on the work it was doing, because the order may have changed.

Back to Friday, 19:45.

- New comments arrive, and the feed handler calls `dispatch(event)`. This is a **default-priority** update.
- React renders all **3,000** `CommentRow`s **without pausing**: 312 ms in one long task.
- The browser cannot even handle Raju's key press until the task ends.
- Comments arrive every second, so the main thread is almost never free.

web.dev says an INP of **200 ms or less** is "good". This was up to twice that.

Two changes fix most of it.

1. **Keep state close to where it is used.** A draft in the parent renders 3,000 rows again on every key press. In `ReplyComposer`, it renders one small component.
2. **Mark the feed updates as not urgent:**

```tsx
subscribeToComments(dropId, (event) => {
  startTransition(() => dispatch(event)); // a transition: interruptible
});
```

Now the list render runs in time slices. When Raju presses a key, React pauses the list. It renders and commits the key press and lets the browser draw. Then it goes back to the list. It usually starts the list again, because state may have changed.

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

> **Aha!** Concurrency does not make the work smaller. It makes the work **possible to interrupt**. The render still costs 312 ms of CPU time, but it no longer blocks Raju. To make it smaller, render only the \~30 visible rows (virtualisation) and skip rows that did not change (`memo` or the React Compiler). See [Chapter 11](#react-performance), at the Mega Drop.

> **Limits:** urgent updates may never stop, for example a fast typist during a flood of comments. Then the transition keeps starting again, and the list shows old data for longer. React protects against waiting for ever (starvation), so it does finish. But the list can fall behind. That is the trade-off you chose.

**Special cases:**

- **State updates after an `await` inside `startTransition` are not marked as transitions.** react.dev says to wrap them in another `startTransition` call.

> **Mini-challenge:** Later, Rohan wraps `setDraft` for the reply box in `startTransition`, "to make typing cheaper". What happens?

<details><summary>Answer</summary>

Typing gets worse, not better. The input's value is now an update that can be interrupted. So the letter on screen can appear after the key press with a delay. react.dev says not to use a transition for a controlled input (an input whose value comes from state).

Keep the draft urgent and close to the input. Instead, delay the slow *reader* of the value with `useDeferredValue`.

</details>

### 11. React vs Angular, Vue, Svelte and Solid

All modern frameworks are declarative. They differ in **how they find out what changed** and **how much work they do again**.

**In plain English:** every framework turns data into a screen. For example, one like count changes. React runs the whole component again and compares. Solid changes only the place that shows the number.

**An everyday example:** two newspaper offices. One prints the whole section again and compares it with yesterday's (React). The other puts a small note on every line that says who to tell when a fact changes (signals). The first is simpler to run. The second wastes less paper, but someone must keep the notes correct.

| Framework | What re-runs when data changes | Uses a VDOM? | How it tracks change |
|---|---|---|---|
| **React** | The component whose state changed, and its children by default | Yes (elements against fibers) | You call a setter. The React Compiler can memoise for you |
| **Angular** | Change detection checks the values used in templates | No: it uses compiled template instructions | In the past zone.js; now **signals** and zoneless change detection (check angular.dev) |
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

React's model is the easiest to understand ("my function runs again"). By default it also does the most repeated work. That is why memoisation and the React Compiler exist. Fine-grained frameworks do less work, but you must think about which values are reactive (tracked). The [Angular track](#ng-story) explains Angular's side.

### How React handles clicks and other events

You write handlers on elements, with camelCase props such as `onClick`. For most events, such as clicks, React doesn't attach a listener to each of those elements.

**The everyday analogy:** one receptionist takes all calls for the building and passes each to the right person.

Since React 17, React listens for most events at the **root container** (the element where your app is mounted). When an event arrives, React works out which of your handlers to call, following the React tree from the target upwards.

Your handler gets a **SyntheticEvent**. This is a wrapper around the browser's event that behaves alike across browsers. It has the usual `preventDefault()` and `stopPropagation()`, and the real event is in `nativeEvent`.

```tsx
<div onClick={() => console.log('card')}>
  <button onClick={e => { e.stopPropagation(); follow(); }}>Follow</button>
</div>
```

Without `stopPropagation`, a click on the button also runs the card's handler.

Two things surprise people:

- A **portal** shows content elsewhere in the page, but its events still travel up the React tree.
- A listener you add yourself with `addEventListener` is outside this system, so the order can differ. Remove it in your effect's cleanup.

Scroll events don't bubble in React, so put `onScroll` on the element that scrolls.

**The mistake:** you pass `onClick={follow()}`. That calls the function while rendering. Pass the function itself.

## Trade-offs and anti-patterns

Everything in this chapter has a price. If you're in a hurry, read only the lines that start with **When NOT to use**.

### Declarative rendering

- **Why / when:** always, for UI that React owns. It removes whole groups of bugs where the screen and data differ.
- **When NOT to use:** to focus an input, play a video, measure a box, or control a canvas or third-party widget. Use refs and effects as escape routes ([Chapter 4](#react-refs)).
- **Pros:** easy to predict and test, one copy of the truth. **Cons:** running functions again costs CPU time.

### JSX, the virtual DOM and reconciliation

- **Why:** markup and logic live together with the full power of JavaScript. The comparison gives correct, small DOM writes without writing that logic yourself.
- **When to use:** any interactive UI.
- **When NOT to use:** pages that almost never change (plain HTML or a static site generator is simpler). Also a canvas or WebGL scene (control it directly through a ref).
- **Pros:** markup is type-checked; elements are cheap plain objects; the simple model is fast enough for most screens.
- **Cons:** you need a compile step. JSX is not HTML (`className`, `htmlFor`, camelCase events). It does repeated work by default, which you avoid with `memo`, the Compiler and virtualisation.

"So it does more work than we need, and we like that?" asks Rajesh.

"We pay with a little computer time," says Karan. "And we never again have an evening with three different screens in one room."

### Keys

| Key choice | Use when | What breaks if misused |
|---|---|---|
| Database id, or an id created with the item | Almost always | Nothing; this is the default |
| Array index | Static lists with no row state | State, focus and input values slide rows |
| `Math.random()` at render | Never | Every row remounts every render |
| A changing key on purpose | Resetting a component (`key={dropId}`) | Nothing; it's a feature |

### Strict Mode

- **Why / when:** always, around the whole app. It shows impure renders and missing cleanups before users find them.
- **When NOT to use:** never remove it to "fix" double logs. Fix the impure code.
- **Pros:** costs nothing in production. **Cons:** confusing the first time.

### Concurrent features (transitions)

- **Why / when:** slow updates that can wait a short moment (filtering a big list, switching tabs, incoming live data), so typing and clicks stay fast.
- **When NOT to use:** controlled input values, which must update urgently.
- **Pros:** the app reacts quickly without a rewrite. **Cons:** the total work is the same; renders may be thrown away and started again.

### Common mistakes

"Rows 1 and 2, that was me," says Meera.

"Row 3 was me," says Karan. "And row 6 was all of us, on Friday."

| Mistake | Symptom | Fix |
|---|---|---|
| Changing DOM that React owns | Screen differs from data; "removeChild" errors | Render from state; use refs only for DOM that React does not manage |
| Storing calculated values in state | Counts disagree with the data | Calculate during render |
| `key={index}` or random keys made during render | State moves between rows; inputs lose focus | Fixed ids from the data |
| A component defined inside a component | State resets on every key press | Define components at the top level of the file |
| Side effects in the render body | Double events, ghost requests | Effects or event handlers ([Chapter 5](#react-effects)) |
| Thinking every update is cut into slices | 300 ms freezes on big renders | `startTransition` or `useDeferredValue` |

### Legacy vs modern

| Legacy React | Modern React | Why it changed |
|---|---|---|
| Class components and lifecycle methods | Function components with hooks | Logic is grouped by topic, not by moment in the component's life |
| `ReactDOM.render(...)` | `createRoot(container).render(...)` | Removed in React 19; `createRoot` enables concurrent features |
| `React.createElement` everywhere | The automatic JSX runtime | No `import React` needed |
| Stack reconciler (before 16) | Fiber (16 and later) | Rendering can be split, paused and ordered by priority |
| `shouldComponentUpdate`, `PureComponent` | `memo`, or the React Compiler | Less manual work ([Chapter 11](#react-performance)) |

> **Legacy vs modern:** A codebase that still calls `ReactDOM.render` is not on React 19. Moving to `createRoot` is step one of any upgrade ([Chapter 17](#react-architecture)).

### How to choose

**State is the source of truth. The DOM is an output. Give every list item a fixed identity. Put state as low as possible. When a render is big and can wait, say so with a transition. And measure before you optimise.**

## The production code

In the bad version, look for every place that keeps its own copy of the truth. In the good one, look for the only place.

> [!TIP]
> Code comments that say BAD or GOOD show you which version to copy.

PulseStream Web is a Vite + React 19.3 SPA in strict TypeScript (`"jsx": "react-jsx"`). Here is the comments panel done badly, then done well.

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

**`src/features/live-comments/LiveCommentsImperative.tsx`** (BAD: Meera's launch-week panel, typed up for the post-mortem)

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
        // BAD: re-parses the whole list (wiping Raju's reply box) and is an XSS hole (Chapter 15)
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

The reducer is pure, so it is very easy to unit-test every event order that broke launch week. These are overlapping pages, a snapshot after the panel restarts, and a duplicate "added". Also a removal that arrives before its "added". [Chapter 3](#react-state) explains reducers fully.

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

JSX shows `{comment.text}` as escaped **text**. So the security hole (XSS, running a stranger's script) from the imperative version is gone too ([Chapter 15](#react-security)).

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

Now:

- The count can never disagree with the list.
- If the panel restarts, it subscribes again, and the snapshot *replaces* the list.
- The reducer handles events that arrive in the wrong order.
- When a moderator removes a comment, React removes exactly one fiber. Every other row keeps its own heart and draft.

Here is one full round trip through the finished panel:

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

**What does this JSX compile to?** Here is the list with keys inside `LiveComments`. To keep it short, the inline callbacks are named `handleRemove` and `handleReply`:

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

Read it like this: "an `ol` whose children are descriptions of `CommentRow`s, each labelled with its comment's id". React matches them with the fibers from the last render by type and key. It commits only what changed.

### Production guardrails

- [ ] `<StrictMode>` wraps the app root. Double logs are bugs to fix, not noise to hide.
- [ ] No component edits DOM that React renders. DOM that you manage by hand lives only in a container with a ref that React leaves empty ([Chapter 4](#react-refs)).
- [ ] Every `.map()` uses a **fixed id from the data** as the key. Code review rejects index keys on changing lists and keys made during render.
- [ ] Calculated values are calculated during render and never stored in state. State is kept close to where it is used.
- [ ] When "the thing we are looking at" changes (Drop, user, conversation), reset with `key`, not an effect.
- [ ] Big renders from live data go in `startTransition`. Controlled input values never do.
- [ ] Event reducers are pure, safe to repeat, and tested with duplicate events and events in the wrong order.
- [ ] Components are defined at the top level of the file.
- [ ] You watch INP on real devices and profile long tasks during Drops ([Chapter 11](#react-performance)).

## War stories

You already know the causes of all three. So read the symptom, stop, and guess.

> **Production war story: the translated page that crashed.** This is a well-known public pattern. Browser translation and some extensions rewrite text that React still holds. On the next update, React tries to remove an item that has moved. The app crashes with "Failed to execute 'removeChild' on 'Node'". It is the same imperative-vs-declarative problem as launch week, but someone else's code causes it. Teams put bare text next to elements inside a `span`, add error boundaries, and label these errors separately in monitoring.

> **Production war story: the form builder that mixed up answers.** This is another common pattern. A survey builder uses the index as the key for questions, with uncontrolled inputs (the DOM holds their text). Delete question 2 of 10. React keeps the inputs by position. So the typed text for questions 3 to 10 now sits under the wrong questions. The fix is the same as Raju's: create an id **with** each question.

> **Production war story: the search box that lost focus.** It was PulseStream's first creator search page. A code change moved a small `SearchInput` component *inside* the body of `SearchPage` "to keep it close". Every key press then created a new `SearchInput` function. React saw a new type, so it created the input again. Focus was lost after each letter. Karan moved it to the top level of the file. React compares types by **reference** (is it the very same function).

## Interview corner

"Keys make a list faster," says a candidate in an interview.

"Faster?" asks Karan. "Or correct?"

The candidate thinks, smiles, and finds the right word. Do the same here: say your own answer aloud first, and then read ours.

**Q: What happens, step by step, when you call a state setter?**
React schedules an update with a priority (a lane). Render: it calls the affected components, builds a work-in-progress fiber tree and matches elements with fibers by type and key. Commit: it applies DOM changes in one unbroken step, switches the current tree, runs layout effects, lets the browser draw, then runs passive effects. More in [Tier 1](#react-interview-tier1).

**Q: Why is `key={index}` dangerous?**
React keeps state for each key. When items are removed or reordered, index keys stay with *positions*. So drafts, hearts and focus stay in place while different data moves in. Follow-up questions are in [Tier 2](#react-interview-tier2).

**Q: Is the virtual DOM faster than the real DOM?**
No. Comparing is extra work on top of the DOM writes. Its value is the declarative model, with few DOM writes by default.

**Q: What did Fiber solve, and why isn't the commit interruptible?**
The old recursive reconciler could not stop in the middle of a render. Fiber splits rendering into units of work in a draft tree. React can pause it, start it again and order it by priority. The commit is not interruptible, so users never see a half-changed screen. More in [Tier 3](#react-interview-tier3).

**Q: Live coding: a list loses input focus on every key press. Where do you look?**
Look for keys made during render, a component defined inside another, or a parent that changes the element type or key. All three create the item again. See [practical](#react-interview-practical).

## Check your understanding

1. The header showed 212 comments while more were visible. Why can't `comments.length` drift the same way?

<details><summary>Answer</summary>

It is not stored. React calculates it from the one list on every render. Meera's counter was a second copy of the truth, edited by hand.

</details>

2. Meera deletes comment A from a list keyed by index. Whose heart and draft move?

<details><summary>Answer</summary>

Every row below A. State stays with keys 1, 2, 3 while the comments move up under them. With `key={comment.id}`, React removes only A's fiber.

</details>

3. Does wrapping the feed update in `startTransition` make the 312 ms render shorter?

<details><summary>Answer</summary>

No. The CPU does the same work, but in slices that can be interrupted, so key presses get in between. To make it shorter, virtualise and skip rows that did not change.

</details>

4. You declare a child component inside the body of its parent. What do users notice?

<details><summary>Answer</summary>

Inputs inside it lose focus and state each time the parent renders. Each render creates a new function, React treats it as a new type, and creates the item again.

</details>

5. Raju switches from the sneaker Drop to the jacket Drop, and you want a fresh start. Which do you choose: an effect that clears state when `dropId` changes, or `key={dropId}`?

<details><summary>Answer</summary>

`key={dropId}`. A new key is a new identity. So all state, the subscription and the drafts start fresh, and you cannot forget anything.

</details>

## Key takeaways

1. **`UI = f(state)`.** The DOM is an output, like a cache of your state. Never keep a second copy of the truth by hand.
2. **Find the smallest state, put it as low as possible**, and calculate the rest during render.
3. **JSX becomes `jsx()` calls that return plain elements that cannot be changed.** React calls your components; you never do.
4. **The virtual DOM is not "fast". It is correct by default.**
5. **Render is pure and can be interrupted. Commit runs in one unbroken step.**
6. **A fiber is React's memory of one component instance**, including its hooks. Two trees let React build out of sight and switch in one step.
7. **Same type and key at the same position keeps state. Anything else creates a new one.**
8. **Keys are identity.** Use fixed ids from the data. A changed key on purpose resets state.
9. **Strict Mode's double calls find bugs, in development only.**
10. **You ask for concurrency one update at a time.** It lets work be interrupted, not made smaller.

## Next steps

- [Chapter 2 · Components, props, composition and styling](#react-components)
- [Chapter 3 · State as a snapshot: useState and useReducer](#react-state)
- [Interview bank · Tier 1, core React, JSX and hooks](#react-interview-tier1)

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
- React blog: "React v17.0" (event delegation to the root) — https://legacy.reactjs.org/blog/2020/10/20/react-v17.html
- react.dev: "Common components" (the React event object, `onScroll`) — https://react.dev/reference/react-dom/components/common
- Legacy React docs: "Reconciliation" (the two heuristics) — https://legacy.reactjs.org/docs/reconciliation.html
- Andrew Clark: "React Fiber Architecture" — https://github.com/acdlite/react-fiber-architecture
- Dan Abramov: "Why Do React Elements Have a $$typeof Property?" — https://overreacted.io/why-do-react-elements-have-a-typeof-property/
- Rich Harris: "Virtual DOM is pure overhead" (2018) — https://svelte.dev/blog/virtual-dom-is-pure-overhead
- web.dev: "Interaction to Next Paint (INP)" — https://web.dev/articles/inp
- Vue docs: "Rendering Mechanism" — https://vuejs.org/guide/extras/rendering-mechanism.html
- Angular docs: Signals — https://angular.dev/guide/signals
- Svelte docs — https://svelte.dev/docs
- Solid docs — https://docs.solidjs.com/
