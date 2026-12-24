---
title: Chapter 4 · Escaping React: refs and imperative interop
track: React
date: 2026-12-01
summary: Video autoplay on scroll, focus on open, measuring a comment sheet and the end of forwardRef. Learn what a ref is, when the DOM node exists, ref as a prop and ref cleanups in React 19, useImperativeHandle, Fragment refs, useLayoutEffect with ResizeObserver, IntersectionObserver, portals and how to wrap imperative libraries safely.
---

Rajesh puts a phone on your desk. The app on it isn't ours. You scroll, and every video starts by itself. You scroll on, and it stops. "Like this," he says. "By Friday." It's a wish that anybody understands in five seconds. After this chapter, you can build it: play, focus or measure a real element at the right moment, and clean up afterwards.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a ref is and how it differs from state.
- Choose the right moment to use a DOM element.
- Give a parent a few commands without giving it the whole element.
- Measure the screen and autoplay video without flicker.
- Wrap an outside library so that it cleans up after itself.

## In short

React draws the UI (user interface, what you see) from state. But React cannot draw some things:

- putting the cursor in an input;
- playing a video;
- measuring the size of a box;
- controlling a video player made by another company.

For these, React gives you **refs**. A ref is a box that React keeps between renders. React **does not watch** what is inside.

This chapter covers:

- when the box holds a DOM node (a real element on the page);
- how React 19 made a ref a normal prop;
- how to give the parent a few commands instead of the raw element;
- how to measure the screen without flicker;
- how to draw outside the parent with portals;
- how to wrap imperative libraries (libraries you give commands to), so they still work in Strict Mode.

## Words you need

| Word | Simple meaning |
|---|---|
| Render | React calls your component function to work out what to show |
| Commit | React puts the changes into the real page |
| Paint | The browser draws the pixels on the screen |
| DOM node | One real element on the web page |
| State | Data that React watches. A change draws the screen again. |
| Ref | A box that React keeps but does not watch |
| Mount / unmount | A component appears on the page / is removed |
| Imperative | You give commands, such as `play()` |
| Effect | Code that React runs after it updates the page |
| Cleanup | Code that undoes what was set up before |
| Callback ref | A function you pass as `ref`. React calls it with the element. |
| Focus | The place where keyboard typing goes |
| Portal | A way to place elements somewhere else in the page |
| Strict Mode | A development setting that runs some code twice to find bugs |

## The crisis

On Tuesday morning, there's one small wish. On Thursday evening, there are four problems on the list.

**Month 5. A Tuesday. About 50,000 users.**

It is 9:10 a.m. in the Pune office. Rajesh puts a phone with a rival app on your desk. In that app, every clip starts when it appears on screen. It stops when it leaves the screen.

Rajesh (CEO) wants the feed to feel like TV. He says: "Videos play when you scroll to them. They pause when you scroll away. Every other app on Raju's phone does this. We launch Priya's Drop preview reels (short preview videos) on Friday."

PulseStream plays video with **ClipKit**. ClipKit is a video player made by another company. It has an imperative API (you control it with commands): `createPlayer(container)`, `play()`, `pause()`, `seek()`, `destroy()`. You cannot write a ClipKit player as JSX. Some code has to *give it commands*.

**Wednesday 16:40.** Rohan's first version is on the staging environment (a test copy of the site).

- It listens to `scroll` on `window`.
- It runs `document.querySelectorAll(".clip")`.
- For every scroll event, it calls `getBoundingClientRect()` (get the position and size) on 60 videos.
- It calls `createPlayer(...)` directly in the component body. So **every render creates a new player**.

Karan scrolls on his test phone for ten minutes. Then the browser tab has **180** ClipKit players. It uses about **900 MB** of memory. It plays **three** soundtracks at the same time.

**Thursday 10:15.** A second task arrives: "Put the cursor in the message box when chat opens." Rohan writes:

```tsx
function openChat() {
  setIsChatOpen(true);
  document.getElementById("chat-input")!.focus();
}
```

The new version goes to 10% of users. In the first hour, the error tracker records **1,840** errors: `TypeError: Cannot read properties of null (reading 'focus')`. It fails every time someone opens chat.

**Thursday 15:30.** On phones, the comment sheet (a panel of comments) slides up over the bottom of the video. So the video area must get smaller by the height of the sheet. Rohan measures the sheet in `useEffect`.

Simran (product designer) records the screen in slow motion. For **one frame**, the sheet covers the price of the Drop (the timed sale). Then the video jumps. "It looks broken," she says. "For 16 milliseconds, it really is broken."

**Thursday 18:00.** Karan reviews Simran's pull request (code sent for review) for the design system (the shared UI components). All **31** components are wrapped in `forwardRef`. Each one also has a `displayName` line and difficult type code. This is about **400 lines** of repeated code. Its only job is to pass a ref down.

> **Rohan:** "Do we really have to wrap every component like this?"
>
> **Karan:** "Not since React 19. But that is our smallest problem today."

**Friday, 09:00.** You call the four of them together.

> **You:** "All these bugs are the same mistake. We go around React instead of through it. React owns the DOM. It creates nodes during **commit**. It can replace them at any time. Before commit, `getElementById` finds nothing. A player created during render is created again on every render. A measurement taken after paint is one frame late."
>
> **Simran:** "So we stop touching the DOM?"
>
> **You:** "No. We touch it the way React expects. We use **refs**, at the right time, and we always clean up. React gives us a safe way to reach the DOM. We just have to use it."

## How it works in plain English

Let's start with the smallest box in React. At the end, a whole video player from another company fits into it.

> [!IMPORTANT]
> Changing a ref does not update the screen. If the viewer must see a value, keep it in state.

### 1. A ref is a box React doesn't watch

**In plain English:** a ref keeps a value between renders. React does not care what is in it. You can change it as often as you like. The screen does not update.

**The everyday analogy:**

- In [Chapter 3](#react-state), each render was a **photograph**. The state is fixed for that moment.
- A ref is different. It is a **small notebook** that you carry from one photograph to the next.
- You can write in it at any time. The next photo sees what you wrote.
- Writing in it **never takes a new photo**. React does not re-render (render again) when a ref changes.

But the notebook belongs to one component instance (one copy of the component). If React mounts it again, or you change its `key`, you get an empty notebook.

```tsx
const toastTimer = useRef<number | null>(null); // { current: null }, the same object every render

function showToast() {
  toastTimer.current = window.setTimeout(hideToast, 3000); // change it freely: no re-render
}
```

`useRef(initial)` returns a simple object `{ current: initial }`. React gives you **the same object** on every render. You can think of it as `useState({ current: initial })[0]`, without the set function.

This is what happens across two renders:

```mermaid
sequenceDiagram
  participant R1 as Render 1
  participant H as showToast handler
  participant TR as toastTimer ref
  participant RX as React
  participant R2 as Render 2
  R1->>TR: useRef hands back the box
  H->>TR: current = a new timer ID
  Note over TR,RX: React is not told, so nothing re-renders
  H->>RX: later, a state setter is called
  RX->>R2: re-render with a new state snapshot
  R2->>TR: useRef hands back the same box, timer ID inside
```

| | `useRef` | `useState` |
|---|---|---|
| Returns | `{ current }`, the same object every render | `[value, setValue]` |
| Does a change re-render? | No | Yes |
| How you change it | Assign `ref.current` | Call the set function |
| Read during render | No (except lazy initialisation) | Yes |
| Good for | Timer IDs, DOM nodes, library objects, "request is running" flags | Anything shown on screen |

> **Aha!** If the value appears on screen, it is **state**. If only your code needs it (an ID, a node, a library object), it is a **ref**.

**A real-life worked example: the like count that was late.**

1. Rohan keeps the likes of a reel in `likesRef` "to save renders".
2. Raju taps three times. The ref becomes 3. The screen still shows **0**.
3. Eight seconds later, a chat message causes a render. The count jumps to **3**.

With state, every tap shows at once.

> **Boundary check:** a ref belongs to one instance, you can change it, and React does not see it. Instances do not share it. It is lost on a remount or page reload. It never causes a render. For example, two reels on one page have two boxes, and neither knows about the other.

**Edge cases and exceptions:**

- **`useRef(expensive())` runs `expensive()` on every render** and throws the result away. For slow work, use lazy initialisation (create it only the first time, see section 2).
- **A new `key` gives a new box.** If you use `videoId` as the player's key, each video gets a new ref. Usually you want this. Sometimes this is why a timer ID "disappeared".

### 2. Refs for values: timers, previous values, latest callbacks, instances

**In plain English:** some values your code must remember, but the viewer never sees them. Keep these in a ref. For example, nobody wants to read the ID of a timer on the screen.

**The everyday analogy:** a restaurant board shows customers today's special dishes (state). The cook's notepad has the oven timer (refs). Writing on the notepad never changes the menu.

There are four common uses:

**Timer and request IDs.** The chat shows "typing…". Each key press must cancel the old timer. The ID never appears on screen, so it is in a ref. The timer is also cancelled on unmount.

```tsx
const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

function handleKeyDown() {
  sendTyping(true);
  if (typingTimer.current) clearTimeout(typingTimer.current);
  typingTimer.current = setTimeout(() => sendTyping(false), 2000);
}
```

**Old values that event handlers need.** The app records watch time. It must send a report only after every 5 seconds of video:

```tsx
const lastReported = useRef(0);

function handleTimeUpdate(seconds: number) {
  if (seconds - lastReported.current >= 5) {
    lastReported.current = seconds;
    trackWatchTime(videoId, seconds);
  }
}
```

Sometimes you need the old value **to draw something**, such as an up or down arrow. Then use the state pattern from [Chapter 3](#react-state), not a ref.

**A real-life worked example: the watch-time updates.** The `timeupdate` event happens about four times a second. At 4.9 s, nothing is sent. At 5.1 s, a report is sent and `lastReported` becomes 5.1. One minute of watching sends about 12 calls, not 240. There are no re-renders.

**Edge cases and exceptions:**

- **Going back in the video.** Raju moves from 60 s back to 10 s. `10 - 60` is negative, so nothing is reported until 65 s. Fix: reset the ref when `seconds < lastReported.current`.
- **A child's layout effects run before the parent's.** So a child that calls the "latest callback" ref in its own layout effect still gets the old callback.

**Latest callback.** You set up a subscription (a request to get updates) only once. But it must call the **newest** `onTick` prop, not the one from the first render. The old pattern updates a ref after every render:

```tsx
const onTickRef = useRef(onTick);
useLayoutEffect(() => {
  onTickRef.current = onTick; // updated after render, never during it
});
```

For effects, React 19.2 added an official way: **`useEffectEvent`**. It creates a function that always sees the latest props. You do not list it as a dependency (a value that makes the effect run again). [Chapter 5](#react-effects) explains it. The production code in this chapter uses it.

**Instances.** Some objects you create once and then use many times. Examples are a library object, an `AbortController` (cancels requests) or a `WebSocket` (a live connection).

> **Boundary check:** a value ref only has what you last wrote into it. If a value comes from props or state, calculate it during render. Do not keep it in a ref that you must remember to update.

**The golden rule: do not read or write `ref.current` during render.**

- Rendering must be pure (no side effects).
- React may render a component several times before commit. It may also throw a render away (concurrent rendering, Strict Mode).
- A write during a thrown-away render still stays in the ref.
- A read during render gives a UI that does not update when the ref changes.

```tsx
function ViewCounter() {
  const renders = useRef(0);
  renders.current += 1;                         // ❌ write during render
  return <p>Rendered {renders.current} times</p>; // ❌ read during render
}
```

Read and write refs in **event handlers and effects**. There is one exception: **lazy initialisation**. React's docs allow it, because the result is the same however many times it runs:

```tsx
const tracker = useRef<WatchTimeTracker | null>(null);
if (tracker.current === null) {
  tracker.current = new WatchTimeTracker(videoId); // ✅ created once, pure, no DOM
}
```

> **Watch out!** `eslint-plugin-react-hooks` v6 (a code checking tool) has rules based on React Compiler. They report many ref reads during render. React Compiler also skips components that break the Rules of React. Treat these warnings as bugs.

### 3. DOM refs: when does the node exist?

**In plain English:** a DOM ref holds the real browser element that React created. So you can do things JSX cannot do, such as focus it. It exists only after React has built the element.

**The everyday analogy:** a hotel key card. You do not have it before check-in. It does not work after check-out. But React can move you to a new room without telling you. If the element's type or `key` changes, the ref points to a new node.

Pass a ref object to the `ref` attribute of a JSX element. React then puts the DOM node into `ref.current`:

```tsx
const inputRef = useRef<HTMLTextAreaElement>(null);
return <textarea ref={inputRef} />;
```

The important question is **when** this happens:

```mermaid
flowchart LR
  R["Render<br/>your function runs<br/>ref.current still null on mount"] --> C["Commit<br/>React creates DOM nodes<br/>and sets ref.current"]
  C --> L["Layout effects<br/>measure here"]
  L --> P["Browser paints"]
  P --> E["Effects<br/>focus, play, subscribe"]
  E -.->|"on unmount"| U["Cleanups run<br/>ref.current back to null"]
```

On the first render, the node does not exist yet. Your function is still deciding what to create. The order is:

1. React sets `ref.current` during **commit**.
2. React runs layout effects.
3. The browser paints.
4. Effects run.

"But I open the chat first," says Rohan. "And only then I look for the input."

"You **ask** for the chat first," says Karan. "`setIsChatOpen(true)` only puts a render in the queue. On the next line, nobody has built the input yet."

Section 10 shows the fixes.

**A real-life worked example: Thursday's 1,840 errors, step by step.**

1. The click handler calls `setIsChatOpen(true)`. The render only waits in the queue.
2. At the same moment, it calls `getElementById("chat-input")`. The result is `null`.
3. `.focus()` throws an error.
4. Only after the handler finishes does React render and commit the textarea.

The [trigger, render, commit](#react-how-it-works/h-5-trigger-render-commit-the-three-steps-of-every-update) steps in Chapter 1 explain this order.

In TypeScript, `useRef<HTMLTextAreaElement>(null)` gives a `RefObject`. Its `current` is `HTMLTextAreaElement | null`. Always handle `null`. The node is missing before mount, after unmount, and while it is hidden by a condition.

> **Boundary check:** a DOM ref tells you which node React committed last. It does not tell you that the node is visible or can take focus. Inside a `display: none` parent, the node exists. But its size is zero and it cannot take focus.

**Edge cases and exceptions:**

- **Inside a Suspense boundary** (a part that shows a loading screen), the ref stays `null` while the loading screen shows.
- **Two elements share one object ref:** the last one committed wins, with no warning. Use a callback ref with a `Map` (section 5).

> **Mini-challenge:** Rohan's second try puts `useEffect(() => { inputRef.current?.focus(); }, [])` in the page component. The page renders `{isChatOpen && <ChatPanel />}` and passes `inputRef` down. Chat opens, but the cursor does not move to the input. Why?

<details><summary>Answer</summary>

An effect with `[]` runs only once, when the **page** mounts. At that time chat was closed. The input did not exist and `inputRef.current` was `null`. Opening chat later does not run the effect again.

Set focus at the moment the input is created. You can use:

- an effect inside `ChatPanel` (it mounts when chat opens);
- a callback ref;
- `flushSync` in the click handler.

</details>

### 4. `ref` as a prop: goodbye `forwardRef`

**In plain English:** a parent often needs the real element inside your component, for example to focus an input. React 19 lets the parent pass a ref like any other prop.

**The everyday analogy:** in an old building, a helper had to carry each parcel upstairs for you (`forwardRef`). React 19 put a letterbox on every door.

Before React 19, a function component **could not get** a `ref` prop. React removed it. So design systems wrapped everything in `forwardRef`:

```tsx
// Before React 19
export const ChatInput = forwardRef<HTMLTextAreaElement, ChatInputProps>(function ChatInput(props, ref) {
  return <textarea ref={ref} {...props} />;
});
ChatInput.displayName = "ChatInput";
```

In **React 19**, `ref` is a normal prop for function components:

```tsx
// React 19
type ChatInputProps = ComponentProps<"textarea">; // includes ref

export function ChatInput({ ref, ...props }: ChatInputProps) {
  return <textarea ref={ref} {...props} />;
}
```

What changed for Simran's 31 components:

- **No wrapper and no `displayName`.** The component is a simple function again.
- **Generic components work** (components that accept any data type). `forwardRef` lost the generic type parameters. So components like `Select<T>` needed casts (forcing a type). A simple function keeps them.
- **Wrappers pass refs without extra code.** `ref` is now in `props`. So a higher-order component (a function that wraps a component) that passes on all props also passes the ref.
- `forwardRef` **still works** in React 19. React has said it will be deprecated (marked as old, to be removed) in a future version. Check the React 19 upgrade guide on react.dev for the codemod (a tool that rewrites code for you).
- **Class components** did not change. A ref to a class component still gives you the instance.

> **Legacy vs modern:** React 19 removed string refs (`ref="input"` with `this.refs.input`) and `ReactDOM.findDOMNode`. An old PulseBoard admin screen may still use them. If so, it is on the migration list (things to move to the new way) in [Chapter 17](#react-architecture).

**A real-life worked example: Simran's pull request, second try.** The codemod rewrites all 31 components. About 400 lines of wrapper code disappear. `Select<T>` no longer needs casts.

"And everybody who uses my buttons, what do they have to change?" asks Simran.

"Nothing," says Karan. "Not one line."

> **Boundary check:** some libraries still support React 18 users. They must keep `forwardRef`, because React 18 removes `ref` from props.

**Edge cases and exceptions:**

- **A wrapper that passes on `{...props}` now passes `ref` too.** It may go to the wrong element, such as an outer `div`. Take `ref` out of the props and put it where you want it.
- **TypeScript:** `ComponentProps<"textarea">` includes `ref`. `ComponentPropsWithoutRef` does not.

### 5. Callback refs and ref cleanup functions

**In plain English:** you give React a function. React calls it when the element appears. The function can return another function. React calls that one when the element goes away.

**The everyday analogy:** a place to leave your coat. You give the coat and get a ticket (attach). You return the ticket and get the coat back (cleanup).

`ref` can take a **function** instead of an object. React calls it with the DOM node when the node is attached. Since **React 19**, the function can **return a cleanup**. React calls the cleanup when the node is removed:

```tsx
<li
  ref={(node) => {
    if (!node) return;
    commentNodes.current.set(comment.id, node); // attach
    return () => {
      commentNodes.current.delete(comment.id);  // detach (block body: cleanups return nothing)
    };
  }}
>
```

"I have 200 comments," says Rohan. "Do I need 200 times `useRef`?"

"You can't call it in a loop," says Karan. "Take one `useRef(new Map())`, and one callback ref for each item."

So a callback ref solves what an object ref can't: a **list of refs**. Then you can scroll to the comment someone is replying to with `commentNodes.current.get(id)?.scrollIntoView()`.

Some useful details:

- **Before React 19** there was no cleanup. React called the callback again with `null` when the node was removed. If your callback returns a cleanup, React 19 does not make that `null` call. The parameter type still includes `null`, so keep the check.
- **Do not return a value by mistake.** `ref={(node) => (current = node)}` returns the node, and React 19's TypeScript types do not allow it. Use a body with braces: `ref={(node) => { current = node; }}`.
- **An inline callback is a new function on every render.** When the function changes, React runs the old cleanup and calls the new callback. This is correct, but wasteful if the callback creates observers (objects that watch for changes). Keep it the same with `useCallback`, or let React Compiler memoise it (reuse it).
- **Callback refs can join refs.** A component may need its own ref *and* the ref from the parent. Then it needs a merged ref. The production code has a small `mergeRefs` function for this.

**A real-life worked example: scroll to the comment being answered.**

- 200 comments are mounted, so the `Map` holds 200 nodes.
- Raju taps Reply on comment 4812. `get(4812)?.scrollIntoView()` moves it to the centre.
- A moderator (a person who checks comments) deletes comment 4790. Its cleanup runs and the `Map` goes down to 199.

No memory is lost, however long the Drop runs.

> **Boundary check:** the `Map` holds only **mounted** nodes. In [Chapter 11](#react-performance), the list is virtualised (only the visible items are on the page). Then comments off the screen return `undefined`. So scroll by index, using the virtualiser.

**Edge cases and exceptions:**

- **In development, Strict Mode runs ref callbacks twice on mount** (attach, cleanup, attach). If a cleanup does not undo the attach, you see the entry twice.
- **If you use the index as the key**, React attaches nodes again on every reorder. Use `comment.id` as the key.

### 6. `useImperativeHandle`: expose commands, not internals

**In plain English:** sometimes a parent must tell a child to *do* something. The child then gives the parent a short list of commands, not its inside parts.

**The everyday analogy:** a hotel gives you a TV remote. It does not give you a screwdriver and the back of the TV.

The feed code needs to play and pause videos. The easy way is to give it the raw ClipKit player or the container `div`.

"Then the feed can do everything," says Rohan.

"That's what I'm afraid of," says Karan. "Forty methods, and everybody uses another one. One day we change the video company, and then we change every caller."

With `useImperativeHandle`, a component chooses **exactly** what its ref gives to the parent:

```tsx
export type VideoPlayerHandle = {
  play: () => Promise<void>;
  pause: () => void;
  seek: (seconds: number) => void;
};

useImperativeHandle(ref, () => ({
  play: () => playerRef.current?.play() ?? Promise.resolve(),
  pause: () => playerRef.current?.pause(),
  seek: (seconds: number) => playerRef.current?.seek(seconds),
}), []);
```

The parent gets a small remote control with types. The methods read `playerRef` **when they are called** (in handlers or effects), never during render.

Use it for **commands**: play, pause, seek, focus, scroll to item. Do not use it if a **prop** can do the job. For example, "the sound is off" is a fact, so it's a prop. "Jump to second 30" is a command. `isOpen={true}` is better than `modalRef.current.open()`. Props go through React's rendering. Command calls do not.

**A real-life worked example: the test of a new video company (illustrative).** In year 2, PulseStream tries a second video company. 37 places in the code use `VideoPlayerHandle`. So the test changes **one** file and none of those 37 places.

> **Boundary check:** a handle is `null` before commit and after unmount. So every call is `ref.current?.play()`. A handle with `[]` dependencies that reads a prop directly will always see the value from the first render.

**Edge cases and exceptions:**

- **A command arrives before the player is ready**, such as `seek(30)` before `load` finishes. Keep it in a queue in the child, or return a promise.

### 7. Fragment refs: a group of children, no wrapper `div`

**In plain English:** a Fragment ref works on a group of sibling elements (elements side by side). You can watch them or focus the first one. You do not need a wrapper element that would break your layout.

**The everyday analogy:** a teacher counts the children in the playground without asking them to stand in a line first. But only the children in the playground count. In the same way, a Fragment ref works on its top-level DOM children, not on everything inside them.

You want to record impressions (did a viewer really see the "Upcoming Drops" row?). For this, you need an IntersectionObserver (it tells you when something is visible) on the cards in the row. The old way was to add a wrapper `div` only to hold a ref.

That breaks CSS grid and flex layouts, which need the cards as direct children.

**React 19.3** made **Fragment refs** stable (ready to use). A `ref` on `<Fragment>` gives you a **FragmentInstance**. This object works on the DOM children of the fragment. It adds no node. The code below shows the general shape only. Check the `Fragment` page on react.dev for the exact methods:

```tsx
import { Fragment, type ReactNode } from "react";

export function SeenTracker({ children, onSeen }: { children: ReactNode; onSeen: () => void }) {
  return (
    <Fragment
      ref={(fragment) => {
        if (!fragment) return;
        const observer = new IntersectionObserver((entries) => {
          if (entries.some((e) => e.isIntersecting)) onSeen();
        });
        fragment.observeUsing(observer); // observe each top-level DOM child
        return () => {
          fragment.unobserveUsing(observer);
          observer.disconnect();
        };
      }}
    >
      {children}
    </Fragment>
  );
}
```

The FragmentInstance also has event listeners, focus helpers and size and position queries for its children. The short form `<>` cannot take a ref (or a key). Write `<Fragment>`.

**A real-life worked example: the "Upcoming Drops" grid.** There are eight cards in four columns. With a wrapper `div`, the grid sees only one child and puts everything in column one. With `SeenTracker`, the grid still has eight children, and all eight are watched.

> **Boundary check:** `onSeen` runs every time a card comes into view. So you need a check for "already seen". Fragment refs are new in 19.3. Check react.dev for the exact methods.

**Edge cases and exceptions:**

- **The inline ref callback is new on every render.** So the observer is removed and created again each time `SeenTracker` renders. If the row renders often, keep the callback the same with `useCallback` or React Compiler.

### 8. Measuring without flicker: `useLayoutEffect` and ResizeObserver

**In plain English:** `useLayoutEffect` runs after React changes the page and before the screen shows it. So you can measure and fix things before anyone sees them.

**The everyday analogy:** theatre workers move the furniture while the curtain is closed. With `useEffect`, they move it while the audience watches. But here the curtain is closed for one frame only, about 16 ms at 60 Hz. So heavy work makes the show late.

Rohan's comment sheet measured itself in `useEffect`. Effects usually run **after the browser paints**. So the viewer saw one frame with the wrong layout:

```mermaid
sequenceDiagram
  participant R as React
  participant B as Browser
  R->>B: commit, sheet inserted, video at full height
  Note over R: useLayoutEffect runs here, before paint
  R->>R: setSheetHeight, synchronous re-render
  R->>B: paint, correct on the first frame
  Note over B: useEffect would run here, after a wrong frame was already visible
```

`useLayoutEffect` is written the same way as `useEffect`. But it runs **after React updates the DOM and before the browser paints**. If you set state inside it, React re-renders **at once**, still before paint. The viewer only sees the correct layout.

It has costs:

- **It stops painting until it finishes.** Use it only to read layout and set state. Put data fetching and heavy work in `useEffect`.
- **It does not run on the server.** So the HTML from the server cannot include the measurement. Older React versions showed a warning when such a component rendered on the server. Check the `useLayoutEffect` page on react.dev for your version. In all cases, design a good first screen, or draw the measured part only on the client ([Chapter 12](#react-server-components)).

A layout effect measures **once for each commit**. But sizes also change *between* renders. For example, the viewer drags the sheet, the keyboard opens, or a font loads. **ResizeObserver** reports these changes. You start watching the element in the layout effect. You stop watching in the cleanup.

> **Watch out!** A ResizeObserver callback may change the size of the element it watches. Then the browser can report "ResizeObserver loop completed with undelivered notifications". Watch one element and resize a **different** one.

**A real-life worked example: Simran's recording (illustrative pixel numbers).** The screen area is 800 px high. The sheet is 320 px high.

| Frame | `useEffect` | `useLayoutEffect` |
|---|---|---|
| 1 | Video 800 px; the sheet hides the price | Video 480 px |
| 2 | Video 480 px | Video 480 px |

> **Boundary check:** it fixes only the first frame, and it takes time before paint. If measuring and re-rendering takes 40 ms, that frame is 40 ms late. Measure, set state and finish.

**Edge cases and exceptions:**

- **A `display: none` parent** (a closed side panel) measures 0. ResizeObserver measures again when it opens.
- **Web fonts that load late** change the text height after you measure. ResizeObserver also catches this.

> 🔗 **Deep dive:** to see how it compares with the other effect hooks, read [Ch 5 · useLayoutEffect and useInsertionEffect, briefly](#react-effects/h-10-uselayouteffect-and-useinsertioneffect-briefly).

> **Aha!** Try CSS first. Flexbox, grid, `dvh` units and container queries solve most layout problems with no JavaScript. PulseStream measures the sheet only because the viewer can drag it to any height.

### 9. IntersectionObserver: autoplay on scroll, done right

**In plain English:** the browser tells you when an element comes into view or leaves it. You do not check positions on every scroll.

**The everyday analogy:** you tell a lifeguard "shout when someone crosses the rope". You do not ask him to measure every swimmer every second. But the lifeguard shouts at once, and these messages arrive asynchronously (a short time after the crossing).

Rohan's scroll handler asked "where is every video?" for 60 videos on each scroll event. Each `getBoundingClientRect()` call can force the browser to calculate the layout again. **IntersectionObserver** works the other way. The browser tells you when an element **crosses a visibility threshold** (a set share that is visible). It does this without forcing layout.

```tsx
const observer = new IntersectionObserver(
  (entries) => { /* entry.intersectionRatio: how much is visible, 0 to 1 */ },
  { threshold: [0, 0.6], rootMargin: "0px" },
);
observer.observe(element);
// cleanup: observer.disconnect()
```

Rules for video autoplay on the web:

- **Autoplay with no sound (muted).** Browsers usually allow this. They often block autoplay with sound. `play()` returns a promise that **rejects** (often with `NotAllowedError`) when blocked. So always catch the error.
- **On iPhones, play inside the page** with the `playsinline` attribute (the `playsInline` option in ClipKit).
- **Respect `prefers-reduced-motion`.** If the viewer asked for less movement, do not autoplay.
- **Choose a threshold** such as 60%. Then in a full-screen feed only one video passes it at a time.
- **For long feeds, use one observer** for all items, not one for each video. [Chapter 6](#react-custom-hooks) builds `useIntersectionObserver`.

**A real-life worked example (illustrative rates).** A fast swipe causes about 60 scroll events a second. If you measure 60 videos each time, that is about 3,600 position reads a second. The Friday version gets only a few callbacks a second. It gets one when a video crosses 0% or 60%, and it reads no layout.

> **Boundary check:** "visible" means "inside the root's box" (the area being watched). It does not mean "seen". If the comment sheet covers 70% of a video, it still counts as visible. It also does not notice a hidden tab. So pause on `visibilitychange` too.

**Edge cases and exceptions:**

- **A video taller than the screen may never reach 60%.** The share is measured against the height of the element itself. A clip 1.8 screens tall can reach only about 55%. Use a lower threshold for tall items.
- **Two short clips can both pass 60%.** Keep the current video in one place and pause the earlier one.
- **The callback runs once just after `observe()`** with the starting state. This is not a scroll.

> 🔗 **Deep dive:** the shared observer is built in [Ch 6 · useIntersectionObserver: infinite scroll and autoplay](#react-custom-hooks/h-7-useintersectionobserver-infinite-scroll-and-autoplay).

### 10. Focus management and accessibility

**In plain English:** focus is where the keyboard typing goes. Moving it at the right moment helps people. Moving it at the wrong moment confuses them. For example, somebody listens to the price with a screen reader, and suddenly the cursor jumps into the chat.

**The everyday analogy:** a helper in a cinema takes you to your seat with a torch. Later he takes you back to the same door.

The most common reason to touch the DOM is to move focus. It is also the most common cause of accessibility bugs (problems for people who use a keyboard or a screen reader). The element must **exist** before you can focus it. So there are three correct places:

1. **An effect in the component that renders the input**, when it mounts. If the chat panel is mounted only while it is open, "on mount" means "when the viewer opened chat". The production code does this.
2. **A callback ref.** It runs at the moment the node is attached.
3. **`flushSync`.** Use it when focus must move in the same handler that changed state:

```tsx
import { flushSync } from "react-dom";

function openChat() {
  flushSync(() => setIsChatOpen(true)); // React renders and commits right now
  inputRef.current?.focus();            // the input exists
}
```

`flushSync` makes React render at once. Too many uses slow the app. One call in a click handler is fine.

The accessibility rules ([Chapter 13](#react-a11y-design-system) explains more):

- **Move focus only after a user action.** Opening chat: yes. Page load: no. Moving focus without an action confuses screen reader users. On phones, focusing an input also opens the keyboard.
- **Give focus back when you close something.** When a dialog closes, put focus back on the button that opened it.
- **Use `focus({ preventScroll: true })`** when the page should not jump.
- **Keep focus visible.** Add a style for `:focus-visible`. Never remove the outline without adding something else.

**A real-life worked example: Raju opens chat.** He taps **Chat**. `ChatPanel` mounts and focuses the textarea. He types "size 9?" without another tap. When chat closes, focus goes back to **Chat**. A keyboard user's next Tab continues from there.

> **Boundary check:** `focus()` fails with no error on hidden, disabled or `inert` (switched off for input) elements. On iOS Safari, the keyboard usually opens only if focus happens inside the tap handler itself. This is one real reason to choose `flushSync` and not an effect. Test on a device.

**Edge cases and exceptions:**

- **The button that opened it is gone** when you want to give focus back (for example, the comment was deleted). Then focus goes to `body`. Use a fixed place instead, such as the list heading.
- **`flushSync` during render or in a layout effect** cannot work. React shows a warning. Use it only in event handlers.

### 11. Portals: render somewhere else, behave as if you didn't

**In plain English:** a portal puts the elements of a component in another place in the page, usually at the end of `body`. React still treats them as part of the same family.

**The everyday analogy:** a patient moves to a ward on another floor. The same doctor still looks after them. But the building plan (DOM) and the doctor's list (React tree) do not match. Tab order and `contains()` look only at the building plan.

A product card opens a size guide modal (a window on top of the page). This has a CSS problem. The card has `overflow: hidden` and a `transform`. These cut off the modal and keep its `z-index` (drawing order) inside the card. The modal must be in the DOM **outside** the card.

`createPortal(children, domNode)` from `react-dom` draws the children into a different DOM node. They stay in the **same place in the React tree**:

```mermaid
flowchart TB
  subgraph REACTTREE["React tree"]
    PC["ProductCard<br/>onClick opens product"] --> BUY["Buy button"]
    PC --> MO["Size guide Modal<br/>rendered via portal"]
  end
  subgraph DOMTREE["DOM tree"]
    APPROOT["div id root"] --> CARD["product card div"]
    BODY["body"] --> MROOT["div id modal-root"]
    MROOT --> DLG["modal content"]
  end
  MO -.->|"DOM nodes live here"| DLG
```

The modal is still a **React** child of `ProductCard`. So:

- **Context still works.** The modal gets the same theme, language and cart contexts (values shared down the tree).
- **Events bubble (move upwards) through the React tree, not the DOM tree.** A click inside the modal reaches the `onClick` of `ProductCard`, which opens the product page. You can stop the event at the root of the modal. It is better to render the modal outside the clickable card.
- **Be careful with "click outside" checks.** `cardElement.contains(event.target)` is false for portal content, but React treats it as inside.

> **Boundary check:** a portal moves the DOM elements, not the owner. Error boundaries, Suspense and context above the card still apply. A portal needs its target node, so render portals on the client.

**Edge cases and exceptions:**

- **Tab order follows the DOM.** So portal content comes after the footer. You must move focus into it (the production `Modal` does this) and mark the rest of the page `inert`.
- **All React events bubble through the React tree**, not only clicks. If you stop `click`, `keydown` still moves up.

> **Mini-challenge:** A product card opens the product page when it gets an Enter `keydown` (key press). The production `Modal` is open inside the card. It has a "Notify me" email field. Raju types his email and presses Enter. What happens?

<details><summary>Answer</summary>

The keydown event moves up through the **React** tree to the card. The card then leaves the page while Raju is still in the form. The `Modal` stops `click` at its root, but not `keydown`. Stop `keydown` too, or render the modal outside the clickable card.

</details>

> **Aha!** The browser now has built-in tools for some of this. A `<dialog>` opened with `showModal()` sits in the **top layer** (above everything, so no `z-index` problems). It makes the rest of the page inert and closes on Escape. The `popover` attribute does similar things for menus and tooltips. Check browser support for your users. A portal still gives you full control.

### 12. Integrating imperative libraries: the recipe

**In plain English:** some libraries are built to take commands. They work in React if you give them their own space and clean up after them.

**The everyday analogy:** React is the house owner. ClipKit rents one room. The owner never goes into the room. The tenant returns the keys and leaves the room empty.

ClipKit, ChartKit, maps and rich text editors all need a DOM node. You call methods on them. They work well in React if you follow these steps:

1. **Give the library an empty container. React never puts children in it.** React owns everything it renders. The library owns everything inside its container. Never share.
2. **Create the library object in an effect**, after the container exists, and keep it in a ref. Never create it during render.
3. **Destroy it in the effect's cleanup.** Unsubscribe events, disconnect observers and call `destroy()`.
4. **Update props with separate effects, one job each.** `[src]` calls `load`. `[muted]` calls `setMuted`. Create the object again only when an option that can only be set at creation changes. Or give the wrapper a `key`.
5. **Send library events through `useEffectEvent`.** Then handlers see the latest props without subscribing again.
6. **Give parents a small handle** with `useImperativeHandle` if they need commands.

Strict Mode tests these steps for you. In development, React runs every effect as **setup, then cleanup, then setup again**:

```mermaid
sequenceDiagram
  participant R as React dev Strict Mode
  participant W as VideoPlayer effect
  participant C as ClipKit
  R->>W: setup
  W->>C: createPlayer
  R->>W: cleanup
  W->>C: destroy
  R->>W: setup again
  W->>C: createPlayer
  Note over R,C: production runs setup once, and the same code is correct in both
```

> **Try this yourself:** Add `console.log("create")` and `console.log("destroy")` to the player effect. Open the page in development. You will see create, destroy, create. Remove the cleanup and you will see two players. Build for production and you will see one create.

If your cleanup is missing, you see two players in development. Strict Mode is helping you here. It shows the memory leak (memory that is never freed). In production, the leak happens every time a viewer leaves and comes back.

**A real-life worked example: counting players.** A viewer opens 30 watch pages in an hour. With these steps, only **one** player is alive at a time. Without cleanup, all 30 stay alive, with their audio data. [Ch 5 · Strict Mode's double run is a feature](#react-effects/h-9-strict-mode-s-double-run-is-a-feature) explains the double run in development.

> **Boundary check:** these steps assume the object is created at once. With `await import("clipkit")` or an `init()` promise, cleanup can run before the object exists. Then the late object is never destroyed.

**Edge cases and exceptions:**

- **Async creation (creation that takes time):** set `cancelled = true` in cleanup. When the object is ready, destroy it at once if `cancelled` is true.
- **A hidden container at creation** gives the library a size of zero. Call `resize()` when it becomes visible, as the ChartKit wrapper does.

For server rendering, remember that effects never run on the server. A library that uses `window` when it is **imported** must load only on the client, with a dynamic `import()` ([Chapter 12](#react-server-components)).

### 13. The anti-patterns: reaching around React

**In plain English:** every row below is the same mistake in a different form. You change something that React owns, and you do not tell React.

**The everyday analogy:** a diner walks into the kitchen and changes their own plate. Then the chef puts the original food on top of it.

| Anti-pattern | Why it hurts | Instead |
|---|---|---|
| Refs used instead of state (`isPlayingRef` controls the play icon) | Changing a ref does not re-render. The screen shows old data. | Use state for anything on screen |
| `document.querySelector` or `getElementById` | Breaks with two instances. May run before commit. Does not understand portals. | A ref on the element |
| Changing DOM that React renders (`innerHTML`, `appendChild`, `remove`) | React's picture of the DOM is now wrong. Later updates crash with errors such as "Failed to execute 'removeChild' on 'Node'". | Change state. Let the library own only its empty container. |
| Setting attributes that React also sets | The next render replaces your change | Make it a prop |
| Reading layout during render or in scroll handlers | The browser must calculate layout on every frame | Layout effects, ResizeObserver, IntersectionObserver |
| `useImperativeHandle` for everything | The logic is hidden from React's data flow and from tests | Props for state. Handles only for commands. |

**A real-life worked example:** Rohan's Wednesday code change had three rows of this table at once: `querySelectorAll(".clip")`, `createPlayer` in the component body, and `getBoundingClientRect()` in a scroll handler.

> **Boundary check:** `ChatInput` writes `style.height` on an element that React never styles. This is safe. The rule is only about things that React itself renders.

### 14. How Angular and Vue do it

**In plain English:** every framework gives you an approved way to reach the real element. It works after the element is built.

**The everyday analogy:** three hotel chains, three key cards, one rule. You get the card at check-in and return it at check-out.

| Need | React | Angular | Vue |
|---|---|---|---|
| Get an element | `useRef` with a `ref` prop | `viewChild()` signal query, or `@ViewChild` with `ElementRef` | `useTemplateRef()` (Vue 3.5) or a `ref` attribute |
| When it is ready | After commit: layout effects, effects, ref callbacks | After the view starts: `ngAfterViewInit`, `afterNextRender` | `onMounted` |
| Give methods to a parent | `useImperativeHandle` | Public methods on the child component class | `defineExpose` |
| Render in another place | `createPortal` | CDK Portal and Overlay | The built-in `Teleport` component |
| Writing to the DOM directly | Not advised. Use refs only where needed. | Not advised. Use `Renderer2`. | Not advised |

"I come from Angular," says a new colleague. "Do I have to forget everything?"

"Only the names," says Karan. The ideas are the same everywhere:

- the framework owns the DOM;
- you get an approved handle after the element is created;
- you clean up what you start.

Angular has changed its render hook APIs in recent versions, so check the docs for your version. If you have done [the Angular track](#ng-story), `viewChild()` is the closest thing to a React DOM ref.

**A real-life worked example: focusing chat.** In React, use an effect in `ChatPanel`. In Angular, use `afterNextRender` with `viewChild()`. In Vue, use `onMounted` with `useTemplateRef()`.

> **Boundary check:** they match on timing, not on reactivity (automatic screen updates). Angular's signal queries update templates when the element appears. A React ref read in JSX never updates the screen.

## Trade-offs and anti-patterns

A ref can solve a problem, or it can quietly break your app. One question often decides it: does the viewer have to see this value?

### Tool by tool

| Tool | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| `useRef` (value) | Remember without re-rendering | Timer IDs, library objects, "request is running" flags, latest callbacks | Anything shown on screen | No renders | React cannot see it. Easy to misuse. |
| DOM ref | Reach a real node | Focus, scroll, measure, video and audio, adding libraries | Changing content that React renders | Direct and fast | Works only after commit |
| `ref` as a prop | Pass refs into function components | Every component that wraps an element | Class components (refs still give the instance) | No `forwardRef`. Generics work. | Older libraries still use `forwardRef` |
| Callback ref with cleanup | Run code on attach and removal | Lists of refs, one observer per node, joining refs | One simple ref | You control the exact life of the node | Inline callbacks run again when the function changes |
| `useImperativeHandle` | A small set of commands | Play, pause, seek, focus, scroll to item | Anything a prop can do | Hides the inside. Has types. | Command style. Harder to test. |
| Fragment ref | Work on a group without a wrapper | Impressions, focus across grid children | When a wrapper element does no harm | No extra DOM | New in 19.3. Fewer methods. |
| `useLayoutEffect` | Measure before paint | Sheets, tooltips, anything that would flicker | Fetching, subscriptions | No flicker | Delays paint. Does nothing on the server. |
| Portal | Render outside the parent's DOM | Modals, toasts, popovers that must escape overflow or stacking | Content that belongs in place | Escapes CSS problems, keeps context | Events bubble through the React tree. You must handle accessibility. |
| Library wrapper | Reuse command-based libraries | Video, charts, maps, editors | When a good React library exists | Trusted libraries | Setup and cleanup bugs if you skip the steps |

### Common mistakes

"Which of the nine is the worst?" asks Simran.

"Number 3," says Karan. "Most of the others show up in the first minute. That one needs an hour, and then it's on Raju's phone."

1. **Focusing or measuring just after `setState`.** The node is not committed yet. Use an effect, a callback ref or `flushSync`.
2. **Creating library objects during render.** One object per render, and none is destroyed.
3. **No cleanup**, and then turning off Strict Mode to hide the second object.
4. **Reading `ref.current` in JSX** and expecting the screen to update.
5. **`useEffect` for measurements that change layout.** You get one wrong frame for each change.
6. **Forgetting that portal events bubble through the React tree**, so a click in a modal also clicks the card behind it.
7. **Giving the raw DOM node or library object** to the parent when three methods are enough.
8. **Autoplaying with sound**, or ignoring the error from `play()`.
9. **Moving focus on page load**, or never giving it back after a dialog closes.

> **Legacy vs modern:**
>
> | Legacy | Modern (React 19.3) |
> |---|---|
> | String refs, `this.refs` | Removed in 19. Use object refs or callback refs. |
> | `createRef()` in class components | `useRef` in function components (`createRef` is still fine in classes) |
> | `forwardRef` with `displayName` | `ref` as a normal prop |
> | `findDOMNode` | Removed in 19. Put a ref on the element you need. |
> | `componentDidMount` for DOM work | Ref callbacks, layout effects and effects |
> | Callback ref called with `null` when removed | Return a cleanup function |

### How to choose

Start with **props and state**. Use a ref only when React cannot describe what you need: focus, scroll, measure, video or audio, or another company's library object. Then:

- a value that must not cause a re-render → `useRef`;
- a DOM node → a `ref` prop (a callback ref for lists, or for code on attach and removal);
- a group of nodes without a wrapper → a Fragment ref;
- commands for parents → `useImperativeHandle`;
- a measurement that changes layout → `useLayoutEffect` with ResizeObserver;
- content that must escape the parent's CSS → a portal (or the built-in `<dialog>`);
- a command-based library → the six steps above.

The same choices as a diagram:

```mermaid
flowchart LR
  q0{"Can props and state<br/>express it?"}
  none["No ref needed"]
  q1{"What do you need?"}
  v["useRef"]
  n["A ref prop<br/>a callback ref for lists"]
  g["A Fragment ref"]
  h["useImperativeHandle"]
  m["useLayoutEffect<br/>plus ResizeObserver"]
  p["A portal<br/>or a native dialog"]
  lib["The six-step recipe"]
  q0 -->|"yes"| none
  q0 -->|"no"| q1
  q1 -->|"a value that must not re-render"| v
  q1 -->|"a DOM node"| n
  q1 -->|"a group of nodes, no wrapper"| g
  q1 -->|"a command API for parents"| h
  q1 -->|"a measurement that affects layout"| m
  q1 -->|"content escaping the parent's CSS"| p
  q1 -->|"an imperative library"| lib
```

> **Mini-challenge:** Priya wants chat to stay at the newest message, unless the viewer has scrolled up. Which tools do you need? Where do you keep "is the viewer at the bottom?"

<details><summary>Answer</summary>

- Use a DOM ref on the list and read it in `onScroll`.
- Keep "pinned" (stay at the bottom) in a **value ref**. It changes all the time and is not shown.
- A `useLayoutEffect` on the message count scrolls to the bottom before paint, if pinned.
- If you add a "New messages" button later, it is **state**.

</details>

## The production code

Friday's version, piece by piece: video, chat, the comment sheet, a modal and a chart. Look for the pairs. What an effect creates, its cleanup takes away.

> [!CAUTION]
> When an effect creates something, such as a player, destroy it in the cleanup. If you don't, it stays in memory.

PulseStream Web is still a **Vite + React 19.3 SPA** (single-page app). **ClipKit** and **ChartKit** are invented libraries. Their type files are included, so all the code compiles with strict TypeScript.

### ClipKit's types

**`src/vendor/clipkit.d.ts`**

```ts
declare module "clipkit" {
  export type ClipKitEvent = "play" | "pause" | "ended" | "error";

  export interface ClipKitPlayer {
    load(source: { src: string; poster?: string }): void;
    play(): Promise<void>; // rejects if the browser blocks autoplay
    pause(): void;
    seek(seconds: number): void;
    setMuted(muted: boolean): void;
    on(event: ClipKitEvent, handler: () => void): () => void; // returns an unsubscribe function
    destroy(): void;
  }

  export function createPlayer(container: HTMLElement, options?: { playsInline?: boolean }): ClipKitPlayer;
}
```

### The video player with a typed handle

One effect creates and destroys the player. Separate effects update each prop. A handle gives three commands. ClipKit owns everything inside the container `div`.

**`src/features/video/VideoPlayer.tsx`**

```tsx
import { createPlayer, type ClipKitPlayer } from "clipkit";
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from "react";

export type VideoPlayerHandle = {
  play: () => Promise<void>;
  pause: () => void;
  seek: (seconds: number) => void;
};

type VideoPlayerProps = {
  src: string;
  label: string;
  poster?: string;
  muted?: boolean;
  onEnded?: () => void;
  ref?: Ref<VideoPlayerHandle>;
};

export function VideoPlayer({ src, label, poster, muted = true, onEnded, ref }: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<ClipKitPlayer | null>(null);
  const handleEnded = useEffectEvent(() => onEnded?.());

  // 1. Create once, destroy on unmount. Strict Mode runs this twice in dev; cleanup makes that safe.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const player = createPlayer(container, { playsInline: true });
    playerRef.current = player;
    const offEnded = player.on("ended", () => handleEnded());
    return () => {
      offEnded();
      player.destroy();
      playerRef.current = null;
    };
  }, []);

  // 2. Sync props to the live instance, one concern per effect.
  useEffect(() => {
    playerRef.current?.load({ src, poster });
  }, [src, poster]);

  useEffect(() => {
    playerRef.current?.setMuted(muted);
  }, [muted]);

  // 3. A small, typed remote control instead of the raw player.
  useImperativeHandle(
    ref,
    () => ({
      play: () => playerRef.current?.play() ?? Promise.resolve(),
      pause: () => playerRef.current?.pause(),
      seek: (seconds: number) => playerRef.current?.seek(seconds),
    }),
    [],
  );

  // React never renders children into this div: it belongs to ClipKit.
  return <div ref={containerRef} className="video-player" role="region" aria-label={label} />;
}
```

### Autoplay on scroll

Effects run for children first. So the player exists before this observer starts. Because of the threshold, only a video that is at least 60% visible plays.

**`src/features/video/AutoplayOnScroll.tsx`**

```tsx
import { useEffect, useRef } from "react";
import { VideoPlayer, type VideoPlayerHandle } from "./VideoPlayer";

type AutoplayOnScrollProps = {
  src: string;
  label: string;
  poster?: string;
  /** Fraction of the video that must be visible before it plays. */
  playAt?: number;
};

export function AutoplayOnScroll({ src, label, poster, playAt = 0.6 }: AutoplayOnScrollProps) {
  const slotRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<VideoPlayerHandle>(null);

  useEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; // viewer plays manually

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.intersectionRatio >= playAt) {
            playerRef.current?.play().catch(() => {
              // Autoplay blocked (often NotAllowedError): ClipKit shows its own play button.
            });
          } else {
            playerRef.current?.pause();
          }
        }
      },
      { threshold: [0, playAt] },
    );
    observer.observe(slot);
    return () => observer.disconnect();
  }, [playAt]);

  return (
    <div ref={slotRef} className="autoplay-slot">
      <VideoPlayer ref={playerRef} src={src} poster={poster} label={label} muted />
    </div>
  );
}
```

This is what happens when a viewer scrolls past a video:

```mermaid
sequenceDiagram
  participant V as Viewer
  participant IO as IntersectionObserver
  participant A as AutoplayOnScroll
  participant P as VideoPlayer handle
  participant C as ClipKit
  V->>IO: scrolls until 60 percent of the slot is visible
  IO->>A: an entry with intersectionRatio at least playAt
  A->>P: play
  P->>C: play
  alt autoplay allowed
    C-->>V: the video plays, muted and inline
  else autoplay blocked
    C-->>P: play rejects, often with NotAllowedError
    P-->>A: the promise rejects
    A->>A: catch it, and ClipKit shows its own play button
  end
  V->>IO: scrolls on, below the threshold
  IO->>A: an entry below playAt
  A->>P: pause
  P->>C: pause
```

### Chat input: `ref` as a prop, merged with an internal ref

The input accepts the parent's ref. It **also** needs its own ref so it can grow automatically. So it joins the two with a callback ref that uses React 19 cleanups.

**`src/lib/mergeRefs.ts`**

```ts
import type { Ref, RefCallback } from "react";

/** Combine refs into one callback ref. Memoise the result, or it re-attaches every render. */
export function mergeRefs<T>(...refs: Array<Ref<T> | undefined>): RefCallback<T> {
  return (node) => {
    const cleanups = refs.map((ref) => {
      if (typeof ref === "function") {
        const cleanup = ref(node);
        return typeof cleanup === "function" ? cleanup : () => ref(null);
      }
      if (ref) {
        ref.current = node;
        return () => {
          ref.current = null;
        };
      }
      return () => {};
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  };
}
```

**`src/features/chat/ChatInput.tsx`**

```tsx
import { useLayoutEffect, useMemo, useRef, type Ref } from "react";
import { mergeRefs } from "../../lib/mergeRefs";

type ChatInputProps = {
  value: string;
  onValueChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  maxRows?: number;
  ref?: Ref<HTMLTextAreaElement>; // React 19: just a prop
};

export function ChatInput({ value, onValueChange, onSend, disabled = false, maxRows = 5, ref }: ChatInputProps) {
  const innerRef = useRef<HTMLTextAreaElement>(null);
  const mergedRef = useMemo(() => mergeRefs(innerRef, ref), [ref]);

  // Auto-grow before paint, so the box never flickers between heights.
  // (CSS `field-sizing: content` can replace this where supported.)
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 20;
    el.style.height = "auto"; // React never sets this element's style, so we may
    el.style.height = `${Math.min(el.scrollHeight, lineHeight * maxRows)}px`;
  }, [value, maxRows]);

  return (
    <textarea
      ref={mergedRef}
      className="chat-input"
      rows={1}
      aria-label="Message"
      placeholder="Say something nice…"
      value={value}
      disabled={disabled}
      onChange={(e) => onValueChange(e.target.value)}
      onKeyDown={(e) => {
        // Enter sends, Shift+Enter adds a line; never send mid-composition (Japanese or Hindi input methods).
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          onSend();
        }
      }}
    />
  );
}
```

The panel is mounted only while chat is open. So focus on mount means focus **because the viewer asked for it**. The parent that removes the panel gives focus back to the "Chat" button.

> **Mini-challenge:** Rohan removes the `useMemo` in `ChatInput` and writes `const mergedRef = mergeRefs(innerRef, ref);`. Chat still works. What happens on every key press, and when is it a problem?

<details><summary>Answer</summary>

Each render makes a new callback ref. So on each key press, React runs the old cleanup (sets the refs to `null`) and then the new callback (sets them again). This does no harm for object refs.

It costs a lot if a parent passes a callback ref that creates an observer. Keep the `useMemo`, or let React Compiler memoise it.

</details>

**`src/features/chat/ChatPanel.tsx`**

```tsx
import { useEffect, useRef, useState } from "react";
import { ChatInput } from "./ChatInput";

type ChatPanelProps = {
  creatorName: string;
  onSend: (text: string) => void;
  onClose: () => void;
};

export function ChatPanel({ creatorName, onSend, onClose }: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // After commit the textarea exists. preventScroll stops the page jumping on phones.
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  function handleSend() {
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft("");
    inputRef.current?.focus(); // keep the keyboard up for the next message
  }

  return (
    <section className="chat-panel" aria-label={`Live chat with ${creatorName}`}>
      <header>
        <h2>Live chat</h2>
        <button type="button" onClick={onClose} aria-label="Close chat">
          ×
        </button>
      </header>
      {/* The message list lives here; Chapter 11 virtualises 5,000 messages. */}
      <ChatInput ref={inputRef} value={draft} onValueChange={setDraft} onSend={handleSend} />
    </section>
  );
}
```

### The measured comment sheet

**`src/features/watch/WatchLayout.tsx`**

```tsx
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

type WatchLayoutProps = {
  video: ReactNode;
  comments: ReactNode;
};

/** On phones the draggable comment sheet overlays the screen; the video shrinks by its exact height. */
export function WatchLayout({ video, comments }: WatchLayoutProps) {
  const sheetRef = useRef<HTMLElement>(null);
  const [sheetHeight, setSheetHeight] = useState(0);

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;

    // First measurement before paint: no frame where the sheet covers the video.
    setSheetHeight(sheet.getBoundingClientRect().height);

    // Later changes: dragging, the keyboard opening, fonts loading.
    // We resize the video, not the sheet, so there is no ResizeObserver loop.
    const observer = new ResizeObserver(([entry]) => {
      const height = entry?.borderBoxSize[0]?.blockSize;
      if (height !== undefined) setSheetHeight(height);
    });
    observer.observe(sheet);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="watch-layout">
      <div className="watch-video" style={{ height: `calc(100dvh - ${sheetHeight}px)` }}>
        {video}
      </div>
      <aside ref={sheetRef} className="comment-sheet" aria-label="Comments">
        {comments}
      </aside>
    </div>
  );
}
```

### A modal with a portal and focus return

The modal renders into `#modal-root`, which sits next to the app root. So no `overflow` or stacking rule can cut it off. While it is open, the app root is `inert`.

That means it cannot be focused or clicked, and screen readers do not read it. This keeps focus inside the modal without a hand-written focus loop. On close, focus goes back to the element that opened it.

**`index.html`** (body)

```html
<body>
  <div id="root"></div>
  <div id="modal-root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
```

**`src/components/Modal.tsx`**

```tsx
import { useEffect, useEffectEvent, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

type ModalProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** Render only while open: mounting opens it, unmounting closes it. Client-only (see Chapter 12 for SSR). */
export function Modal({ title, onClose, children }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useEffectEvent(() => onClose());

  useEffect(() => {
    const returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const appRoot = document.getElementById("root");

    appRoot?.setAttribute("inert", "");
    document.body.style.overflow = "hidden"; // no background scrolling on phones
    dialogRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
      appRoot?.removeAttribute("inert");
      returnFocusTo?.focus(); // back to the button that opened the modal
    };
  }, []);

  const modalRoot = document.getElementById("modal-root");
  if (!modalRoot) return null;

  return createPortal(
    <div
      className="modal-backdrop"
      onClick={(e) => {
        // Portal events bubble through the React tree: stop here so the card behind never sees them.
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="modal">
        <h2 id={titleId}>{title}</h2>
        {children}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </div>,
    modalRoot,
  );
}
```

How to use it: `{isSizeGuideOpen && <Modal title="Size guide" onClose={() => setIsSizeGuideOpen(false)}>…</Modal>}`. This version supports one modal at a time. For dialogs on top of dialogs, use the built-in `<dialog>`, or a headless library (behaviour without styles) such as React Aria ([Chapter 13](#react-a11y-design-system)).

### A ChartKit wrapper

The creator stats page (the first version of PulseBoard) uses **ChartKit**. It follows the same steps:

- create it in an effect;
- create it again only when an option set at creation changes;
- update the other values separately;
- send events through `useEffectEvent`;
- resize it with a ResizeObserver;
- destroy it in cleanup.

**`src/vendor/chartkit.d.ts`**

```ts
declare module "chartkit" {
  export type ChartPoint = { x: number; y: number };
  export type ChartSeries = { id: string; label: string; points: readonly ChartPoint[] };

  export interface Chart {
    setData(series: readonly ChartSeries[]): void;
    setTheme(theme: "light" | "dark"): void;
    resize(): void;
    on(event: "pointclick", handler: (point: ChartPoint, seriesId: string) => void): () => void;
    destroy(): void;
  }

  export function createChart(container: HTMLElement, options: { type: "line" | "bar"; animate: boolean }): Chart;
}
```

**`src/features/stats/ChartKitChart.tsx`**

```tsx
import { createChart, type Chart, type ChartPoint, type ChartSeries } from "chartkit";
import { useEffect, useEffectEvent, useRef } from "react";

type ChartKitChartProps = {
  type: "line" | "bar";
  series: readonly ChartSeries[]; // keep its identity stable (memoised upstream or by React Compiler)
  summary: string; // text alternative: the canvas is invisible to screen readers
  theme?: "light" | "dark";
  onPointClick?: (point: ChartPoint, seriesId: string) => void;
};

export function ChartKitChart({ type, series, summary, theme = "light", onPointClick }: ChartKitChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const handlePointClick = useEffectEvent((point: ChartPoint, seriesId: string) => {
    onPointClick?.(point, seriesId);
  });

  // Create and destroy. Only `type` is constructor-only, so only it recreates the chart.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const chart = createChart(container, { type, animate });
    chartRef.current = chart;

    const off = chart.on("pointclick", (point, seriesId) => handlePointClick(point, seriesId));
    const resizeObserver = new ResizeObserver(() => chart.resize());
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      off();
      chart.destroy();
      chartRef.current = null;
    };
  }, [type]);

  // Sync. `type` is listed so a recreated chart gets its data and theme back.
  useEffect(() => {
    chartRef.current?.setData(series);
  }, [series, type]);

  useEffect(() => {
    chartRef.current?.setTheme(theme);
  }, [theme, type]);

  return (
    <figure className="chart">
      <div ref={containerRef} className="chart-canvas" aria-hidden="true" />
      <figcaption>{summary}</figcaption>
    </figure>
  );
}
```

### Production guardrails

- [ ] No `document.querySelector` or `getElementById` for elements that React renders. A lint rule checks this in feature code.
- [ ] Refs are never read or written during render, except for lazy initialisation. The recommended rules of `eslint-plugin-react-hooks` v6 are on.
- [ ] Every command-based object (player, chart, observer, listener) is created in an effect and **destroyed in its cleanup**. Strict Mode stays on in development.
- [ ] Libraries get an **empty container** that React never renders into.
- [ ] Components give **handles** (`VideoPlayerHandle`), not raw nodes or objects from other companies.
- [ ] New components take `ref` as a prop. No new `forwardRef`. Ref callbacks use a body with braces and return cleanups.
- [ ] Measurements that change layout use `useLayoutEffect` with ResizeObserver. CSS was tried first.
- [ ] Autoplay is muted and plays inline. It catches errors from `play()` and respects `prefers-reduced-motion`.
- [ ] Focus moves only after user actions. It goes back to the opening button on close. `:focus-visible` has a style.
- [ ] Modals render through a portal, mark the background `inert` and stop events at their root.
- [ ] Charts and videos have a text version (`aria-label`, `figcaption`).
- [ ] Some browser APIs do not exist in jsdom (IntersectionObserver, ResizeObserver). Unit tests mock (fake) them, or Playwright tests cover them ([Chapter 14](#react-testing)).

## War stories

In each of these stories, two owners pull at the same piece of the page. Find the two before you read the fix.

> **Production war story: "Strict Mode creates two players".** It was month 5, the next week. Rohan's second version created ClipKit in an effect but had no cleanup. In development he saw two players on top of each other in one container. To "fix" it, he removed `<StrictMode>` from `main.tsx`. In production, every visit to a watch page then leaked one player. After an hour of watching, a viewer had 150 dead players with their audio data. Raju's mid-range phone started to reload the tab. The fix for both: turn Strict Mode back on and add `player.destroy()` in cleanup. Lesson: the double mount was the **test**, not the bug.

> **Production war story: translation extensions and React (a long-running public issue).** Browser translation tools and some extensions change text nodes in the page. React still holds the old nodes. So a later update can crash with "Failed to execute 'removeChild' on 'Node'". This is a well-known example of the rule in this chapter: **only React may change what React renders**. Teams reduce the damage in three ways:
>
> - error boundaries around parts that change often;
> - putting changing text in its own element;
> - `translate="no"` on content that must not be rewritten (prices, usernames).

> **Production war story: the modal that bought the wrong thing (a common pattern).** A "quick view" modal opens from inside a clickable product card. It renders through a portal. The DOM says the modal is in `body`. React says it is inside the card. The user clicks "Add to wishlist" in the modal. The event moves up the React tree to the card's `onClick`, which leaves the page in the middle of the action. Teams either render the modal outside the clickable element, or stop the event at the modal root. PulseStream's `Modal` does the second.

## Interview corner

"Refs don't render, so they're faster," says a candidate. "I keep my counters in refs."

"Raju taps the heart three times," says Karan. "What does he see?"

The candidate stops and thinks again. Say your own answers aloud before you read ours.

**Q: What is the difference between `useRef` and `useState`?**
Both keep a value between renders. Setting state asks for a re-render, and the next render gets a new snapshot (the values at that moment). Changing `ref.current` does neither. Use state for anything on screen. Use refs for timer IDs, DOM nodes and library objects. Do not read or write refs during render, except for lazy initialisation. More in [Tier 1](#react-interview-tier1).

**Q: Why is `inputRef.current` null right after `setIsOpen(true)`?**
The set call only asks for a render. React creates the input and sets the ref during commit, after your handler finishes. You can focus in an effect in the component that renders the input, or in a callback ref. If it must happen in the same handler, use `flushSync`. Follow-up questions are in [Tier 2](#react-interview-tier2).

**Q: How did React 19 change refs?**
`ref` is now a normal prop for function components. So you do not need `forwardRef` (it will be deprecated later). Ref callbacks can return a cleanup function. React 19.3 added stable Fragment refs. So you can watch or focus a group of children without a wrapper element.

**Q: `useLayoutEffect` or `useEffect` for measuring a tooltip?**
Use `useLayoutEffect`. It runs after the DOM update and before paint. So if the measurement updates state, React re-renders before the user sees anything. It stops painting while it runs, so keep it short. It does not run on the server. Questions at architecture level are in [Tier 3](#react-interview-tier3).

**Q: Live coding: wrap a third-party map library in a component.**
- Make an empty container with a ref.
- Create the map in an effect, keep it in a ref, and destroy it in cleanup.
- Use one effect for each prop you update.
- Send events through `useEffectEvent`.
- Give a small set of commands with `useImperativeHandle`.
- Show that Strict Mode's double mount leaves exactly one map.

Practise this in [the practical round](#react-interview-practical).

## Check your understanding

1. Raju taps a heart button. The count is in a ref. What does the screen show?

<details><summary>Answer</summary>

It shows the old count until something else causes a render. Then it jumps. Values on screen belong in state.

</details>

2. Why is `inputRef.current` still `null` just after `setIsChatOpen(true)`?

<details><summary>Answer</summary>

The set function only puts a render in the queue. React sets the ref during commit, after the handler finishes.

</details>

3. A reel is 1.8 screens tall. It never autoplays with `threshold: 0.6`. Why?

<details><summary>Answer</summary>

The share is measured against the height of the reel itself. So it can only reach about 0.55. Use a lower threshold for tall items.

</details>

4. You want to measure a tooltip with no flicker. Do you use `useEffect` or `useLayoutEffect`? What is the cost?

<details><summary>Answer</summary>

Use `useLayoutEffect`, which runs before paint. The cost: it delays painting, and it does not run on the server.

</details>

5. A size guide is in a card with `overflow: hidden`. Do you use a portal, or `<dialog>` with `showModal()`?

<details><summary>Answer</summary>

Both stop the card from cutting it off. `<dialog>` gives you the top layer, an inert background and Escape to close. A portal gives you full control. Both need to give focus back. Events from a portal still bubble through the React tree.

</details>

6. In development you see two ClipKit players. What is wrong? What is the wrong fix?

<details><summary>Answer</summary>

No cleanup calls `destroy()`. Removing Strict Mode hides the problem. In production, one player then leaks on every page change.

</details>

## Key takeaways

1. **A ref is a box that React does not watch.** Changing it never re-renders. Anything on screen belongs in state.
2. **Do not read or write refs during render**, except for lazy initialisation. Use them in handlers and effects.
3. **React sets DOM refs during commit.** Focus and measure after that: in effects, layout effects or callback refs. Use `flushSync` only when you must.
4. **React 19 made `ref` a normal prop** and added cleanups for ref callbacks. New code does not need `forwardRef`.
5. **Give commands, not inside parts**, with `useImperativeHandle`. Use props when state can do the job.
6. **Measure in `useLayoutEffect`** to stop flicker. Watch later changes with ResizeObserver. Try CSS first.
7. **Portals move the DOM, not the React tree.** Context still works, and events bubble through the React tree.
8. **Wrap command-based libraries with the same steps:** empty container, create in an effect, destroy in cleanup, one effect for each prop. Strict Mode's double mount is a free test for leaks.

## Next steps

- [Chapter 5 · Mastering useEffect, and when you don't need it](#react-effects)
- [Chapter 6 · Building reusable custom hooks](#react-custom-hooks)

## Sources

- react.dev, Learn: [Referencing Values with Refs](https://react.dev/learn/referencing-values-with-refs) and [Manipulating the DOM with Refs](https://react.dev/learn/manipulating-the-dom-with-refs)
- react.dev, Learn: [Synchronizing with Effects](https://react.dev/learn/synchronizing-with-effects) and [Separating Events from Effects](https://react.dev/learn/separating-events-from-effects) (`useEffectEvent`)
- react.dev, Reference: [useRef](https://react.dev/reference/react/useRef), [useImperativeHandle](https://react.dev/reference/react/useImperativeHandle), [useLayoutEffect](https://react.dev/reference/react/useLayoutEffect), [useEffectEvent](https://react.dev/reference/react/useEffectEvent)
- react.dev, Reference: [Common components, the `ref` callback function](https://react.dev/reference/react-dom/components/common#ref-callback), [Fragment](https://react.dev/reference/react/Fragment), [createPortal](https://react.dev/reference/react-dom/createPortal), [flushSync](https://react.dev/reference/react-dom/flushSync), [forwardRef](https://react.dev/reference/react/forwardRef), [StrictMode](https://react.dev/reference/react/StrictMode)
- React blog: [React v19](https://react.dev/blog/2024/12/05/react-19) (ref as a prop, ref cleanup functions) and the [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide); later release posts on [react.dev/blog](https://react.dev/blog) for 19.2 and 19.3
- MDN: [Intersection Observer API](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API), [ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver), [HTMLMediaElement.play()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play), [Web media technologies, including the autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media), [inert](https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/inert), [`<dialog>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog), [Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API), [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)
- Chrome for Developers: [Autoplay policy in Chrome](https://developer.chrome.com/blog/autoplay); [web.dev](https://web.dev/) for layout and rendering performance
- WAI-ARIA Authoring Practices Guide: [Dialog (Modal) pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- Angular: [Queries (`viewChild`)](https://angular.dev/guide/components/queries) and [Angular docs](https://angular.dev/); Vue: [Template Refs](https://vuejs.org/guide/essentials/template-refs.html) and [Teleport](https://vuejs.org/guide/built-ins/teleport.html)
